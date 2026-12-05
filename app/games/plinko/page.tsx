"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Layers } from "lucide-react"
import {
  CasinoGameFrame,
  type InstantRoundItem,
  useInstantGameSession,
} from "@/components/CasinoGameShell"
import { getPlinkoMultipliers, PLINKO_ROWS_OPTIONS } from "@/lib/game-fairness-extras"
import type { PlinkoRisk, PlinkoRows } from "@/lib/mongodb"
import { soundFx } from "@/lib/sound-fx"

interface ActivePlinkoBall {
  id: string
  rows: PlinkoRows
  path: number[]
  bucket: number
  multiplier: number
  startedAt: number
  durationMs: number
  lastSoundRow: number
}

const RISK_OPTIONS: { id: PlinkoRisk; label: string; desc: string }[] = [
  { id: "low", label: "Low", desc: "Steady" },
  { id: "medium", label: "Medium", desc: "Balanced" },
  { id: "high", label: "High", desc: "1000x Edge" },
]

const BOARD_W = 560
const BOARD_H = 380
const TOP_Y = 34
const BOTTOM_Y = 332

function getBoardGeometry(rows: PlinkoRows) {
  const rowStep = (BOTTOM_Y - TOP_Y) / rows
  const spacing = Math.min(44, (BOARD_W - 64) / (rows + 1))
  const pegRadius = rows >= 14 ? 3.5 : rows >= 12 ? 4 : 4.6
  return { rowStep, spacing, pegRadius, centerX: BOARD_W / 2 }
}

function getBucketStyle(mult: number): string {
  if (mult >= 20) {
    return "border-rose-400/80 bg-gradient-to-b from-rose-500/85 to-rose-700/90 text-white shadow-[0_0_14px_rgba(244,63,94,0.35)]"
  }
  if (mult >= 4) {
    return "border-amber-400/75 bg-gradient-to-b from-amber-500/85 to-amber-700/90 text-slate-950"
  }
  if (mult >= 1) {
    return "border-emerald-400/60 bg-gradient-to-b from-emerald-500/70 to-emerald-700/80 text-white"
  }
  return "border-slate-700/80 bg-[#0d1424] text-slate-300"
}

export default function PlinkoGamePage() {
  const session = useInstantGameSession("plinko")
  const [risk, setRisk] = useState<PlinkoRisk>("medium")
  const [rows, setRows] = useState<PlinkoRows>(12)
  const [lastRound, setLastRound] = useState<InstantRoundItem | null>(null)
  const [highlightedBucket, setHighlightedBucket] = useState<number | null>(
    null
  )
  const [dropResultKey, setDropResultKey] = useState(0)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const ballsRef = useRef<ActivePlinkoBall[]>([])
  const rafRef = useRef<number | null>(null)
  const highlightTimerRef = useRef<number | null>(null)

  const multipliers = useMemo(
    () =>
      getPlinkoMultipliers({
        risk,
        rows,
        rtpPercent: session.config.rtpPercent,
      }),
    [risk, rows, session.config.rtpPercent]
  )

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  function startAnimationLoop() {
    if (rafRef.current !== null) return

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current
      if (!canvas) {
        rafRef.current = null
        return
      }
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        rafRef.current = null
        return
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const targetW = BOARD_W * dpr
      const targetH = BOARD_H * dpr
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, BOARD_W, BOARD_H)

      const remaining: ActivePlinkoBall[] = []

      for (const ball of ballsRef.current) {
        const elapsed = now - ball.startedAt
        const progress = Math.min(1, elapsed / ball.durationMs)
        const { rowStep, spacing, pegRadius, centerX } = getBoardGeometry(
          ball.rows
        )

        const exactRow = progress * ball.rows
        const rowIdx = Math.min(ball.rows - 1, Math.floor(exactRow))
        const rowT = progress >= 1 ? 1 : exactRow - rowIdx

        // Cumulative right steps before current row
        let rightsBefore = 0
        for (let i = 0; i < rowIdx; i++) {
          rightsBefore += ball.path[i] || 0
        }
        const dir = ball.path[rowIdx] || 0

        const xStart = centerX + (rightsBefore - rowIdx / 2) * spacing
        const xEnd =
          centerX + (rightsBefore + dir - (rowIdx + 1) / 2) * spacing
        const yStart = TOP_Y + rowIdx * rowStep
        const yEnd = TOP_Y + (rowIdx + 1) * rowStep

        // Parabolic bounce curve between pegs
        const smoothX = xStart + (xEnd - xStart) * (1 - Math.cos(rowT * Math.PI)) * 0.5
        const arcLift = Math.sin(rowT * Math.PI) * (rowStep * 0.28)
        const smoothY = yStart + (yEnd - yStart) * (rowT * rowT * 0.35 + rowT * 0.65) - arcLift

        // Sound tick once per peg row
        if (rowIdx > ball.lastSoundRow && progress < 1) {
          ball.lastSoundRow = rowIdx
          soundFx.playPlinkoPeg(rowIdx)
        }

        // Glow halo + metallic gold casino ball
        const grad = ctx.createRadialGradient(
          smoothX - 2,
          smoothY - 2,
          1,
          smoothX,
          smoothY,
          Math.max(7, pegRadius * 2.1)
        )
        grad.addColorStop(0, "#fef08a")
        grad.addColorStop(0.55, "#fbbf24")
        grad.addColorStop(1, "#b45309")

        ctx.beginPath()
        ctx.arc(smoothX, smoothY, Math.max(9, pegRadius * 2.8), 0, Math.PI * 2)
        ctx.fillStyle = "rgba(251, 191, 36, 0.24)"
        ctx.fill()

        ctx.beginPath()
        ctx.arc(smoothX, smoothY, Math.max(5.5, pegRadius * 1.65), 0, Math.PI * 2)
        ctx.fillStyle = grad
        ctx.fill()
        ctx.lineWidth = 1.2
        ctx.strokeStyle = "#fde68a"
        ctx.stroke()

        if (progress < 1) {
          remaining.push(ball)
        } else {
          soundFx.playPlinkoBucket(ball.multiplier)
          setHighlightedBucket(ball.bucket)
          setDropResultKey((k) => k + 1)
          if (highlightTimerRef.current !== null) {
            window.clearTimeout(highlightTimerRef.current)
          }
          highlightTimerRef.current = window.setTimeout(() => {
            setHighlightedBucket(null)
          }, 700)
        }
      }

      ctx.restore()
      ballsRef.current = remaining

      if (remaining.length > 0) {
        rafRef.current = requestAnimationFrame(renderFrame)
      } else {
        rafRef.current = null
      }
    }

    rafRef.current = requestAnimationFrame(renderFrame)
  }

  async function handleDrop(e: React.FormEvent) {
    e.preventDefault()
    soundFx.playClick()

    const round = await session.submitRound({ risk, rows })
    if (!round) return

    setLastRound(round)
    const dropRows = (round.plinkoRows as PlinkoRows) || rows
    const path = round.plinkoPath || Array.from({ length: dropRows }, () => 0)
    const bucket = round.plinkoBucket ?? 0

    ballsRef.current.push({
      id: round.id,
      rows: dropRows,
      path,
      bucket,
      multiplier: round.multiplier,
      startedAt: performance.now(),
      durationMs: Math.min(1150, 560 + dropRows * 32),
      lastSoundRow: -1,
    })
    startAnimationLoop()
  }

  const { rowStep, spacing, pegRadius, centerX } = getBoardGeometry(rows)
  const pegs = useMemo(() => {
    const items: { x: number; y: number; key: string }[] = []
    for (let r = 0; r < rows; r++) {
      const y = TOP_Y + r * rowStep
      // Standard Stake pyramid: row r has r+3 pegs centered around centerX
      for (let j = -1; j <= r + 1; j++) {
        const x = centerX + (j - r / 2) * spacing
        items.push({ x, y, key: `${r}-${j}` })
      }
    }
    return items
  }, [rows, rowStep, spacing, centerX])

  const betVal = Number(session.betInput || 0)
  const maxMult = multipliers[0] ?? 1
  const maxPotential = Math.min(
    session.config.maxPayoutInr,
    Math.round(betVal * maxMult * 100) / 100
  )

  return (
    <CasinoGameFrame
      game="plinko"
      title="Plinko"
      accentBadge="8–16 Rows"
      bannerImage="/images/game-plinko.svg"
      username={session.username}
      balance={session.balance}
      config={session.config}
      seedInfo={session.seedInfo}
      betInput={session.betInput}
      setBetInput={session.setBetInput}
      busy={session.busy}
      errorMsg={session.errorMsg}
      soundOn={session.soundOn}
      toggleSound={session.toggleSound}
      loading={session.loading}
      fairnessOpen={session.fairnessOpen}
      setFairnessOpen={session.setFairnessOpen}
      ageVerified={session.ageVerified}
      setAgeVerified={session.setAgeVerified}
      onLogout={session.handleLogout}
      onSubmitBet={handleDrop}
      submitLabel={
        session.busy ? "Dropping Ball..." : `Drop Plinko Ball (Up to ${maxMult}x)`
      }
      betControls={
        <div className="space-y-2 sm:space-y-3.5">
          {/* Risk Mode */}
          <div className="flex items-center justify-between gap-2 sm:block sm:space-y-1.5">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400 shrink-0 sm:block">
              Risk
            </span>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 flex-1 sm:flex-none">
              {RISK_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={session.busy}
                  onClick={() => setRisk(opt.id)}
                  className={`rounded-lg py-1.5 sm:py-2 px-2 text-center border cursor-pointer transition-colors ${
                    risk === opt.id
                      ? "bg-amber-400 text-slate-950 border-amber-400"
                      : "bg-[#060913] text-slate-300 border-slate-800 hover:border-amber-500/35"
                  }`}
                >
                  <span className="block text-[11px] sm:text-xs font-bold">{opt.label}</span>
                  <span
                    className={`hidden sm:block text-[10px] ${
                      risk === opt.id ? "text-slate-900" : "text-slate-500"
                    }`}
                  >
                    {opt.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Rows Selector */}
          <div className="flex items-center justify-between gap-2 sm:block sm:space-y-1.5">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between shrink-0 sm:w-full">
              <span>Rows</span>
              <span className="hidden sm:inline font-mono text-amber-300">{rows} Rows</span>
            </span>
            <div className="grid grid-cols-5 gap-1 sm:gap-1.5 flex-1 sm:flex-none">
              {PLINKO_ROWS_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={session.busy}
                  onClick={() => setRows(r)}
                  className={`rounded-lg py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold border cursor-pointer transition-colors ${
                    rows === r
                      ? "border-amber-400 bg-amber-500/15 text-amber-300"
                      : "border-slate-800 bg-[#060913] text-slate-400 hover:border-amber-500/35"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3.5 grid grid-cols-3 gap-2 sm:block sm:space-y-2 text-[11px] sm:text-xs">
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Edge</span>
              <span className="font-mono font-bold text-rose-400 tabular-nums">
                {maxMult}x
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Center</span>
              <span className="font-mono font-bold text-slate-300 tabular-nums">
                {multipliers[Math.floor(multipliers.length / 2)]}x
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between sm:border-t sm:border-slate-800/80 sm:pt-2">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Max Cap</span>
              <span className="font-mono font-bold text-emerald-300 tabular-nums">
                ₹{maxPotential.toFixed(0)}
              </span>
            </div>
          </div>
        </div>
      }
      history={
        <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Recent Plinko Drops
          </h2>
          {session.history.length === 0 ? (
            <p className="text-xs text-slate-500">No Plinko drops yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {session.history.map((h) => (
                <div
                  key={h.id}
                  className="py-2.5 flex items-center justify-between text-xs tabular-nums"
                >
                  <div>
                    <p className="font-semibold text-slate-200">
                      <span className="uppercase text-amber-300">
                        {h.plinkoRisk}
                      </span>{" "}
                      • {h.plinkoRows} rows • Bucket #{(h.plinkoBucket ?? 0) + 1}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Bet ₹{h.betAmountInr.toFixed(2)} • Nonce #{h.nonce}
                    </p>
                  </div>
                  <span
                    className={`font-space font-bold ${
                      h.payoutInr >= h.betAmountInr
                        ? "text-emerald-400"
                        : "text-slate-400"
                    }`}
                  >
                    ₹{h.payoutInr.toFixed(2)} ({h.multiplier.toFixed(2)}x)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      }
    >
      {/* Recent Drop Multipliers */}
      {session.history.length > 0 && (
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500 shrink-0">
            Drops:
          </span>
          {session.history.map((h) => (
            <span
              key={h.id}
              className={`rounded-md border px-2 sm:px-2.5 py-0.5 sm:py-1 font-mono text-[11px] sm:text-xs font-bold shrink-0 tabular-nums ${
                h.multiplier >= 4
                  ? "border-rose-500/45 bg-rose-500/20 text-rose-300"
                  : h.multiplier >= 1
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-800 bg-[#0d1424] text-slate-400"
              }`}
            >
              {h.multiplier.toFixed(2)}x
            </span>
          ))}
        </div>
      )}

      {/* Galton Peg Board Stage */}
      <div className="rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-2.5 sm:p-6 space-y-2 sm:space-y-4">
        <div className="flex items-center justify-between text-[11px] sm:text-xs gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#060913]/90 px-2.5 sm:px-3 py-0.5 sm:py-1 font-semibold text-slate-300">
            <Layers size={12} className="text-amber-400" />
            <span>
              {risk.toUpperCase()} • {rows} Rows
            </span>
          </span>

          {lastRound && (
            <span
              key={dropResultKey}
              className={`rounded-full border px-2.5 sm:px-3 py-0.5 sm:py-1 font-mono text-[11px] sm:text-xs font-bold casino-spring-pop tabular-nums ${
                lastRound.payoutInr >= lastRound.betAmountInr
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 bg-[#060913] text-slate-300"
              }`}
            >
              {lastRound.multiplier.toFixed(2)}x (+₹
              {lastRound.payoutInr.toFixed(2)})
            </span>
          )}
        </div>

        {/* SVG Peg Pyramid + 60fps Canvas Ball Layer */}
        <div className="relative w-full max-w-[340px] sm:max-w-[560px] mx-auto aspect-[560/380]">
          <svg
            viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
            className="w-full h-full block select-none pointer-events-none"
          >
            {pegs.map((peg) => (
              <circle
                key={peg.key}
                cx={peg.x}
                cy={peg.y}
                r={pegRadius}
                fill="#e2e8f0"
                fillOpacity={0.85}
              />
            ))}
          </svg>

          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
        </div>

        {/* Bottom Multiplier Buckets */}
        <div
          className="grid gap-0.5 sm:gap-1.5 w-full max-w-[340px] sm:max-w-[560px] mx-auto"
          style={{
            gridTemplateColumns: `repeat(${multipliers.length}, minmax(0, 1fr))`,
          }}
        >
          {multipliers.map((mult, idx) => {
            const isHit = highlightedBucket === idx
            return (
              <div
                key={`${rows}-${idx}`}
                className={`rounded sm:rounded-md border py-1 sm:py-1.5 px-0.5 text-center font-mono font-bold tabular-nums transition-transform duration-150 ${
                  rows >= 14 ? "text-[7px] sm:text-[10px]" : "text-[8px] sm:text-xs"
                } ${getBucketStyle(mult)} ${
                  isHit ? "scale-110 ring-2 ring-amber-300 z-10" : ""
                }`}
              >
                {mult >= 100 ? `${mult.toFixed(0)}x` : `${mult}x`}
              </div>
            )
          })}
        </div>
      </div>
    </CasinoGameFrame>
  )
}
