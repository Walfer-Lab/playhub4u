import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { calculateEarning, supabase } from "@/lib/supabase"

export async function GET() {
  const session = await getSession()

  const { data: videos, error } = await supabase
    .from("videos")
    .select("id, embed_url, duration_seconds")
    .eq("is_active", true)
    .order("created_at", { ascending: false })

  if (error) {
    return NextResponse.json(
      { error: "Failed to load videos." },
      { status: 500 }
    )
  }

  let completedSet = new Set<string>()
  if (session) {
    const { data: logs } = await supabase
      .from("watch_logs")
      .select("video_id, completed")
      .eq("user_id", session.userId)
      .eq("completed", true)

    if (logs) {
      completedSet = new Set(logs.map((l) => l.video_id))
    }
  }

  const formatted = (videos || []).map((v) => ({
    id: v.id,
    embed_url: v.embed_url,
    duration_seconds: v.duration_seconds,
    reward: calculateEarning(v.duration_seconds),
    completed: completedSet.has(v.id),
  }))

  return NextResponse.json({ videos: formatted })
}
