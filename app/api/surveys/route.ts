import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  return NextResponse.json(
    {
      locked: true,
      error: "Surveys & Offers section is currently locked and coming soon.",
      walls: [],
      surveys: [],
      transactions: [],
      liveFeed: [],
    },
    { status: 423 }
  )
}
