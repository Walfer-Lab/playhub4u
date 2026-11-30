import crypto from "crypto"
import { NextResponse } from "next/server"
import { hashOtpCode, signPayload } from "@/lib/auth"
import { isSmtpConfigured, sendOtpEmail } from "@/lib/mailer"
import { supabase } from "@/lib/supabase"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const otpSendAttempts = new Map<string, { count: number; resetAt: number }>()

const OTP_CHALLENGE_COOKIE = "playhub_otp_challenge"

function checkRateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  const entry = otpSendAttempts.get(key)
  if (!entry || now > entry.resetAt) {
    otpSendAttempts.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (entry.count >= max) return false
  entry.count += 1
  return true
}

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"

  if (!checkRateLimit(`ip:${ip}`, 12, 5 * 60_000)) {
    return NextResponse.json(
      { error: "Too many OTP requests. Please wait a few minutes." },
      { status: 429 }
    )
  }

  if (!isSmtpConfigured()) {
    return NextResponse.json(
      {
        error:
          "Email sender not configured. Add SMTP_USER and SMTP_PASS (e.g. Gmail App Password) to .env.",
      },
      { status: 503 }
    )
  }

  try {
    const body = await req.json()
    const email = String(body.email || "").trim().toLowerCase()

    if (!EMAIL_REGEX.test(email) || email.length > 120) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      )
    }

    if (!checkRateLimit(`email:${email}`, 4, 5 * 60_000)) {
      return NextResponse.json(
        {
          error:
            "OTP already sent recently. Check your inbox/spam or wait a few minutes.",
        },
        { status: 429 }
      )
    }

    // Invalidate previous active OTPs for this email
    await supabase
      .from("email_otps")
      .update({ used_at: new Date().toISOString() })
      .eq("email", email)
      .is("used_at", null)

    const otpCode = String(crypto.randomInt(100000, 1000000))
    const otpHash = hashOtpCode(email, otpCode)
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

    const { data: inserted, error: insertError } = await supabase
      .from("email_otps")
      .insert({
        email,
        otp_hash: otpHash,
        attempts: 0,
        expires_at: expiresAt,
      })
      .select("id")
      .single()

    if (insertError || !inserted) {
      console.error("OTP insert error:", insertError)
      return NextResponse.json(
        {
          error:
            "Could not create OTP record. Make sure you ran the latest supabase/schema.sql.",
        },
        { status: 500 }
      )
    }

    try {
      await sendOtpEmail(email, otpCode)
    } catch (mailError) {
      console.error("SMTP send error:", mailError)
      await supabase.from("email_otps").delete().eq("id", inserted.id)
      return NextResponse.json(
        {
          error:
            "Could not send email. Check SMTP_USER / SMTP_PASS in .env (Gmail requires a 16-char App Password).",
        },
        { status: 500 }
      )
    }

    // Bind OTP verification to the requesting browser via HMAC-signed challenge cookie
    const challengeToken = signPayload({
      otpId: inserted.id,
      email,
      exp: Date.now() + 10 * 60 * 1000,
    })

    const res = NextResponse.json({
      ok: true,
      message: "6-digit OTP sent to your email.",
    })

    res.cookies.set(OTP_CHALLENGE_COOKIE, challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    })

    return res
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
