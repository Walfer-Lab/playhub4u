import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import {
  getUserSupportChat,
  sendUserSupportMessage,
} from "@/lib/support"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const data = await getUserSupportChat(session.userId)
    return NextResponse.json(data)
  } catch (err) {
    console.error("Support chat load error:", err)
    return NextResponse.json(
      { error: "Could not load your support conversation." },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let payload: { body?: unknown; topic?: unknown }
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }

  try {
    const result = await sendUserSupportMessage(
      { userId: session.userId, username: session.username },
      payload?.body,
      payload?.topic
    )
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    return NextResponse.json(result.data)
  } catch (err) {
    console.error("Support chat send error:", err)
    return NextResponse.json(
      { error: "Could not send your message. Please try again." },
      { status: 500 }
    )
  }
}
