import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { supabase } from "@/lib/supabase"
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth"

const authAttempts = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = authAttempts.get(ip)
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 })
    return true
  }
  if (entry.count >= 15) return false
  entry.count += 1
  return true
}

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a minute." },
      { status: 429 }
    )
  }

  try {
    const body = await req.json()
    const rawUsername = String(body.username || "").trim().toLowerCase()
    const password = String(body.password || "")
    const rawRef = String(body.ref || "").trim().toLowerCase()

    if (!/^[a-z0-9_]{3,24}$/.test(rawUsername)) {
      return NextResponse.json(
        {
          error:
            "Username must be 3-24 characters (letters, numbers, or underscore).",
        },
        { status: 400 }
      )
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      )
    }

    const { data: existingUser, error: fetchError } = await supabase
      .from("users")
      .select("id, username, password_hash, balance, videos_watched, watch_seconds")
      .eq("username", rawUsername)
      .maybeSingle()

    if (fetchError) {
      console.error("Supabase fetchError:", fetchError)
      return NextResponse.json(
        { error: "Something went wrong. Please try again." },
        { status: 500 }
      )
    }

    let user = existingUser
    let isNewUser = false

    if (user) {
      const valid = await bcrypt.compare(password, user.password_hash)
      if (!valid) {
        return NextResponse.json(
          { error: "Incorrect password for this username." },
          { status: 401 }
        )
      }
    } else {
      let referrer: {
        id: string
        referred_by: string | null
      } | null = null

      if (
        rawRef &&
        rawRef !== rawUsername &&
        /^[a-z0-9_]{3,24}$/.test(rawRef)
      ) {
        const { data: refUser } = await supabase
          .from("users")
          .select("id, referred_by")
          .eq("username", rawRef)
          .maybeSingle()

        // Once a user gets referred, they cannot refer others / refer back
        if (refUser && !refUser.referred_by) {
          referrer = refUser
        }
      }

      const passwordHash = await bcrypt.hash(password, 12)
      const { data: created, error: insertError } = await supabase
        .from("users")
        .insert({
          username: rawUsername,
          password_hash: passwordHash,
          balance: 0,
          videos_watched: 0,
          watch_seconds: 0,
          referred_by: referrer ? referrer.id : null,
          referrals_count: 0,
        })
        .select(
          "id, username, balance, videos_watched, watch_seconds, referrals_count"
        )
        .single()

      if (insertError || !created) {
        console.error("Supabase insertError:", insertError)
        return NextResponse.json(
          { error: "Could not create account. Please try again." },
          { status: 500 }
        )
      }

      if (referrer) {
        await supabase.from("referrals").insert({
          referrer_id: referrer.id,
          referred_id: created.id,
          reward_amount: 100,
          status: "pending",
        })
      }

      user = { ...created, password_hash: passwordHash }
      isNewUser = true
    }

    const token = createSessionToken({
      userId: user.id,
      username: user.username,
    })

    const res = NextResponse.json({
      ok: true,
      isNewUser,
      user: {
        id: user.id,
        username: user.username,
        balance: Number(user.balance),
        videos_watched: user.videos_watched,
        watch_seconds: user.watch_seconds,
      },
    })

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    })

    return res
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(SESSION_COOKIE_NAME)
  return res
}
