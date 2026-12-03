import crypto from "crypto"
import { getGameConfig } from "@/lib/game-config"
import {
  calculateMinesMultiplier,
  deriveMinePositions,
} from "@/lib/game-fairness"
import { getOrCreateActiveFairnessSeed } from "@/lib/game-fairness-db"
import { assertResponsibleToBet } from "@/lib/game-responsible"
import {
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

export function sanitizeActiveMinesRound(r: GameRoundDoc, maxPayoutInr: number) {
  const gridSize = r.gridSize || 5
  const totalTiles = gridSize * gridSize
  const mineCount = r.mineCount || 3
  const revealed = r.revealedSafeTiles || []
  const currentMultiplier =
    revealed.length > 0
      ? calculateMinesMultiplier({
          totalTiles,
          mineCount,
          safeRevealed: revealed.length,
          rtpPercent: r.rtpPercent,
        })
      : 1
  const nextMultiplier = calculateMinesMultiplier({
    totalTiles,
    mineCount,
    safeRevealed: revealed.length + 1,
    rtpPercent: r.rtpPercent,
  })
  const potentialPayoutInr =
    revealed.length > 0
      ? Math.min(maxPayoutInr, round2(r.betAmountInr * currentMultiplier))
      : 0

  return {
    id: r._id,
    gridSize,
    mineCount,
    betAmountInr: r.betAmountInr,
    revealedSafeTiles: revealed,
    currentMultiplier,
    nextMultiplier,
    canCashout: revealed.length > 0 && currentMultiplier >= 1.01,
    potentialPayoutInr,
    rtpPercent: r.rtpPercent,
    houseEdgePercent: r.houseEdgePercent,
    serverSeedHash: r.serverSeedHash,
    clientSeed: r.clientSeed,
    nonce: r.nonce,
    status: r.status,
  }
}

export async function getMinesStateForUser(userId: string) {
  const db = await getDb()
  const [config, user, activeRound, recentRounds, activeSeed] =
    await Promise.all([
      getGameConfig("mines"),
      db
        .collection<UserDoc>("users")
        .findOne(
          { _id: userId },
          { projection: { username: 1, balance: 1 } }
        ),
      db
        .collection<GameRoundDoc>("game_rounds")
        .findOne({ userId, game: "mines", status: "active" }),
      db
        .collection<GameRoundDoc>("game_rounds")
        .find({ userId, game: "mines", status: { $ne: "active" } })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
      getOrCreateActiveFairnessSeed(userId),
    ])

  return {
    balance: round2(Number(user?.balance || 0)),
    username: user?.username || null,
    config,
    seedInfo: {
      serverSeedHash: activeSeed.serverSeedHash,
      clientSeed: activeSeed.clientSeed,
      nonce: activeSeed.nonce,
    },
    activeRound: activeRound
      ? sanitizeActiveMinesRound(activeRound, config.maxPayoutInr)
      : null,
    history: recentRounds.map((r) => ({
      id: r._id,
      gridSize: r.gridSize || 5,
      mineCount: r.mineCount || 3,
      betAmountInr: r.betAmountInr,
      payoutInr: r.payoutInr,
      multiplier: r.multiplier,
      status: r.status,
      revealedCount: (r.revealedSafeTiles || []).length,
      minePositions: r.minePositions || [],
      revealedSafeTiles: r.revealedSafeTiles || [],
      hitMineTile: r.hitMineTile ?? null,
      serverSeedHash: r.serverSeedHash,
      clientSeed: r.clientSeed,
      nonce: r.nonce,
      rtpPercent: r.rtpPercent,
      createdAt: r.createdAt.toISOString(),
    })),
  }
}

export async function startMinesGame(params: {
  userId: string
  betAmountInr: number
  gridSize: number
  mineCount: number
  idempotencyKey?: string
}) {
  const config = await getGameConfig("mines")
  if (!config.enabled) {
    return { ok: false as const, status: 503, error: "Mines is currently paused." }
  }

  if (![4, 5, 6].includes(params.gridSize)) {
    return {
      ok: false as const,
      status: 400,
      error: "Grid size must be 4×4, 5×5, or 6×6.",
    }
  }

  const totalTiles = params.gridSize * params.gridSize
  const mineCount = Math.floor(params.mineCount)
  if (mineCount < 1 || mineCount >= totalTiles) {
    return {
      ok: false as const,
      status: 400,
      error: `Mines must be between 1 and ${totalTiles - 1}.`,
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
              { game: "mines", status: "active" },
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
          round: sanitizeActiveMinesRound(replay, config.maxPayoutInr),
          newBalance: round2(Number(u?.balance || 0)),
        }
      }
      if (checks.some((d) => d.game === "mines" && d.status === "active")) {
        return {
          ok: false as const,
          status: 409,
          error: "You already have an active Mines round. Finish or cash out first.",
        }
      }
    } else {
      const existingActive = await roundsCol.findOne(
        { userId: params.userId, game: "mines", status: "active" },
        { session, projection: { _id: 1 } }
      )
      if (existingActive) {
        return {
          ok: false as const,
          status: 409,
          error: "You already have an active Mines round. Finish or cash out first.",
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

    const before = round2(Number(prevUser.balance || 0))
    const after = round2(before - bet)
    const roundId = crypto.randomUUID()
    const now = new Date()

    const minePositions = deriveMinePositions({
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: roundNonce,
      totalTiles,
      mineCount,
    })

    const roundDoc: GameRoundDoc = {
      _id: roundId,
      game: "mines",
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
      gridSize: params.gridSize,
      mineCount,
      minePositions,
      revealedSafeTiles: [],
      hitMineTile: null,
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
        source: "game_mines_bet",
        externalTxId: `mines:bet:${roundId}`,
        description: `Mines Bet (${params.gridSize}×${params.gridSize}, ${mineCount} mines)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: bet,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId, gridSize: params.gridSize, mineCount },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      round: sanitizeActiveMinesRound(roundDoc, config.maxPayoutInr),
      newBalance: after,
    }
  })
}

export async function revealMinesTile(params: {
  userId: string
  roundId: string
  tileIndex: number
}) {
  const [config, db] = await Promise.all([getGameConfig("mines"), getDb()])
  const roundsCol = db.collection<GameRoundDoc>("game_rounds")
  const usersCol = db.collection<UserDoc>("users")

  const [round, userBalanceDoc] = await Promise.all([
    roundsCol.findOne({
      _id: params.roundId,
      userId: params.userId,
      game: "mines",
      status: "active",
    }),
    usersCol.findOne({ _id: params.userId }, { projection: { balance: 1 } }),
  ])

  if (!round) {
    return {
      ok: false as const,
      status: 404,
      error: "Active Mines round not found.",
    }
  }

  const gridSize = round.gridSize || 5
  const totalTiles = gridSize * gridSize
  const mineCount = round.mineCount || 3
  const minePositions = round.minePositions || []
  const tile = Math.floor(params.tileIndex)

  if (tile < 0 || tile >= totalTiles) {
    return {
      ok: false as const,
      status: 400,
      error: "Invalid tile selected.",
    }
  }

  if ((round.revealedSafeTiles || []).includes(tile)) {
    return {
      ok: false as const,
      status: 400,
      error: "Tile already revealed.",
    }
  }

  const now = new Date()
  const knownBalance = round2(Number(userBalanceDoc?.balance || 0))

  // Mine hit -> single atomic update (no wallet credit)
  if (minePositions.includes(tile)) {
    const settled = await roundsCol.findOneAndUpdate(
      { _id: round._id, userId: params.userId, status: "active" },
      {
        $set: {
          status: "busted",
          payoutInr: 0,
          multiplier: 0,
          hitMineTile: tile,
          settledAt: now,
        },
      },
      { returnDocument: "after" }
    )

    if (!settled) {
      return {
        ok: false as const,
        status: 409,
        error: "Round already settled.",
      }
    }

    return {
      ok: true as const,
      outcome: "mine" as const,
      tileIndex: tile,
      minePositions,
      revealedSafeTiles: settled.revealedSafeTiles || [],
      multiplier: 0,
      payoutInr: 0,
      newBalance: knownBalance,
    }
  }

  const nextSafeCount = (round.revealedSafeTiles || []).length + 1
  const maxSafe = totalTiles - mineCount
  const mult = calculateMinesMultiplier({
    totalTiles,
    mineCount,
    safeRevealed: nextSafeCount,
    rtpPercent: round.rtpPercent,
  })

  // Safe gem without clearing the whole board -> single atomic update
  if (nextSafeCount < maxSafe) {
    const updated = await roundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        revealedSafeTiles: { $ne: tile },
      },
      {
        $push: { revealedSafeTiles: tile },
        $set: { multiplier: mult },
      },
      { returnDocument: "after" }
    )

    if (!updated) {
      return {
        ok: false as const,
        status: 409,
        error: "Tile already revealed or round settled.",
      }
    }

    return {
      ok: true as const,
      outcome: "gem" as const,
      tileIndex: tile,
      round: sanitizeActiveMinesRound(updated, config.maxPayoutInr),
      newBalance: knownBalance,
    }
  }

  // Board cleared -> atomic transaction for credit & ledger
  return withMongoTx(async (txDb, session) => {
    const txRoundsCol = txDb.collection<GameRoundDoc>("game_rounds")
    const txUsersCol = txDb.collection<UserDoc>("users")
    const ledgerCol = txDb.collection<LedgerEntryDoc>("ledger_entries")

    const payout = Math.min(
      config.maxPayoutInr,
      round2(round.betAmountInr * mult)
    )

    const closed = await txRoundsCol.findOneAndUpdate(
      {
        _id: round._id,
        userId: params.userId,
        status: "active",
        revealedSafeTiles: { $ne: tile },
      },
      {
        $push: { revealedSafeTiles: tile },
        $set: {
          status: "cashed_out",
          multiplier: mult,
          payoutInr: payout,
          settledAt: now,
        },
      },
      { session, returnDocument: "after" }
    )

    if (!closed) {
      return {
        ok: false as const,
        status: 409,
        error: "Tile already revealed or round settled.",
      }
    }

    const revealed = closed.revealedSafeTiles || []
    const prevUser = await txUsersCol.findOneAndUpdate(
      { _id: params.userId },
      { $inc: { balance: payout } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )
    const before = round2(Number(prevUser?.balance || 0))
    const after = round2(before + payout)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "CREDIT",
        source: "game_mines_win",
        externalTxId: `mines:win:${closed._id}`,
        description: `Mines Cleared (${mult.toFixed(2)}x)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: round2(closed.betAmountInr - payout),
        amountInr: payout,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: { roundId: closed._id, multiplier: mult },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      outcome: "cleared" as const,
      tileIndex: tile,
      minePositions,
      revealedSafeTiles: revealed,
      multiplier: mult,
      payoutInr: payout,
      newBalance: after,
    }
  })
}

export async function cashoutMinesGame(params: {
  userId: string
  roundId: string
}) {
  const config = await getGameConfig("mines")

  return withMongoTx(async (db, session) => {
    const roundsCol = db.collection<GameRoundDoc>("game_rounds")
    const usersCol = db.collection<UserDoc>("users")
    const ledgerCol = db.collection<LedgerEntryDoc>("ledger_entries")

    const round = await roundsCol.findOne(
      {
        _id: params.roundId,
        userId: params.userId,
        game: "mines",
        status: "active",
      },
      { session }
    )

    if (!round) {
      return {
        ok: false as const,
        status: 404,
        error: "Active Mines round not found.",
      }
    }

    const revealed = round.revealedSafeTiles || []
    if (revealed.length === 0) {
      return {
        ok: false as const,
        status: 400,
        error: "Reveal at least one safe tile before cashing out.",
      }
    }

    const gridSize = round.gridSize || 5
    const mult = calculateMinesMultiplier({
      totalTiles: gridSize * gridSize,
      mineCount: round.mineCount || 3,
      safeRevealed: revealed.length,
      rtpPercent: round.rtpPercent,
    })

    if (mult < 1.01) {
      return {
        ok: false as const,
        status: 400,
        error: "Reveal one more safe gem to reach minimum 1.01x cashout.",
      }
    }

    const payout = Math.min(
      config.maxPayoutInr,
      round2(round.betAmountInr * mult)
    )
    const now = new Date()

    const settled = await roundsCol.findOneAndUpdate(
      { _id: round._id, userId: params.userId, status: "active" },
      {
        $set: {
          status: "cashed_out",
          multiplier: mult,
          payoutInr: payout,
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
      { $inc: { balance: payout } },
      { session, returnDocument: "before", projection: { balance: 1 } }
    )
    const before = round2(Number(prevUser?.balance || 0))
    const after = round2(before + payout)

    await ledgerCol.insertOne(
      {
        _id: crypto.randomUUID(),
        userId: params.userId,
        direction: "CREDIT",
        source: "game_mines_win",
        externalTxId: `mines:win:${round._id}`,
        description: `Mines Cashout (${mult.toFixed(2)}x, ${revealed.length} gems)`,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: round2(round.betAmountInr - payout),
        amountInr: payout,
        balanceBefore: before,
        balanceAfter: after,
        status: "completed",
        metadata: {
          roundId: round._id,
          multiplier: mult,
          safeTiles: revealed.length,
        },
        createdAt: now,
      },
      { session }
    )

    return {
      ok: true as const,
      payoutInr: payout,
      multiplier: mult,
      minePositions: settled.minePositions || [],
      revealedSafeTiles: revealed,
      newBalance: after,
    }
  })
}
