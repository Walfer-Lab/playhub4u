import crypto from "crypto"
import { hashIdentifier, maskUpiId, encryptSecret } from "@/lib/crypto-vault"
import { DAILY_STREAK_REWARDS, REFERRAL_COMMISSION_RATE } from "@/lib/earn"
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

  // Multi-account detection on shared device fingerprint
  if (params.fp?.fpHash) {
    const sharedAccounts = await secCol.countDocuments({
      "deviceFingerprints.fpHash": params.fp.fpHash,
      _id: { $ne: params.userId },
    })
    if (sharedAccounts >= 2) {
      await usersCol.updateOne(
        { _id: params.userId },
        {
          $max: { riskScore: 65 },
          $set: { status: "flagged" },
        }
      )
      await secCol.updateOne(
        { _id: params.userId },
        { $set: { lastRiskReason: "shared_device_fingerprint" } }
      )
    }
  }
}

export async function creditOfferPostback(params: {
  provider: string
  externalTxId: string
  userId: string
  offerName: string
  taskType: "survey" | "offer" | "screenout"
  grossUsd: number
  grossInr: number
  userRewardInr: number
  platformProfitInr: number
  isReversal: boolean
  rawPayload: Record<string, string>
}): Promise<
  | {
      ok: true
      action: string
      userRewardInr?: number
      referralCommissionInr?: number
    }
  | { ok: false; error: string }
> {
  return withMongoTx(async (db, session) => {
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")
    const usersCol = db.collection<UserDoc>("users")
    const secCol = db.collection<UserSecurityDoc>("user_security")
    const now = new Date()

    if (params.isReversal) {
      const original = await ledgerCol.findOneAndUpdate(
        {
          source: params.provider,
          externalTxId: params.externalTxId,
          direction: "CREDIT",
          status: "completed",
        },
        { $set: { status: "reversed" } },
        { session, returnDocument: "before" }
      )

      if (!original) {
        return { ok: true, action: "reversal_ignored_or_already_reversed" }
      }

      const user = await usersCol.findOne(
        { _id: original.userId },
        { session, projection: { balance: 1, surveysCompleted: 1 } }
      )
      const before = round2(Number(user?.balance || 0))
      const deducted = Math.min(before, original.amountInr)
      const after = round2(Math.max(0, before - original.amountInr))
      const nextSurveys = Math.max(0, Number(user?.surveysCompleted || 0) - 1)

      await usersCol.updateOne(
        { _id: original.userId },
        {
          $set: { balance: after, surveysCompleted: nextSurveys },
        },
        { session }
      )

      await ledgerCol.insertOne(
        {
          _id: crypto.randomUUID(),
          userId: original.userId,
          direction: "DEBIT",
          source: "reversal",
          externalTxId: `${params.provider}:${params.externalTxId}:rev`,
          description: `Advertiser Reversal: ${original.description}`,
          grossUsd: params.grossUsd,
          grossInr: params.grossInr,
          platformProfitInr: 0,
          amountInr: deducted,
          balanceBefore: before,
          balanceAfter: after,
          status: "completed",
          metadata: { rawPostback: params.rawPayload },
          createdAt: now,
        },
        { session }
      )

      // Also claw back any 10% referral commission paid for this transaction
      const refOriginal = await ledgerCol.findOneAndUpdate(
        {
          source: "referral",
          externalTxId: `${params.provider}:${params.externalTxId}:ref`,
          direction: "CREDIT",
          status: "completed",
        },
        { $set: { status: "reversed" } },
        { session, returnDocument: "before" }
      )

      if (refOriginal) {
        const refUser = await usersCol.findOne(
          { _id: refOriginal.userId },
          { session, projection: { balance: 1, referralEarnings: 1 } }
        )
        if (refUser) {
          const refBefore = round2(Number(refUser.balance || 0))
          const refDeducted = Math.min(refBefore, refOriginal.amountInr)
          const refAfter = round2(Math.max(0, refBefore - refOriginal.amountInr))
          const nextRefEarned = round2(
            Math.max(0, Number(refUser.referralEarnings || 0) - refOriginal.amountInr)
          )

          await usersCol.updateOne(
            { _id: refOriginal.userId },
            { $set: { balance: refAfter, referralEarnings: nextRefEarned } },
            { session }
          )

          await ledgerCol.insertOne(
            {
              _id: crypto.randomUUID(),
              userId: refOriginal.userId,
              direction: "DEBIT",
              source: "reversal",
              externalTxId: `${params.provider}:${params.externalTxId}:ref:rev`,
              description: "Referral Commission Reversed",
              grossUsd: 0,
              grossInr: 0,
              platformProfitInr: 0,
              amountInr: refDeducted,
              balanceBefore: refBefore,
              balanceAfter: refAfter,
              status: "completed",
              createdAt: now,
            },
            { session }
          )
        }
      }

      const secUpdate = await secCol.findOneAndUpdate(
        { _id: original.userId },
        {
          $inc: { reversalCount: 1 },
          $set: { lastRiskReason: "advertiser_reversal", updatedAt: now },
        },
        { session, upsert: true, returnDocument: "after" }
      )

      if ((secUpdate?.reversalCount || 0) >= 2) {
        await usersCol.updateOne(
          { _id: original.userId },
          { $set: { status: "flagged" }, $max: { riskScore: 70 } },
          { session }
        )
      }

      return { ok: true, action: "reversed" }
    }

    const user = await usersCol.findOne(
      { _id: params.userId },
      { session, projection: { _id: 1, balance: 1, referredBy: 1 } }
    )
    if (!user) {
      return { ok: false, error: "user_not_found" }
    }

    const duplicate = await ledgerCol.findOne(
      { source: params.provider, externalTxId: params.externalTxId },
      { session, projection: { _id: 1 } }
    )
    if (duplicate) {
      return { ok: true, action: "duplicate_ignored" }
    }

    let refCommission = 0
    if (
      user.referredBy &&
      (params.taskType === "survey" || params.taskType === "offer") &&
      params.userRewardInr > 0
    ) {
      refCommission = Math.min(
        Math.max(0, params.platformProfitInr),
        round2(params.userRewardInr * REFERRAL_COMMISSION_RATE)
      )
    }

    const netProfit = round2(params.platformProfitInr - refCommission)
    const before = round2(Number(user.balance || 0))
    const after = round2(before + params.userRewardInr)

    try {
      await ledgerCol.insertOne(
        {
          _id: crypto.randomUUID(),
          userId: params.userId,
          direction: "CREDIT",
          source: params.provider,
          externalTxId: params.externalTxId,
          description: params.offerName || "Paid Survey",
          grossUsd: params.grossUsd,
          grossInr: params.grossInr,
          platformProfitInr: netProfit,
          amountInr: params.userRewardInr,
          balanceBefore: before,
          balanceAfter: after,
          status: "completed",
          metadata: {
            taskType: params.taskType,
            rawPostback: params.rawPayload,
          },
          createdAt: now,
        },
        { session }
      )
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return { ok: true, action: "duplicate_ignored" }
      }
      throw err
    }

    await usersCol.updateOne(
      { _id: params.userId },
      {
        $set: { balance: after },
        $inc: {
          totalEarned: params.userRewardInr,
          surveysCompleted: 1,
        },
      },
      { session }
    )

    if (user.referredBy && refCommission > 0) {
      const refUser = await usersCol.findOne(
        { _id: user.referredBy },
        { session, projection: { balance: 1 } }
      )
      if (refUser) {
        const refBefore = round2(Number(refUser.balance || 0))
        const refAfter = round2(refBefore + refCommission)
        try {
          await ledgerCol.insertOne(
            {
              _id: crypto.randomUUID(),
              userId: user.referredBy,
              direction: "CREDIT",
              source: "referral",
              externalTxId: `${params.provider}:${params.externalTxId}:ref`,
              description: "10% Friend Commission",
              grossUsd: 0,
              grossInr: 0,
              platformProfitInr: 0,
              amountInr: refCommission,
              balanceBefore: refBefore,
              balanceAfter: refAfter,
              status: "completed",
              metadata: { fromUserId: params.userId },
              createdAt: now,
            },
            { session }
          )

          await usersCol.updateOne(
            { _id: user.referredBy },
            {
              $set: { balance: refAfter },
              $inc: {
                totalEarned: refCommission,
                referralEarnings: refCommission,
              },
            },
            { session }
          )
        } catch (err) {
          if (!isDuplicateKeyError(err)) throw err
        }
      }
    }

    return {
      ok: true,
      action: "credited",
      userRewardInr: params.userRewardInr,
      referralCommissionInr: refCommission,
    }
  })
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
    const rewardInr = DAILY_STREAK_REWARDS[newStreak - 1] ?? 0.5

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

    const before = round2(Number(user.balance || 0))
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

    await usersCol.updateOne(
      { _id: userId },
      {
        $set: { balance: after },
        $inc: { totalEarned: rewardInr },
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

export async function recordVideoReward(params: {
  userId: string
  videoId: string
  durationSeconds: number
  earned: number
}): Promise<number> {
  return withMongoTx(async (db, session) => {
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const user = await usersCol.findOne(
      { _id: params.userId },
      { session, projection: { balance: 1 } }
    )
    const before = round2(Number(user?.balance || 0))
    const after = round2(before + params.earned)
    const now = new Date()

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "CREDIT",
        source: "video",
        externalTxId: `video:${params.userId}:${params.videoId}`,
        description: "Bonus Video Task Completed",
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: params.earned,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        createdAt: now,
      },
      { session }
    )

    await usersCol.updateOne(
      { _id: params.userId },
      {
        $set: { balance: after },
        $inc: {
          totalEarned: params.earned,
          videosWatched: 1,
          watchSeconds: params.durationSeconds,
        },
      },
      { session }
    )

    return after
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
      { session, projection: { status: 1, balance: 1 } }
    )

    if (!currentUser) {
      return { ok: false, error: "user_not_found" }
    }

    if (currentUser.status === "suspended") {
      return { ok: false, error: "account_suspended" }
    }

    // Enforce 1 UPI ID = 1 Account rule
    const otherUpiOwner = await withdrawalsCol.findOne(
      {
        upiHash,
        userId: { $ne: params.userId },
        status: { $ne: "rejected" },
      },
      { session, projection: { _id: 1 } }
    )

    if (otherUpiOwner) {
      return { ok: false, error: "upi_already_linked" }
    }

    const prevUser = await usersCol.findOneAndUpdate(
      { _id: params.userId, balance: { $gte: params.minAmount } },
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
