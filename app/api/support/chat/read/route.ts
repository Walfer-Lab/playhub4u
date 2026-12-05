import { NextResponse } from "next/server"
import {
  getGuestSupportSession,
  getSession,
  isSameOriginRequest,
} from "@/lib/auth"
import { markUserSupportRead } from "@/lib/support"

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  const guest = session ? null : await getGuestSupportSession()
  const targetUserId = session?.userId || guest?.guestId

  if (!targetUserId) {
    return NextResponse.json({ ok: true })
  }

  try {
    await markUserSupportRead(targetUserId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error("Support chat read error:", err)
    return NextResponse.json(
      { error: "Could not update read state." },
      { status: 500 }
    )
  }
}
