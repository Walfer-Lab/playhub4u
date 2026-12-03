import { NextResponse } from "next/server"
import { isValidBalloonDifficulty } from "@/lib/game-balloon"
import {
  deriveAviatorCrashPoint,
  deriveBalloonPopAt,
  deriveCoinFlip,
  deriveDiceRoll,
  deriveLimboCrashPoint,
  deriveMinePositions,
  deriveRpsMove,
  sha256Hex,
} from "@/lib/game-fairness"
import {
  derivePlinkoOutcome,
  deriveTowerBoard,
  getPlinkoMultipliers,
  isValidPlinkoRisk,
  isValidPlinkoRows,
  isValidTowerDifficulty,
} from "@/lib/game-fairness-extras"

/**
 * Public independent verification endpoint: anyone can pass a revealed
 * serverSeed, clientSeed, and nonce to reproduce exact round outcomes.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const game = String(body.game || "mines").toLowerCase()
    const serverSeed = String(body.serverSeed || "").trim()
    const clientSeed = String(body.clientSeed || "").trim()
    const nonce = Math.max(0, Math.floor(Number(body.nonce || 0)))
    const rtpPercent = Math.max(50, Math.min(99, Number(body.rtpPercent || 96)))

    if (!serverSeed || !clientSeed) {
      return NextResponse.json(
        { error: "Provide both serverSeed and clientSeed / clientSalt." },
        { status: 400 }
      )
    }

    const serverSeedHash = sha256Hex(serverSeed)

    if (game === "aviator") {
      const crashPoint = deriveAviatorCrashPoint({
        serverSeed,
        clientSalt: clientSeed,
        rtpPercent,
      })
      return NextResponse.json({
        ok: true,
        game: "aviator",
        serverSeedHash,
        crashPoint,
        rtpPercent,
      })
    }

    if (game === "dice") {
      const diceRoll = deriveDiceRoll({ serverSeed, clientSeed, nonce })
      return NextResponse.json({
        ok: true,
        game: "dice",
        serverSeedHash,
        nonce,
        diceRoll,
      })
    }

    if (game === "coinflip") {
      const coinResult = deriveCoinFlip({ serverSeed, clientSeed, nonce })
      return NextResponse.json({
        ok: true,
        game: "coinflip",
        serverSeedHash,
        nonce,
        coinResult,
      })
    }

    if (game === "rps") {
      const throwNum = Math.max(1, Math.floor(Number(body.throwStep || 1)))
      const rpsHouseMove = deriveRpsMove({
        serverSeed,
        clientSeed,
        nonce,
        step: throwNum - 1,
      })
      return NextResponse.json({
        ok: true,
        game: "rps",
        serverSeedHash,
        nonce,
        throwStep: throwNum,
        rpsHouseMove,
      })
    }

    if (game === "limbo") {
      const limboCrashPoint = deriveLimboCrashPoint({
        serverSeed,
        clientSeed,
        nonce,
        rtpPercent,
      })
      return NextResponse.json({
        ok: true,
        game: "limbo",
        serverSeedHash,
        nonce,
        rtpPercent,
        limboCrashPoint,
      })
    }

    if (game === "balloon") {
      const rawDiff = String(body.difficulty || "medium").toLowerCase()
      const difficulty = isValidBalloonDifficulty(rawDiff) ? rawDiff : "medium"
      const balloonPopAt = deriveBalloonPopAt({
        serverSeed,
        clientSeed,
        nonce,
        difficulty,
      })
      return NextResponse.json({
        ok: true,
        game: "balloon",
        serverSeedHash,
        nonce,
        difficulty,
        balloonPopAt,
      })
    }

    if (game === "plinko") {
      const rawRisk = String(body.risk || "medium").toLowerCase()
      const risk = isValidPlinkoRisk(rawRisk) ? rawRisk : "medium"
      const rawRows = Number(body.rows || 12)
      const rows = isValidPlinkoRows(rawRows) ? rawRows : 12
      const { path, bucket } = derivePlinkoOutcome({
        serverSeed,
        clientSeed,
        nonce,
        rows,
      })
      const multipliers = getPlinkoMultipliers({ risk, rows, rtpPercent })
      return NextResponse.json({
        ok: true,
        game: "plinko",
        serverSeedHash,
        nonce,
        risk,
        rows,
        plinkoBucket: bucket,
        plinkoMultiplier: multipliers[bucket] ?? 0,
        plinkoPath: path,
      })
    }

    if (game === "tower") {
      const rawDiff = String(body.difficulty || "medium").toLowerCase()
      const difficulty = isValidTowerDifficulty(rawDiff) ? rawDiff : "medium"
      const towerBoard = deriveTowerBoard({
        serverSeed,
        clientSeed,
        nonce,
        difficulty,
      })
      return NextResponse.json({
        ok: true,
        game: "tower",
        serverSeedHash,
        nonce,
        difficulty,
        towerBoard,
      })
    }

    const gridSize = [4, 5, 6].includes(Number(body.gridSize))
      ? Number(body.gridSize)
      : 5
    const totalTiles = gridSize * gridSize
    const mineCount = Math.max(
      1,
      Math.min(totalTiles - 1, Math.floor(Number(body.mineCount || 3)))
    )

    const minePositions = deriveMinePositions({
      serverSeed,
      clientSeed,
      nonce,
      totalTiles,
      mineCount,
    })

    return NextResponse.json({
      ok: true,
      game: "mines",
      serverSeedHash,
      gridSize,
      mineCount,
      minePositions,
    })
  } catch {
    return NextResponse.json(
      { error: "Invalid verification parameters." },
      { status: 400 }
    )
  }
}
