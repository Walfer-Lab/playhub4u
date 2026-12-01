import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { getClientIp } from "@/lib/crypto-vault"
import { DAILY_STREAK_REWARDS, maskUsername } from "@/lib/earn"
import {
  type DailyClaimDoc,
  getDb,
  type LedgerEntryDoc,
  type UserDoc,
} from "@/lib/mongodb"
import { buildProviderWalls, fetchNativeSurveys } from "@/lib/providers"

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const ip = getClientIp(req)
  const userAgent = req.headers.get("user-agent") || "Mozilla/5.0"

  const walls = buildProviderWalls(session.userId, session.username)
  const db = await getDb()

  const [nativeResult, historyDocs, feedDocs, claimDocs] = await Promise.all([
    fetchNativeSurveys(session.userId, ip, userAgent),
    db
      .collection<LedgerEntryDoc>("ledger_entries")
      .find({
        userId: session.userId,
        source: {
          $in: ["cpx", "bitlabs", "torox", "ayet", "daily_streak", "referral"],
        },
      })
      .sort({ createdAt: -1 })
      .limit(15)
      .toArray(),
    db
      .collection<LedgerEntryDoc>("ledger_entries")
      .find({
        direction: "CREDIT",
        status: "completed",
        amountInr: { $gt: 0 },
        source: {
          $in: ["cpx", "bitlabs", "torox", "ayet", "daily_streak", "referral"],
        },
      })
      .sort({ createdAt: -1 })
      .limit(12)
      .toArray(),
    db
      .collection<DailyClaimDoc>("daily_claims")
      .find({ userId: session.userId })
      .sort({ claimDate: -1 })
      .limit(2)
      .toArray(),
  ])

  const userIds = Array.from(new Set(feedDocs.map((d) => d.userId)))
  const userDocs =
    userIds.length > 0
      ? await db
          .collection<UserDoc>("users")
          .find({ _id: { $in: userIds } }, { projection: { _id: 1, username: 1 } })
          .toArray()
      : []
  const userMap = new Map(userDocs.map((u) => [u._id, u.username]))

  const todayStr = new Date().toISOString().slice(0, 10)
  const yesterdayDate = new Date()
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1)
  const yesterdayStr = yesterdayDate.toISOString().slice(0, 10)

  const claimedToday = claimDocs.some((c) => c.claimDate === todayStr)
  const latestClaim = claimDocs[0]

  let currentStreak = 0
  if (claimedToday && latestClaim) {
    currentStreak = latestClaim.streakDay
  } else if (latestClaim?.claimDate === yesterdayStr) {
    currentStreak = latestClaim.streakDay
  }

  const nextStreakDay = claimedToday
    ? currentStreak
    : (currentStreak % 7) + 1
  const nextReward =
    DAILY_STREAK_REWARDS[Math.max(0, nextStreakDay - 1)] ?? 0.5

  const liveFeed = feedDocs.map((row) => ({
    id: row._id,
    user: maskUsername(userMap.get(row.userId) || "player"),
    provider: row.source,
    offerName: row.description,
    taskType: String(row.metadata?.taskType || row.source),
    amountInr: Number(row.amountInr),
    createdAt: row.createdAt.toISOString(),
  }))

  return NextResponse.json({
    walls,
    nativeSurveys: nativeResult.surveys,
    liveProviders: nativeResult.liveProviders,
    history: historyDocs.map((item) => ({
      id: item._id,
      provider: item.source,
      offer_name: item.description,
      task_type: String(item.metadata?.taskType || item.source),
      user_reward_inr: Number(item.amountInr),
      status: item.status,
      created_at: item.createdAt.toISOString(),
    })),
    liveFeed,
    streak: {
      claimedToday,
      currentStreak,
      nextStreakDay,
      nextReward,
      rewards: DAILY_STREAK_REWARDS,
    },
  })
}
