import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { DAILY_STREAK_REWARDS, maskUsername } from "@/lib/earn"
import { buildProviderWalls, fetchNativeSurveys } from "@/lib/providers"
import { supabase } from "@/lib/supabase"

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1"
  const userAgent = req.headers.get("user-agent") || "Mozilla/5.0"

  const walls = buildProviderWalls(session.userId, session.username)

  const [nativeResult, historyRes, feedRes, claimsRes] = await Promise.all([
    fetchNativeSurveys(session.userId, ip, userAgent),
    supabase
      .from("offer_transactions")
      .select(
        "id, provider, offer_name, task_type, user_reward_inr, status, created_at"
      )
      .eq("user_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("offer_transactions")
      .select(
        "id, provider, offer_name, task_type, user_reward_inr, created_at, users!inner(username)"
      )
      .eq("status", "completed")
      .gt("user_reward_inr", 0)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("daily_claims")
      .select("claim_date, streak_day, reward_inr")
      .eq("user_id", session.userId)
      .order("claim_date", { ascending: false })
      .limit(2),
  ])

  const todayStr = new Date().toISOString().slice(0, 10)
  const yesterdayDate = new Date()
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1)
  const yesterdayStr = yesterdayDate.toISOString().slice(0, 10)

  const claims = claimsRes.data || []
  const claimedToday = claims.some((c) => c.claim_date === todayStr)
  const latestClaim = claims[0]

  let currentStreak = 0
  if (claimedToday && latestClaim) {
    currentStreak = latestClaim.streak_day
  } else if (latestClaim?.claim_date === yesterdayStr) {
    currentStreak = latestClaim.streak_day
  }

  const nextStreakDay = claimedToday
    ? currentStreak
    : (currentStreak % 7) + 1
  const nextReward =
    DAILY_STREAK_REWARDS[Math.max(0, nextStreakDay - 1)] ?? 0.5

  const liveFeed = (feedRes.data || []).map((row) => {
    const userObj = Array.isArray(row.users) ? row.users[0] : row.users
    const username =
      userObj && typeof userObj === "object" && "username" in userObj
        ? String(userObj.username)
        : "player"

    return {
      id: row.id,
      user: maskUsername(username),
      provider: row.provider,
      offerName: row.offer_name,
      taskType: row.task_type,
      amountInr: Number(row.user_reward_inr),
      createdAt: row.created_at,
    }
  })

  return NextResponse.json({
    walls,
    nativeSurveys: nativeResult.surveys,
    liveProviders: nativeResult.liveProviders,
    history: (historyRes.data || []).map((item) => ({
      ...item,
      user_reward_inr: Number(item.user_reward_inr),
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
