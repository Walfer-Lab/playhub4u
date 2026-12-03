import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getMinesStateForUser } from "@/lib/game-mines"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const state = await getMinesStateForUser(session.userId)
    return NextResponse.json(state)
  } catch (err) {
    console.error("Mines state error:", err)
    return NextResponse.json(
      { error: "Unable to load Mines." },
      { status: 500 }
    )
  }
}
