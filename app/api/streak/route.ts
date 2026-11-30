import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { supabase } from "@/lib/supabase"

export async function POST() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { data, error } = await supabase.rpc("claim_daily_streak", {
    p_user_id: session.userId,
  })

  if (error) {
    console.error("Daily streak RPC error:", error)
    return NextResponse.json(
      { error: "Daily streak service unavailable. Run latest schema.sql." },
      { status: 500 }
    )
  }

  if (!data?.ok) {
    if (data?.error === "already_claimed") {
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
    streakDay: data.streak_day,
    rewardInr: Number(data.reward_inr),
    newBalance: Number(data.new_balance),
  })
}
