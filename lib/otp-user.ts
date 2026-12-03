import crypto from "crypto"
import { NextResponse } from "next/server"
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth"
import { recordSecuritySignal } from "@/lib/db-ops"
import {
  isNewUserBetaBonusEnabled,
  NEW_USER_BETA_BONUS_INR,
} from "@/lib/earn"
import type { DeviceFingerprintInput } from "@/lib/fingerprint"
import {
  getDb,
  type LedgerEntryDoc,
  type UserDoc,
  withMongoTx,
} from "@/lib/mongodb"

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
    ip?: string
    fp?: DeviceFingerprintInput | null
  }
) {
  const email = rawEmail.trim().toLowerCase()

  const db = await getDb()
  const usersCol = db.collection<UserDoc>("users")

  let user: {
    _id: string
    username: string
    email: string
    status: string
  } | null = await usersCol.findOne<{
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
    const username = await generateUniqueUsername(email)
    const bonusAmount = isNewUserBetaBonusEnabled()
      ? NEW_USER_BETA_BONUS_INR
      : 0

    const newUser: UserDoc = {
      _id: crypto.randomUUID(),
      username,
      email,
      status: "active",
      balance: bonusAmount,
      totalEarned: bonusAmount,
      totalWithdrawn: 0,
      riskScore: 0,
      lastLoginAt: now,
      createdAt: now,
    }

    await withMongoTx(async (txDb, session) => {
      await txDb.collection<UserDoc>("users").insertOne(newUser, { session })
      if (bonusAmount > 0) {
        await txDb.collection<LedgerEntryDoc>("ledger_entries").insertOne(
          {
            _id: crypto.randomUUID(),
            userId: newUser._id,
            direction: "CREDIT",
            source: "beta_bonus",
            externalTxId: `beta_welcome:${newUser._id}`,
            description: `Beta Welcome Bonus (₹${bonusAmount.toFixed(2)})`,
            grossUsd: 0,
            grossInr: 0,
            platformProfitInr: 0,
            amountInr: bonusAmount,
            balanceBefore: 0,
            balanceAfter: bonusAmount,
            status: "completed",
            createdAt: now,
          },
          { session }
        )
      }
    })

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
