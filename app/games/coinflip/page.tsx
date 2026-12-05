"use client"

import { useState } from "react"
import { Coins, Crown } from "lucide-react"
import {
  CasinoGameFrame,
  type InstantRoundItem,
  useInstantGameSession,
} from "@/components/CasinoGameShell"
import { calculateCoinFlipMultiplier } from "@/lib/game-fairness"
import type { CoinSide } from "@/lib/mongodb"
import { soundFx } from "@/lib/sound-fx"

export default function CoinFlipGamePage() {
  const session = useInstantGameSession("coinflip")
  const [choice, setChoice] = useState<CoinSide>("heads")
  const [lastRound, setLastRound] = useState<InstantRoundItem | null>(null)
  const [flipping, setFlipping] = useState(false)
  const [tossKey, setTossKey] = useState(0)

  const winMultiplier = calculateCoinFlipMultiplier(session.config.rtpPercent)
  const betVal = Number(session.betInput || 0)
  const potentialPayout = Math.round(betVal * winMultiplier * 100) / 100

  async function handleFlip(e: React.FormEvent) {
    e.preventDefault()
    soundFx.playCoinFlip()
    setFlipping(true)
    setTossKey((k) => k + 1)

    const [round] = await Promise.all([
      session.submitRound({ choice }),
      new Promise<void>((r) => {
        window.setTimeout(r, 340)
      }),
    ])

    setFlipping(false)
    if (round) {
      setLastRound(round)
      if (round.status === "cashed_out") {
        soundFx.playCashoutWin()
      } else {
        soundFx.playClick()
      }
    }
  }

  const displayedSide = lastRound?.coinResult ?? choice

  return (
    <CasinoGameFrame
      game="coinflip"
      title="Head or Tail"
      accentBadge="50/50 Flip"
      bannerImage="/images/game-coinflip.jpg"
      username={session.username}
      balance={session.balance}
      config={session.config}
      seedInfo={session.seedInfo}
      betInput={session.betInput}
      setBetInput={session.setBetInput}
      busy={session.busy || flipping}
      errorMsg={session.errorMsg}
      soundOn={session.soundOn}
      toggleSound={session.toggleSound}
      loading={session.loading}
      fairnessOpen={session.fairnessOpen}
      setFairnessOpen={session.setFairnessOpen}
      ageVerified={session.ageVerified}
      setAgeVerified={session.setAgeVerified}
      onLogout={session.handleLogout}
      onSubmitBet={handleFlip}
      submitLabel={
        session.busy || flipping
          ? "Flipping Coin..."
          : `Flip Coin on ${choice === "heads" ? "HEADS" : "TAILS"}`
      }
      betControls={
        <div className="space-y-2 sm:space-y-3">
          <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400 block">
            Pick Side
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(["heads", "tails"] as const).map((side) => (
              <button
                key={side}
                type="button"
                disabled={session.busy || flipping}
                onClick={() => setChoice(side)}
                className={`rounded-xl py-2 sm:py-3 px-3 text-xs font-bold border cursor-pointer transition-all ${
                  choice === side
                    ? side === "heads"
                      ? "border-amber-400 bg-amber-500/15 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.2)]"
                      : "border-emerald-400 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                    : "border-slate-800 bg-[#060913] text-slate-400 hover:border-amber-500/35"
                }`}
              >
                {side === "heads" ? "HEADS" : "TAILS"}
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3.5 grid grid-cols-3 gap-2 sm:block sm:space-y-2 text-[11px] sm:text-xs">
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Chance</span>
              <span className="font-mono font-bold text-slate-100">50.0%</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between">
              <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Mult</span>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {winMultiplier.toFixed(2)}x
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
            Recent Coin Flips
          </h2>
          {session.history.length === 0 ? (
            <p className="text-xs text-slate-500">No settled coin flips yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {session.history.map((h) => (
                <div
                  key={h.id}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-200">
                      Landed{" "}
                      <span className="uppercase text-amber-300">
                        {h.coinResult}
                      </span>{" "}
                      (picked <span className="uppercase">{h.coinChoice}</span>)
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
      {/* Recent Flips Strip */}
      {session.history.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500 shrink-0 mr-1">
            Streak:
          </span>
          {session.history.map((h) => (
            <span
              key={h.id}
              className={`inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full border font-space text-[10px] sm:text-[11px] font-bold shrink-0 ${
                h.coinResult === "heads"
                  ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                  : "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
              }`}
              title={h.coinResult?.toUpperCase()}
            >
              {h.coinResult === "heads" ? "H" : "T"}
            </span>
          ))}
        </div>
      )}

      {/* Animated Coin Stage */}
      <div
        className={`rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-4 sm:p-8 flex flex-col items-center justify-center text-center space-y-2.5 sm:space-y-5 min-h-[190px] sm:min-h-[300px] ${
          lastRound && lastRound.status === "busted" && !flipping
            ? "casino-shake"
            : ""
        }`}
      >
        <div
          key={tossKey}
          className={`relative flex h-24 w-24 sm:h-36 sm:w-36 items-center justify-center rounded-full border-4 transition-colors duration-300 ${
            flipping
              ? "casino-coin-toss border-amber-400 bg-gradient-to-br from-amber-500/30 to-amber-700/15 text-amber-200 shadow-[0_0_48px_rgba(245,158,11,0.35)]"
              : displayedSide === "heads"
                ? "casino-spring-pop border-amber-400 bg-gradient-to-br from-amber-500/25 via-amber-500/10 to-slate-950 text-amber-300 shadow-[0_0_44px_rgba(245,158,11,0.28)]"
                : "casino-spring-pop border-emerald-400 bg-gradient-to-br from-emerald-500/25 via-emerald-500/10 to-slate-950 text-emerald-300 shadow-[0_0_44px_rgba(16,185,129,0.28)]"
          }`}
        >
          <div className="flex h-20 w-20 sm:h-28 sm:w-28 flex-col items-center justify-center rounded-full border border-white/15">
            {displayedSide === "heads" ? (
              <Crown className="w-6 h-6 sm:w-7 sm:h-7" />
            ) : (
              <Coins className="w-6 h-6 sm:w-7 sm:h-7" />
            )}
            <span className="font-space text-sm sm:text-lg font-bold uppercase tracking-widest mt-1">
              {flipping ? "..." : displayedSide === "heads" ? "HEADS" : "TAILS"}
            </span>
          </div>
        </div>

        <div className="space-y-1 sm:space-y-1.5">
          {flipping ? (
            <p className="font-space text-base sm:text-lg font-bold text-amber-300">
              Spinning Coin...
            </p>
          ) : lastRound ? (
            <>
              <p
                className={`font-space text-base sm:text-xl font-bold casino-spring-pop ${
                  lastRound.status === "cashed_out"
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {lastRound.status === "cashed_out"
                  ? `You Won ₹${lastRound.payoutInr.toFixed(2)}!`
                  : `Landed on ${lastRound.coinResult?.toUpperCase()} — Try again`}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-400 font-mono">
                Picked {lastRound.coinChoice?.toUpperCase()} • Result{" "}
                {lastRound.coinResult?.toUpperCase()} • #{lastRound.nonce}
              </p>
            </>
          ) : (
            <>
              <p className="font-space text-base sm:text-lg font-bold text-slate-200">
                Choose Heads or Tails to Flip
              </p>
              <p className="text-[11px] sm:text-xs text-slate-400">
                50/50 verified outcome paying {winMultiplier.toFixed(2)}x
              </p>
            </>
          )}
        </div>
      </div>
    </CasinoGameFrame>
  )
}
