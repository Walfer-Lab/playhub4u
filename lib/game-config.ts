import { type CasinoGameType, type GameConfigDoc, getDb } from "@/lib/mongodb"

export interface GameConfigView {
  game: CasinoGameType
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

export const ALL_CASINO_GAMES: readonly CasinoGameType[] = [
  "mines",
  "aviator",
  "dice",
  "coinflip",
  "rps",
  "limbo",
] as const

const DEFAULT_CONFIGS: Record<CasinoGameType, GameConfigView> = {
  mines: {
    game: "mines",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  aviator: {
    game: "aviator",
    rtpPercent: 95,
    houseEdgePercent: 5,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  dice: {
    game: "dice",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  coinflip: {
    game: "coinflip",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  rps: {
    game: "rps",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  limbo: {
    game: "limbo",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
}

export function isValidCasinoGame(value: string): value is CasinoGameType {
  return ALL_CASINO_GAMES.includes(value as CasinoGameType)
}

export async function getGameConfig(
  game: CasinoGameType
): Promise<GameConfigView> {
  const db = await getDb()
  const col = db.collection<GameConfigDoc>("game_configs")
  const existing = await col.findOne({ game })
  if (existing) {
    return {
      game: existing.game,
      rtpPercent: Number(existing.rtpPercent),
      houseEdgePercent:
        Math.round((100 - Number(existing.rtpPercent)) * 100) / 100,
      minBetInr: Number(existing.minBetInr),
      maxBetInr: Number(existing.maxBetInr),
      maxPayoutInr: Number(existing.maxPayoutInr),
      enabled: Boolean(existing.enabled),
    }
  }

  const def = DEFAULT_CONFIGS[game]
  const now = new Date()
  try {
    await col.insertOne({
      _id: game,
      ...def,
      updatedAt: now,
    })
  } catch {
    // Ignore concurrent insert race
  }
  return def
}

export async function getAllGameConfigs(): Promise<GameConfigView[]> {
  return Promise.all(ALL_CASINO_GAMES.map((g) => getGameConfig(g)))
}

export async function updateGameConfig(params: {
  game: CasinoGameType
  rtpPercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}): Promise<GameConfigView> {
  const safeRtp = Math.max(
    80,
    Math.min(99, Math.round(params.rtpPercent * 10) / 10)
  )
  const safeEdge = Math.round((100 - safeRtp) * 100) / 100
  const safeMin = Math.max(1, Math.round(params.minBetInr * 100) / 100)
  const safeMax = Math.max(safeMin, Math.round(params.maxBetInr * 100) / 100)
  const safeCap = Math.max(safeMax, Math.round(params.maxPayoutInr * 100) / 100)

  const db = await getDb()
  const now = new Date()
  await db.collection<GameConfigDoc>("game_configs").updateOne(
    { game: params.game },
    {
      $set: {
        rtpPercent: safeRtp,
        houseEdgePercent: safeEdge,
        minBetInr: safeMin,
        maxBetInr: safeMax,
        maxPayoutInr: safeCap,
        enabled: params.enabled,
        updatedAt: now,
      },
      $setOnInsert: {
        _id: params.game,
        game: params.game,
      },
    },
    { upsert: true }
  )

  return {
    game: params.game,
    rtpPercent: safeRtp,
    houseEdgePercent: safeEdge,
    minBetInr: safeMin,
    maxBetInr: safeMax,
    maxPayoutInr: safeCap,
    enabled: params.enabled,
  }
}
