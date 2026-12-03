import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { gameServerErrorResponse, parseJsonBody } from "@/lib/game-route-utils"
import { startTowerGame } from "@/lib/game-tower"
import type { TowerDifficulty } from "@/lib/mongodb"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const parsed = await parseJsonBody<Record<string, unknown>>(req)
  if (!parsed.ok) return parsed.response
  const body = parsed.body

  try {
    const betAmountInr = Number(body.betAmountInr || 0)
    const difficulty = String(
      body.difficulty || "medium"
    ).toLowerCase() as TowerDifficulty
    const idempotencyKey =
      typeof body.idempotencyKey === "string"
        ? body.idempotencyKey.trim().slice(0, 64)
        : undefined

    const res = await startTowerGame({
      userId: session.userId,
      betAmountInr,
      difficulty,
      idempotencyKey,
    })

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error, code: res.code },
        { status: res.status }
      )
    }

    return NextResponse.json(res)
  } catch (err) {
    return gameServerErrorResponse("tower/bet", err)
  }
}
