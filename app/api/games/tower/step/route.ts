import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { gameServerErrorResponse, parseJsonBody } from "@/lib/game-route-utils"
import { pickTowerTile } from "@/lib/game-tower"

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
    const colIndex = Number(body.colIndex)

    if (!roundId || !Number.isInteger(colIndex)) {
      return NextResponse.json({ error: "Invalid tile payload." }, { status: 400 })
    }

    const res = await pickTowerTile({
      userId: session.userId,
      roundId,
      colIndex,
    })

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status })
    }

    return NextResponse.json(res)
  } catch (err) {
    return gameServerErrorResponse("tower/step", err)
  }
}
