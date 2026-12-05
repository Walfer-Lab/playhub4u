"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowDown, ArrowUp, Dices } from "lucide-react"
import {
  CasinoGameFrame,
  type InstantRoundItem,
  useInstantGameSession,
} from "@/components/CasinoGameShell"
import { calculateDiceMetrics } from "@/lib/game-fairness"
import type { DiceCondition } from "@/lib/mongodb"
import { soundFx } from "@/lib/sound-fx"

export default function DiceGamePage() {
  const session = useInstantGameSession("dice")
  const [condition, setCondition] = useState<DiceCondition>("over")
  const [target, setTarget] = useState(49.99)
  const [lastRound, setLastRound] = useState<InstantRoundItem | null>(null)
  const [rollingDisplay, setRollingDisplay] = useState<number | null>(null)
  const [rollAnimKey, setRollAnimKey] = useState(0)
  const rollIntervalRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current)
      }
    }
  }, [])

  const metrics = calculateDiceMetrics({
    condition,
    target,
    rtpPercent: session.config.rtpPercent,
  })
  const betVal = Number(session.betInput || 0)
  const potentialPayout = Math.round(betVal * metrics.multiplier * 100) / 100

  function handleConditionChange(next: DiceCondition) {
    setCondition(next)
    if (next === "under") {
      setTarget((prev) =>
        Math.min(98, Math.max(2, Math.round(prev * 100) / 100))
      )
    } else {
      setTarget((prev) =>
        Math.min(97.99, Math.max(1.99, Math.round(prev * 100) / 100))
      )
    }
  }

  async function handleRoll(e: React.FormEvent) {
    e.preventDefault()
    soundFx.playDiceRoll()
    if (rollIntervalRef.current !== null) {
      window.clearInterval(rollIntervalRef.current)
    }
    let step = 0
    rollIntervalRef.current = window.setInterval(() => {
      step = (step + 1) % 6
      setRollingDisplay(((step * 17.37 + 11.42) % 99.99))
    }, 45)

    const round = await session.submitRound({
      condition,
      target: metrics.target,
    })

    if (rollIntervalRef.current !== null) {
      window.clearInterval(rollIntervalRef.current)
      rollIntervalRef.current = null
    }
    setRollingDisplay(null)

    if (round) {
      setLastRound(round)
      setRollAnimKey((k) => k + 1)
      if (round.status === "cashed_out") {
        soundFx.playCashoutWin()
      } else {
        soundFx.playClick()
      }
    }
  }

  const sliderPercent =
    condition === "under" ? metrics.target : 100 - metrics.target
  const activeRollVal = rollingDisplay ?? lastRound?.diceRoll ?? null
  const markerLeft =
    activeRollVal !== null
      ? Math.max(2, Math.min(98, activeRollVal))
      : null

  return (
    <CasinoGameFrame
      game="dice"
      title="Dice"
      accentBadge="Classic Roll"
      bannerImage="/images/game-dice.svg"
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
      onSubmitBet={handleRoll}
      submitLabel={
        session.busy
          ? "Rolling Dice..."
          : `Roll Dice (${metrics.multiplier.toFixed(2)}x)`
      }
      betControls={
        <div className="space-y-2 sm:space-y-3">
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={session.busy}
              onClick={() => handleConditionChange("over")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 sm:py-2 text-xs font-bold border cursor-pointer transition-colors ${
                condition === "over"
                  ? "bg-amber-400 text-slate-950 border-amber-400"
                  : "bg-[#060913] text-slate-300 border-slate-800 hover:border-amber-500/35"
              }`}
            >
              <ArrowUp size={13} />
              <span>Roll Over</span>
            </button>
            <button
              type="button"
              disabled={session.busy}
              onClick={() => handleConditionChange("under")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 sm:py-2 text-xs font-bold border cursor-pointer transition-colors ${
                condition === "under"
                  ? "bg-amber-400 text-slate-950 border-amber-400"
                  : "bg-[#060913] text-slate-300 border-slate-800 hover:border-amber-500/35"
              }`}
            >
              <ArrowDown size={13} />
              <span>Roll Under</span>
            </button>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-2.5 py-2 sm:p-3.5 grid grid-cols-4 gap-1 sm:block sm:space-y-2 text-[11px] sm:text-xs">
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Target</span>
              <span className="font-mono font-bold text-slate-100 tabular-nums">
                {condition === "over" ? ">" : "<"}{metrics.target.toFixed(0)}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Chance</span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                {metrics.winChancePercent.toFixed(1)}%
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Mult</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {metrics.multiplier.toFixed(2)}x
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between sm:border-t sm:border-slate-800/80 sm:pt-2">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Payout</span>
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
            Recent Dice Rolls (Cryptographically Audited)
          </h2>
          {session.history.length === 0 ? (
            <p className="text-xs text-slate-500">No settled dice rounds yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {session.history.map((h) => (
                <div
                  key={h.id}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-200">
                      Roll{" "}
                      <span className="font-mono text-emerald-400">
                        {h.diceRoll?.toFixed(2)}
                      </span>{" "}
                      ({h.diceCondition === "over" ? ">" : "<"}{" "}
                      {h.diceTarget?.toFixed(2)})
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
      {/* Dice Roll Meter Arena */}
      <div
        className={`rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-3.5 sm:p-6 space-y-3 sm:space-y-7 ${
          lastRound && lastRound.status === "busted" && rollAnimKey > 0 && !rollingDisplay
            ? "casino-shake"
            : ""
        }`}
      >
        <div className="flex flex-col items-center justify-center py-1 sm:py-4 space-y-1.5 sm:space-y-2.5">
          <div
            key={rollAnimKey}
            className={`flex h-10 w-10 sm:h-14 sm:w-14 items-center justify-center rounded-xl sm:rounded-2xl border border-amber-500/35 bg-[#060913] text-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)] ${
              rollingDisplay !== null
                ? "animate-spin"
                : rollAnimKey > 0
                  ? "casino-dice-tumble"
                  : ""
            }`}
          >
            <Dices className="w-5 h-5 sm:w-7 sm:h-7" />
          </div>
          <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-widest text-slate-400">
            {rollingDisplay !== null
              ? "Rolling Provably Fair Number..."
              : lastRound
                ? "Last Server Roll"
                : "Ready to Roll (0.00 – 99.99)"}
          </p>
          <p
            className={`font-space text-4xl sm:text-6xl font-bold tabular-nums tracking-tight ${
              rollingDisplay !== null
                ? "text-amber-300"
                : !lastRound
                  ? "text-slate-100"
                  : lastRound.status === "cashed_out"
                    ? "text-emerald-400 drop-shadow-[0_0_24px_rgba(16,185,129,0.3)]"
                    : "text-rose-400"
            }`}
          >
            {activeRollVal !== null ? activeRollVal.toFixed(2) : "50.00"}
          </p>
          {lastRound && rollingDisplay === null && (
            <p
              key={`pill-${rollAnimKey}`}
              className={`text-[11px] sm:text-xs font-bold px-3 sm:px-3.5 py-0.5 sm:py-1 rounded-full border casino-spring-pop ${
                lastRound.status === "cashed_out"
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                  : "border-rose-500/35 bg-rose-500/15 text-rose-300"
              }`}
            >
              {lastRound.status === "cashed_out"
                ? `Won ₹${lastRound.payoutInr.toFixed(2)} (${lastRound.multiplier.toFixed(2)}x)`
                : `Missed target • -₹${lastRound.betAmountInr.toFixed(2)}`}
            </p>
          )}
        </div>

        {/* Visual Roll Range Slider */}
        <div className="space-y-2 sm:space-y-3">
          <div className="relative pt-6 sm:pt-8 pb-1 sm:pb-2">
            {markerLeft !== null && (
              <div
                className="absolute top-0 -translate-x-1/2 flex flex-col items-center transition-all duration-300 ease-out"
                style={{ left: `${markerLeft}%` }}
              >
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold border shadow-lg ${
                    rollingDisplay !== null
                      ? "bg-amber-400 text-slate-950 border-amber-300"
                      : lastRound?.status === "cashed_out"
                        ? "bg-emerald-500 text-slate-950 border-emerald-300"
                        : "bg-rose-500 text-slate-950 border-rose-300"
                  }`}
                >
                  {activeRollVal?.toFixed(2)}
                </span>
              </div>
            )}

            <div className="h-3.5 sm:h-4 w-full rounded-full overflow-hidden border border-slate-800 bg-rose-500/20 flex shadow-inner">
              {condition === "under" ? (
                <div
                  className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-150"
                  style={{ width: `${sliderPercent}%` }}
                />
              ) : (
                <>
                  <div
                    className="h-full bg-transparent"
                    style={{ width: `${100 - sliderPercent}%` }}
                  />
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-150"
                    style={{ width: `${sliderPercent}%` }}
                  />
                </>
              )}
            </div>

            <input
              type="range"
              aria-label="Dice target slider"
              min={condition === "under" ? 2 : 1.99}
              max={condition === "under" ? 98 : 97.99}
              step={1}
              disabled={session.busy}
              value={metrics.target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full mt-2 accent-amber-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] sm:text-[11px] font-mono text-slate-500">
              <span>0.00</span>
              <span>25.00</span>
              <span>50.00</span>
              <span>75.00</span>
              <span>99.99</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-0.5">
            {[
              { label: "10% Risk", under: 10, over: 89.99 },
              { label: "25% Chance", under: 25, over: 74.99 },
              { label: "50 / 50", under: 50, over: 49.99 },
              { label: "75% Safe", under: 75, over: 24.99 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={session.busy}
                onClick={() =>
                  setTarget(condition === "under" ? p.under : p.over)
                }
                className="rounded-lg border border-slate-800 bg-[#060913] hover:border-amber-500/35 py-1.5 sm:py-2 text-[10px] sm:text-[11px] font-bold text-slate-300 hover:text-amber-300 cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </CasinoGameFrame>
  )
}
