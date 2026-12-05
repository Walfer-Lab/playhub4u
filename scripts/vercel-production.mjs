#!/usr/bin/env node
/**
 * Roll back or promote a Vercel production deployment without the CLI.
 *
 * Environment:
 *   VERCEL_TOKEN             Required. Vercel access token.
 *   VERCEL_PROJECT_ID        Required. Project ID (prj_...).
 *   VERCEL_ORG_ID            Team ID (team_...), if the project belongs to a team.
 *   ACTION                   "rollback" (default) or "promote".
 *   EXPECTED_SHA             Commit currently serving production (rollback only).
 *   CURRENT_DEPLOYMENT_ID    Deployment currently serving production (preferred).
 *   ROLLBACK_TO              Explicit deployment ID or URL to roll back to.
 *   DEPLOYMENT               Deployment ID or URL to promote.
 *   ROLLBACK_REASON          Description recorded by Vercel.
 *   DRY_RUN=1                Resolve and print the target without changing traffic.
 */

import fs from "node:fs"
import process from "node:process"

const API = (process.env.VERCEL_API_BASE || "https://api.vercel.com").replace(
  /\/+$/,
  ""
)
const ACTION = (process.env.ACTION || "rollback").trim().toLowerCase()
const TOKEN = requireEnv("VERCEL_TOKEN")
const PROJECT_ID = requireEnv("VERCEL_PROJECT_ID")
const TEAM_ID = process.env.VERCEL_ORG_ID?.trim() || ""
const EXPECTED_SHA = (process.env.EXPECTED_SHA || "").trim().toLowerCase()
const CURRENT_DEPLOYMENT_ID = (process.env.CURRENT_DEPLOYMENT_ID || "").trim()
const ROLLBACK_TO = (process.env.ROLLBACK_TO || "").trim()
const DEPLOYMENT = (process.env.DEPLOYMENT || "").trim()
const REASON =
  (process.env.ROLLBACK_REASON || "").trim() ||
  "Automatic rollback: production smoke test failed"
const DRY_RUN = process.env.DRY_RUN === "1"

function requireEnv(name) {
  const value = process.env[name]?.trim()
  if (!value) {
    console.error(`ERROR: ${name} is not set.`)
    process.exit(1)
  }
  return value
}

function deploymentId(deployment) {
  return deployment.uid || deployment.id
}

function deploymentSha(deployment) {
  return String(
    deployment.meta?.githubCommitSha || deployment.meta?.githubCommitSHA || ""
  ).toLowerCase()
}

function deploymentUrl(deployment) {
  return String(deployment.url || "").replace(/^https?:\/\//, "").replace(/\/+$/, "")
}

function writeOutputs(values) {
  const file = process.env.GITHUB_OUTPUT
  if (!file) return
  const body = Object.entries(values)
    .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]+/g, " ")}`)
    .join("\n")
  fs.appendFileSync(file, `${body}\n`)
}

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(30_000),
  })

  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    throw new Error(
      `Vercel API ${options.method || "GET"} ${path} failed (${response.status}): ${text.slice(0, 500)}`
    )
  }
  return data
}

function teamQuery(params) {
  if (TEAM_ID) params.set("teamId", TEAM_ID)
  return params
}

async function listDeployments() {
  const params = teamQuery(
    new URLSearchParams({
      projectId: PROJECT_ID,
      target: "production",
      state: "READY",
      limit: "100",
    })
  )
  const data = await api(`/v7/deployments?${params}`)
  const deployments = Array.isArray(data?.deployments) ? data.deployments : []
  return deployments
    .filter((deployment) => deployment.readyState === "READY")
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
}

async function resolveInputToDeploymentId(input) {
  if (!input) return null
  if (input.startsWith("dpl_")) return input

  let host = input
  try {
    host = new URL(input.includes("://") ? input : `https://${input}`).hostname
  } catch {
    return input
  }

  const deployments = await listDeployments()
  const match = deployments.find((deployment) => {
    if (deploymentUrl(deployment) === host) return true
    const aliases = Array.isArray(deployment.alias) ? deployment.alias : []
    return aliases.includes(host) || aliases.includes(input)
  })
  return match ? deploymentId(match) : input
}

async function getCurrentDeploymentId(deployments) {
  if (CURRENT_DEPLOYMENT_ID) return CURRENT_DEPLOYMENT_ID

  if (EXPECTED_SHA) {
    const match = deployments.find(
      (deployment) => deploymentSha(deployment) === EXPECTED_SHA
    )
    if (match) return deploymentId(match)
  }

  // Fall back to the last alias request, which points at the deployment that
  // production traffic was last assigned to.
  const project = await api(
    `/v9/projects/${encodeURIComponent(PROJECT_ID)}?rollbackInfo=true${TEAM_ID ? `&teamId=${encodeURIComponent(TEAM_ID)}` : ""}`
  )
  const last = project?.lastAliasRequest
  if (
    last &&
    (last.jobStatus === "succeeded" || last.jobStatus === "skipped") &&
    last.toDeploymentId
  ) {
    return last.toDeploymentId
  }

  return deployments[0] ? deploymentId(deployments[0]) : null
}

async function resolveRollbackTarget() {
  const deployments = await listDeployments()
  const currentId = await getCurrentDeploymentId(deployments)

  // The same commit can be deployed more than once (for example by both the
  // Vercel Git integration and .github/workflows/deploy.yml). Rolling back to
  // another copy of the same commit would restore the same broken code, so the
  // rollback target must always have a different SHA.
  const currentDeployment = deployments.find(
    (deployment) => deploymentId(deployment) === currentId
  )
  const currentSha = EXPECTED_SHA || deploymentSha(currentDeployment || {})

  if (ROLLBACK_TO) {
    const targetId = await resolveInputToDeploymentId(ROLLBACK_TO)
    if (!targetId) throw new Error("Could not resolve ROLLBACK_TO.")
    if (targetId === currentId) {
      throw new Error("ROLLBACK_TO is the deployment currently serving production.")
    }
    const requested = deployments.find(
      (deployment) => deploymentId(deployment) === targetId
    )
    if (currentSha && requested && deploymentSha(requested) === currentSha) {
      throw new Error(
        `ROLLBACK_TO is a deployment of the same commit (${currentSha}). Choose a different commit.`
      )
    }
    return { targetId, currentId, deployments }
  }

  let currentIndex = currentId
    ? deployments.findIndex((deployment) => deploymentId(deployment) === currentId)
    : -1

  if (currentIndex === -1 && EXPECTED_SHA) {
    currentIndex = deployments.findIndex(
      (deployment) => deploymentSha(deployment) === EXPECTED_SHA
    )
  }

  if (currentIndex === -1) {
    if (EXPECTED_SHA) {
      throw new Error(
        `Could not find the production deployment for commit ${EXPECTED_SHA}. Refusing to guess a rollback target.`
      )
    }
    currentIndex = 0
  }

  const resolvedCurrentId =
    currentId || (deployments[currentIndex] ? deploymentId(deployments[currentIndex]) : null)
  const resolvedCurrentSha =
    currentSha ||
    deploymentSha(deployments[currentIndex] || {}) ||
    ""

  const candidates = deployments.filter((deployment) => {
    if (deploymentId(deployment) === resolvedCurrentId) return false
    // Never roll back to another deployment of the same commit.
    if (resolvedCurrentSha && deploymentSha(deployment) === resolvedCurrentSha) {
      console.log(
        `Skipping ${deploymentId(deployment)}: same commit (${resolvedCurrentSha}) as production.`
      )
      return false
    }
    return true
  })

  const target =
    candidates.find((deployment) => deployment.isRollbackCandidate === true) ||
    candidates.find((deployment) => deployment.isRollbackCandidate !== false)

  if (!target) {
    throw new Error(
      "No previous production deployment with a different commit is eligible for rollback. On the Hobby plan, only the immediately previous deployment can be restored."
    )
  }

  return {
    targetId: deploymentId(target),
    currentId: resolvedCurrentId,
    target,
  }
}

async function waitForAliasJob(targetId, startedAt) {
  const deadline = Date.now() + 180_000

  while (Date.now() < deadline) {
    const project = await api(
      `/v9/projects/${encodeURIComponent(PROJECT_ID)}?rollbackInfo=true${TEAM_ID ? `&teamId=${encodeURIComponent(TEAM_ID)}` : ""}`
    )
    const last = project?.lastAliasRequest

    if (
      last &&
      last.toDeploymentId === targetId &&
      Number(last.requestedAt || 0) >= startedAt - 60_000
    ) {
      if (last.jobStatus === "succeeded" || last.jobStatus === "skipped") {
        console.log(`Vercel alias job finished: ${last.jobStatus}.`)
        return
      }
      if (last.jobStatus === "failed") {
        throw new Error("Vercel alias job failed.")
      }
      console.log(`Vercel alias job status: ${last.jobStatus}`)
    } else {
      console.log("Waiting for Vercel to record the alias job...")
    }

    await new Promise((resolve) => setTimeout(resolve, 5_000))
  }

  console.warn(
    "Timed out waiting for the Vercel alias job status. The request was accepted; verify with the smoke test."
  )
}

async function main() {
  const startedAt = Date.now()

  if (ACTION === "rollback") {
    const { targetId, currentId, target } = await resolveRollbackTarget()
    console.log(
      `Rollback target: ${targetId}${target ? ` (commit ${deploymentSha(target) || "unknown"})` : ""}`
    )
    console.log(`Current deployment: ${currentId || "unknown"}`)

    if (DRY_RUN) {
      writeOutputs({ rollback_deployment_id: targetId })
      return
    }

    const params = teamQuery(new URLSearchParams())
    params.set("description", REASON)
    await api(
      `/v1/projects/${encodeURIComponent(PROJECT_ID)}/rollback/${encodeURIComponent(targetId)}?${params}`,
      { method: "POST" }
    )
    await waitForAliasJob(targetId, startedAt)
    writeOutputs({ rollback_deployment_id: targetId })
    return
  }

  if (ACTION === "promote") {
    if (!DEPLOYMENT) throw new Error("DEPLOYMENT is required when ACTION=promote.")
    const targetId = await resolveInputToDeploymentId(DEPLOYMENT)
    if (!targetId) throw new Error("Could not resolve DEPLOYMENT.")
    console.log(`Promote target: ${targetId}`)

    if (DRY_RUN) {
      writeOutputs({ promoted_deployment_id: targetId })
      return
    }

    const params = teamQuery(new URLSearchParams())
    await api(
      `/v10/projects/${encodeURIComponent(PROJECT_ID)}/promote/${encodeURIComponent(targetId)}?${params}`,
      { method: "POST" }
    )
    await waitForAliasJob(targetId, startedAt)
    writeOutputs({ promoted_deployment_id: targetId })
    return
  }

  throw new Error(`Unknown ACTION "${ACTION}". Use "rollback" or "promote".`)
}

main().catch((error) => {
  console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
