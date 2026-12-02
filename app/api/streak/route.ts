import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { claimDailyStreak } from "@/lib/db-ops"
import { DAILY_STREAK_REWARDS } from "@/lib/earn"
import { type DailyClaimDoc, getDb } from "@/lib/mongodb"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = await getDb()
    const claimDocs = await db
      .collection<DailyClaimDoc>("daily_claims")
      .find({ userId: session.userId })
      .sort({ claimDate: -1 })
      .limit(2)
      .toArray()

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

    return NextResponse.json({
      claimedToday,
      currentStreak,
      nextStreakDay,
      nextReward,
      rewards: DAILY_STREAK_REWARDS,
    })
  } catch (err) {
    console.error("Daily streak fetch error:", err)
    return NextResponse.json(
      { error: "Daily streak service unavailable." },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const data = await claimDailyStreak(session.userId)
    if (!data.ok) {
      if (data.error === "already_claimed") {
        return NextResponse.json(
          { error: "You already claimed today's check-in bonus." },
          { status: 409 }
        )
      }
      return NextResponse.json(
        { error: "Could not claim bonus." },
        { status: 400 }
      )
    }

    return NextResponse.json({
      ok: true,
      streakDay: data.streakDay,
      rewardInr: data.rewardInr,
      newBalance: data.newBalance,
    })
  } catch (err) {
    console.error("Daily streak error:", err)
    return NextResponse.json(
      { error: "Daily streak service unavailable." },
      { status: 500 }
    )
  }
}
