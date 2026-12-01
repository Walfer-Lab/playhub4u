import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { verifyOtpHash, verifySignedPayload } from "@/lib/auth"
import { getClientIp } from "@/lib/crypto-vault"
import type { DeviceFingerprintInput } from "@/lib/fingerprint"
import { type EmailOtpDoc, getDb } from "@/lib/mongodb"
import { loginOrCreateUserByEmail } from "@/lib/otp-user"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_REGEX = /^\d{6}$/
const MAX_OTP_ATTEMPTS = 5
const OTP_CHALLENGE_COOKIE = "playhub_otp_challenge"

interface OtpChallengePayload {
  otpId: string
  email: string
  exp: number
}

function parseFingerprint(raw: unknown): DeviceFingerprintInput | null {
  if (!raw || typeof raw !== "object") return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.fpHash !== "string" || !/^[a-f0-9]{64}$/i.test(obj.fpHash)) {
    return null
  }
  return {
    fpHash: obj.fpHash.toLowerCase(),
    platform: String(obj.platform || "unknown"),
    timezone: String(obj.timezone || "unknown"),
    screenRes: String(obj.screenRes || "unknown"),
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const email = String(body.email || "").trim().toLowerCase()
    const otp = String(body.otp || "").trim()
    const rawRef = String(body.ref || "").trim().toLowerCase()
    const fp = parseFingerprint(body.fp)

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Invalid email address." },
        { status: 400 }
      )
    }

    if (!OTP_REGEX.test(otp)) {
      return NextResponse.json(
        { error: "Enter the 6-digit OTP code from your email." },
        { status: 400 }
      )
    }

    const cookieStore = await cookies()
    const challengeRaw = cookieStore.get(OTP_CHALLENGE_COOKIE)?.value
    const challenge = challengeRaw
      ? verifySignedPayload<OtpChallengePayload>(challengeRaw)
      : null

    if (
      !challenge ||
      challenge.exp < Date.now() ||
      challenge.email !== email
    ) {
      return NextResponse.json(
        { error: "OTP session expired. Please request a new code." },
        { status: 401 }
      )
    }

    const db = await getDb()
    const otpsCol = db.collection<EmailOtpDoc>("email_otps")
    const otpRow = await otpsCol.findOne({ _id: challenge.otpId, email })

    if (!otpRow) {
      return NextResponse.json(
        { error: "OTP not found. Please request a new code." },
        { status: 401 }
      )
    }

    if (otpRow.usedAt || otpRow.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "OTP expired or already used. Please request a new code." },
        { status: 401 }
      )
    }

    if (otpRow.attempts >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many wrong attempts. Please request a new OTP." },
        { status: 429 }
      )
    }

    if (!verifyOtpHash(email, otp, otpRow.otpHash)) {
      const updated = await otpsCol.findOneAndUpdate(
        { _id: otpRow._id },
        { $inc: { attempts: 1 } },
        { returnDocument: "after" }
      )
      const remaining = Math.max(
        0,
        MAX_OTP_ATTEMPTS - Number(updated?.attempts || otpRow.attempts + 1)
      )
      const failRes = NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`
              : "Too many wrong attempts. Please request a new OTP.",
        },
        { status: remaining > 0 ? 401 : 429 }
      )
      if (remaining === 0) {
        failRes.cookies.delete(OTP_CHALLENGE_COOKIE)
      }
      return failRes
    }

    const consumed = await otpsCol.findOneAndUpdate(
      { _id: otpRow._id, usedAt: null },
      { $set: { usedAt: new Date() } },
      { returnDocument: "after" }
    )

    if (!consumed) {
      return NextResponse.json(
        { error: "OTP already used. Please request a new code." },
        { status: 401 }
      )
    }

    const ip = getClientIp(req)
    const res = await loginOrCreateUserByEmail(email, {
      ref: rawRef,
      ip,
      fp,
    })
    await otpsCol.deleteOne({ _id: otpRow._id })
    res.cookies.delete(OTP_CHALLENGE_COOKIE)
    return res
  } catch (err) {
    console.error("OTP verify error:", err)
    return NextResponse.json({ error: "Verification error." }, { status: 500 })
  }
}
