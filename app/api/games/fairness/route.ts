import { NextResponse } from "next/server"
import { getSession, isSameOriginRequest } from "@/lib/auth"
import {
  getOrCreateActiveFairnessSeed,
  rotateUserFairnessSeed,
  updateActiveClientSeed,
} from "@/lib/game-fairness-db"
import {
  type AviatorRoundDoc,
  getDb,
  type UserFairnessSeedDoc,
} from "@/lib/mongodb"

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = await getDb()
    const [activeSeed, revealedSeeds, recentAviator] = await Promise.all([
      getOrCreateActiveFairnessSeed(session.userId),
      db
        .collection<UserFairnessSeedDoc>("user_fairness_seeds")
        .find({ userId: session.userId, active: false })
        .sort({ revealedAt: -1 })
        .limit(12)
        .toArray(),
      db
        .collection<AviatorRoundDoc>("aviator_rounds")
        .find({ phase: "crashed" })
        .sort({ roundNumber: -1 })
        .limit(12)
        .toArray(),
    ])

    return NextResponse.json({
      activeSeed: {
        serverSeedHash: activeSeed.serverSeedHash,
        clientSeed: activeSeed.clientSeed,
        nonce: activeSeed.nonce,
      },
      revealedSeeds: revealedSeeds.map((s) => ({
        id: s._id,
        serverSeed: s.serverSeed,
        serverSeedHash: s.serverSeedHash,
        clientSeed: s.clientSeed,
        finalNonce: s.nonce,
        revealedAt: s.revealedAt?.toISOString() || null,
      })),
      recentAviatorRounds: recentAviator.map((r) => ({
        roundNumber: r.roundNumber,
        crashPoint: r.crashPoint,
        rtpPercent: r.rtpPercent,
        serverSeed: r.serverSeed,
        serverSeedHash: r.serverSeedHash,
        clientSalt: r.clientSalt,
      })),
    })
  } catch (err) {
    console.error("Fairness GET error:", err)
    return NextResponse.json(
      { error: "Unable to load fairness seeds." },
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
    const action = String(body.action || "")

    if (action === "update_client_seed") {
      const res = await updateActiveClientSeed({
        userId: session.userId,
        clientSeed: String(body.clientSeed || ""),
      })
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 })
      }
      return NextResponse.json(res)
    }

    if (action === "rotate_seed") {
      const res = await rotateUserFairnessSeed(session.userId)
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 409 })
      }
      return NextResponse.json(res)
    }

    return NextResponse.json({ error: "Invalid fairness action." }, { status: 400 })
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }
}
