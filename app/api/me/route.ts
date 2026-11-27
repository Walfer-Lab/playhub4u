import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { supabase } from "@/lib/supabase"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 })
  }

  const { data: user, error } = await supabase
    .from("users")
    .select(
      "id, username, balance, videos_watched, watch_seconds, referrals_count, referred_by"
    )
    .eq("id", session.userId)
    .maybeSingle()

  if (error || !user) {
    return NextResponse.json({ user: null }, { status: 401 })
  }

  return NextResponse.json({
    user: {
      ...user,
      balance: Number(user.balance),
    },
  })
}
