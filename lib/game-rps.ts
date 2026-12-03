import crypto from "crypto"
import { getGameConfig } from "@/lib/game-config"
import {
  calculateRpsMultiplier,
  deriveRpsMove,
  evaluateRps,
} from "@/lib/game-fairness"
import { getOrCreateActiveFairnessSeed } from "@/lib/game-fairness-db"
import { assertResponsibleToBet } from "@/lib/game-responsible"
import {
  type GameRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type RpsMove,
  type RpsThrowEntry,
  type UserDoc,
  type UserFairnessSeedDoc,
  withMongoTx,
} from "@/lib/mongodb"

export const MAX_RPS_WINS = 10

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

export interface ActiveRpsView {
  id: string
  betAmountInr: number
  wins: number
  rounds: RpsThrowEntry[]
  currentMultiplier: number
  nextMultiplier: number
  potentialPayoutInr: number
  canCashout: boolean
  serverSeedHash: string
  clientSeed: string
  nonce: number
}

function serializeActiveRpsRound(
  doc: GameRoundDoc,
  maxPayoutInr: number
): ActiveRpsView {
  const wins = doc.rpsWins || 0
  const currentMultiplier =
    wins > 0
      ? calculateRpsMultiplier({ wins, rtpPercent: doc.rtpPercent })
      : 1
  const nextMultiplier = calculateRpsMultiplier({
    wins: wins + 1,
    rtpPercent: doc.rtpPercent,
  })
  const potentialPayoutInr =
    wins > 0
      ? Math.min(maxPayoutInr, round2(doc.betAmountInr * currentMultiplier))
      : 0

  return {
    id: doc._id,
    betAmountInr: doc.betAmountInr,
    wins,
    rounds: doc.rpsRounds || [],
    currentMultiplier,
    nextMultiplier,
    potentialPayoutInr,
    canCashout: wins >= 1,
    serverSeedHash: doc.serverSeedHash,
    clientSeed: doc.clientSeed,
    nonce: doc.nonce,
  }
}

export async function getRpsStateForUser(userId: string) {
  const db = await getDb()
  const [user, config, seed, activeDoc, historyDocs] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne({ _id: userId }, { projection: { balance: 1, username: 1 } }),
    getGameConfig("rps"),
    getOrCreateActiveFairnessSeed(userId),
    db
      .collection<GameRoundDoc>("game_rounds")
      .findOne({ userId, game: "rps", status: "active" }),
    db
      .collection<GameRoundDoc>("game_rounds")
      .find({ userId, game: "rps", status: { $ne: "active" } })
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
      ? serializeActiveRpsRound(activeDoc, config.maxPayoutInr)
      : null,
    history: historyDocs.map((h) => ({
      id: h._id,
      betAmountInr: h.betAmountInr,
      payoutInr: h.payoutInr,
      multiplier: h.multiplier,
      status: h.status,
      wins: h.rpsWins ?? (h.rpsOutcome === "win" ? 1 : 0),
      rounds: h.rpsRounds || [],
      serverSeedHash: h.serverSeedHash,
      clientSeed: h.clientSeed,
      nonce: h.nonce,
      createdAt: h.createdAt.toISOString(),
    })),
  }
}

export async function startRpsGame(params: {
  userId: string
  betAmountInr: number
  idempotencyKey?: string
}) {
  const config = await getGameConfig("rps")
  if (!config.enabled) {
    return {
      ok: false as const,
      status: 503,
      error: "Stone Paper Scissors is currently paused by admin.",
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
      const replay = await roundsCol.findOne(
        { idempotencyKey: params.idempotencyKey, userId: params.userId },
        { session }
      )
      if (replay) {
        const u = await usersCol.findOne(
          { _id: params.userId },
          { session, projection: { balance: 1 } }
        )
        return {
          ok: true as const,
          round: serializeActiveRpsRound(replay, config.maxPayoutInr),
          newBalance: round2(Number(u?.balance || 0)),
        }
      }
    }

    const existingActive = await roundsCol.findOne(
      { userId: params.userId, game: "rps", status: "active" },
      { session, projection: { _id: 1 } }
    )
    if (existingActive) {
      return {
        ok: false as const,
        status: 409,
        error:
          "You already have an active Stone Paper Scissors streak. Play or cash out first.",
      }
    }

    const userCheck = await usersCol.findOne(
      { _id: params.userId },
      { session, projection: { balance: 1, status: 1 } }
    )
    if (!userCheck) {
      return { ok: false as const, status: 401, error: "Account not found." }
    }
    if (userCheck.status === "suspended") {
      return {
        ok: false as const,
        status: 403,
        error: "Your account is suspended from placing bets.",
      }
    }
    if (round2(Number(userCheck.balance || 0)) < bet) {
      return {
        ok: false as const,
        status: 400,
        error: "Insufficient wallet balance for this bet.",
      }
    }

    const seed = await getOrCreateActiveFairnessSeed(params.userId, session)
    const updatedSeed = await db
      .collection<UserFairnessSeedDoc>("user_fairness_seeds")
      .findOneAndUpdate(
        { _id: seed._id, active: true },
        { $inc: { nonce: 1 } },
        { session, returnDocument: "after" }
      )
    const roundNonce = Number(updatedSeed?.nonce ?? seed.nonce + 1)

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
      game: "rps",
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
      rpsWins: 0,
      rpsRounds: [],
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
        source: "game_rps_bet",
        externalTxId: `rps:bet:${roundId}`,
        description: "Stone Paper Scissors Streak Bet",
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: bet,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      round: serializeActiveRpsRound(roundDoc, config.maxPayoutInr),
      newBalance: after,
      seedInfo: {
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: roundNonce,
      },
    }
  })
}

export async function playRpsThrow(params: {
  userId: string
  roundId: string
  choice: RpsMove
}) {
  if (
    params.choice !== "stone" &&
    params.choice !== "paper" &&
    params.choice !== "scissors"
  ) {
    return {
      ok: false as const,
      status: 400,
      error: "Move must be 'stone', 'paper', or 'scissors'.",
    }
  }

  const config = await getGameConfig("rps")

  return withMongoTx(async (db, session) => {
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const round = await roundsCol.findOne(
      {
        _id: params.roundId,
        userId: params.userId,
        game: "rps",
        status: "active",
      },
      { session }
    )

    if (!round) {
      return {
        ok: false as const,
        status: 404,
        error: "Active Stone Paper Scissors round not found.",
      }
    }

    const seed = await db
      .collection<UserFairnessSeedDoc>("user_fairness_seeds")
      .findOne({ _id: round.seedId }, { session })

    if (!seed) {
      return {
        ok: false as const,
        status: 500,
        error: "Round fairness seed unavailable.",
      }
    }

    const existingRounds = round.rpsRounds || []
    const stepIndex = existingRounds.length
    const currentWins = round.rpsWins || 0
    const houseMove = deriveRpsMove({
      serverSeed: seed.serverSeed,
      clientSeed: round.clientSeed,
      nonce: round.nonce,
      step: stepIndex,
    })
    const outcome = evaluateRps(params.choice, houseMove)
    const now = new Date()
    const stepGuardKey = `rpsRounds.${stepIndex}`

    if (outcome === "loss") {
      const entry: RpsThrowEntry = {
        step: stepIndex + 1,
        playerMove: params.choice,
        houseMove,
        outcome: "loss",
        multiplierAfter: 0,
      }
      const busted = await roundsCol.findOneAndUpdate(
        {
          _id: round._id,
          userId: params.userId,
          status: "active",
          [stepGuardKey]: { $exists: false },
        },
        {
          $push: { rpsRounds: entry },
          $set: {
            status: "busted",
            multiplier: 0,
            payoutInr: 0,
            rpsChoice: params.choice,
            rpsHouseMove: houseMove,
            rpsOutcome: "loss",
            settledAt: now,
          },
        },
        { session, returnDocument: "after" }
      )

      if (!busted) {
        return {
          ok: false as const,
          status: 409,
          error: "Throw already processed or round settled.",
        }
      }

      const u = await usersCol.findOne(
        { _id: params.userId },
        { session, projection: { balance: 1 } }
      )
      return {
        ok: true as const,
        throwOutcome: "loss" as const,
        settled: true,
        entry,
        round: null,
        settledRound: {
          id: busted._id,
          betAmountInr: busted.betAmountInr,
          payoutInr: 0,
          multiplier: 0,
          status: "busted" as const,
          wins: busted.rpsWins || 0,
          rounds: busted.rpsRounds || [],
          serverSeedHash: busted.serverSeedHash,
          clientSeed: busted.clientSeed,
          nonce: busted.nonce,
          createdAt: busted.createdAt.toISOString(),
        },
        newBalance: round2(Number(u?.balance || 0)),
      }
    }

    if (outcome === "draw") {
      const keptMult =
        currentWins > 0
          ? calculateRpsMultiplier({
              wins: currentWins,
              rtpPercent: round.rtpPercent,
            })
          : 1
      const entry: RpsThrowEntry = {
        step: stepIndex + 1,
        playerMove: params.choice,
        houseMove,
        outcome: "draw",
        multiplierAfter: keptMult,
      }

      const updated = await roundsCol.findOneAndUpdate(
        {
          _id: round._id,
          userId: params.userId,
          status: "active",
          [stepGuardKey]: { $exists: false },
        },
        {
          $push: { rpsRounds: entry },
          $set: {
            rpsChoice: params.choice,
            rpsHouseMove: houseMove,
            rpsOutcome: "draw",
          },
        },
        { session, returnDocument: "after" }
      )

      if (!updated) {
        return {
          ok: false as const,
          status: 409,
          error: "Throw already processed or round settled.",
        }
      }

      const u = await usersCol.findOne(
        { _id: params.userId },
        { session, projection: { balance: 1 } }
      )
      return {
        ok: true as const,
        throwOutcome: "draw" as const,
        settled: false,
        entry,
        round: serializeActiveRpsRound(updated, config.maxPayoutInr),
        settledRound: null,
        newBalance: round2(Number(u?.balance || 0)),
      }
    }

    // Win case: increment wins & calculate Stake-style progressive multiplier
    const nextWins = currentWins + 1
    const nextMultiplier = calculateRpsMultiplier({
      wins: nextWins,
      rtpPercent: round.rtpPercent,
    })
    const rawPayout = round2(round.betAmountInr * nextMultiplier)
    const autoSettle =
      rawPayout >= config.maxPayoutInr || nextWins >= MAX_RPS_WINS
    const entry: RpsThrowEntry = {
      step: stepIndex + 1,
      playerMove: params.choice,
      houseMove,
      outcome: "win",
      multiplierAfter: nextMultiplier,
    }

    if (autoSettle) {
      const payoutInr = Math.min(config.maxPayoutInr, rawPayout)
      const closed = await roundsCol.findOneAndUpdate(
        {
          _id: round._id,
          userId: params.userId,
          status: "active",
          [stepGuardKey]: { $exists: false },
        },
        {
          $push: { rpsRounds: entry },
          $set: {
            status: "cashed_out",
            rpsWins: nextWins,
            multiplier: nextMultiplier,
            payoutInr,
            rpsChoice: params.choice,
            rpsHouseMove: houseMove,
            rpsOutcome: "win",
            settledAt: now,
          },
        },
        { session, returnDocument: "after" }
      )

      if (!closed) {
        return {
          ok: false as const,
          status: 409,
          error: "Throw already processed or round settled.",
        }
      }

      const prevUser = await usersCol.findOneAndUpdate(
        { _id: params.userId },
        { $inc: { balance: payoutInr } },
        { session, returnDocument: "before", projection: { balance: 1 } }
      )
      const before = round2(Number(prevUser?.balance || 0))
      const after = round2(before + payoutInr)

      await ledgerCol.insertOne(
        {
          _id: crypto.randomUUID(),
          userId: params.userId,
          direction: "CREDIT",
          source: "game_rps_win",
          externalTxId: `rps:win:${round._id}`,
          description: `Stone Paper Scissors Max Streak (${nextWins}W • ${nextMultiplier.toFixed(2)}x)`,
          grossUsd: 0,
          grossInr: 0,
          platformProfitInr: round2(round.betAmountInr - payoutInr),
          amountInr: payoutInr,
          balanceBefore: before,
          balanceAfter: after,
          status: "completed",
          metadata: { roundId: round._id, wins: nextWins, multiplier: nextMultiplier },
          createdAt: now,
        },
        { session }
      )

      return {
        ok: true as const,
        throwOutcome: "win" as const,
        settled: true,
        entry,
        round: null,
        settledRound: {
          id: closed._id,
          betAmountInr: closed.betAmountInr,
          payoutInr,
          multiplier: nextMultiplier,
          status: "cashed_out" as const,
          wins: nextWins,
          rounds: closed.rpsRounds || [],
          serverSeedHash: closed.serverSeedHash,
          clientSeed: closed.clientSeed,
          nonce: closed.nonce,
          createdAt: closed.createdAt.toISOString(),
        },
        newBalance: after,
      }
    }

    const advanced = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        [stepGuardKey]: { $exists: false },
      },
      {
        $push: { rpsRounds: entry },
        $set: {
          rpsWins: nextWins,
          multiplier: nextMultiplier,
          rpsChoice: params.choice,
          rpsHouseMove: houseMove,
          rpsOutcome: "win",
        },
      },
      { session, returnDocument: "after" }
    )

    if (!advanced) {
      return {
        ok: false as const,
        status: 409,
        error: "Throw already processed or round settled.",
      }
    }

    const u = await usersCol.findOne(
      { _id: params.userId },
      { session, projection: { balance: 1 } }
    )
    return {
      ok: true as const,
      throwOutcome: "win" as const,
      settled: false,
      entry,
      round: serializeActiveRpsRound(advanced, config.maxPayoutInr),
      settledRound: null,
      newBalance: round2(Number(u?.balance || 0)),
    }
  })
}

export async function cashoutRpsGame(params: {
  userId: string
  roundId: string
}) {
  const config = await getGameConfig("rps")

  return withMongoTx(async (db, session) => {
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const preCheck = await roundsCol.findOne(
      {
        _id: params.roundId,
        userId: params.userId,
        game: "rps",
        status: "active",
      },
      { session }
    )

    if (!preCheck) {
      return {
        ok: false as const,
        status: 404,
        error: "Active Stone Paper Scissors round not found.",
      }
    }

    const wins = preCheck.rpsWins || 0
    if (wins < 1) {
      return {
        ok: false as const,
        status: 400,
        error: "Win at least 1 round before cashing out.",
      }
    }

    const mult = calculateRpsMultiplier({
      wins,
      rtpPercent: preCheck.rtpPercent,
    })
    const payoutInr = Math.min(
      config.maxPayoutInr,
      round2(preCheck.betAmountInr * mult)
    )
    const now = new Date()

    const settled = await roundsCol.findOneAndUpdate(
      {
        _id: preCheck._id,
        userId: params.userId,
        status: "active",
        rpsWins: { $gte: 1 },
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

    if (!settled) {
      return {
        ok: false as const,
        status: 409,
        error: "Round already settled.",
      }
    }

    const prevUser = await usersCol.findOneAndUpdate(
      { _id: params.userId },
      { $inc: { balance: payoutInr } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )
    const before = round2(Number(prevUser?.balance || 0))
    const after = round2(before + payoutInr)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "CREDIT",
        source: "game_rps_win",
        externalTxId: `rps:win:${settled._id}`,
        description: `Stone Paper Scissors Cash-out (${wins}W • ${mult.toFixed(2)}x)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: round2(settled.betAmountInr - payoutInr),
        amountInr: payoutInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId: settled._id, wins, multiplier: mult },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      settledRound: {
        id: settled._id,
        betAmountInr: settled.betAmountInr,
        payoutInr,
        multiplier: mult,
        status: "cashed_out" as const,
        wins,
        rounds: settled.rpsRounds || [],
        serverSeedHash: settled.serverSeedHash,
        clientSeed: settled.clientSeed,
        nonce: settled.nonce,
        createdAt: settled.createdAt.toISOString(),
      },
      newBalance: after,
    }
  })
}
