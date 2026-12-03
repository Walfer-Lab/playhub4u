import crypto from "crypto"
import { maskUsername } from "@/lib/earn"
import { getGameConfig } from "@/lib/game-config"
import {
  deriveAviatorCrashPoint,
  elapsedMsForMultiplier,
  generateDefaultClientSeed,
  generateServerSeed,
  multiplierAtElapsedMs,
  sha256Hex,
} from "@/lib/game-fairness"
import { assertResponsibleToBet } from "@/lib/game-responsible"
import {
  type AviatorBetDoc,
  type AviatorRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type UserDoc,
  withMongoTx,
} from "@/lib/mongodb"

const BETTING_WINDOW_MS = 6000
const CRASH_COOLDOWN_MS = 3500
const RECENT_ROUNDS_CACHE_MS = 3000

declare global {
  var _aviatorRecentCache:
    | { items: AviatorRoundDoc[]; expiresAt: number }
    | undefined
  var _aviatorAdvanceInflight:
    | Promise<{ round: AviatorRoundDoc; nowMs: number }>
    | undefined
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  )
}

async function createNextAviatorRound(roundNumber: number): Promise<AviatorRoundDoc> {
  const db = await getDb()
  const roundsCol = db.collection<AviatorRoundDoc>("aviator_rounds")
  const config = await getGameConfig("aviator")

  const now = Date.now()
  const serverSeed = generateServerSeed()
  const clientSalt = generateDefaultClientSeed()
  const crashPoint = deriveAviatorCrashPoint({
    serverSeed,
    clientSalt,
    rtpPercent: config.rtpPercent,
  })

  const bettingEndsAt = new Date(now + BETTING_WINDOW_MS)
  const flightStartedAt = bettingEndsAt
  const flightDurationMs = elapsedMsForMultiplier(crashPoint)
  const expectedCrashAt = new Date(flightStartedAt.getTime() + flightDurationMs)

  const doc: AviatorRoundDoc = {
    _id: `aviator_${roundNumber}`,
    roundNumber,
    phase: "betting",
    serverSeed,
    serverSeedHash: sha256Hex(serverSeed),
    clientSalt,
    rtpPercent: config.rtpPercent,
    houseEdgePercent: config.houseEdgePercent,
    crashPoint,
    bettingEndsAt,
    flightStartedAt,
    expectedCrashAt,
    crashedAt: null,
    createdAt: new Date(now),
  }

  try {
    await roundsCol.insertOne(doc)
    return doc
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const existing = await roundsCol.findOne({ _id: doc._id })
      if (existing) return existing
    }
    throw err
  }
}

async function settleAviatorBetWin(params: {
  betId: string
  userId: string
  roundId: string
  multiplier: number
  maxPayoutInr: number
  knownBetAmountInr?: number
}): Promise<{ ok: true; payoutInr: number; newBalance: number } | { ok: false }> {
  return withMongoTx(async (db, session) => {
    const betsCol = db.collection<AviatorBetDoc>("aviator_bets")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    let betAmountInr = params.knownBetAmountInr
    if (betAmountInr === undefined) {
      const locked = await betsCol.findOne(
        { _id: params.betId, userId: params.userId, status: "active" },
        { session, projection: { betAmountInr: 1 } }
      )
      if (!locked) return { ok: false }
      betAmountInr = locked.betAmountInr
    }

    const payout = Math.min(
      params.maxPayoutInr,
      round2(betAmountInr * params.multiplier)
    )
    const now = new Date()

    const settled = await betsCol.findOneAndUpdate(
      { _id: params.betId, userId: params.userId, status: "active" },
      {
        $set: {
          status: "cashed_out",
          cashoutMultiplier: params.multiplier,
          payoutInr: payout,
          cashedOutAt: now,
        },
      },
      { session, returnDocument: "after", projection: { _id: 1, betAmountInr: 1 } }
    )

    if (!settled) return { ok: false }

    const prevUser = await usersCol.findOneAndUpdate(
      { _id: params.userId },
      { $inc: { balance: payout } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )
    const before = round2(Number(prevUser?.balance || 0))
    const after = round2(before + payout)

    try {
      await ledgerCol.insertOne(
        {
          _id: crypto.randomUUID(),
          userId: params.userId,
          direction: "CREDIT",
          source: "game_aviator_win",
          externalTxId: `aviator:win:${settled._id}`,
          description: `Aviator Cashout (${params.multiplier.toFixed(2)}x)`,
          grossUsd: 0,
          grossInr: 0,
          platformProfitInr: round2(settled.betAmountInr - payout),
          amountInr: payout,
          balanceBefore: before,
          balanceAfter: after,
          status: "completed",
          metadata: {
            roundId: params.roundId,
            betId: settled._id,
            multiplier: params.multiplier,
          },
          createdAt: now,
        },
        { session }
      )
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err
    }

    return { ok: true, payoutInr: payout, newBalance: after }
  })
}

async function settleRoundOnCrash(
  round: AviatorRoundDoc,
  maxPayoutInr: number
): Promise<void> {
  const db = await getDb()
  const betsCol = db.collection<AviatorBetDoc>("aviator_bets")
  const activeBets = await betsCol
    .find({ roundId: round._id, status: "active" })
    .toArray()

  for (const bet of activeBets) {
    if (
      bet.autoCashout !== null &&
      bet.autoCashout >= 1.01 &&
      bet.autoCashout <= round.crashPoint
    ) {
      await settleAviatorBetWin({
        betId: bet._id,
        userId: bet.userId,
        roundId: round._id,
        multiplier: bet.autoCashout,
        maxPayoutInr,
      })
    } else {
      await betsCol.updateOne(
        { _id: bet._id, status: "active" },
        { $set: { status: "lost" } }
      )
    }
  }
}

async function runAdvanceAndGetCurrentRound(maxPayoutInr: number): Promise<{
  round: AviatorRoundDoc
  nowMs: number
}> {
  const db = await getDb()
  const roundsCol = db.collection<AviatorRoundDoc>("aviator_rounds")

  let latest = await roundsCol
    .find({})
    .sort({ roundNumber: -1 })
    .limit(1)
    .next()

  if (!latest) {
    latest = await createNextAviatorRound(1)
  }

  let nowMs = Date.now()
  let transitionedToCrash = false

  if (
    latest.phase === "betting" &&
    nowMs >= latest.flightStartedAt.getTime()
  ) {
    if (latest.crashPoint <= 1.0 || nowMs >= latest.expectedCrashAt.getTime()) {
      const crashed = await roundsCol.findOneAndUpdate(
        { _id: latest._id, phase: "betting" },
        { $set: { phase: "crashed", crashedAt: latest.expectedCrashAt } },
        { returnDocument: "after" }
      )
      if (crashed) {
        latest = crashed
        transitionedToCrash = true
        globalThis._aviatorRecentCache = undefined
        await settleRoundOnCrash(latest, maxPayoutInr)
      } else {
        latest = (await roundsCol.findOne({ _id: latest._id })) || latest
      }
    } else {
      const flying = await roundsCol.findOneAndUpdate(
        { _id: latest._id, phase: "betting" },
        { $set: { phase: "flying" } },
        { returnDocument: "after" }
      )
      latest = flying || (await roundsCol.findOne({ _id: latest._id })) || latest
    }
  } else if (
    latest.phase === "flying" &&
    nowMs >= latest.expectedCrashAt.getTime()
  ) {
    const crashed = await roundsCol.findOneAndUpdate(
      { _id: latest._id, phase: "flying" },
      { $set: { phase: "crashed", crashedAt: latest.expectedCrashAt } },
      { returnDocument: "after" }
    )
    if (crashed) {
      latest = crashed
      transitionedToCrash = true
      globalThis._aviatorRecentCache = undefined
      await settleRoundOnCrash(latest, maxPayoutInr)
    } else {
      latest = (await roundsCol.findOne({ _id: latest._id })) || latest
    }
  }

  if (latest.phase === "crashed") {
    if (!transitionedToCrash) {
      // Ensure any leftover active bets on a previously crashed round settle once cleanly
      const activeCount = await db
        .collection<AviatorBetDoc>("aviator_bets")
        .countDocuments({ roundId: latest._id, status: "active" })
      if (activeCount > 0) {
        await settleRoundOnCrash(latest, maxPayoutInr)
      }
    }
    const crashedTime = (latest.crashedAt || latest.expectedCrashAt).getTime()
    if (nowMs >= crashedTime + CRASH_COOLDOWN_MS) {
      latest = await createNextAviatorRound(latest.roundNumber + 1)
      nowMs = Date.now()
    }
  }

  return { round: latest, nowMs }
}

export async function advanceAndGetCurrentRound(maxPayoutInr: number): Promise<{
  round: AviatorRoundDoc
  nowMs: number
}> {
  if (!globalThis._aviatorAdvanceInflight) {
    globalThis._aviatorAdvanceInflight = runAdvanceAndGetCurrentRound(
      maxPayoutInr
    ).finally(() => {
      globalThis._aviatorAdvanceInflight = undefined
    })
  }
  return globalThis._aviatorAdvanceInflight
}

export async function getAviatorStateForUser(userId: string) {
  const db = await getDb()
  const config = await getGameConfig("aviator")
  const { round, nowMs } = await advanceAndGetCurrentRound(config.maxPayoutInr)

  const elapsedMs =
    round.phase === "flying"
      ? Math.max(0, nowMs - round.flightStartedAt.getTime())
      : 0

  const currentMultiplier =
    round.phase === "crashed"
      ? round.crashPoint
      : round.phase === "flying"
        ? Math.min(round.crashPoint, multiplierAtElapsedMs(elapsedMs))
        : 1.0

  // Process any qualifying mid-flight auto-cashouts cleanly
  if (round.phase === "flying" && currentMultiplier >= 1.01) {
    const dueAutoBets = await db
      .collection<AviatorBetDoc>("aviator_bets")
      .find({
        roundId: round._id,
        status: "active",
        autoCashout: { $ne: null, $lte: Math.min(currentMultiplier, round.crashPoint) },
      })
      .toArray()

    for (const b of dueAutoBets) {
      if (b.autoCashout && b.autoCashout <= round.crashPoint) {
        await settleAviatorBetWin({
          betId: b._id,
          userId: b.userId,
          roundId: round._id,
          multiplier: b.autoCashout,
          maxPayoutInr: config.maxPayoutInr,
        })
      }
    }
  }

  const recentCache = globalThis._aviatorRecentCache
  const useRecentCache = Boolean(recentCache && recentCache.expiresAt > Date.now())

  const [user, roundBets, recentCrashed, myHistory] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne({ _id: userId }, { projection: { username: 1, balance: 1 } }),
    db
      .collection<AviatorBetDoc>("aviator_bets")
      .find({ roundId: round._id })
      .sort({ betAmountInr: -1 })
      .limit(20)
      .toArray(),
    useRecentCache
      ? Promise.resolve(recentCache!.items)
      : db
          .collection<AviatorRoundDoc>("aviator_rounds")
          .find({ phase: "crashed" })
          .sort({ roundNumber: -1 })
          .limit(18)
          .toArray()
          .then((items) => {
            globalThis._aviatorRecentCache = {
              items,
              expiresAt: Date.now() + RECENT_ROUNDS_CACHE_MS,
            }
            return items
          }),
    db
      .collection<AviatorBetDoc>("aviator_bets")
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray(),
  ])

  const myBetDoc = roundBets.find((b) => b.userId === userId) || null

  return {
    balance: round2(Number(user?.balance || 0)),
    username: user?.username || null,
    config,
    round: {
      id: round._id,
      roundNumber: round.roundNumber,
      phase: round.phase,
      serverNowMs: nowMs,
      bettingRemainingMs:
        round.phase === "betting"
          ? Math.max(0, round.bettingEndsAt.getTime() - nowMs)
          : 0,
      elapsedMs,
      currentMultiplier,
      rtpPercent: round.rtpPercent,
      houseEdgePercent: round.houseEdgePercent,
      serverSeedHash: round.serverSeedHash,
      clientSalt: round.clientSalt,
      // Strictly ONLY reveal crashPoint & serverSeed AFTER the round has crashed
      crashPoint: round.phase === "crashed" ? round.crashPoint : null,
      serverSeed: round.phase === "crashed" ? round.serverSeed : null,
    },
    myBet: myBetDoc
      ? {
          id: myBetDoc._id,
          betAmountInr: myBetDoc.betAmountInr,
          autoCashout: myBetDoc.autoCashout,
          status: myBetDoc.status,
          cashoutMultiplier: myBetDoc.cashoutMultiplier,
          payoutInr: myBetDoc.payoutInr,
        }
      : null,
    liveBets: roundBets.map((b) => ({
      id: b._id,
      user: maskUsername(b.username),
      betAmountInr: b.betAmountInr,
      status: b.status,
      cashoutMultiplier: b.cashoutMultiplier,
      payoutInr: b.payoutInr,
    })),
    recentRounds: recentCrashed.map((r) => ({
      id: r._id,
      roundNumber: r.roundNumber,
      crashPoint: r.crashPoint,
      rtpPercent: r.rtpPercent,
      serverSeedHash: r.serverSeedHash,
      serverSeed: r.serverSeed,
      clientSalt: r.clientSalt,
    })),
    myHistory: myHistory.map((b) => ({
      id: b._id,
      roundId: b.roundId,
      betAmountInr: b.betAmountInr,
      autoCashout: b.autoCashout,
      status: b.status,
      cashoutMultiplier: b.cashoutMultiplier,
      payoutInr: b.payoutInr,
      createdAt: b.createdAt.toISOString(),
    })),
  }
}

export async function placeAviatorBet(params: {
  userId: string
  betAmountInr: number
  autoCashout?: number | null
  idempotencyKey?: string
}) {
  const config = await getGameConfig("aviator")
  if (!config.enabled) {
    return { ok: false as const, status: 503, error: "Aviator is currently paused." }
  }

  const bet = round2(params.betAmountInr)
  if (!Number.isFinite(bet) || bet < config.minBetInr || bet > config.maxBetInr) {
    return {
      ok: false as const,
      status: 400,
      error: `Bet must be between ₹${config.minBetInr} and ₹${config.maxBetInr}.`,
    }
  }

  let autoCashout: number | null = null
  if (
    params.autoCashout !== undefined &&
    params.autoCashout !== null &&
    Number(params.autoCashout) > 0
  ) {
    const val = Math.floor(Number(params.autoCashout) * 100) / 100
    if (!Number.isFinite(val) || val < 1.01 || val > 1000) {
      return {
        ok: false as const,
        status: 400,
        error: "Auto cash-out must be between 1.01x and 1000x.",
      }
    }
    autoCashout = val
  }

  const [responsible, roundState] = await Promise.all([
    assertResponsibleToBet({
      userId: params.userId,
      betAmountInr: bet,
    }),
    advanceAndGetCurrentRound(config.maxPayoutInr),
  ])
  if (!responsible.ok) {
    return {
      ok: false as const,
      status: responsible.status,
      error: responsible.error,
      code: responsible.code,
    }
  }

  const { round, nowMs } = roundState
  if (round.phase !== "betting" || nowMs >= round.bettingEndsAt.getTime()) {
    return {
      ok: false as const,
      status: 409,
      error: "Flight already launched! Wait for the next round countdown.",
    }
  }

  return withMongoTx(async (db, session) => {
    const betsCol = db.collection<AviatorBetDoc>("aviator_bets")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const prevUser = await usersCol.findOneAndUpdate(
      {
        _id: params.userId,
        status: { $ne: "suspended" },
        balance: { $gte: bet },
      },
      { $inc: { balance: -bet } },
      {
        session,
        returnDocument: "before",
        projection: { balance: 1, username: 1 },
      }
    )

    if (!prevUser) {
      return {
        ok: false as const,
        status: 400,
        error: "Insufficient wallet balance for this bet.",
      }
    }

    const before = round2(Number(prevUser.balance || 0))
    const after = round2(before - bet)
    const betId = crypto.randomUUID()
    const now = new Date()

    const betDoc: AviatorBetDoc = {
      _id: betId,
      roundId: round._id,
      userId: params.userId,
      username: prevUser.username,
      idempotencyKey: params.idempotencyKey || betId,
      betAmountInr: bet,
      autoCashout,
      status: "active",
      cashoutMultiplier: null,
      payoutInr: 0,
      cashedOutAt: null,
      createdAt: now,
    }

    try {
      await betsCol.insertOne(betDoc, { session })
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return {
          ok: false as const,
          status: 409,
          error: "Bet already placed on this round.",
        }
      }
      throw err
    }

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "DEBIT",
        source: "game_aviator_bet",
        externalTxId: `aviator:bet:${betId}`,
        description: `Aviator Flight #${round.roundNumber} Bet`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: bet,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: {
          roundId: round._id,
          roundNumber: round.roundNumber,
          autoCashout,
        },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      bet: {
        id: betDoc._id,
        betAmountInr: betDoc.betAmountInr,
        autoCashout: betDoc.autoCashout,
        status: betDoc.status,
      },
      newBalance: after,
    }
  })
}

export async function manualCashoutAviator(params: { userId: string }) {
  const [config, db] = await Promise.all([getGameConfig("aviator"), getDb()])
  const { round, nowMs } = await advanceAndGetCurrentRound(config.maxPayoutInr)

  if (round.phase !== "flying") {
    return {
      ok: false as const,
      status: 409,
      error:
        round.phase === "crashed"
          ? `Plane already crashed at ${round.crashPoint.toFixed(2)}x!`
          : "Wait for takeoff before cashing out.",
    }
  }

  if (nowMs >= round.expectedCrashAt.getTime()) {
    return {
      ok: false as const,
      status: 409,
      error: `Plane crashed at ${round.crashPoint.toFixed(2)}x!`,
    }
  }

  const activeBet = await db
    .collection<AviatorBetDoc>("aviator_bets")
    .findOne(
      { roundId: round._id, userId: params.userId, status: "active" },
      { projection: { _id: 1, betAmountInr: 1 } }
    )

  if (!activeBet) {
    return {
      ok: false as const,
      status: 404,
      error: "No active bet on this flight.",
    }
  }

  const elapsedMs = Math.max(0, nowMs - round.flightStartedAt.getTime())
  const serverMult = Math.min(
    round.crashPoint,
    multiplierAtElapsedMs(elapsedMs)
  )

  if (serverMult < 1.01) {
    return {
      ok: false as const,
      status: 400,
      error: "Minimum cashout is 1.01x.",
    }
  }

  const settled = await settleAviatorBetWin({
    betId: activeBet._id,
    userId: params.userId,
    roundId: round._id,
    multiplier: serverMult,
    maxPayoutInr: config.maxPayoutInr,
    knownBetAmountInr: activeBet.betAmountInr,
  })

  if (!settled.ok) {
    return {
      ok: false as const,
      status: 409,
      error: "Bet already settled.",
    }
  }

  return {
    ok: true as const,
    cashoutMultiplier: serverMult,
    payoutInr: settled.payoutInr,
    newBalance: settled.newBalance,
  }
}
