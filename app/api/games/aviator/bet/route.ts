import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { placeAviatorBet } from "@/lib/game-aviator"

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
    const autoCashout =
      body.autoCashout !== undefined && body.autoCashout !== null && body.autoCashout !== ""
        ? Number(body.autoCashout)
        : null
    const idempotencyKey =
      typeof body.idempotencyKey === "string"
        ? body.idempotencyKey.trim().slice(0, 64)
        : undefined

    const res = await placeAviatorBet({
      userId: session.userId,
      betAmountInr,
      autoCashout,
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
    return NextResponse.json({ error: "Invalid bet payload." }, { status: 400 })
  }
}
