import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { getInstantGameStateForUser, playLimboRound } from "@/lib/game-instant"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getInstantGameStateForUser(session.userId, "limbo")
    return NextResponse.json(state)
  } catch (err) {
    console.error("Limbo state error:", err)
    return NextResponse.json(
      { error: "Unable to load Limbo." },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const betAmountInr = Number(body.betAmountInr || 0)
    const targetMultiplier = Number(body.targetMultiplier ?? 2)
    const idempotencyKey =
      typeof body.idempotencyKey === "string"
        ? body.idempotencyKey.trim().slice(0, 64)
        : undefined

    const res = await playLimboRound({
      userId: session.userId,
      betAmountInr,
      targetMultiplier,
      idempotencyKey,
    })

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error, code: res.code },
        { status: res.status }
      )
    }

    return NextResponse.json(res)
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
