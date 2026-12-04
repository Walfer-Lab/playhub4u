import crypto from "crypto"
import { encryptSecret, hashIdentifier, maskUpiId } from "@/lib/crypto-vault"
import { DAILY_STREAK_REWARDS } from "@/lib/earn"
import type { DeviceFingerprintInput } from "@/lib/fingerprint"
import {
  type DailyClaimDoc,
  getDb,
  type LedgerEntryDoc,
  type UserDoc,
  type UserSecurityDoc,
  type WithdrawalDoc,
  withMongoTx,
} from "@/lib/mongodb"

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  )
}

export async function recordSecuritySignal(params: {
  userId: string
  ip: string
  fp?: DeviceFingerprintInput | null
  isSignup?: boolean
}): Promise<void> {
  const db = await getDb()
  const secCol = db.collection<UserSecurityDoc>("user_security")
  const usersCol = db.collection<UserDoc>("users")

  const ipHash = hashIdentifier(`ip:${params.ip}`)
  const now = new Date()

  const existing = await secCol.findOne({ _id: params.userId })

  if (!existing) {
    const fps = params.fp?.fpHash
      ? [
          {
            fpHash: params.fp.fpHash,
            platform: params.fp.platform.slice(0, 64),
            timezone: params.fp.timezone.slice(0, 64),
            screenRes: params.fp.screenRes.slice(0, 32),
            firstSeenAt: now,
            lastSeenAt: now,
          },
        ]
      : []

    await secCol.insertOne({
      _id: params.userId,
      signupIpHash: ipHash,
      lastIpHash: ipHash,
      knownIpHashes: [ipHash],
      deviceFingerprints: fps,
      reversalCount: 0,
      lastRiskReason: null,
      updatedAt: now,
    })
  } else {
    const knownIps = existing.knownIpHashes.includes(ipHash)
      ? existing.knownIpHashes
      : [...existing.knownIpHashes.slice(-19), ipHash]

    const fps = [...existing.deviceFingerprints]
    if (params.fp?.fpHash) {
      const idx = fps.findIndex((f) => f.fpHash === params.fp?.fpHash)
      if (idx >= 0) {
        fps[idx] = { ...fps[idx], lastSeenAt: now }
      } else {
        fps.push({
          fpHash: params.fp.fpHash,
          platform: params.fp.platform.slice(0, 64),
          timezone: params.fp.timezone.slice(0, 64),
          screenRes: params.fp.screenRes.slice(0, 32),
          firstSeenAt: now,
          lastSeenAt: now,
        })
      }
    }

    await secCol.updateOne(
      { _id: params.userId },
      {
        $set: {
          lastIpHash: ipHash,
          knownIpHashes: knownIps,
          deviceFingerprints: fps.slice(-10),
          updatedAt: now,
        },
      }
    )
  }

  // Multi-account detection on shared device fingerprint (flag entire cluster when 3+ accounts share a device)
  if (params.fp?.fpHash) {
    const matchingDocs = await secCol
      .find(
        { "deviceFingerprints.fpHash": params.fp.fpHash },
        { projection: { _id: 1 } }
      )
      .toArray()

    if (matchingDocs.length >= 3) {
      const clusterIds = matchingDocs.map((d) => d._id)
      await Promise.all([
        usersCol.updateMany(
          { _id: { $in: clusterIds }, status: { $ne: "suspended" } },
          {
            $max: { riskScore: 65 },
            $set: { status: "flagged" },
          }
        ),
        secCol.updateMany(
          { _id: { $in: clusterIds } },
          { $set: { lastRiskReason: "shared_device_fingerprint" } }
        ),
      ])
    }
  }
}

export async function claimDailyStreak(userId: string): Promise<
  | { ok: true; streakDay: number; rewardInr: number; newBalance: number }
  | { ok: false; error: string }
> {
  return withMongoTx(async (db, session) => {
    const claimsCol = db.collection<DailyClaimDoc>("daily_claims")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const user = await usersCol.findOne(
      { _id: userId },
      { session, projection: { balance: 1, status: 1 } }
    )
    if (!user || user.status === "suspended") {
      return { ok: false, error: "user_not_found" }
    }

    const now = new Date()
    const todayStr = now.toISOString().slice(0, 10)
    const yesterday = new Date(now)
    yesterday.setUTCDate(yesterday.getUTCDate() - 1)
    const yesterdayStr = yesterday.toISOString().slice(0, 10)

    const yesterdayClaim = await claimsCol.findOne(
      { userId, claimDate: yesterdayStr },
      { session }
    )
    const newStreak = yesterdayClaim ? (yesterdayClaim.streakDay % 7) + 1 : 1
    const rewardInr = DAILY_STREAK_REWARDS[newStreak - 1] ?? 2

    try {
      await claimsCol.insertOne(
        {
          _id: crypto.randomUUID(),
          userId,
          claimDate: todayStr,
          streakDay: newStreak,
          rewardInr,
          createdAt: now,
        },
        { session }
      )
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return { ok: false, error: "already_claimed" }
      }
      throw err
    }

    const prevUser = await usersCol.findOneAndUpdate(
      { _id: userId, status: { $ne: "suspended" } },
      {
        $inc: {
          balance: rewardInr,
          totalEarned: rewardInr,
        },
      },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )

    const before = round2(Number(prevUser?.balance || 0))
    const after = round2(before + rewardInr)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId,
        direction: "CREDIT",
        source: "daily_streak",
        externalTxId: `streak:${userId}:${todayStr}`,
        description: `Day ${newStreak} Check-in Bonus`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: rewardInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true,
      streakDay: newStreak,
      rewardInr,
      newBalance: after,
    }
  })
}

export async function requestUpiWithdrawal(params: {
  userId: string
  upiId: string
  minAmount: number
  ip: string
  fpHash?: string | null
}): Promise<
  | {
      ok: true
      withdrawal: {
        id: string
        amount: number
        upi_id: string
        status: string
        created_at: string
      }
      newBalance: number
    }
  | { ok: false; error: string }
> {
  const upiHash = hashIdentifier(`upi:${params.upiId}`)
  const ipHash = hashIdentifier(`ip:${params.ip}`)
  const upiIdMasked = maskUpiId(params.upiId)
  const upiIdEncrypted = encryptSecret(params.upiId)

  return withMongoTx(async (db, session) => {
    const usersCol = db.collection<UserDoc>("users")
    const withdrawalsCol = db.collection<WithdrawalDoc>("withdrawals")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const currentUser = await usersCol.findOne(
      { _id: params.userId },
      { session, projection: { status: 1, balance: 1, riskScore: 1 } }
    )

    if (!currentUser) {
      return { ok: false, error: "user_not_found" }
    }
    if (currentUser.status === "suspended") {
      return { ok: false, error: "account_suspended" }
    }
    if (currentUser.status === "flagged" || (currentUser.riskScore || 0) >= 65) {
      return { ok: false, error: "account_flagged_review" }
    }

    const existingPending = await withdrawalsCol.findOne(
      { userId: params.userId, status: "pending_review" },
      { session, projection: { _id: 1 } }
    )
    if (existingPending) {
      return { ok: false, error: "pending_exists" }
    }

    // Enforce 1 UPI ID = 1 Account rule (neither shared across users nor swapped per user)
    const [otherUpiOwner, priorOwnWithdrawal] = await Promise.all([
      withdrawalsCol.findOne(
        {
          upiHash,
          userId: { $ne: params.userId },
          status: { $ne: "rejected" },
        },
        { session, projection: { _id: 1 } }
      ),
      withdrawalsCol.findOne(
        {
          userId: params.userId,
          status: { $in: ["pending_review", "approved", "paid"] },
          upiHash: { $ne: upiHash },
        },
        { session, projection: { _id: 1 } }
      ),
    ])

    if (otherUpiOwner) {
      return { ok: false, error: "upi_already_linked" }
    }
    if (priorOwnWithdrawal) {
      return { ok: false, error: "different_upi_bound" }
    }

    const prevUser = await usersCol.findOneAndUpdate(
      {
        _id: params.userId,
        status: "active",
        balance: { $gte: params.minAmount },
      },
      { $set: { balance: 0 } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )

    if (!prevUser) {
      return { ok: false, error: "below_minimum" }
    }

    const amount = round2(Number(prevUser.balance))
    const now = new Date()
    const withdrawalId = crypto.randomUUID()

    await usersCol.updateOne(
      { _id: params.userId },
      { $inc: { totalWithdrawn: amount } },
      { session }
    )

    const doc: WithdrawalDoc = {
      _id: withdrawalId,
      userId: params.userId,
      amountInr: amount,
      upiIdEncrypted,
      upiIdMasked,
      upiHash,
      deviceHash: params.fpHash || null,
      ipHash,
      status: "pending_review",
      riskFlagged: false,
      utrNumber: null,
      reviewedAt: null,
      createdAt: now,
    }

    await withdrawalsCol.insertOne(doc, { session })

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "DEBIT",
        source: "withdrawal",
        externalTxId: `withdraw:${withdrawalId}`,
        description: `UPI Withdrawal to ${upiIdMasked}`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: amount,
        balanceBefore: amount,
        balanceAfter: 0,
        status: "pending",
        metadata: { withdrawalId, upiIdMasked },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true,
      withdrawal: {
        id: doc._id,
        amount: doc.amountInr,
        upi_id: doc.upiIdMasked,
        status: doc.status,
        created_at: doc.createdAt.toISOString(),
      },
      newBalance: 0,
    }
  })
}

export async function settleWithdrawal(params: {
  withdrawalId: string
  action: "paid" | "rejected"
  utrNumber?: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return withMongoTx(async (db, session) => {
    const withdrawalsCol = db.collection<WithdrawalDoc>("withdrawals")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")
    const now = new Date()

    const existing = await withdrawalsCol.findOneAndUpdate(
      { _id: params.withdrawalId, status: "pending_review" },
      {
        $set: {
          status: params.action,
          utrNumber: params.action === "paid" ? params.utrNumber || null : null,
          reviewedAt: now,
        },
      },
      { session, returnDocument: "before" }
    )

    if (!existing) {
      return { ok: false, error: "withdrawal_not_pending" }
    }

    if (params.action === "paid") {
      await ledgerCol.updateOne(
        { source: "withdrawal", externalTxId: `withdraw:${existing._id}` },
        {
          $set: {
            status: "completed",
            "metadata.utrNumber": params.utrNumber || null,
          },
        },
        { session }
      )
      return { ok: true }
    }

    // Rejected -> mark debit reversed and atomically refund wallet balance
    await ledgerCol.updateOne(
      { source: "withdrawal", externalTxId: `withdraw:${existing._id}` },
      { $set: { status: "reversed" } },
      { session }
    )

    const prevUser = await usersCol.findOneAndUpdate(
      { _id: existing.userId },
      {
        $inc: {
          balance: existing.amountInr,
          totalWithdrawn: -existing.amountInr,
        },
      },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )

    const before = round2(Number(prevUser?.balance || 0))
    const after = round2(before + existing.amountInr)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: existing.userId,
        direction: "CREDIT",
        source: "withdrawal_refund",
        externalTxId: `withdraw:${existing._id}:refund`,
        description: `UPI Withdrawal Refunded (${existing.upiIdMasked})`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: existing.amountInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { withdrawalId: existing._id },
        createdAt: now,
      },
      { session }
    )

    return { ok: true }
  })
}
