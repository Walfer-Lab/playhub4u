import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import { decryptSecret } from "@/lib/crypto-vault"
import {
  type AviatorBetDoc,
  type DailyClaimDoc,
  type EmailOtpDoc,
  type GameRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type SupportMessageDoc,
  type SupportThreadDoc,
  type UserDoc,
  type UserFairnessSeedDoc,
  type UserGamingControlDoc,
  type UserSecurityDoc,
  type WithdrawalDoc,
  withMongoTx,
} from "@/lib/mongodb"

export async function GET(
  _req: Request,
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

    const db = await getDb()
    const [user, security, ledger, withdrawals, gameRounds, aviatorBets] =
      await Promise.all([
        db.collection<UserDoc>("users").findOne({ _id: cleanId }),
        db
          .collection<UserSecurityDoc>("user_security")
          .findOne({ _id: cleanId }),
        db
          .collection<LedgerEntryDoc>("ledger_entries")
          .find({ userId: cleanId })
          .sort({ createdAt: -1 })
          .limit(120)
          .toArray(),
        db
          .collection<WithdrawalDoc>("withdrawals")
          .find({ userId: cleanId })
          .sort({ createdAt: -1 })
          .limit(50)
          .toArray(),
        db
          .collection<GameRoundDoc>("game_rounds")
          .find({ userId: cleanId })
          .sort({ createdAt: -1 })
          .limit(60)
          .toArray(),
        db
          .collection<AviatorBetDoc>("aviator_bets")
          .find({ userId: cleanId })
          .sort({ createdAt: -1 })
          .limit(40)
          .toArray(),
      ])

    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 })
    }

    let sharedDeviceUsers: string[] = []
    const fpHashes = (security?.deviceFingerprints || [])
      .map((f) => f.fpHash)
      .filter(Boolean)
    if (fpHashes.length > 0) {
      const siblingSec = await db
        .collection<UserSecurityDoc>("user_security")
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
        const siblingUsers = await db
          .collection<UserDoc>("users")
          .find(
            { _id: { $in: siblingSec.map((s) => s._id) } },
            { projection: { username: 1 } }
          )
          .toArray()
        sharedDeviceUsers = siblingUsers.map((su) => su.username)
      }
    }

    const combinedGames = [
      ...gameRounds.map((r) => ({
        id: r._id,
        game: r.game,
        betAmountInr: Number(r.betAmountInr),
        payoutInr: Number(r.payoutInr),
        multiplier: Number(r.multiplier),
        status: r.status,
        nonce: r.nonce,
        createdAt: r.createdAt.toISOString(),
      })),
      ...aviatorBets.map((b) => ({
        id: b._id,
        game: "aviator" as const,
        betAmountInr: Number(b.betAmountInr),
        payoutInr: Number(b.payoutInr),
        multiplier: Number(b.cashoutMultiplier || 0),
        status: b.status,
        nonce: 0,
        createdAt: b.createdAt.toISOString(),
      })),
    ]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 80)

    return NextResponse.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        status: user.status,
        balance: Number(user.balance || 0),
        totalEarned: Number(user.totalEarned || 0),
        totalWithdrawn: Number(user.totalWithdrawn || 0),
        riskScore: Number(user.riskScore || 0),
        lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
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
      ledger: ledger.map((e) => ({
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
      withdrawals: withdrawals.map((w) => {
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
