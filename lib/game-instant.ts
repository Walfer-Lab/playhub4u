import crypto from "crypto"
import { type GameConfigView, getGameConfig } from "@/lib/game-config"
import {
  calculateCoinFlipMultiplier,
  calculateDiceMetrics,
  calculateLimboWinChance,
  deriveCoinFlip,
  deriveDiceRoll,
  deriveLimboCrashPoint,
  isDiceWin,
  LIMBO_MAX_MULTIPLIER,
} from "@/lib/game-fairness"
import {
  derivePlinkoOutcome,
  getPlinkoMultipliers,
  isValidPlinkoRisk,
  isValidPlinkoRows,
} from "@/lib/game-fairness-extras"
import { getOrCreateActiveFairnessSeed } from "@/lib/game-fairness-db"
import { assertResponsibleToBet } from "@/lib/game-responsible"
import {
  type CoinSide,
  type DiceCondition,
  type GameRoundDoc,
  getDb,
  type LedgerEntryDoc,
  type PlinkoRisk,
  type PlinkoRows,
  type UserDoc,
  type UserFairnessSeedDoc,
  withMongoTx,
} from "@/lib/mongodb"

type InstantGameType = "dice" | "coinflip" | "limbo" | "plinko"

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

export interface InstantRoundView {
  id: string
  game: InstantGameType
  betAmountInr: number
  payoutInr: number
  multiplier: number
  rtpPercent: number
  status: "cashed_out" | "busted" | "draw"
  serverSeedHash: string
  clientSeed: string
  nonce: number
  diceRoll?: number
  diceTarget?: number
  diceCondition?: DiceCondition
  coinChoice?: CoinSide
  coinResult?: CoinSide
  limboTarget?: number
  limboCrashPoint?: number
  plinkoRisk?: PlinkoRisk
  plinkoRows?: PlinkoRows
  plinkoBucket?: number
  plinkoPath?: number[]
  createdAt: string
}

function serializeInstantRound(doc: GameRoundDoc): InstantRoundView {
  return {
    id: doc._id,
    game: doc.game as InstantGameType,
    betAmountInr: Number(doc.betAmountInr),
    payoutInr: Number(doc.payoutInr),
    multiplier: Number(doc.multiplier),
    rtpPercent: Number(doc.rtpPercent),
    status: doc.status === "draw" ? "draw" : doc.status === "cashed_out" ? "cashed_out" : "busted",
    serverSeedHash: doc.serverSeedHash,
    clientSeed: doc.clientSeed,
    nonce: doc.nonce,
    ...(doc.diceRoll !== undefined ? { diceRoll: doc.diceRoll } : {}),
    ...(doc.diceTarget !== undefined ? { diceTarget: doc.diceTarget } : {}),
    ...(doc.diceCondition ? { diceCondition: doc.diceCondition } : {}),
    ...(doc.coinChoice ? { coinChoice: doc.coinChoice } : {}),
    ...(doc.coinResult ? { coinResult: doc.coinResult } : {}),
    ...(doc.limboTarget !== undefined ? { limboTarget: doc.limboTarget } : {}),
    ...(doc.limboCrashPoint !== undefined
      ? { limboCrashPoint: doc.limboCrashPoint }
      : {}),
    ...(doc.plinkoRisk ? { plinkoRisk: doc.plinkoRisk } : {}),
    ...(doc.plinkoRows !== undefined ? { plinkoRows: doc.plinkoRows } : {}),
    ...(doc.plinkoBucket !== undefined ? { plinkoBucket: doc.plinkoBucket } : {}),
    ...(doc.plinkoPath ? { plinkoPath: doc.plinkoPath } : {}),
    createdAt: doc.createdAt.toISOString(),
  }
}

export async function getInstantGameStateForUser(
  userId: string,
  game: InstantGameType
) {
  const db = await getDb()
  const [user, config, seed, historyDocs] = await Promise.all([
    db
      .collection<UserDoc>("users")
      .findOne({ _id: userId }, { projection: { balance: 1, username: 1 } }),
    getGameConfig(game),
    getOrCreateActiveFairnessSeed(userId),
    db
      .collection<GameRoundDoc>("game_rounds")
      .find({ userId, game, status: { $ne: "active" } })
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
    history: historyDocs.map(serializeInstantRound),
  }
}

interface ResolvedRoundPlan {
  status: "cashed_out" | "busted" | "draw"
  multiplier: number
  payoutInr: number
  betDescription: string
  winDescription: string
  roundFields: Partial<GameRoundDoc>
  metadata: Record<string, unknown>
}

async function executeInstantRound(params: {
  userId: string
  game: InstantGameType
  betAmountInr: number
  idempotencyKey?: string
  prepare: (
    config: GameConfigView,
    bet: number
  ) =>
    | { ok: false; error: string }
    | {
        ok: true
        maxPotentialPayoutInr: number
        resolve: (input: {
          serverSeed: string
          clientSeed: string
          nonce: number
        }) => ResolvedRoundPlan
      }
}) {
  const config = await getGameConfig(params.game)
  if (!config.enabled) {
    return {
      ok: false as const,
      status: 503,
      error: `${params.game.toUpperCase()} is currently paused by admin.`,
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

  const prepared = params.prepare(config, bet)
  if (!prepared.ok) {
    return {
      ok: false as const,
      status: 400,
      error: prepared.error,
    }
  }

  if (prepared.maxPotentialPayoutInr > config.maxPayoutInr) {
    return {
      ok: false as const,
      status: 400,
      error: `Potential payout (₹${prepared.maxPotentialPayoutInr.toFixed(2)}) exceeds the ₹${config.maxPayoutInr} max payout cap. Lower your bet or multiplier.`,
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
          round: serializeInstantRound(replay),
          newBalance: round2(Number(u?.balance || 0)),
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

    const resolved = prepared.resolve({
      serverSeed: seed.serverSeed,
      clientSeed: seed.clientSeed,
      nonce: roundNonce,
    })

    const payoutInr = Math.min(config.maxPayoutInr, round2(resolved.payoutInr))
    const netDelta = round2(payoutInr - bet)

    const prevUser = await usersCol.findOneAndUpdate(
      {
        _id: params.userId,
        status: { $ne: "suspended" },
        balance: { $gte: bet },
      },
      { $inc: { balance: netDelta } },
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
    const afterBet = round2(before - bet)
    const afterFinal = round2(afterBet + payoutInr)
    const roundId = crypto.randomUUID()
    const now = new Date()

    const roundDoc: GameRoundDoc = {
      _id: roundId,
      game: params.game,
      userId: params.userId,
      ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
      betAmountInr: bet,
      payoutInr,
      multiplier: resolved.multiplier,
      rtpPercent: config.rtpPercent,
      houseEdgePercent: config.houseEdgePercent,
      status: resolved.status,
      seedId: seed._id,
      serverSeedHash: seed.serverSeedHash,
      clientSeed: seed.clientSeed,
      nonce: roundNonce,
      ...resolved.roundFields,
      createdAt: now,
      settledAt: now,
    }

    try {
      await roundsCol.insertOne(roundDoc, { session })
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        if (!session) {
          await usersCol.updateOne(
            { _id: params.userId },
            { $inc: { balance: -netDelta } }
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
        source: `game_${params.game}_bet`,
        externalTxId: `${params.game}:bet:${roundId}`,
        description: resolved.betDescription,
        grossUsd: 0,
        grossInr: 0,
        platformProfitInr: 0,
        amountInr: bet,
        balanceBefore: before,
        balanceAfter: afterBet,
        status: "completed",
        metadata: { roundId, ...resolved.metadata },
        createdAt: now,
      },
      { session }
    )

    if (payoutInr > 0) {
      await ledgerCol.insertOne(
        {
          _id: crypto.randomUUID(),
          userId: params.userId,
          direction: "CREDIT",
          source: `game_${params.game}_win`,
          externalTxId: `${params.game}:win:${roundId}`,
          description: resolved.winDescription,
          grossUsd: 0,
          grossInr: 0,
          platformProfitInr: round2(bet - payoutInr),
          amountInr: payoutInr,
          balanceBefore: afterBet,
          balanceAfter: afterFinal,
          status: "completed",
          metadata: { roundId, multiplier: resolved.multiplier, ...resolved.metadata },
          createdAt: now,
        },
        { session }
      )
    }

    return {
      ok: true as const,
      round: serializeInstantRound(roundDoc),
      newBalance: afterFinal,
      seedInfo: {
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: roundNonce,
      },
    }
  })
}

export async function playDiceRound(params: {
  userId: string
  betAmountInr: number
  condition: DiceCondition
  target: number
  idempotencyKey?: string
}) {
  return executeInstantRound({
    userId: params.userId,
    game: "dice",
    betAmountInr: params.betAmountInr,
    idempotencyKey: params.idempotencyKey,
    prepare(config, bet) {
      if (params.condition !== "over" && params.condition !== "under") {
        return { ok: false, error: "Condition must be 'over' or 'under'." }
      }
      const metrics = calculateDiceMetrics({
        condition: params.condition,
        target: params.target,
        rtpPercent: config.rtpPercent,
      })
      if (!metrics.valid) {
        return {
          ok: false,
          error:
            params.condition === "under"
              ? "Roll Under target must be between 2.00 and 98.00."
              : "Roll Over target must be between 1.99 and 97.99.",
        }
      }

      const maxPotential = round2(bet * metrics.multiplier)
      return {
        ok: true,
        maxPotentialPayoutInr: maxPotential,
        resolve({ serverSeed, clientSeed, nonce }) {
          const roll = deriveDiceRoll({ serverSeed, clientSeed, nonce })
          const won = isDiceWin({
            roll,
            condition: params.condition,
            target: metrics.target,
          })
          const payoutInr = won ? maxPotential : 0
          return {
            status: won ? "cashed_out" : "busted",
            multiplier: won ? metrics.multiplier : 0,
            payoutInr,
            betDescription: `Dice Bet (${params.condition === "over" ? "Roll Over" : "Roll Under"} ${metrics.target.toFixed(2)})`,
            winDescription: `Dice Win (${roll.toFixed(2)} • ${metrics.multiplier.toFixed(2)}x)`,
            roundFields: {
              diceRoll: roll,
              diceTarget: metrics.target,
              diceCondition: params.condition,
            },
            metadata: {
              roll,
              target: metrics.target,
              condition: params.condition,
            },
          }
        },
      }
    },
  })
}

export async function playCoinFlipRound(params: {
  userId: string
  betAmountInr: number
  choice: CoinSide
  idempotencyKey?: string
}) {
  return executeInstantRound({
    userId: params.userId,
    game: "coinflip",
    betAmountInr: params.betAmountInr,
    idempotencyKey: params.idempotencyKey,
    prepare(config, bet) {
      if (params.choice !== "heads" && params.choice !== "tails") {
        return { ok: false, error: "Choose either 'heads' or 'tails'." }
      }
      const winMultiplier = calculateCoinFlipMultiplier(config.rtpPercent)
      const maxPotential = round2(bet * winMultiplier)
      return {
        ok: true,
        maxPotentialPayoutInr: maxPotential,
        resolve({ serverSeed, clientSeed, nonce }) {
          const result = deriveCoinFlip({ serverSeed, clientSeed, nonce })
          const won = result === params.choice
          const payoutInr = won ? maxPotential : 0
          const label = params.choice === "heads" ? "Heads" : "Tails"
          const resLabel = result === "heads" ? "Heads" : "Tails"
          return {
            status: won ? "cashed_out" : "busted",
            multiplier: won ? winMultiplier : 0,
            payoutInr,
            betDescription: `Head or Tail Bet (${label})`,
            winDescription: `Head or Tail Win (${resLabel} • ${winMultiplier.toFixed(2)}x)`,
            roundFields: {
              coinChoice: params.choice,
              coinResult: result,
            },
            metadata: {
              choice: params.choice,
              result,
            },
          }
        },
      }
    },
  })
}

export async function playLimboRound(params: {
  userId: string
  betAmountInr: number
  targetMultiplier: number
  idempotencyKey?: string
}) {
  return executeInstantRound({
    userId: params.userId,
    game: "limbo",
    betAmountInr: params.betAmountInr,
    idempotencyKey: params.idempotencyKey,
    prepare(config, bet) {
      const target = round2(params.targetMultiplier)
      if (
        !Number.isFinite(target) ||
        target < 1.01 ||
        target > LIMBO_MAX_MULTIPLIER
      ) {
        return {
          ok: false,
          error: `Target multiplier must be between 1.01x and ${LIMBO_MAX_MULTIPLIER}x.`,
        }
      }
      const winChance = calculateLimboWinChance(target, config.rtpPercent)
      const maxPotential = round2(bet * target)
      return {
        ok: true,
        maxPotentialPayoutInr: maxPotential,
        resolve({ serverSeed, clientSeed, nonce }) {
          const crashPoint = deriveLimboCrashPoint({
            serverSeed,
            clientSeed,
            nonce,
            rtpPercent: config.rtpPercent,
          })
          const won = crashPoint >= target
          const payoutInr = won ? maxPotential : 0
          return {
            status: won ? "cashed_out" : "busted",
            multiplier: won ? target : 0,
            payoutInr,
            betDescription: `Limbo Bet (Target ${target.toFixed(2)}x • ${winChance.toFixed(2)}% chance)`,
            winDescription: `Limbo Win (Rolled ${crashPoint.toFixed(2)}x ≥ ${target.toFixed(2)}x)`,
            roundFields: {
              limboTarget: target,
              limboCrashPoint: crashPoint,
            },
            metadata: {
              target,
              crashPoint,
              winChance,
            },
          }
        },
      }
    },
  })
}

export async function playPlinkoRound(params: {
  userId: string
  betAmountInr: number
  risk: PlinkoRisk
  rows: PlinkoRows
  idempotencyKey?: string
}) {
  return executeInstantRound({
    userId: params.userId,
    game: "plinko",
    betAmountInr: params.betAmountInr,
    idempotencyKey: params.idempotencyKey,
    prepare(config, bet) {
      if (!isValidPlinkoRisk(params.risk)) {
        return { ok: false, error: "Risk must be 'low', 'medium', or 'high'." }
      }
      if (!isValidPlinkoRows(params.rows)) {
        return { ok: false, error: "Rows must be 8, 10, 12, 14, or 16." }
      }
      const multipliers = getPlinkoMultipliers({
        risk: params.risk,
        rows: params.rows,
        rtpPercent: config.rtpPercent,
      })
      return {
        ok: true,
        maxPotentialPayoutInr: Math.min(
          config.maxPayoutInr,
          round2(bet * multipliers[0])
        ),
        resolve({ serverSeed, clientSeed, nonce }) {
          const { path, bucket } = derivePlinkoOutcome({
            serverSeed,
            clientSeed,
            nonce,
            rows: params.rows,
          })
          const mult = multipliers[bucket] ?? 0
          const payoutInr = Math.min(config.maxPayoutInr, round2(bet * mult))
          const isNetWin = payoutInr >= bet
          return {
            status: isNetWin ? "cashed_out" : "busted",
            multiplier: mult,
            payoutInr,
            betDescription: `Plinko Drop (${params.risk.toUpperCase()}, ${params.rows} rows)`,
            winDescription: `Plinko Bucket #${bucket + 1} (${mult.toFixed(2)}x)`,
            roundFields: {
              plinkoRisk: params.risk,
              plinkoRows: params.rows,
              plinkoBucket: bucket,
              plinkoPath: path,
            },
            metadata: {
              risk: params.risk,
              rows: params.rows,
              bucket,
              multiplier: mult,
            },
          }
        },
      }
    },
  })
}
