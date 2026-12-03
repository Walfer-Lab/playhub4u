import crypto from "crypto"
import { getGameConfig } from "@/lib/game-config"
import {
  calculateTowerMultiplier,
  deriveTowerBoard,
  getTowerSpec,
  isValidTowerDifficulty,
  TOWER_FLOORS,
} from "@/lib/game-fairness-extras"
import { getOrCreateActiveFairnessSeed } from "@/lib/game-fairness-db"
import { assertResponsibleToBet } from "@/lib/game-responsible"
import {
  type GameRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type TowerDifficulty,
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

export interface ActiveTowerView {
  id: string
  difficulty: TowerDifficulty
  cols: number
  safePerRow: number
  totalFloors: number
  currentFloor: number
  picks: number[]
  betAmountInr: number
  currentMultiplier: number
  nextMultiplier: number
  potentialPayoutInr: number
  canCashout: boolean
  serverSeedHash: string
  clientSeed: string
  nonce: number
}

function serializeActiveTowerRound(
  doc: GameRoundDoc,
  maxPayoutInr: number
): ActiveTowerView {
  const difficulty: TowerDifficulty = doc.towerDifficulty || "medium"
  const spec = getTowerSpec(difficulty)
  const floor = doc.towerFloor || 0
  const picks = doc.towerPicks || []
  const currentMultiplier =
    floor > 0
      ? calculateTowerMultiplier({
          floor,
          difficulty,
          rtpPercent: doc.rtpPercent,
        })
      : 1
  const nextMultiplier =
    floor < TOWER_FLOORS
      ? calculateTowerMultiplier({
          floor: floor + 1,
          difficulty,
          rtpPercent: doc.rtpPercent,
        })
      : currentMultiplier
  const potentialPayoutInr =
    floor > 0
      ? Math.min(maxPayoutInr, round2(doc.betAmountInr * currentMultiplier))
      : 0

  return {
    id: doc._id,
    difficulty,
    cols: doc.towerCols ?? spec.cols,
    safePerRow: doc.towerSafePerRow ?? spec.safeCount,
    totalFloors: TOWER_FLOORS,
    currentFloor: floor,
    picks,
    betAmountInr: doc.betAmountInr,
    currentMultiplier,
    nextMultiplier,
    potentialPayoutInr,
    canCashout: floor >= 1 && currentMultiplier >= 1.01,
    serverSeedHash: doc.serverSeedHash,
    clientSeed: doc.clientSeed,
    nonce: doc.nonce,
  }
}

export async function getTowerStateForUser(userId: string) {
  const db = await getDb()
  const [user, config, seed, activeDoc, historyDocs] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne({ _id: userId }, { projection: { balance: 1, username: 1 } }),
    getGameConfig("tower"),
    getOrCreateActiveFairnessSeed(userId),
    db
      .collection<GameRoundDoc>("game_rounds")
      .findOne({ userId, game: "tower", status: "active" }),
    db
      .collection<GameRoundDoc>("game_rounds")
      .find({ userId, game: "tower", status: { $ne: "active" } })
      .sort({ createdAt: -1 })
      .limit(15)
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
      ? serializeActiveTowerRound(activeDoc, config.maxPayoutInr)
      : null,
    history: historyDocs.map((h) => ({
      id: h._id,
      difficulty: h.towerDifficulty || "medium",
      cols: h.towerCols ?? getTowerSpec(h.towerDifficulty || "medium").cols,
      safePerRow:
        h.towerSafePerRow ??
        getTowerSpec(h.towerDifficulty || "medium").safeCount,
      floor: h.towerFloor || 0,
      picks: h.towerPicks || [],
      board: h.towerBoard || [],
      betAmountInr: h.betAmountInr,
      payoutInr: h.payoutInr,
      multiplier: h.multiplier,
      status: h.status,
      serverSeedHash: h.serverSeedHash,
      clientSeed: h.clientSeed,
      nonce: h.nonce,
      rtpPercent: h.rtpPercent,
      createdAt: h.createdAt.toISOString(),
    })),
  }
}

export async function startTowerGame(params: {
  userId: string
  betAmountInr: number
  difficulty: TowerDifficulty
  idempotencyKey?: string
}) {
  if (!isValidTowerDifficulty(params.difficulty)) {
    return {
      ok: false as const,
      status: 400,
      error: "Difficulty must be easy, medium, hard, expert, or master.",
    }
  }

  const config = await getGameConfig("tower")
  if (!config.enabled) {
    return {
      ok: false as const,
      status: 503,
      error: "Dragon Tower is currently paused by admin.",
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
              { game: "tower", status: "active" },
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
          round: serializeActiveTowerRound(replay, config.maxPayoutInr),
          newBalance: round2(Number(u?.balance || 0)),
        }
      }
      if (checks.some((d) => d.game === "tower" && d.status === "active")) {
        return {
          ok: false as const,
          status: 409,
          error:
            "You already have an active Dragon Tower run. Climb or cash out first.",
        }
      }
    } else {
      const existingActive = await roundsCol.findOne(
        { userId: params.userId, game: "tower", status: "active" },
        { session, projection: { _id: 1 } }
      )
      if (existingActive) {
        return {
          ok: false as const,
          status: 409,
          error:
            "You already have an active Dragon Tower run. Climb or cash out first.",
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

    const spec = getTowerSpec(params.difficulty)
    const board = deriveTowerBoard({
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: roundNonce,
      difficulty: params.difficulty,
    })

    const before = round2(Number(prevUser.balance || 0))
    const after = round2(before - bet)
    const roundId = crypto.randomUUID()
    const now = new Date()

    const roundDoc: GameRoundDoc = {
      _id: roundId,
      game: "tower",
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
      towerDifficulty: params.difficulty,
      towerCols: spec.cols,
      towerSafePerRow: spec.safeCount,
      towerFloor: 0,
      towerBoard: board,
      towerPicks: [],
      createdAt: now,
      settledAt: null,
    }

    try {
      await roundsCol.insertOne(roundDoc, { session })
    } catch (err) {
      if (isDuplicateKeyError(err)) {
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
        source: "game_tower_bet",
        externalTxId: `tower:bet:${roundId}`,
        description: `Dragon Tower Bet (${params.difficulty.toUpperCase()})`,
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
      round: serializeActiveTowerRound(roundDoc, config.maxPayoutInr),
      newBalance: after,
      seedInfo: {
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: roundNonce,
      },
    }
  })
}

export async function pickTowerTile(params: {
  userId: string
  roundId: string
  colIndex: number
}) {
  const [config, db] = await Promise.all([getGameConfig("tower"), getDb()])
  const roundsCol = db.collection<GameRoundDoc>("game_rounds")
  const usersCol = db.collection<UserDoc>("users")

  const [round, userBalanceDoc] = await Promise.all([
    roundsCol.findOne({
      _id: params.roundId,
      userId: params.userId,
      game: "tower",
      status: "active",
    }),
    usersCol.findOne({ _id: params.userId }, { projection: { balance: 1 } }),
  ])

  if (!round) {
    return {
      ok: false as const,
      status: 404,
      error: "Active Dragon Tower run not found.",
    }
  }

  const difficulty: TowerDifficulty = round.towerDifficulty || "medium"
  const spec = getTowerSpec(difficulty)
  const cols = round.towerCols ?? spec.cols
  const currentFloor = round.towerFloor || 0
  const col = Math.floor(params.colIndex)

  if (col < 0 || col >= cols) {
    return { ok: false as const, status: 400, error: "Invalid column choice." }
  }

  if (currentFloor >= TOWER_FLOORS) {
    return {
      ok: false as const,
      status: 409,
      error: "Tower already climbed to the top.",
    }
  }

  const board = round.towerBoard || []
  const rowSafeCols = board[currentFloor] || []
  const isSafe = rowSafeCols.includes(col)
  const now = new Date()
  const knownBalance = round2(Number(userBalanceDoc?.balance || 0))

  // Trap hit -> atomic settle (no payout)
  if (!isSafe) {
    const busted = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        towerFloor: currentFloor,
      },
      {
        $push: { towerPicks: col },
        $set: {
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
        error: "Move already processed or round settled.",
      }
    }

    return {
      ok: true as const,
      outcome: "trap" as const,
      settled: true,
      colIndex: col,
      floor: currentFloor,
      board,
      picks: busted.towerPicks || [],
      round: null,
      settledRound: {
        id: busted._id,
        difficulty,
        cols,
        safePerRow: busted.towerSafePerRow ?? spec.safeCount,
        floor: currentFloor,
        picks: busted.towerPicks || [],
        board,
        betAmountInr: busted.betAmountInr,
        payoutInr: 0,
        multiplier: 0,
        status: "busted" as const,
        serverSeedHash: busted.serverSeedHash,
        clientSeed: busted.clientSeed,
        nonce: busted.nonce,
        rtpPercent: busted.rtpPercent,
        createdAt: busted.createdAt.toISOString(),
      },
      newBalance: knownBalance,
    }
  }

  const nextFloor = currentFloor + 1
  const nextMult = calculateTowerMultiplier({
    floor: nextFloor,
    difficulty,
    rtpPercent: round.rtpPercent,
  })
  const rawPayout = round2(round.betAmountInr * nextMult)
  const autoWin =
    nextFloor >= TOWER_FLOORS || rawPayout >= config.maxPayoutInr

  // Safe non-terminal climb -> single atomic update
  if (!autoWin) {
    const updated = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        towerFloor: currentFloor,
      },
      {
        $push: { towerPicks: col },
        $set: {
          towerFloor: nextFloor,
          multiplier: nextMult,
        },
      },
      { returnDocument: "after" }
    )

    if (!updated) {
      return {
        ok: false as const,
        status: 409,
        error: "Move already processed or round settled.",
      }
    }

    return {
      ok: true as const,
      outcome: "safe" as const,
      settled: false,
      colIndex: col,
      floor: nextFloor,
      round: serializeActiveTowerRound(updated, config.maxPayoutInr),
      settledRound: null,
      newBalance: knownBalance,
    }
  }

  // Reached Floor 9 or max payout cap -> atomic transaction for credit & ledger
  return withMongoTx(async (txDb, session) => {
    const txRoundsCol = txDb.collection<GameRoundDoc>("game_rounds")
    const txUsersCol = txDb.collection<UserDoc>("users")
    const ledgerCol = txDb.collection<LedgerEntryDoc>("ledger_entries")

    const payoutInr = Math.min(config.maxPayoutInr, rawPayout)
    const closed = await txRoundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        towerFloor: currentFloor,
      },
      {
        $push: { towerPicks: col },
        $set: {
          towerFloor: nextFloor,
          status: "cashed_out",
          multiplier: nextMult,
          payoutInr,
          settledAt: now,
        },
      },
      { session, returnDocument: "after" }
    )

    if (!closed) {
      return {
        ok: false as const,
        status: 409,
        error: "Move already processed or round settled.",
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
        source: "game_tower_win",
        externalTxId: `tower:win:${closed._id}`,
        description: `Dragon Tower Summit (${nextFloor}F • ${nextMult.toFixed(2)}x)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: round2(closed.betAmountInr - payoutInr),
        amountInr: payoutInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId: closed._id, floor: nextFloor, multiplier: nextMult },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      outcome: "cleared" as const,
      settled: true,
      colIndex: col,
      floor: nextFloor,
      board,
      picks: closed.towerPicks || [],
      round: null,
      settledRound: {
        id: closed._id,
        difficulty,
        cols,
        safePerRow: closed.towerSafePerRow ?? spec.safeCount,
        floor: nextFloor,
        picks: closed.towerPicks || [],
        board,
        betAmountInr: closed.betAmountInr,
        payoutInr,
        multiplier: nextMult,
        status: "cashed_out" as const,
        serverSeedHash: closed.serverSeedHash,
        clientSeed: closed.clientSeed,
        nonce: closed.nonce,
        rtpPercent: closed.rtpPercent,
        createdAt: closed.createdAt.toISOString(),
      },
      newBalance: after,
    }
  })
}

export async function cashoutTowerGame(params: {
  userId: string
  roundId: string
}) {
  const config = await getGameConfig("tower")

  return withMongoTx(async (db, session) => {
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const preCheck = await roundsCol.findOne(
      {
        _id: params.roundId,
        userId: params.userId,
        game: "tower",
        status: "active",
      },
      { session }
    )

    if (!preCheck) {
      return {
        ok: false as const,
        status: 404,
        error: "Active Dragon Tower run not found.",
      }
    }

    const floor = preCheck.towerFloor || 0
    if (floor < 1) {
      return {
        ok: false as const,
        status: 400,
        error: "Clear at least Floor 1 before cashing out.",
      }
    }

    const difficulty: TowerDifficulty = preCheck.towerDifficulty || "medium"
    const spec = getTowerSpec(difficulty)
    const mult = calculateTowerMultiplier({
      floor,
      difficulty,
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
        towerFloor: floor,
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
        source: "game_tower_win",
        externalTxId: `tower:win:${settled._id}`,
        description: `Dragon Tower Cashout (${floor}F • ${mult.toFixed(2)}x)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: round2(settled.betAmountInr - payoutInr),
        amountInr: payoutInr,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId: settled._id, floor, multiplier: mult },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      newBalance: after,
      settledRound: {
        id: settled._id,
        difficulty,
        cols: settled.towerCols ?? spec.cols,
        safePerRow: settled.towerSafePerRow ?? spec.safeCount,
        floor,
        picks: settled.towerPicks || [],
        board: settled.towerBoard || [],
        betAmountInr: settled.betAmountInr,
        payoutInr,
        multiplier: mult,
        status: "cashed_out" as const,
        serverSeedHash: settled.serverSeedHash,
        clientSeed: settled.clientSeed,
        nonce: settled.nonce,
        rtpPercent: settled.rtpPercent,
        createdAt: settled.createdAt.toISOString(),
      },
    }
  })
}
