import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { calculateEarning, supabase } from "@/lib/supabase"

export async function POST(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { videoId, watchedSeconds } = await req.json()
    if (
      !videoId ||
      typeof watchedSeconds !== "number" ||
      !Number.isFinite(watchedSeconds) ||
      watchedSeconds < 0
    ) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
    }

    const { data: video, error: videoError } = await supabase
      .from("videos")
      .select("id, duration_seconds")
      .eq("id", videoId)
      .maybeSingle()

    if (videoError || !video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 })
    }

    const { data: existingLog } = await supabase
      .from("watch_logs")
      .select("id, completed")
      .eq("user_id", session.userId)
      .eq("video_id", videoId)
      .maybeSingle()

    if (existingLog?.completed) {
      return NextResponse.json({
        ok: true,
        alreadyCompleted: true,
        earned: 0,
      })
    }

    const requiredSeconds = Math.max(1, video.duration_seconds - 1)
    const isCompleted = watchedSeconds >= requiredSeconds

    if (!isCompleted) {
      await supabase.from("watch_logs").upsert(
        {
          user_id: session.userId,
          video_id: videoId,
          watched_seconds: Math.floor(watchedSeconds),
          completed: false,
          earned_amount: 0,
        },
        { onConflict: "user_id,video_id" }
      )

      return NextResponse.json({
        ok: true,
        completed: false,
        earned: 0,
      })
    }

    const earned = calculateEarning(video.duration_seconds)

    await supabase.from("watch_logs").upsert(
      {
        user_id: session.userId,
        video_id: videoId,
        watched_seconds: video.duration_seconds,
        completed: true,
        earned_amount: earned,
      },
      { onConflict: "user_id,video_id" }
    )

    const { data: user } = await supabase
      .from("users")
      .select("balance, videos_watched, watch_seconds")
      .eq("id", session.userId)
      .single()

    const newBalance =
      Math.round((Number(user?.balance || 0) + earned) * 100) / 100

    await supabase
      .from("users")
      .update({
        balance: newBalance,
        videos_watched: (user?.videos_watched || 0) + 1,
        watch_seconds: (user?.watch_seconds || 0) + video.duration_seconds,
      })
      .eq("id", session.userId)

    // Unlock pending ₹100 referral bonus if this user reached ₹200+ balance
    if (newBalance >= 200) {
      const { data: pendingRef } = await supabase
        .from("referrals")
        .select("id, referrer_id")
        .eq("referred_id", session.userId)
        .eq("status", "pending")
        .maybeSingle()

      if (pendingRef) {
        const { count: paidCount } = await supabase
          .from("referrals")
          .select("id", { count: "exact", head: true })
          .eq("referrer_id", pendingRef.referrer_id)
          .eq("status", "paid")

        // Max 10 paid referrals = ₹1,000 cap
        if ((paidCount || 0) < 10) {
          const { data: paidRow } = await supabase
            .from("referrals")
            .update({ status: "paid" })
            .eq("id", pendingRef.id)
            .eq("status", "pending")
            .select("id")
            .maybeSingle()

          if (paidRow) {
            const { data: referrer } = await supabase
              .from("users")
              .select("balance, referrals_count")
              .eq("id", pendingRef.referrer_id)
              .single()

            if (referrer) {
              const refBalance =
                Math.round((Number(referrer.balance || 0) + 100) * 100) / 100
              await supabase
                .from("users")
                .update({
                  balance: refBalance,
                  referrals_count: (referrer.referrals_count || 0) + 1,
                })
                .eq("id", pendingRef.referrer_id)
            }
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      completed: true,
      earned,
      newBalance,
    })
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}
