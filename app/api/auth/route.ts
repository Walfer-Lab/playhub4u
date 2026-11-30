import { NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth"

export async function POST() {
  return NextResponse.json(
    { error: "Password login is disabled. Please sign in with Email OTP." },
    { status: 410 }
  )
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(SESSION_COOKIE_NAME)
  return res
}
