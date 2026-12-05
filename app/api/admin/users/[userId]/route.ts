import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import { decryptSecret } from "@/lib/crypto-vault"
import {
  BETTING_LEDGER_SOURCES,
  type AviatorBetDoc,
  type DailyClaimDoc,
  type EmailOtpDoc,
  type GameRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type LedgerSource,
  type SupportMessageDoc,
  type SupportThreadDoc,
  type UserDoc,
  type UserFairnessSeedDoc,
  type UserGamingControlDoc,
  type UserSecurityDoc,
  type WithdrawalDoc,
  withMongoTx,
} from "@/lib/mongodb"

type AdminUserDetailTab = "wallet" | "games" | "withdrawals"

const DEFAULT_PAGE_LIMIT = 12
const MAX_PAGE_LIMIT = 50
const BETTING_SOURCE_LIST: LedgerSource[] = [...BETTING_LEDGER_SOURCES]

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100
}

export async function GET(
  req: Request,
  context: { params: Promise<{ userId: string }> }
) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { userId } = await context.params
    const cleanId = decodeURIComponent(userId || "").trim()
    if (!cleanId) {
      return NextResponse.json({ error: "Missing userId." }, { status: 400 })
    }

    const url = new URL(req.url)
    const rawTab = url.searchParams.get("tab")
    const tab: AdminUserDetailTab =
      rawTab === "games"
        ? "games"
        : rawTab === "withdrawals"
          ? "withdrawals"
          : "wallet"

    const rawPage = Number.parseInt(url.searchParams.get("page") || "1", 10)
    const requestedPage = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1

    const rawLimit = Number.parseInt(
      url.searchParams.get("limit") || String(DEFAULT_PAGE_LIMIT),
      10
    )
    const limit = Number.isFinite(rawLimit)
      ? Math.min(MAX_PAGE_LIMIT, Math.max(1, rawLimit))
      : DEFAULT_PAGE_LIMIT
    const includeProfile = url.searchParams.get("profile") !== "0"

    const db = await getDb()
    const usersCol = db.collection<UserDoc>("users")
    const securityCol = db.collection<UserSecurityDoc>("user_security")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")
    const withdrawalsCol = db.collection<WithdrawalDoc>("withdrawals")
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const aviatorCol = db.collection<AviatorBetDoc>("aviator_bets")

    const walletQuery = {
      userId: cleanId,
      source: { $nin: BETTING_SOURCE_LIST },
    }

    // Fetch user/security + all tab counts only when opening or refreshing profile (`profile !== "0"`).
    const profilePromise = includeProfile
      ? Promise.all([
          usersCol.findOne({ _id: cleanId }),
          securityCol.findOne({ _id: cleanId }),
          ledgerCol.countDocuments(walletQuery),
          roundsCol.countDocuments({ userId: cleanId }),
          aviatorCol.countDocuments({ userId: cleanId }),
          withdrawalsCol.countDocuments({ userId: cleanId }),
        ])
      : Promise.resolve(null)

    let user: UserDoc | null = null
    let security: UserSecurityDoc | null = null
    let walletCount = 0
    let gameRoundsCount = 0
    let aviatorCount = 0
    let withdrawalsCount = 0

    if (includeProfile) {
      const profileRes = await profilePromise
      if (profileRes) {
        ;[
          user,
          security,
          walletCount,
          gameRoundsCount,
          aviatorCount,
          withdrawalsCount,
        ] = profileRes
      }
      if (!user) {
        return NextResponse.json({ error: "User not found." }, { status: 404 })
      }
    } else {
      // On chunk page turns, only count the active tab collections.
      if (tab === "wallet") {
        walletCount = await ledgerCol.countDocuments(walletQuery)
      } else if (tab === "games") {
        ;[gameRoundsCount, aviatorCount] = await Promise.all([
          roundsCol.countDocuments({ userId: cleanId }),
          aviatorCol.countDocuments({ userId: cleanId }),
        ])
      } else {
        withdrawalsCount = await withdrawalsCol.countDocuments({ userId: cleanId })
      }
    }

    const totalGamesCount = gameRoundsCount + aviatorCount
    const totalItems =
      tab === "wallet"
        ? walletCount
        : tab === "games"
          ? totalGamesCount
          : withdrawalsCount

    const totalPages = Math.max(1, Math.ceil(totalItems / limit))
    const effectivePage = Math.min(requestedPage, totalPages)
    const skip = (effectivePage - 1) * limit

    let ledgerEntries: LedgerEntryDoc[] = []
    let withdrawalDocs: WithdrawalDoc[] = []
    let combinedGames: {
      id: string
      game: string
      betAmountInr: number
      payoutInr: number
      multiplier: number
      status: string
      nonce: number
      createdAt: string
    }[] = []
    let sharedDeviceUsers: string[] = []
    let bettingTotals: { totalWagered: number; totalWon: number } | undefined

    const activeFetchPromise = (async () => {
      if (tab === "wallet") {
        ledgerEntries = await ledgerCol
          .find(walletQuery)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .toArray()
        return
      }

      if (tab === "withdrawals") {
        withdrawalDocs = await withdrawalsCol
          .find({ userId: cleanId })
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .toArray()
        return
      }

      // tab === "games": read only as many index-ordered entries as needed for the active page.
      if (aviatorCount === 0) {
        const rows = await roundsCol
          .find({ userId: cleanId })
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .toArray()
        combinedGames = rows.map((r) => ({
          id: r._id,
          game: r.game,
          betAmountInr: Number(r.betAmountInr),
          payoutInr: Number(r.payoutInr),
          multiplier: Number(r.multiplier),
          status: r.status,
          nonce: r.nonce,
          createdAt: r.createdAt.toISOString(),
        }))
        return
      }

      if (gameRoundsCount === 0) {
        const rows = await aviatorCol
          .find({ userId: cleanId })
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .toArray()
        combinedGames = rows.map((b) => ({
          id: b._id,
          game: "aviator",
          betAmountInr: Number(b.betAmountInr),
          payoutInr: Number(b.payoutInr),
          multiplier: Number(b.cashoutMultiplier || 0),
          status: b.status,
          nonce: 0,
          createdAt: b.createdAt.toISOString(),
        }))
        return
      }

      const sliceCap = skip + limit
      const [roundRows, aviatorRows] = await Promise.all([
        roundsCol
          .find({ userId: cleanId })
          .sort({ createdAt: -1, _id: -1 })
          .limit(sliceCap)
          .toArray(),
        aviatorCol
          .find({ userId: cleanId })
          .sort({ createdAt: -1, _id: -1 })
          .limit(sliceCap)
          .toArray(),
      ])

      combinedGames = [
        ...roundRows.map((r) => ({
          id: r._id,
          game: r.game,
          betAmountInr: Number(r.betAmountInr),
          payoutInr: Number(r.payoutInr),
          multiplier: Number(r.multiplier),
          status: r.status,
          nonce: r.nonce,
          createdAt: r.createdAt.toISOString(),
        })),
        ...aviatorRows.map((b) => ({
          id: b._id,
          game: "aviator",
          betAmountInr: Number(b.betAmountInr),
          payoutInr: Number(b.payoutInr),
          multiplier: Number(b.cashoutMultiplier || 0),
          status: b.status,
          nonce: 0,
          createdAt: b.createdAt.toISOString(),
        })),
      ]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(skip, skip + limit)
    })()

    const sharedDevicesPromise = (async () => {
      if (!includeProfile || !security) return
      const fpHashes = (security.deviceFingerprints || [])
        .map((f) => f.fpHash)
        .filter(Boolean)
      if (fpHashes.length === 0) return

      const siblingSec = await securityCol
        .find(
          {
            _id: { $ne: cleanId },
            "deviceFingerprints.fpHash": { $in: fpHashes },
          },
          { projection: { _id: 1 } }
        )
        .limit(12)
        .toArray()
      if (siblingSec.length > 0) {
        const siblingUsers = await usersCol
          .find(
            { _id: { $in: siblingSec.map((s) => s._id) } },
            { projection: { username: 1 } }
          )
          .toArray()
        sharedDeviceUsers = siblingUsers.map((su) => su.username)
      }
    })()

    const bettingSummaryPromise = (async () => {
      if (!includeProfile) return
      const betAgg = await ledgerCol
        .aggregate<{ _id: string; total: number }>([
          {
            $match: {
              userId: cleanId,
              source: { $in: BETTING_SOURCE_LIST },
              status: { $ne: "reversed" },
            },
          },
          { $group: { _id: "$direction", total: { $sum: "$amountInr" } } },
        ])
        .toArray()
      bettingTotals = {
        totalWagered: round2(
          betAgg.find((r) => r._id === "DEBIT")?.total || 0
        ),
        totalWon: round2(betAgg.find((r) => r._id === "CREDIT")?.total || 0),
      }
    })()

    await Promise.all([
      activeFetchPromise,
      sharedDevicesPromise,
      bettingSummaryPromise,
    ])

    return NextResponse.json({
      tab,
      ...(includeProfile && user
        ? {
            user: {
              id: user._id,
              username: user.username,
              email: user.email,
              status: user.status,
              balance: Number(user.balance || 0),
              totalEarned: Number(user.totalEarned || 0),
              totalWithdrawn: Number(user.totalWithdrawn || 0),
              riskScore: Number(user.riskScore || 0),
              lastLoginAt: user.lastLoginAt
                ? user.lastLoginAt.toISOString()
                : null,
              createdAt: user.createdAt ? user.createdAt.toISOString() : null,
            },
            security: security
              ? {
                  deviceCount: security.deviceFingerprints?.length || 0,
                  knownIpCount: security.knownIpHashes?.length || 0,
                  reversalCount: Number(security.reversalCount || 0),
                  lastRiskReason: security.lastRiskReason || null,
                  sharedDeviceUsers,
                }
              : null,
            counts: {
              wallet: walletCount,
              games: totalGamesCount,
              withdrawals: withdrawalsCount,
            },
            bettingTotals,
          }
        : {}),
      pagination: {
        page: effectivePage,
        limit,
        totalItems,
        totalPages,
        hasPrev: effectivePage > 1,
        hasNext: effectivePage < totalPages,
      },
      ledger: ledgerEntries.map((e) => ({
        id: e._id,
        direction: e.direction,
        source: e.source,
        description: e.description,
        amountInr: Number(e.amountInr),
        balanceBefore: Number(e.balanceBefore),
        balanceAfter: Number(e.balanceAfter),
        status: e.status,
        createdAt: e.createdAt.toISOString(),
      })),
      withdrawals: withdrawalDocs.map((w) => {
        let upiId = w.upiIdMasked
        try {
          upiId = decryptSecret(w.upiIdEncrypted)
        } catch {
          // keep masked fallback
        }
        return {
          id: w._id,
          amountInr: Number(w.amountInr),
          upiId,
          status: w.status,
          utrNumber: w.utrNumber,
          createdAt: w.createdAt.toISOString(),
        }
      }),
      games: combinedGames,
    })
  } catch (err) {
    console.error("Admin user detail error:", err)
    return NextResponse.json(
      { error: "Failed to load user profile." },
      { status: 500 }
    )
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ userId: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { userId } = await context.params
    const cleanId = decodeURIComponent(userId || "").trim()
    const body = await req.json()
    const action = String(body.action || "").trim()

    if (
      !cleanId ||
      (action !== "suspend" && action !== "unsuspend" && action !== "clear_flag")
    ) {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 })
    }

    const db = await getDb()
    const nextStatus = action === "suspend" ? "suspended" : "active"
    const updateDoc =
      action === "clear_flag"
        ? { $set: { status: "active" as const, riskScore: 0 } }
        : { $set: { status: nextStatus as "active" | "suspended" } }

    const updated = await db
      .collection<UserDoc>("users")
      .findOneAndUpdate(
        { _id: cleanId },
        updateDoc,
        {
          returnDocument: "after",
          projection: { _id: 1, username: 1, status: 1, riskScore: 1 },
        }
      )

    if (!updated) {
      return NextResponse.json({ error: "User not found." }, { status: 404 })
    }

    if (action === "clear_flag") {
      await db
        .collection<UserSecurityDoc>("user_security")
        .updateOne({ _id: cleanId }, { $set: { lastRiskReason: null } })
    }

    return NextResponse.json({
      ok: true,
      userId: updated._id,
      username: updated.username,
      status: updated.status,
      riskScore: Number(updated.riskScore || 0),
    })
  } catch (err) {
    console.error("Admin user status update error:", err)
    return NextResponse.json(
      { error: "Failed to update user account status." },
      { status: 500 }
    )
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ userId: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { userId } = await context.params
    const cleanId = decodeURIComponent(userId || "").trim()
    if (!cleanId) {
      return NextResponse.json({ error: "Missing userId." }, { status: 400 })
    }

    const result = await withMongoTx(async (db, session) => {
      const usersCol = db.collection<UserDoc>("users")
      const existing = await usersCol.findOne(
        { _id: cleanId },
        { session, projection: { _id: 1, username: 1, email: 1 } }
      )
      if (!existing) {
        return { ok: false as const }
      }

      await usersCol.deleteOne({ _id: cleanId }, { session })
      await db
        .collection<UserSecurityDoc>("user_security")
        .deleteOne({ _id: cleanId }, { session })
      await db
        .collection<UserGamingControlDoc>("user_gaming_controls")
        .deleteOne({ _id: cleanId }, { session })
      await db
        .collection<UserFairnessSeedDoc>("user_fairness_seeds")
        .deleteMany({ userId: cleanId }, { session })
      await db
        .collection<DailyClaimDoc>("daily_claims")
        .deleteMany({ userId: cleanId }, { session })
      await db
        .collection<LedgerEntryDoc>("ledger_entries")
        .deleteMany({ userId: cleanId }, { session })
      await db
        .collection<GameRoundDoc>("game_rounds")
        .deleteMany({ userId: cleanId }, { session })
      await db
        .collection<AviatorBetDoc>("aviator_bets")
        .deleteMany({ userId: cleanId }, { session })
      await db
        .collection<WithdrawalDoc>("withdrawals")
        .deleteMany({ userId: cleanId }, { session })
      const supportThreads = await db
        .collection<SupportThreadDoc>("support_threads")
        .find(
          { userId: cleanId },
          { session, projection: { _id: 1 } }
        )
        .toArray()
      if (supportThreads.length > 0) {
        await db
          .collection<SupportMessageDoc>("support_messages")
          .deleteMany(
            { threadId: { $in: supportThreads.map((thread) => thread._id) } },
            { session }
          )
      }
      await db
        .collection<SupportThreadDoc>("support_threads")
        .deleteMany({ userId: cleanId }, { session })
      if (existing.email) {
        await db
          .collection<EmailOtpDoc>("email_otps")
          .deleteMany({ email: existing.email }, { session })
      }

      return {
        ok: true as const,
        userId: existing._id,
        username: existing.username,
      }
    })

    if (!result.ok) {
      return NextResponse.json({ error: "User not found." }, { status: 404 })
    }

    return NextResponse.json(result)
  } catch (err) {
    console.error("Admin delete user error:", err)
    return NextResponse.json(
      { error: "Failed to delete user account." },
      { status: 500 }
    )
  }
}
