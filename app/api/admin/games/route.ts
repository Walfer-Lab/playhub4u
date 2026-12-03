import { NextResponse } from "next/server"
import { getAdminSession, isSameOriginRequest } from "@/lib/auth"
import {
  ALL_CASINO_GAMES,
  getAllGameConfigs,
  isValidCasinoGame,
  updateGameConfig,
} from "@/lib/game-config"
import {
  type AviatorBetDoc,
  type GameRoundDoc,
  getDb,
} from "@/lib/mongodb"

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export async function GET() {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = await getDb()
    const [configs, roundAgg, aviatorAgg] = await Promise.all([
      getAllGameConfigs(),
      db
        .collection<GameRoundDoc>("game_rounds")
        .aggregate<{
          _id: string
          rounds: number
          wagered: number
          paidOut: number
        }>([
          { $match: { status: { $ne: "active" } } },
          {
            $group: {
              _id: "$game",
              rounds: { $sum: 1 },
              wagered: { $sum: "$betAmountInr" },
              paidOut: { $sum: "$payoutInr" },
            },
          },
        ])
        .toArray(),
      db
        .collection<AviatorBetDoc>("aviator_bets")
        .aggregate<{
          _id: null
          rounds: number
          wagered: number
          paidOut: number
        }>([
          { $match: { status: { $ne: "active" } } },
          {
            $group: {
              _id: null,
              rounds: { $sum: 1 },
              wagered: { $sum: "$betAmountInr" },
              paidOut: { $sum: "$payoutInr" },
            },
          },
        ])
        .toArray(),
    ])

    const roundMap = new Map(roundAgg.map((r) => [r._id, r]))
    const a = aviatorAgg[0] || { rounds: 0, wagered: 0, paidOut: 0 }

    const stats: Record<
      string,
      {
        totalBets: number
        totalWageredInr: number
        totalPaidOutInr: number
        netHouseProfitInr: number
        observedRtpPercent: number
      }
    > = {}

    for (const game of ALL_CASINO_GAMES) {
      const row =
        game === "aviator"
          ? a
          : roundMap.get(game) || { rounds: 0, wagered: 0, paidOut: 0 }
      stats[game] = {
        totalBets: row.rounds,
        totalWageredInr: round2(row.wagered),
        totalPaidOutInr: round2(row.paidOut),
        netHouseProfitInr: round2(row.wagered - row.paidOut),
        observedRtpPercent:
          row.wagered > 0 ? round2((row.paidOut / row.wagered) * 100) : 0,
      }
    }

    return NextResponse.json({ configs, stats })
  } catch (err) {
    console.error("Admin games GET error:", err)
    return NextResponse.json(
      { error: "Unable to load game analytics." },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const rawGame = String(body.game || "")
    if (!isValidCasinoGame(rawGame)) {
      return NextResponse.json({ error: "Invalid game." }, { status: 400 })
    }

    const updated = await updateGameConfig({
      game: rawGame,
      rtpPercent: Number(body.rtpPercent ?? 96),
      minBetInr: Number(body.minBetInr ?? 1),
      maxBetInr: Number(body.maxBetInr ?? 500),
      maxPayoutInr: Number(body.maxPayoutInr ?? 5000),
      enabled: body.enabled !== false,
    })

    return NextResponse.json({ ok: true, config: updated })
  } catch {
    return NextResponse.json(
      { error: "Failed to update game configuration." },
      { status: 400 }
    )
  }
}
