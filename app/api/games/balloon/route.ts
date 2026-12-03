import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getBalloonStateForUser } from "@/lib/game-balloon"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getBalloonStateForUser(session.userId)
    return NextResponse.json(state)
  } catch (err) {
    console.error("Balloon state error:", err)
    return NextResponse.json(
      { error: "Unable to load Balloon." },
      { status: 500 }
    )
  }
}
