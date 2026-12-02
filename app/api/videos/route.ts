import { NextResponse } from "next/server"
import { MAX_DAILY_PAID_VIDEOS } from "@/lib/earn"

export async function GET() {
  return NextResponse.json({
    locked: true,
    videos: [],
    dailyUsed: 0,
    dailyLimit: MAX_DAILY_PAID_VIDEOS,
  })
}
