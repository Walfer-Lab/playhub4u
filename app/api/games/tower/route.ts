import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getTowerStateForUser } from "@/lib/game-tower"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getTowerStateForUser(session.userId)
    return NextResponse.json(state)
  } catch (err) {
    console.error("Tower state error:", err)
    return NextResponse.json(
      { error: "Unable to load Dragon Tower." },
      { status: 500 }
    )
  }
}
