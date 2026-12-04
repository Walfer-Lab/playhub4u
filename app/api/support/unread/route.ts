import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getUserSupportUnread } from "@/lib/support"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const unread = await getUserSupportUnread(session.userId)
    return NextResponse.json({ unread })
  } catch (err) {
    console.error("Support unread error:", err)
    return NextResponse.json({ unread: 0 }, { status: 500 })
  }
}
