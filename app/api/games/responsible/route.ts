import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import { getAllGameConfigs } from "@/lib/game-config"
import { getUserAgeVerification, markUserAgeVerifiedCache } from "@/lib/game-responsible"
import { getDb, type UserGamingControlDoc } from "@/lib/mongodb"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const [ageState, configs] = await Promise.all([
      getUserAgeVerification(session.userId),
      getAllGameConfigs(),
    ])
    return NextResponse.json({
      ageVerified: ageState.ageVerified,
      configs,
    })
  } catch (err) {
    console.error("Age check GET error:", err)
    return NextResponse.json(
      { error: "Unable to load game settings." },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    if (body.ageVerified !== true) {
      return NextResponse.json(
        { error: "You must confirm that you are 18+ to play." },
        { status: 400 }
      )
    }

    const db = await getDb()
    const col = db.collection<UserGamingControlDoc>("user_gaming_controls")
    const existing = await col.findOne({ _id: session.userId })
    const now = new Date()

    await col.updateOne(
      { _id: session.userId },
      {
        $set: {
          ageVerified: true,
          attestedAt: existing?.attestedAt || now,
          updatedAt: now,
        },
      },
      { upsert: true }
    )
    markUserAgeVerifiedCache(session.userId)

    return NextResponse.json({ ok: true, ageVerified: true })
  } catch {
    return NextResponse.json(
      { error: "Could not save age confirmation." },
      { status: 400 }
    )
  }
}
