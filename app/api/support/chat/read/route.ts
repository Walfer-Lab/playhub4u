import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { markUserSupportRead } from "@/lib/support"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    await markUserSupportRead(session.userId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error("Support chat read error:", err)
    return NextResponse.json(
      { error: "Could not update read state." },
      { status: 500 }
    )
  }
}
