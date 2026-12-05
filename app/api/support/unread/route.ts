import { NextResponse } from "next/server"
import { getGuestSupportSession, getSession } from "@/lib/auth"
import { getUserSupportUnread } from "@/lib/support"

export async function GET() {
  const session = await getSession()
  const guest = session ? null : await getGuestSupportSession()
  const targetUserId = session?.userId || guest?.guestId

  if (!targetUserId) {
    return NextResponse.json({ unread: 0, active: false })
  }

  try {
    const unread = await getUserSupportUnread(targetUserId)
    return NextResponse.json({ unread, active: true })
  } catch (err) {
    console.error("Support unread error:", err)
    return NextResponse.json({ unread: 0, active: true }, { status: 500 })
  }
}
