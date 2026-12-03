import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { getInstantGameStateForUser, playCoinFlipRound } from "@/lib/game-instant"
import type { CoinSide } from "@/lib/mongodb"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getInstantGameStateForUser(session.userId, "coinflip")
    return NextResponse.json(state)
  } catch (err) {
    console.error("Coin Flip state error:", err)
    return NextResponse.json(
      { error: "Unable to load Head or Tail." },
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
    const choice = String(body.choice || "heads").toLowerCase() as CoinSide
    const idempotencyKey =
      typeof body.idempotencyKey === "string"
        ? body.idempotencyKey.trim().slice(0, 64)
        : undefined

    const res = await playCoinFlipRound({
      userId: session.userId,
      betAmountInr,
      choice,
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
