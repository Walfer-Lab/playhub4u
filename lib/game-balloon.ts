import crypto from "crypto"
import { getGameConfig } from "@/lib/game-config"
import {
  calculateBalloonMultiplier,
  deriveBalloonPopAt,
  getBalloonMaxSafePumps,
  getBalloonPopCount,
} from "@/lib/game-fairness"
import { getOrCreateActiveFairnessSeed } from "@/lib/game-fairness-db"
import { assertResponsibleToBet } from "@/lib/game-responsible"
import {
  type BalloonDifficulty,
  type GameRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type UserDoc,
  type UserFairnessSeedDoc,
  withMongoTx,
} from "@/lib/mongodb"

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

export function isValidBalloonDifficulty(
  val: string
): val is BalloonDifficulty {
  return val === "easy" || val === "medium" || val === "hard" || val === "expert"
}

export interface ActiveBalloonView {
  id: string
  difficulty: BalloonDifficulty
  popCount: number
  maxSafePumps: number
  betAmountInr: number
  pumps: number
  currentMultiplier: number
  nextMultiplier: number
  potentialPayoutInr: number
  canCashout: boolean
  serverSeedHash: string
  clientSeed: string
  nonce: number
}

function serializeActiveBalloonRound(
  doc: GameRoundDoc,
  maxPayoutInr: number
): ActiveBalloonView {
  const difficulty: BalloonDifficulty = doc.balloonDifficulty || "medium"
  const pumps = doc.balloonPumps || 0
  const maxSafePumps = getBalloonMaxSafePumps(difficulty)

  const currentMultiplier =
    pumps > 0
      ? calculateBalloonMultiplier({
          pumps,
          difficulty,
          rtpPercent: doc.rtpPercent,
        })
      : 1

  const nextMultiplier =
    pumps < maxSafePumps
      ? calculateBalloonMultiplier({
          pumps: pumps + 1,
          difficulty,
          rtpPercent: doc.rtpPercent,
        })
      : currentMultiplier

  const potentialPayoutInr =
    pumps > 0
      ? Math.min(maxPayoutInr, round2(doc.betAmountInr * currentMultiplier))
      : 0

  return {
    id: doc._id,
    difficulty,
    popCount: doc.balloonPopCount ?? getBalloonPopCount(difficulty),
    maxSafePumps,
    betAmountInr: doc.betAmountInr,
    pumps,
    currentMultiplier,
    nextMultiplier,
    potentialPayoutInr,
    canCashout: pumps >= 1,
    serverSeedHash: doc.serverSeedHash,
    clientSeed: doc.clientSeed,
    nonce: doc.nonce,
  }
}

export async function getBalloonStateForUser(userId: string) {
  const db = await getDb()
  const [user, config, seed, activeDoc, historyDocs] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne({ _id: userId }, { projection: { balance: 1, username: 1 } }),
    getGameConfig("balloon"),
    getOrCreateActiveFairnessSeed(userId),
    db
      .collection<GameRoundDoc>("game_rounds")
      .findOne({ userId, game: "balloon", status: "active" }),
    db
      .collection<GameRoundDoc>("game_rounds")
      .find({ userId, game: "balloon", status: { $ne: "active" } })
      .sort({ createdAt: -1 })
      .limit(12)
      .toArray(),
  ])

  return {
    username: user?.username || null,
    balance: round2(Number(user?.balance || 0)),
    config,
    seedInfo: {
      serverSeedHash: seed.serverSeedHash,
      clientSeed: seed.clientSeed,
      nonce: seed.nonce,
    },
    activeRound: activeDoc
      ? serializeActiveBalloonRound(activeDoc, config.maxPayoutInr)
      : null,
    history: historyDocs.map((h) => ({
      id: h._id,
      difficulty: h.balloonDifficulty || "medium",
      pumps: h.balloonPumps || 0,
      popAt: h.balloonPopAt ?? null,
      betAmountInr: h.betAmountInr,
      payoutInr: h.payoutInr,
      multiplier: h.multiplier,
      status: h.status,
      serverSeedHash: h.serverSeedHash,
      clientSeed: h.clientSeed,
      nonce: h.nonce,
      createdAt: h.createdAt.toISOString(),
    })),
  }
}

export async function startBalloonGame(params: {
  userId: string
  betAmountInr: number
  difficulty: BalloonDifficulty
  idempotencyKey?: string
}) {
  if (!isValidBalloonDifficulty(params.difficulty)) {
    return {
      ok: false as const,
      status: 400,
      error: "Difficulty must be 'easy', 'medium', 'hard', or 'expert'.",
    }
  }

  const config = await getGameConfig("balloon")
  if (!config.enabled) {
    return {
      ok: false as const,
      status: 503,
      error: "Balloon is currently paused by admin.",
    }
  }

  const bet = round2(params.betAmountInr)
  if (!Number.isFinite(bet) || bet < config.minBetInr || bet > config.maxBetInr) {
    return {
      ok: false as const,
      status: 400,
      error: `Bet must be between ₹${config.minBetInr} and ₹${config.maxBetInr}.`,
    }
  }

  const responsible = await assertResponsibleToBet({
    userId: params.userId,
    betAmountInr: bet,
  })
  if (!responsible.ok) {
    return {
      ok: false as const,
      status: responsible.status,
      error: responsible.error,
      code: responsible.code,
    }
  }

  return withMongoTx(async (db, session) => {
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    if (params.idempotencyKey) {
      const checks = await roundsCol
        .find(
          {
            userId: params.userId,
            $or: [
              { idempotencyKey: params.idempotencyKey },
              { game: "balloon", status: "active" },
            ],
          },
          { session }
        )
        .toArray()
      const replay = checks.find(
        (d) => d.idempotencyKey === params.idempotencyKey
      )
      if (replay) {
        const u = await usersCol.findOne(
          { _id: params.userId },
          { session, projection: { balance: 1 } }
        )
        return {
          ok: true as const,
          round: serializeActiveBalloonRound(replay, config.maxPayoutInr),
          newBalance: round2(Number(u?.balance || 0)),
        }
      }
      if (checks.some((d) => d.game === "balloon" && d.status === "active")) {
        return {
          ok: false as const,
          status: 409,
          error: "You already have an active Balloon round. Pump or cash out first.",
        }
      }
    } else {
      const existingActive = await roundsCol.findOne(
        { userId: params.userId, game: "balloon", status: "active" },
        { session, projection: { _id: 1 } }
      )
      if (existingActive) {
        return {
          ok: false as const,
          status: 409,
          error: "You already have an active Balloon round. Pump or cash out first.",
        }
      }
    }

    const seedsCol = db.collection<UserFairnessSeedDoc>("user_fairness_seeds")
    let seed = await seedsCol.findOneAndUpdate(
      { userId: params.userId, active: true },
      { $inc: { nonce: 1 } },
      { session, returnDocument: "after" }
    )
    if (!seed) {
      const created = await getOrCreateActiveFairnessSeed(params.userId, session)
      seed =
        (await seedsCol.findOneAndUpdate(
          { _id: created._id, active: true },
          { $inc: { nonce: 1 } },
          { session, returnDocument: "after" }
        )) || { ...created, nonce: created.nonce + 1 }
    }
    const roundNonce = Number(seed.nonce)

    const popAt = deriveBalloonPopAt({
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: roundNonce,
      difficulty: params.difficulty,
    })

    const prevUser = await usersCol.findOneAndUpdate(
      {
        _id: params.userId,
        status: { $ne: "suspended" },
        balance: { $gte: bet },
      },
      { $inc: { balance: -bet } },
      { session, returnDocument: "before", projection: { balance: 1 } }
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
    const roundId = crypto.randomUUID()
    const now = new Date()

    const roundDoc: GameRoundDoc = {
      _id: roundId,
      game: "balloon",
      userId: params.userId,
      ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
      betAmountInr: bet,
      payoutInr: 0,
      multiplier: 1,
      rtpPercent: config.rtpPercent,
      houseEdgePercent: config.houseEdgePercent,
      status: "active",
      seedId: seed._id,
      serverSeedHash: seed.serverSeedHash,
      clientSeed: seed.clientSeed,
      nonce: roundNonce,
      balloonDifficulty: params.difficulty,
      balloonPopCount: getBalloonPopCount(params.difficulty),
      balloonPumps: 0,
      balloonPopAt: popAt,
      createdAt: now,
      settledAt: null,
    }

    try {
      await roundsCol.insertOne(roundDoc, { session })
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        if (!session) {
          await usersCol.updateOne(
            { _id: params.userId },
            { $inc: { balance: bet } }
          )
        }
        return {
          ok: false as const,
          status: 409,
          error: "Duplicate bet request blocked.",
        }
      }
      throw err
    }

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "DEBIT",
        source: "game_balloon_bet",
        externalTxId: `balloon:bet:${roundId}`,
        description: `Balloon Bet (${params.difficulty.toUpperCase()})`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: bet,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId, difficulty: params.difficulty },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      round: serializeActiveBalloonRound(roundDoc, config.maxPayoutInr),
      newBalance: after,
      seedInfo: {
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: roundNonce,
      },
    }
  })
}

export async function pumpBalloon(params: { userId: string; roundId: string }) {
  const [config, db] = await Promise.all([getGameConfig("balloon"), getDb()])
  const roundsCol = db.collection<GameRoundDoc>("game_rounds")
  const usersCol = db.collection<UserDoc>("users")

  const [round, userBalanceDoc] = await Promise.all([
    roundsCol.findOne({
      _id: params.roundId,
      userId: params.userId,
      game: "balloon",
      status: "active",
    }),
    usersCol.findOne({ _id: params.userId }, { projection: { balance: 1 } }),
  ])

  if (!round) {
    return {
      ok: false as const,
      status: 404,
      error: "Active Balloon round not found.",
    }
  }

  const difficulty: BalloonDifficulty = round.balloonDifficulty || "medium"
  const currentPumps = round.balloonPumps || 0
  const nextPump = currentPumps + 1
  const maxSafePumps = getBalloonMaxSafePumps(difficulty)

  let popAt = round.balloonPopAt
  if (popAt === undefined || popAt === null) {
    const seed = await db
      .collection<UserFairnessSeedDoc>("user_fairness_seeds")
      .findOne({ _id: round.seedId })
    popAt = seed
      ? deriveBalloonPopAt({
          serverSeed: seed.serverSeed,
          clientSeed: round.clientSeed,
          nonce: round.nonce,
          difficulty,
        })
      : 1
  }

  const now = new Date()
  const knownBalance = round2(Number(userBalanceDoc?.balance || 0))

  // Pop condition: single atomic update (no wallet change)
  if (nextPump >= popAt) {
    const busted = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        balloonPumps: currentPumps,
      },
      {
        $set: {
          balloonPumps: nextPump,
          status: "busted",
          multiplier: 0,
          payoutInr: 0,
          settledAt: now,
        },
      },
      { returnDocument: "after" }
    )

    if (!busted) {
      return {
        ok: false as const,
        status: 409,
        error: "Pump already processed or round settled.",
      }
    }

    return {
      ok: true as const,
      outcome: "popped" as const,
      settled: true,
      popAt,
      pumps: nextPump,
      round: null,
      settledRound: {
        id: busted._id,
        difficulty,
        pumps: nextPump,
        popAt,
        betAmountInr: busted.betAmountInr,
        payoutInr: 0,
        multiplier: 0,
        status: "busted" as const,
        serverSeedHash: busted.serverSeedHash,
        clientSeed: busted.clientSeed,
        nonce: busted.nonce,
        createdAt: busted.createdAt.toISOString(),
      },
      newBalance: knownBalance,
    }
  }

  const nextMult = calculateBalloonMultiplier({
    pumps: nextPump,
    difficulty,
    rtpPercent: round.rtpPercent,
  })

  // Safe non-terminal pump: single atomic update (no wallet/ledger change)
  if (nextPump < maxSafePumps) {
    const updated = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        balloonPumps: currentPumps,
      },
      {
        $set: {
          balloonPumps: nextPump,
          multiplier: nextMult,
        },
      },
      { returnDocument: "after" }
    )

    if (!updated) {
      return {
        ok: false as const,
        status: 409,
        error: "Pump already processed or round settled.",
      }
    }

    return {
      ok: true as const,
      outcome: "safe" as const,
      settled: false,
      pumps: nextPump,
      round: serializeActiveBalloonRound(updated, config.maxPayoutInr),
      settledRound: null,
      newBalance: knownBalance,
    }
  }

  // Max safe pumps cleared -> atomic transaction to credit payout & record ledger
  return withMongoTx(async (txDb, session) => {
    const txRoundsCol = txDb.collection<GameRoundDoc>("game_rounds")
    const txUsersCol = txDb.collection<UserDoc>("users")
    const ledgerCol = txDb.collection<LedgerEntryDoc>("ledger_entries")

    const payoutInr = Math.min(
      config.maxPayoutInr,
      round2(round.betAmountInr * nextMult)
    )

    const settledDoc = await txRoundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        balloonPumps: currentPumps,
      },
      {
        $set: {
          balloonPumps: nextPump,
          status: "cashed_out",
          multiplier: nextMult,
          payoutInr,
          settledAt: now,
        },
      },
      { session, returnDocument: "after" }
    )

    if (!settledDoc) {
      return {
        ok: false as const,
        status: 409,
        error: "Pump already processed or round settled.",
      }
    }

    const prevUser = await txUsersCol.findOneAndUpdate(
      { _id: params.userId, status: { $ne: "suspended" } },
      { $inc: { balance: payoutInr, totalEarned: payoutInr } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )
    if (!prevUser) {
      return {
        ok: false as const,
        status: 403,
        error: "Account cannot receive payouts.",
      }
    }

    const before = round2(Number(prevUser.balance || 0))
    const after = round2(before + payoutInr)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "CREDIT",
        source: "game_balloon_win",
        externalTxId: `balloon:win:${round._id}`,
        description: `Balloon Max Pump Win (${nextPumpsLabel(nextPump)}, ${nextMult.toFixed(2)}x)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: payoutInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId: round._id, pumps: nextPump, multiplier: nextMult },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      outcome: "cleared" as const,
      settled: true,
      popAt,
      pumps: nextPump,
      round: null,
      settledRound: {
        id: settledDoc._id,
        difficulty,
        pumps: nextPump,
        popAt,
        betAmountInr: settledDoc.betAmountInr,
        payoutInr,
        multiplier: nextMult,
        status: "cashed_out" as const,
        serverSeedHash: settledDoc.serverSeedHash,
        clientSeed: settledDoc.clientSeed,
        nonce: settledDoc.nonce,
        createdAt: settledDoc.createdAt.toISOString(),
      },
      newBalance: after,
    }
  })
}

function nextPumpsLabel(n: number): string {
  return `${n} pump${n === 1 ? "" : "s"}`
}

export async function cashoutBalloon(params: {
  userId: string
  roundId: string
}) {
  const config = await getGameConfig("balloon")

  return withMongoTx(async (db, session) => {
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const round = await roundsCol.findOne(
      {
        _id: params.roundId,
        userId: params.userId,
        game: "balloon",
        status: "active",
      },
      { session }
    )

    if (!round) {
      return {
        ok: false as const,
        status: 404,
        error: "Active Balloon round not found.",
      }
    }

    const pumps = round.balloonPumps || 0
    if (pumps < 1) {
      return {
        ok: false as const,
        status: 400,
        error: "Pump the balloon at least once before cashing out.",
      }
    }

    const difficulty: BalloonDifficulty = round.balloonDifficulty || "medium"
    const mult = calculateBalloonMultiplier({
      pumps,
      difficulty,
      rtpPercent: round.rtpPercent,
    })
    const payoutInr = Math.min(
      config.maxPayoutInr,
      round2(round.betAmountInr * mult)
    )
    const now = new Date()

    const settledDoc = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        game: "balloon",
        status: "active",
        balloonPumps: pumps,
      },
      {
        $set: {
          status: "cashed_out",
          multiplier: mult,
          payoutInr,
          settledAt: now,
        },
      },
      { session, returnDocument: "after" }
    )

    if (!settledDoc) {
      return {
        ok: false as const,
        status: 409,
        error: "Round already settled.",
      }
    }

    const prevUser = await usersCol.findOneAndUpdate(
      { _id: params.userId, status: { $ne: "suspended" } },
      { $inc: { balance: payoutInr, totalEarned: payoutInr } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )

    if (!prevUser) {
      return {
        ok: false as const,
        status: 403,
        error: "Account cannot receive payouts.",
      }
    }

    const before = round2(Number(prevUser.balance || 0))
    const after = round2(before + payoutInr)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "CREDIT",
        source: "game_balloon_win",
        externalTxId: `balloon:win:${round._id}`,
        description: `Balloon Cashout (${nextPumpsLabel(pumps)}, ${mult.toFixed(2)}x)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: payoutInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId: round._id, pumps, multiplier: mult },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      newBalance: after,
      settledRound: {
        id: settledDoc._id,
        difficulty,
        pumps,
        popAt: settledDoc.balloonPopAt ?? null,
        betAmountInr: settledDoc.betAmountInr,
        payoutInr,
        multiplier: mult,
        status: "cashed_out" as const,
        serverSeedHash: settledDoc.serverSeedHash,
        clientSeed: settledDoc.clientSeed,
        nonce: settledDoc.nonce,
        createdAt: settledDoc.createdAt.toISOString(),
      },
    }
  })
}
