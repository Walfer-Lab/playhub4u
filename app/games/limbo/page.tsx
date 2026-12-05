"use client"

import { useEffect, useRef, useState } from "react"
import { Zap } from "lucide-react"
import {
  CasinoGameFrame,
  type InstantRoundItem,
  useInstantGameSession,
} from "@/components/CasinoGameShell"
import { calculateLimboWinChance, LIMBO_MAX_MULTIPLIER } from "@/lib/game-fairness"
import { soundFx } from "@/lib/sound-fx"

export default function LimboGamePage() {
  const session = useInstantGameSession("limbo")
  const [targetInput, setTargetInput] = useState("2.00")
  const [lastRound, setLastRound] = useState<InstantRoundItem | null>(null)
  const [rollingMultiplier, setRollingMultiplier] = useState<number | null>(
    null
  )
  const [animKey, setAnimKey] = useState(0)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const targetVal = Math.max(
    1.01,
    Math.min(LIMBO_MAX_MULTIPLIER, Number(targetInput || 2))
  )
  const winChance = calculateLimboWinChance(targetVal, session.config.rtpPercent)
  const betVal = Number(session.betInput || 0)
  const potentialPayout = Math.round(betVal * targetVal * 100) / 100

  function animateToMultiplier(finalVal: number, won: boolean) {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    const startMs = performance.now()
    const duration = 260

    function tick(now: number) {
      const t = Math.min(1, (now - startMs) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const current = Math.max(1, 1 + (finalVal - 1) * eased)
      setRollingMultiplier(current)
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        setRollingMultiplier(null)
        setAnimKey((k) => k + 1)
        if (won) soundFx.playCashoutWin()
        else soundFx.playCrash()
      }
    }

    rafRef.current = requestAnimationFrame(tick)
  }

  async function handlePlay(e: React.FormEvent) {
    e.preventDefault()
    soundFx.playTakeoff()
    const round = await session.submitRound({
      targetMultiplier: targetVal,
    })
    if (round) {
      setLastRound(round)
      animateToMultiplier(
        round.limboCrashPoint ?? 1,
        round.status === "cashed_out"
      )
    }
  }

  const shownMult =
    rollingMultiplier ?? lastRound?.limboCrashPoint ?? targetVal

  return (
    <CasinoGameFrame
      game="limbo"
      title="Limbo Multiplier"
      accentBadge="Instant 1000x"
      bannerImage="/images/game-limbo.svg"
      username={session.username}
      balance={session.balance}
      config={session.config}
      seedInfo={session.seedInfo}
      betInput={session.betInput}
      setBetInput={session.setBetInput}
      busy={session.busy || rollingMultiplier !== null}
      errorMsg={session.errorMsg}
      soundOn={session.soundOn}
      toggleSound={session.toggleSound}
      loading={session.loading}
      fairnessOpen={session.fairnessOpen}
      setFairnessOpen={session.setFairnessOpen}
      ageVerified={session.ageVerified}
      setAgeVerified={session.setAgeVerified}
      onLogout={session.handleLogout}
      onSubmitBet={handlePlay}
      submitLabel={
        session.busy || rollingMultiplier !== null
          ? "Launching Multiplier..."
          : `Play Limbo (${targetVal.toFixed(2)}x)`
      }
      betControls={
        <div className="space-y-2 sm:space-y-3">
          <div className="space-y-1 sm:space-y-1.5">
            <label className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400 block">
              Target Multiplier (1.01x – {LIMBO_MAX_MULTIPLIER}x)
            </label>
            <input
              type="number"
              step="0.01"
              min="1.01"
              max={LIMBO_MAX_MULTIPLIER}
              disabled={session.busy}
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-2.5 sm:px-3 py-1.5 sm:py-2.5 font-mono text-xs sm:text-sm font-bold text-slate-50 outline-none focus:border-amber-400"
            />
            <div className="grid grid-cols-5 gap-1.5 pt-0.5">
              {["1.50", "2.00", "3.00", "5.00", "10.00"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={session.busy}
                  onClick={() => setTargetInput(preset)}
                  className={`rounded-md py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold border cursor-pointer transition-colors ${
                    Number(targetInput) === Number(preset)
                      ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                      : "border-slate-800 bg-[#060913] text-slate-400 hover:border-amber-500/30"
                  }`}
                >
                  {preset}x
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3.5 space-y-1.5 sm:space-y-2 text-[11px] sm:text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">
                Win Chance:{" "}
                <strong className="font-mono text-amber-300 tabular-nums">
                  {winChance.toFixed(2)}%
                </strong>
              </span>
              <span className="text-slate-400 sm:hidden">
                Payout:{" "}
                <strong className="font-mono text-emerald-300 tabular-nums">
                  ₹{potentialPayout.toFixed(2)}
                </strong>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.max(2, winChance))}%` }}
              />
            </div>
            <div className="hidden sm:flex justify-between border-t border-slate-800/80 pt-2">
              <span className="text-slate-400">Target Payout</span>
              <span className="font-mono font-bold text-emerald-300 tabular-nums">
                ₹{potentialPayout.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      }
      history={
        <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Recent Limbo Rounds
          </h2>
          {session.history.length === 0 ? (
            <p className="text-xs text-slate-500">No settled Limbo rounds yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {session.history.map((h) => (
                <div
                  key={h.id}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-200">
                      Rolled{" "}
                      <span className="font-mono text-amber-300">
                        {h.limboCrashPoint?.toFixed(2)}x
                      </span>{" "}
                      vs target {h.limboTarget?.toFixed(2)}x
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Nonce #{h.nonce} • Bet ₹{h.betAmountInr.toFixed(2)}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      h.status === "cashed_out"
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {h.status === "cashed_out"
                      ? `+₹${h.payoutInr.toFixed(2)} (${h.multiplier.toFixed(2)}x)`
                      : `-₹${h.betAmountInr.toFixed(2)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      }
    >
      {/* Recent Multipliers Strip */}
      {session.history.length > 0 && (
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500 shrink-0">
            Recent:
          </span>
          {session.history.map((h) => {
            const val = h.limboCrashPoint ?? 1
            return (
              <span
                key={h.id}
                className={`rounded-md border px-2 sm:px-2.5 py-0.5 sm:py-1 font-mono text-[11px] sm:text-xs font-bold shrink-0 tabular-nums ${
                  val >= 10
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : val >= 2
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-slate-800 bg-[#0d1424] text-slate-400"
                }`}
              >
                {val.toFixed(2)}x
              </span>
            )
          })}
        </div>
      )}

      {/* Limbo Multiplier Center Stage */}
      <div
        className={`rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-4 sm:p-8 flex flex-col items-center justify-center text-center space-y-2 sm:space-y-4 min-h-[180px] sm:min-h-[290px] ${
          lastRound && lastRound.status === "busted" && rollingMultiplier === null && animKey > 0
            ? "casino-shake"
            : ""
        }`}
      >
        <div className="flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl border border-amber-500/35 bg-[#060913] text-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]">
          <Zap className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-widest text-slate-400">
          {rollingMultiplier !== null
            ? "Resolving Multiplier..."
            : lastRound
              ? `Target was ${lastRound.limboTarget?.toFixed(2)}x`
              : `Beat ${targetVal.toFixed(2)}x to Win`}
        </p>
        <p
          key={`val-${animKey}`}
          className={`font-space text-4xl sm:text-7xl font-bold tabular-nums tracking-tight ${
            rollingMultiplier !== null
              ? "text-amber-300"
              : !lastRound
                ? "text-slate-100"
                : lastRound.status === "cashed_out"
                  ? "text-emerald-400 casino-spring-pop drop-shadow-[0_0_28px_rgba(16,185,129,0.35)]"
                  : "text-rose-400"
          }`}
        >
          {shownMult.toFixed(2)}x
        </p>
        {lastRound && rollingMultiplier === null && (
          <p
            key={`badge-${animKey}`}
            className={`rounded-full px-3 sm:px-3.5 py-0.5 sm:py-1 text-[11px] sm:text-xs font-bold border casino-spring-pop ${
              lastRound.status === "cashed_out"
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                : "border-rose-500/35 bg-rose-500/15 text-rose-300"
            }`}
          >
            {lastRound.status === "cashed_out"
              ? `Cleared target! Won ₹${lastRound.payoutInr.toFixed(2)} (${lastRound.multiplier.toFixed(2)}x)`
              : `Below ${lastRound.limboTarget?.toFixed(2)}x • -₹${lastRound.betAmountInr.toFixed(2)}`}
          </p>
        )}
      </div>
    </CasinoGameFrame>
  )
}
