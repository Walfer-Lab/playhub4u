import { type ClientSession, type Db, MongoClient } from "mongodb"

const dbName = process.env.MONGODB_DB?.trim() || "playhub4u"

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
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    })
    globalThis._mongoClientPromise = client.connect()
  }

  return globalThis._mongoClientPromise
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ username: 1 }, { unique: true }),
    db
      .collection("users")
      .createIndex({ email: 1 }, { unique: true, sparse: true }),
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
    db.collection("ledger_entries").createIndex({ createdAt: -1 }),
    db
      .collection("daily_claims")
      .createIndex({ userId: 1, claimDate: 1 }, { unique: true }),
    db.collection("referrals").createIndex({ referredId: 1 }, { unique: true }),
    db.collection("referrals").createIndex({ referrerId: 1 }),
    db
      .collection("watch_logs")
      .createIndex({ userId: 1, videoId: 1 }, { unique: true }),
    db.collection("withdrawals").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("withdrawals").createIndex({ userId: 1, status: 1 }),
    db.collection("withdrawals").createIndex({ upiHash: 1 }),
    db
      .collection("affiliate_offers")
      .createIndex({ isActive: 1, createdAt: -1 }),
    db
      .collection("offer_clicks")
      .createIndex({ clickId: 1 }, { unique: true }),
    db
      .collection("offer_clicks")
      .createIndex({ userId: 1, createdAt: -1 }),
    db
      .collection("offer_clicks")
      .createIndex({ status: 1, updatedAt: -1 }),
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
  videosWatched: number
  watchSeconds: number
  surveysCompleted: number
  referralEarnings: number
  referredBy: string | null
  referralsCount: number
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
  | "cpx"
  | "bitlabs"
  | "torox"
  | "ayet"
  | "cuelinks"
  | "vcommission"
  | "admitad"
  | "mylead"
  | "affiliate"
  | "daily_streak"
  | "video"
  | "referral"
  | "withdrawal"
  | "withdrawal_refund"
  | "reversal"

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

export interface ReferralDoc {
  _id: string
  referrerId: string
  referredId: string
  rewardAmount: number
  status: string
  createdAt: Date
}

export interface VideoDoc {
  _id: string
  embedUrl: string
  durationSeconds: number
  isActive: boolean
  createdAt: Date
}

export interface WatchLogDoc {
  _id: string
  userId: string
  videoId: string
  watchedSeconds: number
  completed: boolean
  earnedAmount: number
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

export type AffiliateNetwork =
  | "cuelinks"
  | "vcommission"
  | "admitad"
  | "mylead"
  | "earnkaro"
  | "custom"

export interface AffiliateOfferDoc {
  _id: string
  title: string
  network: AffiliateNetwork
  category: string
  description: string
  steps: string[]
  trackingUrlTemplate: string // e.g. https://...&subid={click_id}
  grossPayoutInr: number
  userRewardInr: number
  verificationTime: string // e.g. "24–48 hrs"
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export type OfferClickStatus =
  | "clicked"
  | "pending_verification"
  | "credited"
  | "rejected"

export interface OfferClickDoc {
  _id: string
  clickId: string
  userId: string
  offerId: string
  offerTitle: string
  network: AffiliateNetwork
  expectedRewardInr: number
  grossPayoutInr: number
  ipHash: string
  fpHash: string | null
  status: OfferClickStatus
  userProofRef: string | null
  externalTxId: string | null
  creditedAmountInr: number
  rejectionReason: string | null
  createdAt: Date
  updatedAt: Date
}
