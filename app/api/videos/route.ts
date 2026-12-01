import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { calculateEarning, MAX_DAILY_PAID_VIDEOS } from "@/lib/earn"
import {
  getDb,
  type LedgerEntryDoc,
  type VideoDoc,
  type WatchLogDoc,
} from "@/lib/mongodb"

export async function GET() {
  const session = await getSession()
  const db = await getDb()

  const videos = await db
    .collection<VideoDoc>("videos")
    .find({ isActive: true })
    .sort({ createdAt: -1 })
    .toArray()

  let completedSet = new Set<string>()
  let dailyUsed = 0

  if (session) {
    const startOfToday = new Date()
    startOfToday.setUTCHours(0, 0, 0, 0)

    const [logs, todayVideoCount] = await Promise.all([
      db
        .collection<WatchLogDoc>("watch_logs")
        .find(
          { userId: session.userId, completed: true },
          { projection: { videoId: 1 } }
        )
        .toArray(),
      db.collection<LedgerEntryDoc>("ledger_entries").countDocuments({
        userId: session.userId,
        source: "video",
        direction: "CREDIT",
        createdAt: { $gte: startOfToday },
      }),
    ])

    completedSet = new Set(logs.map((l) => l.videoId))
    dailyUsed = todayVideoCount
  }

  const formatted = videos.map((v) => ({
    id: v._id,
    embed_url: v.embedUrl,
    duration_seconds: v.durationSeconds,
    reward: calculateEarning(v.durationSeconds),
    completed: completedSet.has(v._id),
  }))

  return NextResponse.json({
    videos: formatted,
    dailyUsed,
    dailyLimit: MAX_DAILY_PAID_VIDEOS,
  })
}
