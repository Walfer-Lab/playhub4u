import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { startMinesGame } from "@/lib/game-mines"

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
    const gridSize = Number(body.gridSize || 5)
    const mineCount = Number(body.mineCount || 3)
    const idempotencyKey =
      typeof body.idempotencyKey === "string"
        ? body.idempotencyKey.trim().slice(0, 64)
        : undefined

    const res = await startMinesGame({
      userId: session.userId,
      betAmountInr,
      gridSize,
      mineCount,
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
