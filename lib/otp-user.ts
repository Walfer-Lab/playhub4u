import crypto from "crypto"
import { NextResponse } from "next/server"
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth"
import { supabase } from "@/lib/supabase"

function sanitizeUsernameBase(email: string): string {
  const raw = (email.split("@")[0] || "player")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")

  if (raw.length >= 3) return raw.slice(0, 18)
  return `user_${crypto.randomBytes(2).toString("hex")}`
}

async function generateUniqueUsername(email: string): Promise<string> {
  const base = sanitizeUsernameBase(email)

  const { data: exact } = await supabase
    .from("users")
    .select("id")
    .eq("username", base)
    .maybeSingle()

  if (!exact) return base

  for (let i = 0; i < 6; i++) {
    const suffix = crypto.randomInt(100, 9999)
    const candidate = `${base.slice(0, 18)}_${suffix}`
    const { data: exists } = await supabase
      .from("users")
      .select("id")
      .eq("username", candidate)
      .maybeSingle()
    if (!exists) return candidate
  }

  return `u_${crypto.randomBytes(5).toString("hex")}`
}

export async function loginOrCreateUserByEmail(
  rawEmail: string,
  rawRef?: string
) {
  const email = rawEmail.trim().toLowerCase()
  const ref = (rawRef || "").trim().toLowerCase()

  let { data: user } = await supabase
    .from("users")
    .select("id, username, email")
    .eq("email", email)
    .maybeSingle()

  let isNewUser = false

  if (!user) {
    let referrer: {
      id: string
      referred_by: string | null
      referrals_count: number | null
    } | null = null

    if (ref && /^[a-z0-9_]{3,24}$/.test(ref)) {
      const { data: refUser } = await supabase
        .from("users")
        .select("id, referred_by, referrals_count")
        .eq("username", ref)
        .maybeSingle()

      if (refUser && !refUser.referred_by) {
        referrer = refUser
      }
    }

    const username = await generateUniqueUsername(email)
    const { data: created, error: insertError } = await supabase
      .from("users")
      .insert({
        username,
        email,
        password_hash: null,
        balance: 0,
        videos_watched: 0,
        watch_seconds: 0,
        referred_by: referrer ? referrer.id : null,
        referrals_count: 0,
      })
      .select("id, username, email")
      .single()

    if (insertError || !created) {
      throw new Error(insertError?.message || "Failed to create user")
    }

    if (referrer) {
      await supabase.from("referrals").insert({
        referrer_id: referrer.id,
        referred_id: created.id,
        reward_amount: 0,
        status: "active",
      })
      await supabase
        .from("users")
        .update({
          referrals_count: Number(referrer.referrals_count || 0) + 1,
        })
        .eq("id", referrer.id)
    }

    user = created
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
      email: user.email,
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
}
