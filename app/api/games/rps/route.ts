import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getRpsStateForUser } from "@/lib/game-rps"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getRpsStateForUser(session.userId)
    return NextResponse.json(state)
  } catch (err) {
    console.error("RPS state error:", err)
    return NextResponse.json(
      { error: "Unable to load Stone Paper Scissors." },
      { status: 500 }
    )
  }
}
