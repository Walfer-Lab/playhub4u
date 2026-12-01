import crypto from "crypto"
import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { recordVideoReward } from "@/lib/db-ops"
import { calculateEarning, MAX_DAILY_PAID_VIDEOS } from "@/lib/earn"
import {
  getDb,
  type LedgerEntryDoc,
  type UserDoc,
  type VideoDoc,
  type WatchLogDoc,
} from "@/lib/mongodb"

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

    const db = await getDb()
    const [user, video] = await Promise.all([
      db
        .collection<UserDoc>("users")
        .findOne(
          { _id: session.userId },
          { projection: { status: 1, balance: 1 } }
        ),
      db.collection<VideoDoc>("videos").findOne({ _id: String(videoId) }),
    ])

    if (!user || user.status === "suspended") {
      return NextResponse.json({ error: "Account unavailable" }, { status: 403 })
    }

    if (!video || !video.isActive) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 })
    }

    const logsCol = db.collection<WatchLogDoc>("watch_logs")
    const existingLog = await logsCol.findOne({
      userId: session.userId,
      videoId: video._id,
    })

    if (existingLog?.completed) {
      return NextResponse.json({
        ok: true,
        alreadyCompleted: true,
        earned: 0,
      })
    }

    const startOfToday = new Date()
    startOfToday.setUTCHours(0, 0, 0, 0)
    const todayPaidCount = await db
      .collection<LedgerEntryDoc>("ledger_entries")
      .countDocuments({
        userId: session.userId,
        source: "video",
        direction: "CREDIT",
        createdAt: { $gte: startOfToday },
      })

    if (todayPaidCount >= MAX_DAILY_PAID_VIDEOS) {
      return NextResponse.json(
        {
          error: `Daily limit of ${MAX_DAILY_PAID_VIDEOS} paid videos reached. Come back tomorrow or complete surveys!`,
          dailyCapReached: true,
        },
        { status: 429 }
      )
    }

    const requiredSeconds = Math.max(1, video.durationSeconds - 1)
    const isCompleted = watchedSeconds >= requiredSeconds

    if (!isCompleted) {
      await logsCol.updateOne(
        { userId: session.userId, videoId: video._id },
        {
          $set: {
            watchedSeconds: Math.floor(watchedSeconds),
            completed: false,
            earnedAmount: 0,
          },
          $setOnInsert: {
            _id: crypto.randomUUID(),
            createdAt: new Date(),
          },
        },
        { upsert: true }
      )

      return NextResponse.json({
        ok: true,
        completed: false,
        earned: 0,
      })
    }

    if (!existingLog) {
      return NextResponse.json(
        { error: "Watch session not initialized. Press Play Video first." },
        { status: 400 }
      )
    }

    const elapsedSeconds =
      (Date.now() - existingLog.createdAt.getTime()) / 1000
    const minRequiredElapsed = Math.max(1, video.durationSeconds - 3)
    if (elapsedSeconds < minRequiredElapsed) {
      return NextResponse.json(
        {
          error: "Video not watched for required duration.",
          remainingSeconds: Math.ceil(minRequiredElapsed - elapsedSeconds),
        },
        { status: 400 }
      )
    }

    const earned = calculateEarning(video.durationSeconds)
    if (earned <= 0) {
      return NextResponse.json({
        ok: true,
        completed: true,
        earned: 0,
        newBalance: Number(user.balance || 0),
      })
    }

    const completedUpdate = await logsCol.findOneAndUpdate(
      { userId: session.userId, videoId: video._id, completed: { $ne: true } },
      {
        $set: {
          watchedSeconds: video.durationSeconds,
          completed: true,
          earnedAmount: earned,
        },
        $setOnInsert: {
          _id: crypto.randomUUID(),
          createdAt: new Date(),
        },
      },
      { upsert: true, returnDocument: "before" }
    )

    if (completedUpdate?.completed) {
      return NextResponse.json({
        ok: true,
        alreadyCompleted: true,
        earned: 0,
      })
    }

    const newBalance = await recordVideoReward({
      userId: session.userId,
      videoId: video._id,
      durationSeconds: video.durationSeconds,
      earned,
    })

    return NextResponse.json({
      ok: true,
      completed: true,
      earned,
      newBalance,
      dailyUsed: todayPaidCount + 1,
      dailyLimit: MAX_DAILY_PAID_VIDEOS,
    })
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 })
  }
}
