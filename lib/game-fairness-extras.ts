import crypto from "crypto"
import type { PlinkoRisk, PlinkoRows, TowerDifficulty } from "@/lib/mongodb"

export const PLINKO_ROWS_OPTIONS: readonly PlinkoRows[] = [8, 10, 12, 14, 16]
export const TOWER_FLOORS = 9
export const TOWER_DIFFICULTY_SPECS: Record<
  TowerDifficulty,
  { cols: number; safeCount: number }
> = {
  easy: { cols: 4, safeCount: 3 },
  medium: { cols: 3, safeCount: 2 },
  hard: { cols: 2, safeCount: 1 },
  expert: { cols: 3, safeCount: 1 },
  master: { cols: 4, safeCount: 1 },
}

const PLINKO_BASE_TABLES: Record<PlinkoRisk, Record<PlinkoRows, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    10: [8.9, 3, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 3, 8.9],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    14: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5, 1, 1.1, 1.3, 1.4, 1.9, 4, 7.1],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    10: [22, 5, 2, 1.4, 0.6, 0.4, 0.6, 1.4, 2, 5, 22],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    14: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2, 0.5, 1, 1.9, 4, 7, 15, 58],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    10: [76, 10, 3, 0.9, 0.3, 0.2, 0.3, 0.9, 3, 10, 76],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    14: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2, 0.2, 0.3, 1.9, 5, 18, 56, 420],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
}

export function isValidPlinkoRisk(val: string): val is PlinkoRisk {
  return val === "low" || val === "medium" || val === "high"
}

export function isValidPlinkoRows(val: number): val is PlinkoRows {
  return val === 8 || val === 10 || val === 12 || val === 14 || val === 16
}

export function getPlinkoMultipliers(params: {
  risk: PlinkoRisk
  rows: PlinkoRows
  rtpPercent: number
}): number[] {
  const base = PLINKO_BASE_TABLES[params.risk][params.rows]
  const safeRtp = Math.max(50, Math.min(99, params.rtpPercent))
  const scale = safeRtp / 99
  return base.map((m) =>
    Math.min(1000, Math.max(0.1, Math.round(m * scale * 100) / 100))
  )
}

/**
 * Provably fair Plinko path (0 = left, 1 = right per row) derived from
 * HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:${cursor}`).
 */
export function derivePlinkoOutcome(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
  rows: PlinkoRows
}): { path: (0 | 1)[]; bucket: number } {
  let cursor = 0
  let offset = 0
  let buf = Buffer.alloc(0)

  const nextUint32 = () => {
    if (offset + 4 > buf.length) {
      buf = crypto
        .createHmac("sha256", params.serverSeed)
        .update(`${params.clientSeed}:${params.nonce}:${cursor}`)
        .digest()
      cursor += 1
      offset = 0
    }
    const v = buf.readUInt32BE(offset)
    offset += 4
    return v
  }

  const path: (0 | 1)[] = []
  let bucket = 0
  for (let i = 0; i < params.rows; i++) {
    const dir: 0 | 1 = nextUint32() < 0x80000000 ? 0 : 1
    path.push(dir)
    bucket += dir
  }
  return { path, bucket }
}

export function isValidTowerDifficulty(val: string): val is TowerDifficulty {
  return (
    val === "easy" ||
    val === "medium" ||
    val === "hard" ||
    val === "expert" ||
    val === "master"
  )
}

export function getTowerSpec(difficulty: TowerDifficulty): {
  cols: number
  safeCount: number
} {
  return TOWER_DIFFICULTY_SPECS[difficulty] ?? TOWER_DIFFICULTY_SPECS.medium
}

export function calculateTowerMultiplier(params: {
  floor: number
  difficulty: TowerDifficulty
  rtpPercent: number
}): number {
  const floor = Math.max(0, Math.min(TOWER_FLOORS, Math.floor(params.floor)))
  if (floor <= 0) return 1
  const { cols, safeCount } = getTowerSpec(params.difficulty)
  const p = safeCount / cols
  const rtp = Math.max(0.5, Math.min(0.99, params.rtpPercent / 100))
  const raw = rtp / Math.pow(p, floor)
  return Math.min(2000, Math.floor(raw * 100) / 100)
}

/**
 * Provably fair Dragon Tower board: returns `TOWER_FLOORS` arrays of safe column indices.
 */
export function deriveTowerBoard(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
  difficulty: TowerDifficulty
}): number[][] {
  const { cols, safeCount } = getTowerSpec(params.difficulty)
  let cursor = 0
  let offset = 0
  let buf = Buffer.alloc(0)

  const nextUint32 = () => {
    if (offset + 4 > buf.length) {
      buf = crypto
        .createHmac("sha256", params.serverSeed)
        .update(`${params.clientSeed}:${params.nonce}:tower:${cursor}`)
        .digest()
      cursor += 1
      offset = 0
    }
    const v = buf.readUInt32BE(offset)
    offset += 4
    return v
  }

  const board: number[][] = []
  for (let f = 0; f < TOWER_FLOORS; f++) {
    const row = Array.from({ length: cols }, (_, i) => i)
    for (let i = cols - 1; i > 0; i--) {
      const u = nextUint32() / 0x100000000
      const j = Math.floor(u * (i + 1))
      const tmp = row[i]
      row[i] = row[j]
      row[j] = tmp
    }
    board.push(row.slice(0, safeCount).sort((a, b) => a - b))
  }
  return board
}
