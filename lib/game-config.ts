import { type CasinoGameType, type GameConfigDoc, getDb } from "@/lib/mongodb"

const CONFIG_CACHE_TTL_MS = 10_000

declare global {
  var _gameConfigCache:
    | Map<CasinoGameType, { value: GameConfigView; expiresAt: number }>
    | undefined
}

function getConfigCache(): Map<
  CasinoGameType,
  { value: GameConfigView; expiresAt: number }
> {
  if (!globalThis._gameConfigCache) {
    globalThis._gameConfigCache = new Map()
  }
  return globalThis._gameConfigCache
}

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
  "balloon",
  "plinko",
  "tower",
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
  balloon: {
    game: "balloon",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  plinko: {
    game: "plinko",
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  },
  tower: {
    game: "tower",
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
  const cache = getConfigCache()
  const nowMs = Date.now()
  const cached = cache.get(game)
  if (cached && cached.expiresAt > nowMs) {
    return cached.value
  }

  const db = await getDb()
  const col = db.collection<GameConfigDoc>("game_configs")
  const existing = await col.findOne({ game })
  if (existing) {
    const view: GameConfigView = {
      game: existing.game,
      rtpPercent: Number(existing.rtpPercent),
      houseEdgePercent:
        Math.round((100 - Number(existing.rtpPercent)) * 100) / 100,
      minBetInr: Number(existing.minBetInr),
      maxBetInr: Number(existing.maxBetInr),
      maxPayoutInr: Number(existing.maxPayoutInr),
      enabled: Boolean(existing.enabled),
    }
    cache.set(game, { value: view, expiresAt: nowMs + CONFIG_CACHE_TTL_MS })
    return view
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
  cache.set(game, { value: def, expiresAt: nowMs + CONFIG_CACHE_TTL_MS })
  return def
}

export async function getAllGameConfigs(): Promise<GameConfigView[]> {
  const cache = getConfigCache()
  const nowMs = Date.now()
  if (ALL_CASINO_GAMES.every((g) => {
    const c = cache.get(g)
    return Boolean(c && c.expiresAt > nowMs)
  })) {
    return ALL_CASINO_GAMES.map((g) => cache.get(g)!.value)
  }

  const db = await getDb()
  const docs = await db.collection<GameConfigDoc>("game_configs").find({}).toArray()
  const byGame = new Map(docs.map((d) => [d.game, d]))
  const results: GameConfigView[] = []

  for (const game of ALL_CASINO_GAMES) {
    const existing = byGame.get(game)
    if (existing) {
      const view: GameConfigView = {
        game: existing.game,
        rtpPercent: Number(existing.rtpPercent),
        houseEdgePercent:
          Math.round((100 - Number(existing.rtpPercent)) * 100) / 100,
        minBetInr: Number(existing.minBetInr),
        maxBetInr: Number(existing.maxBetInr),
        maxPayoutInr: Number(existing.maxPayoutInr),
        enabled: Boolean(existing.enabled),
      }
      cache.set(game, { value: view, expiresAt: nowMs + CONFIG_CACHE_TTL_MS })
      results.push(view)
    } else {
      results.push(await getGameConfig(game))
    }
  }

  return results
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

  const view: GameConfigView = {
    game: params.game,
    rtpPercent: safeRtp,
    houseEdgePercent: safeEdge,
    minBetInr: safeMin,
    maxBetInr: safeMax,
    maxPayoutInr: safeCap,
    enabled: params.enabled,
  }
  getConfigCache().set(params.game, {
    value: view,
    expiresAt: Date.now() + CONFIG_CACHE_TTL_MS,
  })
  return view
}
