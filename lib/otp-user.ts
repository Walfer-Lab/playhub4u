import crypto from "crypto"
import { NextResponse } from "next/server"
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth"
import { recordSecuritySignal } from "@/lib/db-ops"
import type { DeviceFingerprintInput } from "@/lib/fingerprint"
import { getDb, type ReferralDoc, type UserDoc, type UserSecurityDoc } from "@/lib/mongodb"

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
  const db = await getDb()
  const usersCol = db.collection<UserDoc>("users")
  const base = sanitizeUsernameBase(email)

  const exact = await usersCol.findOne(
    { username: base },
    { projection: { _id: 1 } }
  )
  if (!exact) return base

  for (let i = 0; i < 6; i++) {
    const suffix = crypto.randomInt(100, 9999)
    const candidate = `${base.slice(0, 18)}_${suffix}`
    const exists = await usersCol.findOne(
      { username: candidate },
      { projection: { _id: 1 } }
    )
    if (!exists) return candidate
  }

  return `u_${crypto.randomBytes(5).toString("hex")}`
}

export async function loginOrCreateUserByEmail(
  rawEmail: string,
  options?: {
    ref?: string
    ip?: string
    fp?: DeviceFingerprintInput | null
  }
) {
  const email = rawEmail.trim().toLowerCase()
  const ref = (options?.ref || "").trim().toLowerCase()

  const db = await getDb()
  const usersCol = db.collection<UserDoc>("users")
  const referralsCol = db.collection<ReferralDoc>("referrals")

  let user: { _id: string; username: string; email: string; status: string } | null =
    await usersCol.findOne<{
      _id: string
      username: string
      email: string
      status: string
    }>(
      { email },
      { projection: { _id: 1, username: 1, email: 1, status: 1 } }
    )

  let isNewUser = false
  const now = new Date()

  if (!user) {
    let referrer: { _id: string; referredBy: string | null } | null = null

    if (ref && /^[a-z0-9_]{3,24}$/.test(ref)) {
      const refUser = await usersCol.findOne(
        { username: ref },
        { projection: { _id: 1, referredBy: 1, status: 1 } }
      )
      if (refUser && !refUser.referredBy && refUser.status !== "suspended") {
        let sameDeviceAsReferrer = false
        if (options?.fp?.fpHash) {
          const refSec = await db
            .collection<UserSecurityDoc>("user_security")
            .findOne(
              {
                _id: refUser._id,
                "deviceFingerprints.fpHash": options.fp.fpHash,
              },
              { projection: { _id: 1 } }
            )
          sameDeviceAsReferrer = Boolean(refSec)
        }
        if (!sameDeviceAsReferrer) {
          referrer = refUser
        }
      }
    }

    const username = await generateUniqueUsername(email)
    const newUser: UserDoc = {
      _id: crypto.randomUUID(),
      username,
      email,
      status: "active",
      balance: 0,
      totalEarned: 0,
      totalWithdrawn: 0,
      videosWatched: 0,
      watchSeconds: 0,
      surveysCompleted: 0,
      referralEarnings: 0,
      referredBy: referrer ? referrer._id : null,
      referralsCount: 0,
      riskScore: 0,
      lastLoginAt: now,
      createdAt: now,
    }

    await usersCol.insertOne(newUser)

    if (referrer) {
      await referralsCol.insertOne({
        _id: crypto.randomUUID(),
        referrerId: referrer._id,
        referredId: newUser._id,
        rewardAmount: 0,
        status: "active",
        createdAt: now,
      })
      await usersCol.updateOne(
        { _id: referrer._id },
        { $inc: { referralsCount: 1 } }
      )
    }

    user = {
      _id: newUser._id,
      username: newUser.username,
      email: newUser.email,
      status: newUser.status,
    }
    isNewUser = true
  } else {
    if (user.status === "suspended") {
      return NextResponse.json(
        { error: "This account has been suspended for policy violations." },
        { status: 403 }
      )
    }
    await usersCol.updateOne({ _id: user._id }, { $set: { lastLoginAt: now } })
  }

  await recordSecuritySignal({
    userId: user._id,
    ip: options?.ip || "unknown",
    fp: options?.fp || null,
    isSignup: isNewUser,
  })

  const token = createSessionToken({
    userId: user._id,
    username: user.username,
  })

  const res = NextResponse.json({
    ok: true,
    isNewUser,
    user: {
      id: user._id,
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
