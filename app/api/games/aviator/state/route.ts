import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getAviatorStateForUser } from "@/lib/game-aviator"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getAviatorStateForUser(session.userId)
    return NextResponse.json(state)
  } catch (err) {
    console.error("Aviator state error:", err)
    return NextResponse.json(
      { error: "Unable to load Aviator round." },
      { status: 500 }
    )
  }
}
