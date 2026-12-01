import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { claimDailyStreak } from "@/lib/db-ops"

export async function POST() {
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
