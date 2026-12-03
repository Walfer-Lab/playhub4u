import crypto from "crypto"
import type {
  BalloonDifficulty,
  CoinSide,
  DiceCondition,
  RpsMove,
  RpsOutcome,
} from "@/lib/mongodb"

export const AVIATOR_GROWTH_RATE = 0.000065
export const AVIATOR_MAX_MULTIPLIER = 1000
export const LIMBO_MAX_MULTIPLIER = 1000
export const BALLOON_TOTAL_SLOTS = 25
export const BALLOON_DIFFICULTY_POPS: Record<BalloonDifficulty, number> = {
  easy: 4,
  medium: 6,
  hard: 9,
  expert: 12,
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex")
}

export function generateServerSeed(): string {
  return crypto.randomBytes(32).toString("hex")
}

export function generateDefaultClientSeed(): string {
  return crypto.randomBytes(8).toString("hex")
}

function createHmacByteReader(
  serverSeed: string,
  clientSeed: string,
  nonce: number
) {
  let cursor = 0
  let offset = 0
  let currentBuf = Buffer.alloc(0)

  function nextChunk() {
    currentBuf = crypto
      .createHmac("sha256", serverSeed)
      .update(`${clientSeed}:${nonce}:${cursor}`)
      .digest()
    cursor += 1
    offset = 0
  }

  return {
    nextUint32(): number {
      if (offset + 4 > currentBuf.length) {
        nextChunk()
      }
      const val = currentBuf.readUInt32BE(offset)
      offset += 4
      return val
    },
  }
}

function deriveUniform52Bit(
  serverSeed: string,
  message: string
): number {
  const hmacHex = crypto
    .createHmac("sha256", serverSeed)
    .update(message)
    .digest("hex")
  const intVal = Number.parseInt(hmacHex.slice(0, 13), 16)
  return intVal / 0x10000000000000
}

/**
 * Genuine provably fair Fisher-Yates shuffle on [0..totalTiles-1]
 * returning the first `mineCount` indices as mine positions.
 */
export function deriveMinePositions(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
  totalTiles: number
  mineCount: number
}): number[] {
  const { serverSeed, clientSeed, nonce, totalTiles, mineCount } = params
  const deck = Array.from({ length: totalTiles }, (_, i) => i)
  const reader = createHmacByteReader(serverSeed, clientSeed, nonce)

  for (let i = totalTiles - 1; i > 0; i--) {
    const u = reader.nextUint32() / 0x100000000
    const j = Math.floor(u * (i + 1))
    const tmp = deck[i]
    deck[i] = deck[j]
    deck[j] = tmp
  }

  return deck.slice(0, mineCount).sort((a, b) => a - b)
}

/**
 * Computes transparent Mines multiplier after `safeRevealed` safe picks on
 * `totalTiles` with `mineCount` mines and explicit `rtpPercent` (e.g. 96 = 4% edge).
 */
export function calculateMinesMultiplier(params: {
  totalTiles: number
  mineCount: number
  safeRevealed: number
  rtpPercent: number
}): number {
  const { totalTiles, mineCount, safeRevealed, rtpPercent } = params
  if (safeRevealed <= 0) return 1

  let survivalProb = 1
  for (let i = 0; i < safeRevealed; i++) {
    const remainingTotal = totalTiles - i
    const remainingSafe = totalTiles - mineCount - i
    if (remainingSafe <= 0 || remainingTotal <= 0) return 0
    survivalProb *= remainingSafe / remainingTotal
  }

  const rtp = Math.max(0.5, Math.min(0.99, rtpPercent / 100))
  const raw = rtp / survivalProb
  return Math.floor(raw * 100) / 100
}

/**
 * Derives Aviator crash multiplier deterministically from HMAC-SHA256(serverSeed, `${clientSalt}:0`).
 * Exact distribution: P(crash >= M) = rtp / M, instant bust (1.00x) probability = 1 - rtp.
 */
export function deriveAviatorCrashPoint(params: {
  serverSeed: string
  clientSalt: string
  rtpPercent: number
}): number {
  const u = deriveUniform52Bit(params.serverSeed, `${params.clientSalt}:0`)
  const rtp = Math.max(0.5, Math.min(0.99, params.rtpPercent / 100))

  const raw = rtp / Math.max(1e-12, 1 - u)
  if (raw < 1) return 1.0

  const floored = Math.floor(raw * 100) / 100
  return Math.min(AVIATOR_MAX_MULTIPLIER, Math.max(1.0, floored))
}

export function multiplierAtElapsedMs(elapsedMs: number): number {
  if (elapsedMs <= 0) return 1.0
  const raw = Math.exp(AVIATOR_GROWTH_RATE * elapsedMs)
  return Math.min(AVIATOR_MAX_MULTIPLIER, Math.floor(raw * 100) / 100)
}

export function elapsedMsForMultiplier(multiplier: number): number {
  if (multiplier <= 1) return 0
  return Math.ceil(Math.log(multiplier) / AVIATOR_GROWTH_RATE)
}

/**
 * Provably fair 0.00 - 99.99 dice roll from HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:dice`).
 */
export function deriveDiceRoll(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
}): number {
  const u = deriveUniform52Bit(
    params.serverSeed,
    `${params.clientSeed}:${params.nonce}:dice`
  )
  const bucket = Math.min(9999, Math.floor(u * 10000))
  return Math.round((bucket / 100) * 100) / 100
}

export function calculateDiceMetrics(params: {
  condition: DiceCondition
  target: number
  rtpPercent: number
}): {
  valid: boolean
  target: number
  winChancePercent: number
  multiplier: number
} {
  const cleanTarget = Math.round(params.target * 100) / 100
  if (!Number.isFinite(cleanTarget)) {
    return { valid: false, target: 50, winChancePercent: 50, multiplier: 1.92 }
  }

  let winBuckets = 0
  if (params.condition === "under") {
    if (cleanTarget < 2 || cleanTarget > 98) {
      return { valid: false, target: cleanTarget, winChancePercent: 0, multiplier: 0 }
    }
    winBuckets = Math.round(cleanTarget * 100)
  } else {
    if (cleanTarget < 1.99 || cleanTarget > 97.99) {
      return { valid: false, target: cleanTarget, winChancePercent: 0, multiplier: 0 }
    }
    winBuckets = Math.round((99.99 - cleanTarget) * 100)
  }

  const winChance = winBuckets / 10000
  const winChancePercent = Math.round(winChance * 10000) / 100
  const rtp = Math.max(0.5, Math.min(0.99, params.rtpPercent / 100))
  const multiplier = Math.floor((rtp / winChance) * 100) / 100

  return {
    valid: winBuckets >= 200 && winBuckets <= 9800 && multiplier >= 1.01,
    target: cleanTarget,
    winChancePercent,
    multiplier,
  }
}

export function isDiceWin(params: {
  roll: number
  condition: DiceCondition
  target: number
}): boolean {
  const rollBucket = Math.round(params.roll * 100)
  const targetBucket = Math.round(params.target * 100)
  return params.condition === "under"
    ? rollBucket < targetBucket
    : rollBucket > targetBucket
}

/**
 * Provably fair 50/50 coin toss from HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:coinflip`).
 */
export function deriveCoinFlip(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
}): CoinSide {
  const u = deriveUniform52Bit(
    params.serverSeed,
    `${params.clientSeed}:${params.nonce}:coinflip`
  )
  return u < 0.5 ? "heads" : "tails"
}

export function calculateCoinFlipMultiplier(rtpPercent: number): number {
  const rtp = Math.max(0.5, Math.min(0.99, rtpPercent / 100))
  return Math.floor((rtp / 0.5) * 100) / 100
}

/**
 * Provably fair 1/3 Stone-Paper-Scissors move from HMAC-SHA256.
 * Step 0 preserves `${clientSeed}:${nonce}:rps`; subsequent throws append `:${step}`.
 */
export function deriveRpsMove(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
  step?: number
}): RpsMove {
  const step = Math.max(0, Math.floor(params.step || 0))
  const msg =
    step === 0
      ? `${params.clientSeed}:${params.nonce}:rps`
      : `${params.clientSeed}:${params.nonce}:rps:${step}`
  const u = deriveUniform52Bit(params.serverSeed, msg)
  const idx = Math.min(2, Math.floor(u * 3))
  return (["stone", "paper", "scissors"] as const)[idx]
}

export function evaluateRps(
  playerMove: RpsMove,
  houseMove: RpsMove
): RpsOutcome {
  if (playerMove === houseMove) return "draw"
  if (
    (playerMove === "stone" && houseMove === "scissors") ||
    (playerMove === "paper" && houseMove === "stone") ||
    (playerMove === "scissors" && houseMove === "paper")
  ) {
    return "win"
  }
  return "loss"
}

/**
 * Stake-style progressive RPS multiplier:
 * Each decisive win has conditional prob 1/2 (ties replay without busting).
 * At 96% RTP: 1 win = 1.92x, 2 wins = 3.84x, 3 wins = 7.68x, k wins = (rtp) * 2^k.
 */
export function calculateRpsMultiplier(params: {
  wins: number
  rtpPercent: number
}): number {
  const wins = Math.max(0, Math.floor(params.wins))
  if (wins <= 0) return 1
  const rtp = Math.max(0.5, Math.min(0.99, params.rtpPercent / 100))
  const raw = rtp * Math.pow(2, wins)
  return Math.min(2048, Math.floor(raw * 100) / 100)
}

export function calculateRpsWinMultiplier(rtpPercent: number): number {
  return calculateRpsMultiplier({ wins: 1, rtpPercent })
}

/**
 * Provably fair Limbo multiplier from HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:limbo`).
 * Exact distribution: P(crashPoint >= T) = rtp / T for T > 1.
 */
export function deriveLimboCrashPoint(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
  rtpPercent: number
}): number {
  const u = deriveUniform52Bit(
    params.serverSeed,
    `${params.clientSeed}:${params.nonce}:limbo`
  )
  const rtp = Math.max(0.5, Math.min(0.99, params.rtpPercent / 100))

  const raw = rtp / Math.max(1e-12, 1 - u)
  if (raw < 1) return 1.0

  const floored = Math.floor(raw * 100) / 100
  return Math.min(LIMBO_MAX_MULTIPLIER, Math.max(1.0, floored))
}

export function calculateLimboWinChance(
  targetMultiplier: number,
  rtpPercent: number
): number {
  if (!Number.isFinite(targetMultiplier) || targetMultiplier <= 1) return 0
  return Math.min(
    99,
    Math.max(0.01, Math.round((rtpPercent / targetMultiplier) * 100) / 100)
  )
}

export function getBalloonPopCount(difficulty: BalloonDifficulty): number {
  return BALLOON_DIFFICULTY_POPS[difficulty] ?? 6
}

export function getBalloonMaxSafePumps(difficulty: BalloonDifficulty): number {
  return BALLOON_TOTAL_SLOTS - getBalloonPopCount(difficulty)
}

/**
 * Stake-style Balloon (Pump) provably fair pop index (1-based pump on which it bursts).
 * Uses Fisher-Yates over 25 slots seeded via HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:balloon:${cursor}`).
 */
export function deriveBalloonPopAt(params: {
  serverSeed: string
  clientSeed: string
  nonce: number
  difficulty: BalloonDifficulty
}): number {
  const popCount = getBalloonPopCount(params.difficulty)
  const deck = Array.from({ length: BALLOON_TOTAL_SLOTS }, (_, i) => i)
  let cursor = 0
  let offset = 0
  let buf = Buffer.alloc(0)

  const nextUint32 = () => {
    if (offset + 4 > buf.length) {
      buf = crypto
        .createHmac("sha256", params.serverSeed)
        .update(`${params.clientSeed}:${params.nonce}:balloon:${cursor}`)
        .digest()
      cursor += 1
      offset = 0
    }
    const v = buf.readUInt32BE(offset)
    offset += 4
    return v
  }

  for (let i = BALLOON_TOTAL_SLOTS - 1; i > 0; i--) {
    const u = nextUint32() / 0x100000000
    const j = Math.floor(u * (i + 1))
    const tmp = deck[i]
    deck[i] = deck[j]
    deck[j] = tmp
  }

  const popSlots = deck.slice(0, popCount)
  return Math.min(...popSlots) + 1
}

export function calculateBalloonMultiplier(params: {
  pumps: number
  difficulty: BalloonDifficulty
  rtpPercent: number
}): number {
  const pumps = Math.max(0, Math.floor(params.pumps))
  if (pumps <= 0) return 1

  const popCount = getBalloonPopCount(params.difficulty)
  let survivalProb = 1
  for (let i = 0; i < pumps; i++) {
    const remainingTotal = BALLOON_TOTAL_SLOTS - i
    const remainingSafe = BALLOON_TOTAL_SLOTS - popCount - i
    if (remainingSafe <= 0 || remainingTotal <= 0) return 0
    survivalProb *= remainingSafe / remainingTotal
  }

  const rtp = Math.max(0.5, Math.min(0.99, params.rtpPercent / 100))
  const raw = rtp / survivalProb
  return Math.min(2000, Math.floor(raw * 100) / 100)
}
