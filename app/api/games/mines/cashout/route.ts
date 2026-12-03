import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { cashoutMinesGame } from "@/lib/game-mines"
import { gameServerErrorResponse, parseJsonBody } from "@/lib/game-route-utils"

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
    const roundId = String(body.roundId || "").trim()
    if (!roundId) {
      return NextResponse.json({ error: "Missing roundId." }, { status: 400 })
    }

    const res = await cashoutMinesGame({
      userId: session.userId,
      roundId,
    })

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status })
    }

    return NextResponse.json(res)
  } catch (err) {
    return gameServerErrorResponse("mines/cashout", err)
  }
}
