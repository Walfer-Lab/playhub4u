import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"

const userAdLimiter = new Map<
  string,
  { lastAt: number; dayKey: string; dayCount: number }
>()

const COOLDOWN_MS = 45_000
const MAX_DAILY_VAST_REQUESTS = 15

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const rawUrl = process.env.HILLTOP_VAST_URL?.trim() || ""
  if (!rawUrl) {
    return NextResponse.json({ enabled: false, vastUrl: null })
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(rawUrl)
  } catch {
    return NextResponse.json({ enabled: false, vastUrl: null })
  }

  if (parsedUrl.protocol !== "https:") {
    return NextResponse.json({ enabled: false, vastUrl: null })
  }

  const now = Date.now()
  const today = new Date(now).toISOString().slice(0, 10)
  const entry = userAdLimiter.get(session.userId)

  if (entry) {
    if (entry.dayKey === today) {
      if (now - entry.lastAt < COOLDOWN_MS) {
        return NextResponse.json({
          enabled: false,
          vastUrl: null,
          reason: "cooldown",
        })
      }
      if (entry.dayCount >= MAX_DAILY_VAST_REQUESTS) {
        return NextResponse.json({
          enabled: false,
          vastUrl: null,
          reason: "daily_cap",
        })
      }
      entry.lastAt = now
      entry.dayCount += 1
    } else {
      userAdLimiter.set(session.userId, {
        lastAt: now,
        dayKey: today,
        dayCount: 1,
      })
    }
  } else {
    userAdLimiter.set(session.userId, {
      lastAt: now,
      dayKey: today,
      dayCount: 1,
    })
  }

  return NextResponse.json({
    enabled: true,
    vastUrl: parsedUrl.toString(),
  })
}
