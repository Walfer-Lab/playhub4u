import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { cashoutRpsGame } from "@/lib/game-rps"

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
    const roundId = String(body.roundId || "").trim()

    const res = await cashoutRpsGame({
      userId: session.userId,
      roundId,
    })

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status })
    }

    return NextResponse.json(res)
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
