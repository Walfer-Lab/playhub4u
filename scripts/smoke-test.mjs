#!/usr/bin/env node
/**
 * Post-deploy smoke test for playhub4u.
 *
 * Usage:
 *   node scripts/smoke-test.mjs                # verify a live deployment
 *   node scripts/smoke-test.mjs --wait         # wait for EXPECTED_SHA, then exit
 *
 * Environment:
 *   SMOKE_BASE_URL                  Base URL (default https://playhub4u.win)
 *   EXPECTED_SHA                    Commit SHA that must be live
 *   WAIT_SECONDS                    Max seconds to wait for EXPECTED_SHA
 *   SMOKE_ALLOW_MAINTENANCE=1       Do not fail when MAINTENANCE_MODE is on
 *   SMOKE_CHECK_ADMIN=0             Skip the admin auth check (previews)
 *   SMOKE_TIMEOUT_MS                Per-request timeout (default 15000)
 *   SMOKE_POLL_MS                   Wait poll interval (default 10000)
 *   VERCEL_AUTOMATION_BYPASS_SECRET Optional Deployment Protection bypass
 *
 * Exit codes:
 *   0 = healthy
 *   1 = smoke checks failed
 *   2 = expected deployment was not detected (safe: do not roll back)
 */

import fs from "node:fs"

const BASE_URL = (process.env.SMOKE_BASE_URL || "https://playhub4u.win").replace(
  /\/+$/,
  ""
)
const EXPECTED_SHA = (process.env.EXPECTED_SHA || "").trim()
const WAIT_SECONDS = Number(process.env.WAIT_SECONDS || 0)
const ALLOW_MAINTENANCE = process.env.SMOKE_ALLOW_MAINTENANCE === "1"
const CHECK_ADMIN = process.env.SMOKE_CHECK_ADMIN !== "0"
const MINIMAL = process.env.SMOKE_MINIMAL === "1"
const REQUEST_TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS || 15_000)
const POLL_MS = Number(process.env.SMOKE_POLL_MS || 10_000)
const WAIT_ONLY = process.argv.includes("--wait")
const BYPASS = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || ""

const failures = []

function writeOutputs(values) {
  if (!process.env.GITHUB_OUTPUT) return
  const body = Object.entries(values)
    .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]+/g, " ")}`)
    .join("\n")
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${body}\n`)
}

function pass(name, detail = "") {
  console.log(`[ok]   ${name}${detail ? ` - ${detail}` : ""}`)
}

function fail(name, detail = "") {
  console.error(`[FAIL] ${name}${detail ? ` - ${detail}` : ""}`)
  failures.push(name)
}

function headers() {
  return {
    "user-agent": "playhub4u-smoke/1.0",
    ...(BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {}),
  }
}

async function request(path, options = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { ...headers(), ...(options.headers || {}) },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
}

async function readJson(response) {
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Expected JSON but got: ${text.slice(0, 180)}`)
  }
}

function shaMatches(actual, expected) {
  if (!expected) return true
  if (!actual) return false
  const a = String(actual).toLowerCase()
  const e = String(expected).toLowerCase()
  if (a === e) return true
  return (
    (a.length >= 7 && e.startsWith(a)) ||
    (e.length >= 7 && a.startsWith(e))
  )
}

async function fetchHealth() {
  const response = await request("/api/health", { redirect: "follow" })
  let body = null
  try {
    body = await readJson(response)
  } catch {
    body = null
  }
  return { response, body }
}

async function waitForDeployment() {
  const deadline = Date.now() + WAIT_SECONDS * 1000
  let lastReason = "no response yet"
  let lastSha = ""

  while (true) {
    try {
      const { response, body } = await fetchHealth()
      if (response.status === 200 && body) {
        lastSha = body.commit || ""
        if (shaMatches(lastSha, EXPECTED_SHA)) {
          console.log(
            `[ok]   Deployment detected - commit ${lastSha || "(unknown)"} on ${BASE_URL}`
          )
          writeOutputs({
            result: "deployed",
            deployed_sha: lastSha,
            deployment_id: body.deploymentId || "",
          })
          return true
        }
        lastReason = `live commit ${lastSha || "(unknown)"} does not match ${EXPECTED_SHA}`
      } else {
        lastReason = `health returned HTTP ${response.status}`
      }
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error)
    }

    if (Date.now() >= deadline) {
      console.error(
        `DEPLOYMENT_NOT_DETECTED: ${BASE_URL} did not serve ${EXPECTED_SHA || "the expected commit"} within ${WAIT_SECONDS}s (${lastReason}).`
      )
      writeOutputs({ result: "timeout", deployed_sha: lastSha })
      return false
    }

    console.log(`[wait] ${lastReason}. Retrying in ${Math.round(POLL_MS / 1000)}s...`)
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
}

async function checkHealth({ allowMissing = false } = {}) {
  try {
    const { response, body } = await fetchHealth()
    if (response.status === 404 && allowMissing) {
      console.log("[skip] health (deployment predates /api/health)")
      return
    }
    if (response.status !== 200) {
      fail("health", `HTTP ${response.status}`)
      return
    }
    if (!body) {
      fail("health", "response was not valid JSON")
      return
    }
    if (body.ok !== true || body.app !== "up" || body.db !== "up") {
      fail(
        "health",
        `ok=${body.ok} app=${body.app} db=${body.db} status=${body.status}`
      )
      return
    }
    if (!shaMatches(body.commit, EXPECTED_SHA)) {
      fail(
        "health",
        `live commit ${body.commit || "(unknown)"} does not match ${EXPECTED_SHA}`
      )
      return
    }
    if (!ALLOW_MAINTENANCE && body.maintenance !== false) {
      fail("health", "MAINTENANCE_MODE is on; the public site is locked")
      return
    }
    pass(
      "health",
      `db=up commit=${body.commitShort || body.commit || "unknown"} env=${body.environment}`
    )
  } catch (error) {
    fail("health", error instanceof Error ? error.message : String(error))
  }
}

async function checkPath(name, path, expectedStatus, options = {}) {
  try {
    const response = await request(path, { redirect: "follow", ...options })
    if (response.status !== expectedStatus) {
      fail(name, `expected HTTP ${expectedStatus}, got ${response.status}`)
      return
    }
    if (path === "/" && response.url.includes("/maintenance")) {
      fail(name, "request was redirected to /maintenance")
      return
    }
    pass(name, `HTTP ${response.status}`)
  } catch (error) {
    fail(name, error instanceof Error ? error.message : String(error))
  }
}

async function checkSupportApi() {
  try {
    const response = await request("/api/support/chat", { redirect: "manual" })
    if (response.status !== 401) {
      fail("support api auth", `expected 401, got ${response.status}`)
      return
    }
    pass("support api auth", "HTTP 401 (unauthenticated)")
  } catch (error) {
    fail("support api auth", error instanceof Error ? error.message : String(error))
  }
}

async function checkAdmin() {
  if (!CHECK_ADMIN) {
    console.log("[skip] admin auth (SMOKE_CHECK_ADMIN=0)")
    return
  }
  try {
    const response = await request("/api/admin/auth", { redirect: "manual" })
    if (response.status !== 200) {
      fail("admin auth", `expected 200, got ${response.status}`)
      return
    }
    const body = await readJson(response)
    if (body.configured !== true) {
      fail("admin auth", "ADMIN_SECRET is not configured in this environment")
      return
    }
    pass("admin auth", "configured")
  } catch (error) {
    fail("admin auth", error instanceof Error ? error.message : String(error))
  }
}

function finish() {
  if (failures.length > 0) {
    console.error(`\nSmoke test FAILED (${failures.length} check(s)): ${failures.join(", ")}`)
    process.exit(1)
  }
  console.log("\nSmoke test passed.")
}

async function runSmokeChecks() {
  console.log(`Smoke testing ${BASE_URL}`)
  console.log(
    `Expected commit: ${EXPECTED_SHA || "(not pinned)"} | allow maintenance: ${ALLOW_MAINTENANCE}`
  )

  if (MINIMAL) {
    // Used after a rollback, where the restored deployment may predate the
    // newer routes. Only require that the public site is reachable again.
    console.log("Minimal mode: verifying the site is reachable after recovery...")
    await checkPath("home page", "/", 200)
    await checkHealth({ allowMissing: true })
    finish()
    return
  }

  await checkHealth()
  await checkPath("home page", "/", 200)
  await checkPath("support page", "/support", 200)
  await checkSupportApi()
  await checkAdmin()
  finish()
}

if (WAIT_ONLY || WAIT_SECONDS > 0) {
  const deployed = await waitForDeployment()
  if (!deployed) {
    process.exit(2)
  }
  if (WAIT_ONLY) {
    process.exit(0)
  }
}

await runSmokeChecks()
