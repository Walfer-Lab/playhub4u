"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Hand,
  Scissors,
  ScrollText,
  ShieldCheck,
  Shuffle,
  Swords,
  Volume2,
  VolumeX,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import FairnessModal from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"
import { calculateRpsMultiplier } from "@/lib/game-fairness"
import type { RpsMove, RpsThrowEntry } from "@/lib/mongodb"
import { soundFx } from "@/lib/sound-fx"

interface RpsConfig {
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

interface ActiveRpsRound {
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

interface RpsHistoryItem {
  id: string
  betAmountInr: number
  payoutInr: number
  multiplier: number
  status: string
  wins: number
  rounds: RpsThrowEntry[]
  nonce: number
  createdAt: string
}

const RPS_MOVES: { id: RpsMove; label: string; beats: string; icon: typeof Hand }[] = [
  { id: "stone", label: "Stone", beats: "Beats Scissors", icon: Hand },
  { id: "paper", label: "Paper", beats: "Beats Stone", icon: ScrollText },
  { id: "scissors", label: "Scissors", beats: "Beats Paper", icon: Scissors },
]

export default function RpsGamePage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [config, setConfig] = useState<RpsConfig>({
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  })
  const [seedInfo, setSeedInfo] = useState<{
    serverSeedHash: string
    clientSeed: string
    nonce: number
  } | null>(null)
  const [activeRound, setActiveRound] = useState<ActiveRpsRound | null>(null)
  const [lastSettled, setLastSettled] = useState<RpsHistoryItem | null>(null)
  const [lastThrow, setLastThrow] = useState<RpsThrowEntry | null>(null)
  const [history, setHistory] = useState<RpsHistoryItem[]>([])

  const [betInput, setBetInput] = useState("10")
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [soundOn, setSoundOn] = useState(true)
  const [loading, setLoading] = useState(true)
  const [fairnessOpen, setFairnessOpen] = useState(false)
  const [ageVerified, setAgeVerified] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/games/rps"), fetch("/api/games/responsible")])
      .then(async ([rpsRes, rgRes]) => {
        if (!active) return
        if (rpsRes.status === 401) {
          router.push("/login")
          return
        }
        const rData = await rpsRes.json()
        setBalance(Number(rData.balance || 0))
        setUsername(rData.username || null)
        if (rData.config) setConfig(rData.config)
        if (rData.seedInfo) setSeedInfo(rData.seedInfo)
        setActiveRound(rData.activeRound || null)
        if (rData.activeRound?.rounds?.length > 0) {
          setLastThrow(
            rData.activeRound.rounds[rData.activeRound.rounds.length - 1]
          )
        }
        setHistory(rData.history || [])

        if (rgRes.ok) {
          const rgData = await rgRes.json()
          setAgeVerified(Boolean(rgData?.ageVerified))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [router])

  async function handleStartBet(e: React.FormEvent) {
    e.preventDefault()
    if (busy || activeRound) return
    setErrorMsg("")
    setBusy(true)
    setLastSettled(null)
    setLastThrow(null)
    soundFx.playClick()

    try {
      const res = await fetch("/api/games/rps/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          betAmountInr: Number(betInput || 0),
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not start round.")
        if (data.code === "requires_attestation") {
          setAgeVerified(false)
        }
        return
      }
      setActiveRound(data.round)
      setBalance(Number(data.newBalance))
      if (data.seedInfo) setSeedInfo(data.seedInfo)
    } finally {
      setBusy(false)
    }
  }

  async function handleThrowMove(choice: RpsMove) {
    if (!activeRound || busy) return
    setErrorMsg("")
    setBusy(true)
    soundFx.playRpsClash()

    try {
      const res = await fetch("/api/games/rps/throw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: activeRound.id,
          choice,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not resolve throw.")
        return
      }

      if (data.entry) setLastThrow(data.entry)
      setBalance(Number(data.newBalance))

      if (data.settled) {
        setActiveRound(null)
        setLastSettled(data.settledRound || null)
        if (data.settledRound) {
          setHistory((prev) =>
            [data.settledRound as RpsHistoryItem, ...prev].slice(0, 12)
          )
        }
        if (data.throwOutcome === "win") {
          soundFx.playCashoutWin()
        } else {
          soundFx.playCrash()
        }
      } else {
        setActiveRound(data.round)
        if (data.throwOutcome === "win") {
          soundFx.playGem(data.round?.wins || 1)
        } else if (data.throwOutcome === "draw") {
          soundFx.playDraw()
        }
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleCashout() {
    if (!activeRound || !activeRound.canCashout || busy) return
    setErrorMsg("")
    setBusy(true)

    try {
      const res = await fetch("/api/games/rps/cashout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roundId: activeRound.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not cash out.")
        return
      }
      soundFx.playCashoutWin()
      setActiveRound(null)
      setLastSettled(data.settledRound || null)
      setBalance(Number(data.newBalance))
      if (data.settledRound) {
        setHistory((prev) =>
          [data.settledRound as RpsHistoryItem, ...prev].slice(0, 12)
        )
      }
    } finally {
      setBusy(false)
    }
  }

  function handleRandomPick() {
    if (!activeRound || busy) return
    const moves: RpsMove[] = ["stone", "paper", "scissors"]
    const randomMove = moves[Math.floor(Math.random() * moves.length)]
    void handleThrowMove(randomMove)
  }

  function toggleSound() {
    const next = !soundOn
    soundFx.enabled = next
    setSoundOn(next)
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-400 flex items-center justify-center text-sm">
        Loading Stone Paper Scissors Arena...
      </div>
    )
  }

  const currentWins = activeRound?.wins ?? 0
  const ladderSteps = [1, 2, 3, 4, 5, 6].map((winNum) => ({
    wins: winNum,
    mult: calculateRpsMultiplier({
      wins: winNum,
      rtpPercent: config.rtpPercent,
    }),
  }))

  const displayedPlayer = lastThrow
    ? RPS_MOVES.find((m) => m.id === lastThrow.playerMove)
    : null
  const displayedHouse = lastThrow
    ? RPS_MOVES.find((m) => m.id === lastThrow.houseMove)
    : null
  const PlayerIcon = displayedPlayer?.icon ?? Hand
  const HouseIcon = displayedHouse?.icon ?? Swords

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader username={username} balance={balance} onLogout={handleLogout} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2.5 sm:py-6 space-y-2.5 sm:space-y-5">
        {/* Top Bar with Artwork Banner */}
        <div className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-amber-500/20 casino-card px-2.5 py-2 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
          <Image
            src="/images/game-rps.svg"
            alt="Stone Paper Scissors artwork"
            fill
            sizes="(max-width: 1200px) 100vw, 1152px"
            className="object-cover opacity-25 pointer-events-none select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/85 to-[#060913]/70 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2 sm:gap-3.5 min-w-0">
            <Link
              href="/games"
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/40 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-200 transition-colors shrink-0"
            >
              <ArrowLeft size={13} className="text-amber-400" />
              <span>Games</span>
            </Link>
            <div className="hidden sm:block relative h-11 w-16 rounded-lg overflow-hidden border border-amber-500/30 shrink-0 shadow-[0_0_16px_rgba(251,191,36,0.16)]">
              <Image
                src="/images/game-rps.svg"
                alt="Stone Paper Scissors"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="font-space text-base sm:text-xl font-bold text-slate-50 truncate">
                  Stone Paper Scissors
                </h1>
                <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-amber-300 shrink-0">
                  Streak
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">
                Win to double your multiplier • Ties replay free • Cash out anytime after 1 win
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle sound"
              className="rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/35 p-1.5 sm:p-2 text-slate-300 cursor-pointer transition-colors"
            >
              {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button
              type="button"
              onClick={() => setFairnessOpen(true)}
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-emerald-500/30 bg-[#0d1424]/90 hover:border-emerald-400/50 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              <ShieldCheck size={13} className="text-emerald-400" />
              <span>Fairness</span>
            </button>
          </div>
        </div>

        {/* 12-Col Casino Arena: Stage first on mobile, side-by-side on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-5 items-start">
          {/* Progression Ladder + Duel Stage — FIRST on mobile, Right 8 cols row 1 on desktop */}
          <div className="order-1 lg:order-none lg:col-start-5 lg:row-start-1 lg:col-span-8 space-y-2.5 sm:space-y-4">
            {/* Multiplier Ladder Strip */}
            <div className="rounded-xl sm:rounded-2xl border border-amber-500/15 casino-card p-2.5 sm:p-4 space-y-1.5 sm:space-y-2.5">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Win Multiplier Ladder</span>
                <span className="hidden sm:inline text-slate-500">
                  Tie = Replay Same Step • Win = Next Step
                </span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 sm:grid sm:grid-cols-6 sm:gap-2">
                {ladderSteps.map((step) => {
                  const achieved = Boolean(activeRound && currentWins >= step.wins)
                  const isCurrentTarget = Boolean(
                    activeRound && currentWins + 1 === step.wins
                  )
                  return (
                    <div
                      key={step.wins}
                      className={`min-w-[66px] sm:min-w-0 shrink-0 rounded-lg border px-2 py-1 sm:px-2.5 sm:py-2 text-center transition-all ${achieved
                        ? "border-emerald-500/50 bg-emerald-500/15 casino-spring-pop"
                        : isCurrentTarget
                          ? "border-amber-400/60 bg-amber-500/15 shadow-[0_0_16px_rgba(251,191,36,0.18)]"
                          : "border-slate-800/80 bg-[#060913]"
                        }`}
                    >
                      <span className="block text-[9px] sm:text-[10px] font-semibold text-slate-500">
                        {step.wins} Win{step.wins > 1 ? "s" : ""}
                      </span>
                      <span
                        className={`font-space text-[11px] sm:text-xs font-bold tabular-nums ${achieved
                          ? "text-emerald-300"
                          : isCurrentTarget
                            ? "text-amber-300"
                            : "text-slate-300"
                          }`}
                      >
                        {step.mult.toFixed(2)}x
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Interactive Duel Stage */}
            <div
              className={`rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-3 sm:p-6 space-y-3 sm:space-y-6 ${lastSettled?.status === "busted" ? "casino-shake" : ""
                }`}
            >
              <div className="grid grid-cols-3 items-center gap-2 sm:gap-4 text-center">
                <div
                  key={`player-${lastThrow?.step ?? "idle"}`}
                  className={`rounded-xl border border-slate-800/80 bg-[#060913] p-2.5 sm:p-5 flex flex-col items-center gap-1.5 sm:gap-2 ${lastThrow ? "casino-clash-left" : ""
                    }`}
                >
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    You
                  </span>
                  <div className="flex h-11 w-11 sm:h-16 sm:w-16 items-center justify-center rounded-xl sm:rounded-2xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.2)]">
                    <PlayerIcon className="w-5 h-5 sm:w-7 sm:h-7" />
                  </div>
                  <span className="font-space text-xs sm:text-sm font-bold text-slate-100">
                    {displayedPlayer ? displayedPlayer.label : "Ready"}
                  </span>
                </div>

                <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2">
                  <span className="font-space text-base sm:text-xl font-bold text-amber-400/80">
                    VS
                  </span>
                  {lastSettled ? (
                    <span
                      className={`rounded-full px-2 sm:px-3 py-0.5 sm:py-1 text-[10px] sm:text-xs font-bold border casino-spring-pop ${lastSettled.status === "cashed_out"
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        }`}
                    >
                      {lastSettled.status === "cashed_out"
                        ? `Won ₹${lastSettled.payoutInr.toFixed(2)}`
                        : `Bust -₹${lastSettled.betAmountInr.toFixed(0)}`}
                    </span>
                  ) : lastThrow ? (
                    <span
                      key={`outcome-${lastThrow.step}`}
                      className={`rounded-full px-2 sm:px-3 py-0.5 sm:py-1 text-[10px] sm:text-xs font-bold border casino-spring-pop ${lastThrow.outcome === "win"
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                        : lastThrow.outcome === "draw"
                          ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                          : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        }`}
                    >
                      {lastThrow.outcome === "win"
                        ? `Win! ${lastThrow.multiplierAfter.toFixed(2)}x`
                        : lastThrow.outcome === "draw"
                          ? "Draw!"
                          : "House Won"}
                    </span>
                  ) : activeRound ? (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 sm:px-3 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-amber-300">
                      {activeRound.nextMultiplier.toFixed(2)}x Next
                    </span>
                  ) : (
                    <span className="text-[10px] sm:text-[11px] text-slate-500">
                      Bet to play
                    </span>
                  )}
                </div>

                <div
                  key={`house-${lastThrow?.step ?? "idle"}`}
                  className={`rounded-xl border border-slate-800/80 bg-[#060913] p-2.5 sm:p-5 flex flex-col items-center gap-1.5 sm:gap-2 ${lastThrow ? "casino-clash-right" : ""
                    }`}
                >
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    House
                  </span>
                  <div
                    className={`flex h-11 w-11 sm:h-16 sm:w-16 items-center justify-center rounded-xl sm:rounded-2xl border ${displayedHouse
                      ? "border-rose-500/35 bg-rose-500/15 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.2)]"
                      : "border-slate-800 bg-[#0d1424] text-slate-500"
                      }`}
                  >
                    <HouseIcon className="w-5 h-5 sm:w-7 sm:h-7" />
                  </div>
                  <span className="font-space text-xs sm:text-sm font-bold text-slate-100">
                    {displayedHouse ? displayedHouse.label : "Waiting"}
                  </span>
                </div>
              </div>

              {/* Move Selector Cards */}
              <div className="space-y-1.5 sm:space-y-2">
                <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-400">
                  <span className="font-semibold uppercase tracking-wider">
                    {activeRound
                      ? activeRound.canCashout
                        ? `Pick Move for ${activeRound.nextMultiplier.toFixed(2)}x`
                        : `Pick Move (${activeRound.nextMultiplier.toFixed(2)}x)`
                      : "Bet Below to Unlock Moves"}
                  </span>
                  {activeRound && activeRound.rounds.length > 0 && (
                    <span className="font-mono text-[10px] sm:text-[11px] text-slate-500">
                      Throws: {activeRound.rounds.length}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {RPS_MOVES.map((m) => {
                    const Icon = m.icon
                    const enabled = Boolean(activeRound) && !busy
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!enabled}
                        onClick={() => void handleThrowMove(m.id)}
                        className={`rounded-xl border p-2.5 sm:p-4 flex flex-col items-center gap-1 sm:gap-1.5 transition-all ${enabled
                          ? "border-slate-700/80 bg-[#060913] hover:border-amber-400 hover:bg-amber-500/10 text-slate-100 cursor-pointer active:scale-[0.98]"
                          : "border-slate-800/80 bg-[#060913]/60 text-slate-500 opacity-60 cursor-not-allowed"
                          }`}
                      >
                        <Icon
                          className={`w-5 h-5 sm:w-6 sm:h-6 ${enabled ? "text-amber-400" : "text-slate-500"}`}
                        />
                        <span className="font-space text-xs sm:text-sm font-bold">
                          {m.label}
                        </span>
                        <span className="hidden sm:inline text-[10px] text-slate-500">
                          {m.beats}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Active Streak Step Log */}
              {activeRound && activeRound.rounds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] text-slate-500 mr-1">
                    Throws:
                  </span>
                  {activeRound.rounds.map((r) => (
                    <span
                      key={r.step}
                      className={`rounded-md border px-2 py-0.5 text-[10px] sm:text-[11px] font-mono ${r.outcome === "win"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        }`}
                    >
                      #{r.step} {r.playerMove} vs {r.houseMove} (
                      {r.outcome === "win"
                        ? `${r.multiplierAfter.toFixed(2)}x`
                        : "draw"}
                      )
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bet Controls — SECOND on mobile (right below duel stage), Left 4 cols on desktop */}
          <form
            onSubmit={handleStartBet}
            className="order-2 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:col-span-4 rounded-2xl border border-amber-500/15 casino-card p-3 sm:p-5 space-y-2.5 sm:space-y-4"
          >
            <div
              className={
                activeRound
                  ? "hidden lg:block space-y-1.5"
                  : "space-y-1 sm:space-y-1.5"
              }
            >
              <div className="flex items-center justify-between text-[11px] sm:text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-400">
                  Bet Amount (₹)
                </span>
                <span className="font-mono text-amber-300/90 tabular-nums">
                  Bal: ₹{balance.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <input
                  type="number"
                  step="0.5"
                  min={config.minBetInr}
                  max={config.maxBetInr}
                  disabled={Boolean(activeRound) || busy}
                  value={betInput}
                  onChange={(e) => setBetInput(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-slate-700/80 bg-[#060913] px-2.5 sm:px-3 py-1.5 sm:py-2.5 font-mono text-xs sm:text-sm font-bold text-slate-50 outline-none focus:border-amber-400 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={Boolean(activeRound) || busy}
                  onClick={() =>
                    setBetInput(
                      String(
                        Math.max(
                          config.minBetInr,
                          Math.round((Number(betInput || 1) / 2) * 100) / 100
                        )
                      )
                    )
                  }
                  className="rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-2.5 py-1.5 sm:py-2.5 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-40"
                >
                  ½
                </button>
                <button
                  type="button"
                  disabled={Boolean(activeRound) || busy}
                  onClick={() =>
                    setBetInput(
                      String(
                        Math.min(
                          config.maxBetInr,
                          balance || config.maxBetInr,
                          Math.round(Number(betInput || 1) * 2 * 100) / 100
                        )
                      )
                    )
                  }
                  className="rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-2.5 py-1.5 sm:py-2.5 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-40"
                >
                  2×
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {[5, 10, 25, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={Boolean(activeRound) || busy}
                    onClick={() =>
                      setBetInput(
                        String(
                          Math.min(
                            config.maxBetInr,
                            Math.max(config.minBetInr, amt)
                          )
                        )
                      )
                    }
                    className="rounded-md border border-slate-800 bg-[#060913] hover:border-amber-500/35 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-slate-400 hover:text-amber-300 cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Active / Preview Multiplier Panel */}
            <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3.5 grid grid-cols-3 gap-2 sm:block sm:space-y-2 text-[11px] sm:text-xs">
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Streak</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {activeRound ? `${activeRound.wins}W` : "0W"}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Next Win</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {activeRound
                    ? `${activeRound.nextMultiplier.toFixed(2)}x`
                    : `${ladderSteps[0].mult.toFixed(2)}x`}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:border-t sm:border-slate-800/80 sm:pt-2">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Payout</span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  ₹
                  {activeRound
                    ? activeRound.potentialPayoutInr.toFixed(2)
                    : (Number(betInput || 0) * ladderSteps[0].mult).toFixed(2)}
                </span>
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 sm:py-2 text-xs text-rose-300 [overflow-wrap:anywhere]">
                {errorMsg}
              </p>
            )}

            {activeRound ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || !activeRound.canCashout}
                  onClick={() => void handleCashout()}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] cursor-pointer transition-all"
                >
                  {activeRound.canCashout
                    ? `Cash Out ₹${activeRound.potentialPayoutInr.toFixed(2)} (${activeRound.currentMultiplier.toFixed(2)}x)`
                    : "Win 1 Throw to Unlock Cash-out"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRandomPick}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] py-2 sm:py-2.5 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Shuffle size={13} className="text-amber-400" />
                  <span>Random Throw</span>
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={busy || !config.enabled}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_26px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
              >
                {busy
                  ? "Starting Streak..."
                  : !config.enabled
                    ? "Stone Paper Scissors Paused"
                    : "Bet & Start Round"}
              </button>
            )}

            {seedInfo && (
              <div className="hidden sm:block pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                <p className="font-semibold text-slate-400">
                  Pre-Committed Fair Hash (Nonce #
                  {activeRound?.nonce ?? seedInfo.nonce + 1})
                </p>
                <p className="font-mono truncate">
                  {activeRound?.serverSeedHash ?? seedInfo.serverSeedHash}
                </p>
              </div>
            )}
          </form>

          {/* Recent Settled Streaks — THIRD on mobile, Right 8 cols row 2 on desktop */}
          <div className="order-3 lg:order-none lg:col-start-5 lg:row-start-2 lg:col-span-8">
            <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Recent RPS Streaks
              </h2>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No settled Stone Paper Scissors rounds yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="py-2.5 flex items-center justify-between text-xs gap-3"
                    >
                      <div>
                        <p className="font-semibold text-slate-200">
                          {h.wins} Win{h.wins === 1 ? "" : "s"} •{" "}
                          {h.rounds.length > 0
                            ? `${h.rounds.length} throw${h.rounds.length === 1 ? "" : "s"}`
                            : "Settled"}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          Nonce #{h.nonce} • Bet ₹{h.betAmountInr.toFixed(2)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${h.status === "cashed_out"
                          ? "text-emerald-400"
                          : h.status === "draw"
                            ? "text-amber-300"
                            : "text-rose-400"
                          }`}
                      >
                        {h.status === "cashed_out"
                          ? `+₹${h.payoutInr.toFixed(2)} (${h.multiplier.toFixed(2)}x)`
                          : h.status === "draw"
                            ? `₹${h.payoutInr.toFixed(2)} (1.00x)`
                            : `-₹${h.betAmountInr.toFixed(2)}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <FairnessModal
        open={fairnessOpen}
        onClose={() => setFairnessOpen(false)}
        defaultGame="rps"
      />
      <ResponsibleGamingModal
        open={!ageVerified}
        required
        onClose={() => { }}
        onSaved={() => setAgeVerified(true)}
      />
      <SiteFooter />
    </div>
  )
}
