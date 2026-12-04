import { NextResponse } from "next/server"
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  getAdminSession,
  isSameOriginRequest,
  timingSafeStringEqual,
} from "@/lib/auth"
import { getClientIp } from "@/lib/crypto-vault"

const failedAttempts = new Map<string, { count: number; resetAt: number }>()

function checkAdminRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = failedAttempts.get(ip)
  if (!entry || now > entry.resetAt) return true
  return entry.count < 5
}

function recordAdminFailure(ip: string) {
  const now = Date.now()
  const entry = failedAttempts.get(ip)
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + 15 * 60_000 })
  } else {
    entry.count += 1
  }
}

export async function GET() {
  const adminSecret = process.env.ADMIN_SECRET?.trim() || ""
  const configured = adminSecret.length >= 16
  const authenticated = configured ? await getAdminSession() : false

  return NextResponse.json({
    configured,
    authenticated,
  })
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const adminSecret = process.env.ADMIN_SECRET?.trim() || ""
  if (adminSecret.length < 16) {
    return NextResponse.json(
      {
        error:
          "ADMIN_SECRET (>= 16 chars) is not configured in environment variables.",
      },
      { status: 503 }
    )
  }

  const ip = getClientIp(req)
  if (!checkAdminRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many failed attempts. Wait 15 minutes." },
      { status: 429 }
    )
  }

  try {
    const body = await req.json()
    const secretInput = String(body.secret || "").trim()

    if (!timingSafeStringEqual(secretInput, adminSecret)) {
      recordAdminFailure(ip)
      return NextResponse.json(
        { error: "Invalid admin secret." },
        { status: 403 }
      )
    }

    failedAttempts.delete(ip)
    const token = createAdminSessionToken()
    const res = NextResponse.json({ ok: true })
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    })
    return res
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(ADMIN_COOKIE_NAME)
  return res
}
