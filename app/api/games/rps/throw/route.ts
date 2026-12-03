import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { gameServerErrorResponse, parseJsonBody } from "@/lib/game-route-utils"
import { playRpsThrow } from "@/lib/game-rps"
import type { RpsMove } from "@/lib/mongodb"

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
    const choice = String(body.choice || "").toLowerCase() as RpsMove

    const res = await playRpsThrow({
      userId: session.userId,
      roundId,
      choice,
    })

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status })
    }

    return NextResponse.json(res)
  } catch (err) {
    return gameServerErrorResponse("rps/throw", err)
  }
}
