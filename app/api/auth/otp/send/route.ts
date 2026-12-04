import crypto from "crypto"
import { NextResponse } from "next/server"
import { hashOtpCode, signPayload } from "@/lib/auth"
import { getClientIp, hashIdentifier } from "@/lib/crypto-vault"
import { isEmailConfigured, sendOtpEmail } from "@/lib/mailer"
import { type EmailOtpDoc, getDb } from "@/lib/mongodb"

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
  const ip = getClientIp(req)
  const ipHash = hashIdentifier(`ip:${ip}`)

  if (!checkRateLimit(`ip:${ip}`, 12, 5 * 60_000)) {
    return NextResponse.json(
      { error: "Too many OTP requests. Please wait a few minutes." },
      { status: 429 }
    )
  }

  const emailConfigured = isEmailConfigured()

  if (!emailConfigured && process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      {
        error: "Email sender not configured. Add RESEND_API_KEY to .env.",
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

    const db = await getDb()
    const otpsCol = db.collection<EmailOtpDoc>("email_otps")

    // DB-backed rate check across serverless instances (both per-email and per-IP)
    const fiveMinsAgo = new Date(Date.now() - 5 * 60_000)
    const [recentEmailCount, recentIpCount] = await Promise.all([
      otpsCol.countDocuments({ email, createdAt: { $gte: fiveMinsAgo } }),
      otpsCol.countDocuments({ ipHash, createdAt: { $gte: fiveMinsAgo } }),
    ])
    if (recentEmailCount >= 4 || recentIpCount >= 12) {
      return NextResponse.json(
        {
          error:
            "OTP already sent recently. Check your inbox/spam or wait a few minutes.",
        },
        { status: 429 }
      )
    }

    const now = new Date()
    await otpsCol.updateMany(
      { email, usedAt: null },
      { $set: { usedAt: now } }
    )

    const otpCode = String(crypto.randomInt(100000, 1000000))
    const otpId = crypto.randomUUID()

    await otpsCol.insertOne({
      _id: otpId,
      email,
      ipHash,
      otpHash: hashOtpCode(email, otpCode),
      attempts: 0,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null,
      createdAt: now,
    })

    if (emailConfigured) {
      try {
        await sendOtpEmail(email, otpCode)
      } catch (mailError) {
        console.error("OTP email send error:", mailError)
        await otpsCol.deleteOne({ _id: otpId })
        return NextResponse.json(
          {
            error:
              "Could not send OTP email right now. Please verify SMTP_HOST/SMTP_USER/SMTP_PASS (or RESEND_API_KEY) in .env.",
          },
          { status: 500 }
        )
      }
    } else {
      // Local development only: no email provider configured, so surface the
      // code here instead of sending it. This branch never runs in production.
      console.info(`[dev] OTP for ${email}: ${otpCode}`)
    }

    const challengeToken = signPayload({
      otpId,
      email,
      exp: Date.now() + 10 * 60 * 1000,
    })

    const res = NextResponse.json({
      ok: true,
      message: emailConfigured
        ? "6-digit OTP sent to your email."
        : "Development mode: use the code shown below.",
      ...(emailConfigured ? {} : { devOtp: otpCode }),
    })

    res.cookies.set(OTP_CHALLENGE_COOKIE, challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    })

    return res
  } catch (err) {
    console.error("OTP send error:", err)
    return NextResponse.json(
      { error: "Could not send OTP. Check MONGODB_URI configuration." },
      { status: 500 }
    )
  }
}
