import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import {
  deleteSupportThreadAsAdmin,
  getAdminSupportThread,
  sendAdminSupportMessage,
  setSupportThreadStatus,
} from "@/lib/support"
import type { SupportThreadStatus } from "@/lib/mongodb"

export async function GET(
  _req: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { threadId } = await context.params
    const cleanId = decodeURIComponent(threadId || "").trim()
    if (!cleanId) {
      return NextResponse.json({ error: "Missing threadId." }, { status: 400 })
    }

    const data = await getAdminSupportThread(cleanId, { markRead: true })
    if (!data) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 }
      )
    }
    return NextResponse.json(data)
  } catch (err) {
    console.error("Admin support detail error:", err)
    return NextResponse.json(
      { error: "Could not load this conversation." },
      { status: 500 }
    )
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { threadId } = await context.params
    const cleanId = decodeURIComponent(threadId || "").trim()
    if (!cleanId) {
      return NextResponse.json({ error: "Missing threadId." }, { status: 400 })
    }

    let payload: { body?: unknown }
    try {
      payload = await req.json()
    } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    }

    const result = await sendAdminSupportMessage(cleanId, payload?.body)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    return NextResponse.json(result.data)
  } catch (err) {
    console.error("Admin support reply error:", err)
    return NextResponse.json(
      { error: "Could not send the reply." },
      { status: 500 }
    )
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { threadId } = await context.params
    const cleanId = decodeURIComponent(threadId || "").trim()
    if (!cleanId) {
      return NextResponse.json({ error: "Missing threadId." }, { status: 400 })
    }

    const result = await deleteSupportThreadAsAdmin(cleanId)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    return NextResponse.json(result.data)
  } catch (err) {
    console.error("Admin support delete error:", err)
    return NextResponse.json(
      { error: "Could not delete this conversation." },
      { status: 500 }
    )
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { threadId } = await context.params
    const cleanId = decodeURIComponent(threadId || "").trim()
    if (!cleanId) {
      return NextResponse.json({ error: "Missing threadId." }, { status: 400 })
    }

    let payload: { status?: unknown }
    try {
      payload = await req.json()
    } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    }

    const nextStatus = String(payload?.status || "").trim()
    if (nextStatus !== "open" && nextStatus !== "resolved") {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 })
    }

    const result = await setSupportThreadStatus(
      cleanId,
      nextStatus as SupportThreadStatus
    )
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      )
    }
    return NextResponse.json(result.data)
  } catch (err) {
    console.error("Admin support status error:", err)
    return NextResponse.json(
      { error: "Could not update conversation status." },
      { status: 500 }
    )
  }
}
