import { NextResponse } from "next/server"
import { getClientPromise, getDbName } from "@/lib/mongodb"

const DB_TIMEOUT_MS = 5_000
const startedAt = Date.now()

function timeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Health check timed out")), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

async function checkDatabase(): Promise<void> {
  const client = await timeout(getClientPromise(), DB_TIMEOUT_MS)
  const db = client.db(getDbName())
  await timeout(db.command({ ping: 1 }), DB_TIMEOUT_MS)
}

export async function GET() {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.trim() || null
  const deploymentId = process.env.VERCEL_DEPLOYMENT_ID?.trim() || null
  const owner = process.env.VERCEL_GIT_REPO_OWNER?.trim() || null
  const repo = process.env.VERCEL_GIT_REPO_SLUG?.trim() || null

  const payload = {
    ok: false,
    status: "degraded" as "healthy" | "degraded",
    app: "up" as const,
    db: "down" as "up" | "down",
    maintenance: process.env.MAINTENANCE_MODE !== "false",
    environment: process.env.VERCEL_ENV?.trim() || process.env.NODE_ENV || "unknown",
    commit,
    commitShort: commit ? commit.slice(0, 7) : null,
    branch: process.env.VERCEL_GIT_COMMIT_REF?.trim() || null,
    repository: owner && repo ? `${owner}/${repo}` : null,
    deploymentId,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    timestamp: new Date().toISOString(),
  }

  try {
    await checkDatabase()
    payload.ok = true
    payload.status = "healthy"
    payload.db = "up"
  } catch (error) {
    console.error("Health check database ping failed:", error)
  }

  return NextResponse.json(payload, {
    status: payload.ok ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  })
}
