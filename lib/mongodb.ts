import { type ClientSession, type Db, MongoClient } from "mongodb"

const dbName = process.env.MONGODB_DB?.trim() || "playhub4u"

/** Database name resolved from MONGODB_DB (used by health checks). */
export function getDbName(): string {
  return dbName
}

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined
  var _mongoIndexesReady: Promise<void> | undefined
}

export function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.")
  }

  if (!globalThis._mongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 25,
      minPoolSize: 2,
      maxIdleTimeMS: 45_000,
      connectTimeoutMS: 10_000,
      socketTimeoutMS: 20_000,
      serverSelectionTimeoutMS: 8_000,
    })
    globalThis._mongoClientPromise = client.connect().catch((err) => {
      globalThis._mongoClientPromise = undefined
      throw err
    })
  }

  return globalThis._mongoClientPromise
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ username: 1 }, { unique: true }),
    db
      .collection("users")
      .createIndex({ email: 1 }, { unique: true, sparse: true }),
    db.collection("users").createIndex({ createdAt: -1 }),
    db.collection("users").createIndex({ status: 1, createdAt: -1 }),
    db
      .collection("user_security")
      .createIndex({ "deviceFingerprints.fpHash": 1 }),
    db.collection("user_security").createIndex({ knownIpHashes: 1 }),
    db.collection("email_otps").createIndex({ email: 1, createdAt: -1 }),
    db.collection("email_otps").createIndex({ ipHash: 1, createdAt: -1 }),
    db
      .collection("email_otps")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      .catch(async (err) => {
        if (
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          (err as { code?: number }).code === 85
        ) {
          await db.command({
            collMod: "email_otps",
            index: { keyPattern: { expiresAt: 1 }, expireAfterSeconds: 0 },
          })
          return
        }
        throw err
      }),
    db
      .collection("ledger_entries")
      .createIndex({ source: 1, externalTxId: 1 }, { unique: true }),
    db
      .collection("ledger_entries")
      .createIndex({ userId: 1, createdAt: -1 }),
    db
      .collection("ledger_entries")
      .createIndex({ userId: 1, source: 1, createdAt: -1 }),
    db.collection("ledger_entries").createIndex({ createdAt: -1 }),
    db
      .collection("daily_claims")
      .createIndex({ userId: 1, claimDate: 1 }, { unique: true }),
    db.collection("withdrawals").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("withdrawals").createIndex({ userId: 1, status: 1 }),
    db.collection("withdrawals").createIndex({ upiHash: 1 }),
    db
      .collection("game_configs")
      .createIndex({ game: 1 }, { unique: true }),
    db
      .collection("user_fairness_seeds")
      .createIndex({ userId: 1, active: 1 }),
    db
      .collection("user_fairness_seeds")
      .createIndex({ serverSeedHash: 1 }),
    db
      .collection("game_rounds")
      .createIndex({ userId: 1, createdAt: -1 }),
    db
      .collection("game_rounds")
      .createIndex({ userId: 1, game: 1, status: 1 }),
    db
      .collection("game_rounds")
      .createIndex({ idempotencyKey: 1 }, { unique: true, sparse: true }),
    db
      .collection("aviator_rounds")
      .createIndex({ createdAt: -1 }),
    db
      .collection("aviator_rounds")
      .createIndex({ phase: 1, createdAt: -1 }),
    db
      .collection("aviator_bets")
      .createIndex({ roundId: 1, userId: 1 }, { unique: true }),
    db
      .collection("aviator_bets")
      .createIndex({ userId: 1, createdAt: -1 }),
    db
      .collection("support_threads")
      .createIndex({ userId: 1, lastMessageAt: -1 }),
    db
      .collection("support_threads")
      .createIndex({ status: 1, lastMessageAt: -1 }),
    db
      .collection("support_messages")
      .createIndex({ threadId: 1, createdAt: 1 }),
    db
      .collection("support_messages")
      .createIndex({ threadId: 1, senderType: 1 }),
  ])
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise()
  const db = client.db(dbName)

  if (!globalThis._mongoIndexesReady) {
    globalThis._mongoIndexesReady = ensureIndexes(db).catch((err) => {
      globalThis._mongoIndexesReady = undefined
      throw err
    })
  }
  await globalThis._mongoIndexesReady

  return db
}

/**
 * Runs a DB operation inside an ACID MongoDB replica-set transaction (Atlas M0+).
 * Falls back gracefully if running against a standalone dev instance without replica set.
 */
export async function withMongoTx<T>(
  fn: (db: Db, session?: ClientSession) => Promise<T>
): Promise<T> {
  const client = await getClientPromise()
  const db = await getDb()
  const session = client.startSession()

  try {
    let result!: T
    await session.withTransaction(async () => {
      result = await fn(db, session)
    })
    return result
  } catch (err) {
    const message = err instanceof Error ? err.message : ""
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: number }).code
        : undefined
    if (
      code === 20 ||
      message.includes("Transaction numbers are only allowed on a replica set")
    ) {
      return await fn(db, undefined)
    }
    throw err
  } finally {
    await session.endSession()
  }
}

export interface UserDoc {
  _id: string
  username: string
  email: string
  status: "active" | "flagged" | "suspended"
  balance: number
  totalEarned: number
  totalWithdrawn: number
  riskScore: number
  lastLoginAt: Date
  createdAt: Date
}

export interface DeviceFingerprintEntry {
  fpHash: string
  platform: string
  timezone: string
  screenRes: string
  firstSeenAt: Date
  lastSeenAt: Date
}

export interface UserSecurityDoc {
  _id: string // userId
  signupIpHash: string
  lastIpHash: string
  knownIpHashes: string[]
  deviceFingerprints: DeviceFingerprintEntry[]
  reversalCount: number
  lastRiskReason: string | null
  updatedAt: Date
}

export interface EmailOtpDoc {
  _id: string
  email: string
  ipHash?: string
  otpHash: string
  attempts: number
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
}

export type LedgerSource =
  | "beta_bonus"
  | "daily_streak"
  | "withdrawal"
  | "withdrawal_refund"
  | "reversal"
  | "game_mines_bet"
  | "game_mines_win"
  | "game_aviator_bet"
  | "game_aviator_win"
  | "game_dice_bet"
  | "game_dice_win"
  | "game_coinflip_bet"
  | "game_coinflip_win"
  | "game_rps_bet"
  | "game_rps_win"
  | "game_limbo_bet"
  | "game_limbo_win"
  | "game_balloon_bet"
  | "game_balloon_win"
  | "game_plinko_bet"
  | "game_plinko_win"
  | "game_tower_bet"
  | "game_tower_win"

export const WALLET_LEDGER_SOURCES: readonly LedgerSource[] = [
  "beta_bonus",
  "daily_streak",
  "withdrawal",
  "withdrawal_refund",
  "reversal",
]

export const BETTING_LEDGER_SOURCES: readonly LedgerSource[] = [
  "game_mines_bet",
  "game_mines_win",
  "game_aviator_bet",
  "game_aviator_win",
  "game_dice_bet",
  "game_dice_win",
  "game_coinflip_bet",
  "game_coinflip_win",
  "game_rps_bet",
  "game_rps_win",
  "game_limbo_bet",
  "game_limbo_win",
  "game_balloon_bet",
  "game_balloon_win",
  "game_plinko_bet",
  "game_plinko_win",
  "game_tower_bet",
  "game_tower_win",
]

export const GAME_LEDGER_SOURCE_MAP: Record<
  CasinoGameType,
  readonly [LedgerSource, LedgerSource]
> = {
  mines: ["game_mines_bet", "game_mines_win"],
  aviator: ["game_aviator_bet", "game_aviator_win"],
  dice: ["game_dice_bet", "game_dice_win"],
  coinflip: ["game_coinflip_bet", "game_coinflip_win"],
  rps: ["game_rps_bet", "game_rps_win"],
  limbo: ["game_limbo_bet", "game_limbo_win"],
  balloon: ["game_balloon_bet", "game_balloon_win"],
  plinko: ["game_plinko_bet", "game_plinko_win"],
  tower: ["game_tower_bet", "game_tower_win"],
}

export interface LedgerEntryDoc {
  _id: string
  userId: string
  direction: "CREDIT" | "DEBIT"
  source: LedgerSource | string
  externalTxId: string
  description: string
  grossUsd: number
  grossInr: number
  platformProfitInr: number
  amountInr: number
  balanceBefore: number
  balanceAfter: number
  status: "completed" | "reversed" | "pending"
  metadata?: Record<string, unknown> | null
  createdAt: Date
}

export interface DailyClaimDoc {
  _id: string
  userId: string
  claimDate: string
  streakDay: number
  rewardInr: number
  createdAt: Date
}

export interface WithdrawalDoc {
  _id: string
  userId: string
  amountInr: number
  upiIdEncrypted: string
  upiIdMasked: string
  upiHash: string
  deviceHash: string | null
  ipHash: string
  status: "pending_review" | "approved" | "paid" | "rejected"
  riskFlagged?: boolean
  utrNumber: string | null
  reviewedAt: Date | null
  createdAt: Date
}

export type CasinoGameType =
  | "mines"
  | "aviator"
  | "dice"
  | "coinflip"
  | "rps"
  | "limbo"
  | "balloon"
  | "plinko"
  | "tower"

export type DiceCondition = "over" | "under"
export type CoinSide = "heads" | "tails"
export type RpsMove = "stone" | "paper" | "scissors"
export type RpsOutcome = "win" | "loss" | "draw"
export type BalloonDifficulty = "easy" | "medium" | "hard" | "expert"
export type PlinkoRisk = "low" | "medium" | "high"
export type PlinkoRows = 8 | 10 | 12 | 14 | 16
export type TowerDifficulty = "easy" | "medium" | "hard" | "expert" | "master"

export interface GameConfigDoc {
  _id: string
  game: CasinoGameType
  rtpPercent: number // e.g. 96 means 96% RTP / 4% House Edge
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
  updatedAt: Date
}

export interface UserFairnessSeedDoc {
  _id: string
  userId: string
  serverSeed: string
  serverSeedHash: string
  clientSeed: string
  nonce: number
  active: boolean
  revealedAt: Date | null
  createdAt: Date
}

export interface UserGamingControlDoc {
  _id: string // userId
  ageVerified: boolean
  attestedAt: Date | null
  updatedAt: Date
}

export interface RpsThrowEntry {
  step: number
  playerMove: RpsMove
  houseMove: RpsMove
  outcome: RpsOutcome
  multiplierAfter: number
}

export interface GameRoundDoc {
  _id: string
  game: CasinoGameType
  userId: string
  idempotencyKey?: string
  betAmountInr: number
  payoutInr: number
  multiplier: number
  rtpPercent: number
  houseEdgePercent: number
  status: "active" | "cashed_out" | "busted" | "draw"
  // Fairness audit fields
  seedId: string
  serverSeedHash: string
  clientSeed: string
  nonce: number
  // Mines-specific server-only fields (never return minePositions while active!)
  gridSize?: number
  mineCount?: number
  minePositions?: number[]
  revealedSafeTiles?: number[]
  hitMineTile?: number | null
  // Aviator reference
  aviatorRoundId?: string
  crashPoint?: number
  // Dice fields
  diceRoll?: number
  diceTarget?: number
  diceCondition?: DiceCondition
  // Coin flip fields
  coinChoice?: CoinSide
  coinResult?: CoinSide
  // Stone Paper Scissors multi-step streak fields
  rpsWins?: number
  rpsRounds?: RpsThrowEntry[]
  rpsChoice?: RpsMove
  rpsHouseMove?: RpsMove
  rpsOutcome?: RpsOutcome
  // Limbo fields
  limboTarget?: number
  limboCrashPoint?: number
  // Balloon (Pump) fields (balloonPopAt is server-only while active!)
  balloonDifficulty?: BalloonDifficulty
  balloonPumps?: number
  balloonPopCount?: number
  balloonPopAt?: number
  // Plinko fields
  plinkoRisk?: PlinkoRisk
  plinkoRows?: PlinkoRows
  plinkoBucket?: number
  plinkoPath?: number[]
  // Dragon Tower fields (towerBoard is server-only while active!)
  towerDifficulty?: TowerDifficulty
  towerCols?: number
  towerSafePerRow?: number
  towerFloor?: number
  towerBoard?: number[][]
  towerPicks?: number[]
  createdAt: Date
  settledAt: Date | null
}

export type AviatorPhase = "betting" | "flying" | "crashed"

export interface AviatorRoundDoc {
  _id: string
  roundNumber: number
  phase: AviatorPhase
  serverSeed: string
  serverSeedHash: string
  clientSalt: string
  rtpPercent: number
  houseEdgePercent: number
  crashPoint: number
  bettingEndsAt: Date
  flightStartedAt: Date
  expectedCrashAt: Date
  crashedAt: Date | null
  createdAt: Date
}

export interface AviatorBetDoc {
  _id: string
  roundId: string
  userId: string
  username: string
  idempotencyKey: string
  betAmountInr: number
  autoCashout: number | null
  status: "active" | "cashed_out" | "lost"
  cashoutMultiplier: number | null
  payoutInr: number
  cashedOutAt: Date | null
  createdAt: Date
}

export const SUPPORT_TOPICS = [
  "otp",
  "suspension",
  "withdrawal",
  "game",
  "account",
  "fairness",
  "other",
] as const

export type SupportTopic = (typeof SUPPORT_TOPICS)[number]
export type SupportThreadStatus = "open" | "resolved"
export type SupportSenderType = "user" | "admin" | "system"

export interface SupportThreadDoc {
  _id: string
  userId: string
  username: string
  email: string
  topic: SupportTopic
  status: SupportThreadStatus
  unreadForUser: number
  unreadForAdmin: number
  messageCount: number
  lastMessageAt: Date
  lastMessagePreview: string
  lastSenderType: SupportSenderType
  createdAt: Date
  updatedAt: Date
  resolvedAt: Date | null
  isGuest?: boolean
}

export interface SupportMessageDoc {
  _id: string
  threadId: string
  senderType: SupportSenderType
  senderId: string
  senderName: string
  body: string
  createdAt: Date
  readByUserAt: Date | null
  readByAdminAt: Date | null
}
