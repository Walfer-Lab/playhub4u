import { NextResponse } from "next/server"
import {
  createGuestSupportToken,
  getGuestSupportSession,
  getSession,
  GUEST_SUPPORT_COOKIE_NAME,
  isSameOriginRequest,
} from "@/lib/auth"
import { getClientIp } from "@/lib/crypto-vault"
import {
  deleteUserSupportThread,
  getUserSupportChat,
  sendUserSupportMessage,
  startGuestSupportTicket,
} from "@/lib/support"

export async function GET() {
  const session = await getSession()
  if (session) {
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

  const guest = await getGuestSupportSession()
  if (!guest) {
    return NextResponse.json({
      thread: null,
      messages: [],
      unreadForUser: 0,
      guestEmail: null,
    })
  }

  try {
    const data = await getUserSupportChat(guest.guestId)
    return NextResponse.json({
      ...data,
      guestEmail: guest.email,
    })
  } catch (err) {
    console.error("Guest support chat load error:", err)
    return NextResponse.json(
      { error: "Could not load your support conversation." },
      { status: 500 }
    )
  }
}

export async function DELETE(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let threadId: string | undefined
  try {
    const payload = await req.json()
    if (typeof payload?.threadId === "string") {
      threadId = payload.threadId.trim() || undefined
    }
  } catch {
    // No body is fine; fall back to the user's latest conversation.
  }

  try {
    const result = await deleteUserSupportThread(session.userId, threadId)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    return NextResponse.json(result.data)
  } catch (err) {
    console.error("Support chat delete error:", err)
    return NextResponse.json(
      { error: "Could not delete your conversation. Please try again." },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  let payload: {
    action?: unknown
    email?: unknown
    body?: unknown
    topic?: unknown
    reset?: unknown
  }
  try {
    payload = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }

  const session = await getSession()
  if (session) {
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

  const guest = await getGuestSupportSession()

  if (payload?.action === "start") {
    try {
      const result = await startGuestSupportTicket({
        existingGuestId: guest?.guestId || null,
        email: payload?.email,
        topic: payload?.topic,
        ip: getClientIp(req),
        reset: payload?.reset === true,
      })
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error },
          { status: result.status }
        )
      }

      const token = createGuestSupportToken({
        guestId: result.data.guestId,
        email: result.data.email,
      })
      const response = NextResponse.json({
        ...result.data.chat,
        guestEmail: result.data.email,
      })
      response.cookies.set(GUEST_SUPPORT_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      })
      return response
    } catch (err) {
      console.error("Guest support start error:", err)
      return NextResponse.json(
        { error: "Could not create your support ticket. Please try again." },
        { status: 500 }
      )
    }
  }

  if (!guest) {
    return NextResponse.json(
      { error: "Please choose your issue and enter your email first." },
      { status: 401 }
    )
  }

  try {
    const result = await sendUserSupportMessage(
      {
        userId: guest.guestId,
        username: "guest",
        email: guest.email,
        isGuest: true,
      },
      payload?.body,
      payload?.topic
    )
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    return NextResponse.json({
      ...result.data,
      guestEmail: guest.email,
    })
  } catch (err) {
    console.error("Guest support send error:", err)
    return NextResponse.json(
      { error: "Could not send your message. Please try again." },
      { status: 500 }
    )
  }
}
