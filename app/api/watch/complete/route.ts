import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"

export async function POST() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  return NextResponse.json(
    {
      locked: true,
      error: "Video section is currently locked and coming soon.",
    },
    { status: 423 }
  )
}
