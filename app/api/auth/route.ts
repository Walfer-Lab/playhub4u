import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { supabase } from "@/lib/supabase"
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth"

export async function POST(req: Request) {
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
        balance: number
        referrals_count: number
      } | null = null

      if (
        rawRef &&
        rawRef !== rawUsername &&
        /^[a-z0-9_]{3,24}$/.test(rawRef)
      ) {
        const { data: refUser } = await supabase
          .from("users")
          .select("id, balance, referrals_count")
          .eq("username", rawRef)
          .maybeSingle()

        if (refUser) {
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
        const REFERRAL_REWARD = 200
        const { error: refLogError } = await supabase.from("referrals").insert({
          referrer_id: referrer.id,
          referred_id: created.id,
          reward_amount: REFERRAL_REWARD,
        })

        if (!refLogError) {
          const updatedBalance =
            Math.round((Number(referrer.balance || 0) + REFERRAL_REWARD) * 100) /
            100
          await supabase
            .from("users")
            .update({
              balance: updatedBalance,
              referrals_count: (referrer.referrals_count || 0) + 1,
            })
            .eq("id", referrer.id)
        }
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
