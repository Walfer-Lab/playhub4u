import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { verifyOtpHash, verifySignedPayload } from "@/lib/auth"
import { loginOrCreateUserByEmail } from "@/lib/otp-user"
import { supabase } from "@/lib/supabase"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_REGEX = /^\d{6}$/
const MAX_OTP_ATTEMPTS = 5
const OTP_CHALLENGE_COOKIE = "playhub_otp_challenge"

interface OtpChallengePayload {
  otpId: string
  email: string
  exp: number
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const email = String(body.email || "").trim().toLowerCase()
    const otp = String(body.otp || "").trim()
    const rawRef = String(body.ref || "").trim().toLowerCase()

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

    // Enforce signed browser challenge cookie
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

    const { data: otpRow, error: fetchError } = await supabase
      .from("email_otps")
      .select("id, email, otp_hash, attempts, expires_at, used_at")
      .eq("id", challenge.otpId)
      .eq("email", email)
      .maybeSingle()

    if (fetchError || !otpRow) {
      return NextResponse.json(
        { error: "OTP not found. Please request a new code." },
        { status: 401 }
      )
    }

    if (otpRow.used_at || new Date(otpRow.expires_at).getTime() < Date.now()) {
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

    if (!verifyOtpHash(email, otp, otpRow.otp_hash)) {
      const nextAttempts = otpRow.attempts + 1
      await supabase
        .from("email_otps")
        .update({ attempts: nextAttempts })
        .eq("id", otpRow.id)

      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts)
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`
              : "Too many wrong attempts. Please request a new OTP.",
        },
        { status: 401 }
      )
    }

    // Atomically mark OTP as used (prevents replay/race conditions)
    const { data: consumed } = await supabase
      .from("email_otps")
      .update({ used_at: new Date().toISOString() })
      .eq("id", otpRow.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle()

    if (!consumed) {
      return NextResponse.json(
        { error: "OTP already used. Please request a new code." },
        { status: 401 }
      )
    }

    try {
      const res = await loginOrCreateUserByEmail(email, rawRef)
      res.cookies.delete(OTP_CHALLENGE_COOKIE)
      return res
    } catch (err) {
      console.error("OTP user insertError:", err)
      return NextResponse.json(
        {
          error:
            "Could not create account. Run latest supabase/schema.sql first.",
        },
        { status: 500 }
      )
    }
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
