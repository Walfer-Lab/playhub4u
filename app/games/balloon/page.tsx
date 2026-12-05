"use client"

import { type CSSProperties, useCallback, useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowUpCircle,
  Flame,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import FairnessModal from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"
import {
  calculateBalloonMultiplier,
  getBalloonMaxSafePumps,
} from "@/lib/game-fairness"
import type { BalloonDifficulty } from "@/lib/mongodb"
import { soundFx } from "@/lib/sound-fx"

interface BalloonConfig {
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

interface ActiveBalloonRound {
  id: string
  difficulty: BalloonDifficulty
  popCount: number
  maxSafePumps: number
  betAmountInr: number
  pumps: number
  currentMultiplier: number
  nextMultiplier: number
  potentialPayoutInr: number
  canCashout: boolean
  serverSeedHash: string
  clientSeed: string
  nonce: number
}

interface BalloonHistoryItem {
  id: string
  difficulty: BalloonDifficulty
  pumps: number
  popAt: number | null
  betAmountInr: number
  payoutInr: number
  multiplier: number
  status: string
  nonce: number
  createdAt: string
}

const DIFFICULTIES: {
  id: BalloonDifficulty
  label: string
  badge: string
}[] = [
  { id: "easy", label: "Easy", badge: "Low Risk" },
  { id: "medium", label: "Medium", badge: "Balanced" },
  { id: "hard", label: "Hard", badge: "High" },
  { id: "expert", label: "Expert", badge: "Extreme" },
]

const POP_SHARDS: {
  tx: string
  ty: string
  rot: string
  color: string
  size: string
}[] = [
  { tx: "-105px", ty: "-82px", rot: "-140deg", color: "bg-rose-400", size: "h-3 w-5" },
  { tx: "0px", ty: "-118px", rot: "85deg", color: "bg-amber-300", size: "h-3.5 w-3.5" },
  { tx: "102px", ty: "-84px", rot: "160deg", color: "bg-rose-500", size: "h-3 w-5" },
  { tx: "126px", ty: "6px", rot: "210deg", color: "bg-amber-400", size: "h-2.5 w-4" },
  { tx: "92px", ty: "88px", rot: "-175deg", color: "bg-rose-300", size: "h-3.5 w-4" },
  { tx: "-8px", ty: "108px", rot: "130deg", color: "bg-amber-200", size: "h-3 w-3" },
  { tx: "-98px", ty: "86px", rot: "-110deg", color: "bg-rose-500", size: "h-3 w-4.5" },
  { tx: "-124px", ty: "-8px", rot: "195deg", color: "bg-amber-400", size: "h-2.5 w-4" },
  { tx: "-52px", ty: "-108px", rot: "-65deg", color: "bg-white/90", size: "h-2 w-3.5" },
  { tx: "58px", ty: "96px", rot: "95deg", color: "bg-emerald-300", size: "h-2 w-3.5" },
]

export default function BalloonGamePage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [config, setConfig] = useState<BalloonConfig>({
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
  const [difficulty, setDifficulty] = useState<BalloonDifficulty>("medium")
  const [activeRound, setActiveRound] = useState<ActiveBalloonRound | null>(null)
  const [lastSettled, setLastSettled] = useState<BalloonHistoryItem | null>(null)
  const [history, setHistory] = useState<BalloonHistoryItem[]>([])
  const [pumpAnimKey, setPumpAnimKey] = useState(0)

  const [betInput, setBetInput] = useState("10")
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [soundOn, setSoundOn] = useState(true)
  const [loading, setLoading] = useState(true)
  const [fairnessOpen, setFairnessOpen] = useState(false)
  const [ageVerified, setAgeVerified] = useState(true)

  const refreshState = useCallback(async () => {
    const [res, rgRes] = await Promise.all([
      fetch("/api/games/balloon"),
      fetch("/api/games/responsible"),
    ])
    if (res.status === 401) {
      router.push("/login")
      return
    }
    const bData = await res.json()
    setBalance(Number(bData.balance || 0))
    setUsername(bData.username || null)
    if (bData.config) setConfig(bData.config)
    if (bData.seedInfo) setSeedInfo(bData.seedInfo)
    setActiveRound(bData.activeRound || null)
    if (bData.activeRound?.difficulty) {
      setDifficulty(bData.activeRound.difficulty)
    }
    setHistory(bData.history || [])

    if (rgRes.ok) {
      const rgData = await rgRes.json()
      setAgeVerified(Boolean(rgData?.ageVerified))
    }
  }, [router])

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/games/balloon"), fetch("/api/games/responsible")])
      .then(async ([res, rgRes]) => {
        if (!active) return
        if (res.status === 401) {
          router.push("/login")
          return
        }
        const bData = await res.json()
        setBalance(Number(bData.balance || 0))
        setUsername(bData.username || null)
        if (bData.config) setConfig(bData.config)
        if (bData.seedInfo) setSeedInfo(bData.seedInfo)
        setActiveRound(bData.activeRound || null)
        if (bData.activeRound?.difficulty) {
          setDifficulty(bData.activeRound.difficulty)
        }
        setHistory(bData.history || [])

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
    soundFx.playClick()

    try {
      const res = await fetch("/api/games/balloon/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          betAmountInr: Number(betInput || 0),
          difficulty,
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not start Balloon round.")
        if (data.code === "requires_attestation") {
          setAgeVerified(false)
        }
        return
      }
      setActiveRound(data.round)
      setBalance(Number(data.newBalance))
      if (data.seedInfo) setSeedInfo(data.seedInfo)
      setPumpAnimKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  async function handlePump() {
    if (!activeRound || busy) return
    setErrorMsg("")
    setBusy(true)

    try {
      const res = await fetch("/api/games/balloon/pump", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roundId: activeRound.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not pump balloon.")
        await refreshState()
        return
      }

      setBalance(Number(data.newBalance))
      setPumpAnimKey((k) => k + 1)

      if (data.settled) {
        setActiveRound(null)
        setLastSettled(data.settledRound || null)
        if (data.settledRound) {
          setHistory((prev) =>
            [data.settledRound as BalloonHistoryItem, ...prev].slice(0, 12)
          )
        }
        if (data.outcome === "popped") {
          soundFx.playBalloonPop()
        } else {
          soundFx.playCashoutWin()
        }
      } else {
        setActiveRound(data.round)
        soundFx.playBalloonPump(data.round?.pumps || 1)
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
      const res = await fetch("/api/games/balloon/cashout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roundId: activeRound.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not cash out.")
        await refreshState()
        return
      }
      soundFx.playCashoutWin()
      setActiveRound(null)
      setLastSettled(data.settledRound || null)
      setBalance(Number(data.newBalance))
      if (data.settledRound) {
        setHistory((prev) =>
          [data.settledRound as BalloonHistoryItem, ...prev].slice(0, 12)
        )
      }
    } finally {
      setBusy(false)
    }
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
        Loading Balloon Arena...
      </div>
    )
  }

  const activeDifficulty = activeRound?.difficulty ?? difficulty
  const maxSafe = getBalloonMaxSafePumps(activeDifficulty)
  const currentPumps = activeRound?.pumps ?? lastSettled?.pumps ?? 0
  const isPopped = lastSettled?.status === "busted"
  const isWon = lastSettled?.status === "cashed_out"

  const stepStart = Math.max(1, (activeRound?.pumps ?? 0) + 1 - 2)
  const ladderSteps = Array.from({ length: 6 }, (_, idx) => stepStart + idx)
    .filter((pumpNum) => pumpNum <= maxSafe)
    .map((pumpNum) => ({
      pump: pumpNum,
      mult: calculateBalloonMultiplier({
        pumps: pumpNum,
        difficulty: activeDifficulty,
        rtpPercent: config.rtpPercent,
      }),
    }))

  const previewFirstMult = calculateBalloonMultiplier({
    pumps: 1,
    difficulty: activeDifficulty,
    rtpPercent: config.rtpPercent,
  })

  const balloonScale = isPopped
    ? 0.25
    : activeRound
      ? Math.min(1.38, 0.72 + Math.min(10, currentPumps) * 0.065)
      : isWon
        ? Math.min(1.35, 0.72 + Math.min(10, lastSettled?.pumps || 1) * 0.062)
        : 0.72

  const shownMultiplier = activeRound
    ? activeRound.currentMultiplier
    : isWon
      ? lastSettled.multiplier
      : isPopped
        ? 0
        : 1

  const pressureTierColor =
    currentPumps >= 6 || activeDifficulty === "expert"
      ? "from-rose-400 via-rose-500 to-rose-800"
      : currentPumps >= 3 || activeDifficulty === "hard"
        ? "from-amber-300 via-rose-500 to-rose-700"
        : "from-emerald-300 via-amber-400 to-amber-600"

  const isHighTension =
    Boolean(activeRound) &&
    (currentPumps >= 3 ||
      activeDifficulty === "hard" ||
      activeDifficulty === "expert")

  const tensionRatio = activeRound
    ? Math.min(
        100,
        Math.round(
          (activeRound.pumps / Math.max(1, Math.min(activeRound.maxSafePumps, 8))) *
            100,
        ),
      )
    : isPopped
      ? 100
      : 0

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader username={username} balance={balance} onLogout={handleLogout} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2.5 sm:py-6 space-y-2.5 sm:space-y-5">
        {/* Top Bar with Artwork Banner */}
        <div className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-amber-500/20 casino-card px-2.5 py-2 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
          <Image
            src="/images/game-balloon.svg"
            alt="Balloon artwork"
            fill
            sizes="(max-width: 1200px) 100vw, 1152px"
            className="object-cover opacity-30 pointer-events-none select-none"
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
                src="/images/game-balloon.svg"
                alt="Balloon"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="font-space text-base sm:text-2xl font-bold text-slate-50 truncate">
                  Balloon Pump
                </h1>
                <span className="rounded bg-rose-500/15 border border-rose-500/30 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-rose-300 shrink-0">
                  Stake Style
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">
                Inflate step by step to multiply your payout — cash out before it
                bursts!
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
          {/* Interactive Balloon Pump Stage — FIRST on mobile, Right 8 cols row 1 on desktop */}
          <div className="order-1 lg:order-none lg:col-start-5 lg:row-start-1 lg:col-span-8 space-y-2.5 sm:space-y-4">
            {/* Multiplier Step Ladder */}
            <div className="rounded-xl sm:rounded-2xl border border-amber-500/15 casino-card p-2.5 sm:p-4 space-y-1.5 sm:space-y-2.5">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Multiplier Ladder</span>
                <span className="text-slate-500 capitalize">
                  {activeDifficulty} • Max {maxSafe} Pumps
                </span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 sm:grid sm:grid-cols-6 sm:gap-2">
                {ladderSteps.map((step) => {
                  const achieved = Boolean(
                    activeRound && activeRound.pumps >= step.pump
                  )
                  const isNextTarget = Boolean(
                    activeRound && activeRound.pumps + 1 === step.pump
                  )
                  return (
                    <div
                      key={step.pump}
                      className={`min-w-[66px] sm:min-w-0 shrink-0 rounded-lg border px-2 py-1 sm:px-2.5 sm:py-2 text-center transition-all ${
                        achieved
                          ? "border-emerald-500/50 bg-emerald-500/15 casino-spring-pop"
                          : isNextTarget
                            ? "border-amber-400/60 bg-amber-500/15 shadow-[0_0_16px_rgba(251,191,36,0.18)]"
                            : "border-slate-800/80 bg-[#060913]"
                      }`}
                    >
                      <span className="block text-[9px] sm:text-[10px] font-semibold text-slate-500">
                        #{step.pump}
                      </span>
                      <span
                        className={`font-space text-[11px] sm:text-xs font-bold tabular-nums ${
                          achieved
                            ? "text-emerald-300"
                            : isNextTarget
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

            {/* Balloon Inflation Center Stage */}
            <div
              className={`rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-3.5 sm:p-8 flex flex-col items-center justify-between min-h-[215px] sm:min-h-[395px] relative overflow-hidden ${
                isPopped ? "casino-shake" : ""
              }`}
            >
              {/* Tension Glow Backdrop */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-52 w-52 sm:h-72 sm:w-72 rounded-full blur-3xl transition-all duration-300 ${
                  isPopped
                    ? "bg-rose-500/45 opacity-100 scale-125"
                    : isWon
                      ? "bg-emerald-500/35 opacity-100 scale-110"
                      : isHighTension
                        ? "bg-rose-500/25 opacity-100 scale-105"
                        : activeRound
                          ? "bg-amber-400/22 opacity-100"
                          : "bg-emerald-500/12 opacity-75"
                }`}
              />

              {/* Status Banner + Live Pressure Gauge */}
              <div className="relative z-10 w-full space-y-1.5 sm:space-y-2">
                <div className="w-full flex items-center justify-between text-[11px] sm:text-xs gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#060913]/90 px-2.5 sm:px-3 py-0.5 sm:py-1 font-semibold text-slate-300">
                    <Flame
                      size={12}
                      className={
                        isPopped || isHighTension
                          ? "text-rose-400 animate-pulse"
                          : "text-amber-400"
                      }
                    />
                    <span>
                      {activeRound
                        ? `Pressure: ${activeRound.pumps} Pump${activeRound.pumps === 1 ? "" : "s"}`
                        : lastSettled
                          ? lastSettled.popAt
                            ? `Burst @ Pump #${lastSettled.popAt}`
                            : "Round Settled"
                          : "Ready to Inflate"}
                    </span>
                  </span>

                  {activeRound && (
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">
                      Next: {activeRound.nextMultiplier.toFixed(2)}x
                    </span>
                  )}
                </div>

                {/* Tactile Pressure Tension Bar */}
                <div className="h-1.5 w-full rounded-full bg-[#060913]/90 border border-slate-800/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ease-out ${
                      isPopped
                        ? "bg-gradient-to-r from-amber-500 via-rose-500 to-rose-600"
                        : isWon
                          ? "bg-gradient-to-r from-emerald-400 to-amber-300"
                          : "bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500"
                    }`}
                    style={{ width: `${tensionRatio}%` }}
                  />
                </div>
              </div>

              {/* Animated Glossy Balloon + Mechanical Pump Nozzle */}
              <div className="relative z-10 flex flex-col items-center justify-center my-1 sm:my-4 min-h-[155px] sm:min-h-[240px] w-full">
                {isPopped ? (
                  <div
                    key={`pop-${pumpAnimKey}`}
                    className="relative flex flex-col items-center justify-center h-36 sm:h-52 w-full"
                  >
                    {/* Expanding radial shockwave rings */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute h-28 w-28 sm:h-36 sm:w-36 rounded-full border-2 border-rose-400/90 balloon-pop-ring"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute h-20 w-20 sm:h-24 sm:w-24 rounded-full border-2 border-amber-300/80 balloon-pop-ring"
                    />

                    {/* Flying balloon shards & confetti */}
                    {POP_SHARDS.map((shard, idx) => (
                      <span
                        key={idx}
                        aria-hidden="true"
                        className={`pointer-events-none absolute rounded-sm ${shard.color} ${shard.size} shadow-sm balloon-pop-shard`}
                        style={
                          {
                            "--tx": shard.tx,
                            "--ty": shard.ty,
                            "--rot": shard.rot,
                          } as CSSProperties
                        }
                      />
                    ))}

                    <div className="relative z-10 flex flex-col items-center space-y-2 sm:space-y-3 casino-spring-pop">
                      <div className="relative flex h-16 w-16 sm:h-24 sm:w-24 items-center justify-center rounded-full border-2 border-rose-400 bg-rose-500/25 text-rose-200 shadow-[0_0_52px_rgba(244,63,94,0.55)]">
                        <Sparkles size={28} className="sm:w-[38px] sm:h-[38px]" />
                      </div>
                      <span className="rounded-full border border-rose-500/45 bg-rose-500/20 px-3 sm:px-4 py-0.5 sm:py-1 font-space text-xs sm:text-sm font-bold text-rose-300 shadow-lg">
                        POPPED on Pump #{lastSettled?.pumps}!
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="relative flex flex-col items-center">
                    {/* Winning Emerald Halo Pulse */}
                    {isWon && (
                      <span
                        key={`halo-${pumpAnimKey}`}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-4 sm:top-6 h-32 w-32 sm:h-40 sm:w-40 rounded-full border-2 border-emerald-400/80 balloon-pop-ring"
                      />
                    )}

                    {/* Outer Inflation Growth Wrapper */}
                    <div
                      className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] flex flex-col items-center"
                      style={{ transform: `scale(${balloonScale})` }}
                    >
                      {/* Idle Float / High-Tension Heartbeat Tremor */}
                      <div
                        className={
                          isWon
                            ? "balloon-win-float"
                            : isHighTension
                              ? "balloon-tension-high"
                              : "balloon-tension-low"
                        }
                      >
                        {/* Per-Pump Elastic Squish & Surge */}
                        <button
                          type="button"
                          key={`bounce-${pumpAnimKey}`}
                          disabled={!activeRound || busy}
                          onClick={() => void handlePump()}
                          aria-label={
                            activeRound
                              ? "Click balloon to pump"
                              : "Balloon preview"
                          }
                          className={`group relative flex flex-col items-center focus:outline-none ${
                            activeRound && activeRound.pumps > 0
                              ? "balloon-pump-bounce"
                              : ""
                          } ${
                            activeRound && !busy
                              ? "cursor-pointer"
                              : "cursor-default"
                          }`}
                        >
                          <div
                            className={`relative h-32 w-26 sm:h-44 sm:w-36 rounded-[50%_50%_46%_46%/55%_55%_42%_42%] bg-gradient-to-br ${pressureTierColor} border-2 ${
                              isWon
                                ? "border-emerald-300/90 shadow-[0_0_54px_rgba(16,185,129,0.45)]"
                                : "border-amber-300/75 shadow-[0_0_48px_rgba(244,63,94,0.3)]"
                            } flex flex-col items-center justify-center text-center select-none overflow-hidden transition-shadow duration-300`}
                          >
                            {/* Primary Glossy Highlight */}
                            <div className="pointer-events-none absolute top-3 left-3 sm:top-3.5 sm:left-4 h-10 w-5 sm:h-14 sm:w-7 -rotate-12 rounded-full bg-white/35 blur-[1px]" />
                            {/* Secondary Rim Highlight */}
                            <div className="pointer-events-none absolute bottom-2 right-2 sm:bottom-3 sm:right-3 h-7 w-2.5 sm:h-10 sm:w-3 rotate-12 rounded-full bg-white/15 blur-[1px]" />

                            <span className="relative z-10 font-space text-xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] tabular-nums">
                              {shownMultiplier.toFixed(2)}x
                            </span>
                            <span className="relative z-10 text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-amber-100/95 mt-0.5">
                              {activeRound
                                ? activeRound.pumps === 0
                                  ? "Ready"
                                  : `${activeRound.pumps} Pump${activeRound.pumps > 1 ? "s" : ""}`
                                : isWon
                                  ? "Cashed Out"
                                  : "Start"}
                            </span>
                          </div>

                          {/* Tied Rubber Balloon Knot */}
                          <div className="-mt-1 h-2 w-3.5 sm:h-2.5 sm:w-4 rounded-b-md bg-amber-300/95 border border-amber-100/70 shadow-sm" />
                        </button>
                      </div>
                    </div>

                    {/* Upward Air Injection Stream on Pump */}
                    <div className="relative flex flex-col items-center -mt-0.5">
                      {activeRound && activeRound.pumps > 0 && (
                        <div
                          key={`air-${pumpAnimKey}`}
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-5 flex items-center gap-1 balloon-air-jet"
                        >
                          <span className="h-5 w-1 rounded-full bg-amber-200/85" />
                          <span className="h-7 w-1.5 rounded-full bg-white/90" />
                          <span className="h-5 w-1 rounded-full bg-amber-200/85" />
                        </div>
                      )}

                      {/* Mechanical Valve Collar + Animated Pump Plunger */}
                      <div className="h-2 w-7 sm:h-2.5 sm:w-8 rounded-t-md bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500 border border-amber-200/70 shadow" />
                      <div
                        key={`plunger-${pumpAnimKey}`}
                        className={`h-5 w-11 sm:h-7 sm:w-14 rounded-lg border border-amber-500/45 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-950 shadow-inner flex items-center justify-center ${
                          activeRound && activeRound.pumps > 0
                            ? "balloon-plunger-press"
                            : ""
                        }`}
                      >
                        <span className="h-1 sm:h-1.5 w-6 sm:w-7 rounded-full bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.5)]" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Outcome Footer Pill */}
              <div className="relative z-10 min-h-[24px] sm:min-h-[32px] flex items-center justify-center text-center">
                {isWon && lastSettled ? (
                  <span
                    key={`win-${pumpAnimKey}`}
                    className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 sm:px-4 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold text-emerald-300 casino-spring-pop"
                  >
                    Cashed Out +₹{lastSettled.payoutInr.toFixed(2)} (
                    {lastSettled.multiplier.toFixed(2)}x) • Burst @ #
                    {lastSettled.popAt ?? "?"}
                  </span>
                ) : isPopped && lastSettled ? (
                  <span className="text-[11px] sm:text-xs font-mono text-rose-300">
                    Balloon burst • -₹{lastSettled.betAmountInr.toFixed(2)}
                  </span>
                ) : activeRound ? (
                  <span className="text-[11px] sm:text-xs text-slate-400">
                    Tap balloon or <strong className="text-amber-300">Pump</strong> below
                  </span>
                ) : (
                  <span className="hidden sm:inline text-xs text-slate-500">
                    Provably fair Stake-style inflation multiplier
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bet & Risk Controls — SECOND on mobile (right below balloon), Left 4 cols on desktop */}
          <form
            onSubmit={handleStartBet}
            className="order-2 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:col-span-4 rounded-2xl border border-amber-500/15 casino-card p-3 sm:p-5 space-y-2.5 sm:space-y-4"
          >
            <div
              className={
                activeRound
                  ? "hidden lg:block space-y-4"
                  : "space-y-2.5 sm:space-y-4"
              }
            >
              <div className="space-y-1 sm:space-y-1.5">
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
                <div className="grid grid-cols-4 gap-1.5">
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

              {/* Difficulty Selector */}
              <div className="space-y-1 sm:space-y-1.5">
                <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                  Difficulty
                </span>
                <div className="grid grid-cols-4 sm:grid-cols-2 gap-1.5 sm:gap-2">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      disabled={Boolean(activeRound) || busy}
                      onClick={() => {
                        setDifficulty(d.id)
                        setLastSettled(null)
                      }}
                      className={`rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-center sm:text-left border cursor-pointer disabled:opacity-50 transition-colors ${
                        activeDifficulty === d.id
                          ? "bg-amber-400 text-slate-950 border-amber-400"
                          : "bg-[#060913] text-slate-300 border-slate-800 hover:border-amber-500/35"
                      }`}
                    >
                      <span className="block text-[11px] sm:text-xs font-bold">{d.label}</span>
                      <span
                        className={`hidden sm:block text-[10px] ${
                          activeDifficulty === d.id
                            ? "text-slate-900/80 font-semibold"
                            : "text-slate-500"
                        }`}
                      >
                        {d.badge}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Multiplier Info Panel */}
            <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3.5 grid grid-cols-3 gap-2 sm:block sm:space-y-2 text-[11px] sm:text-xs">
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Pumps</span>
                <span className="font-mono font-bold text-slate-100 tabular-nums">
                  {activeRound ? `${activeRound.pumps}/${maxSafe}` : `0/${maxSafe}`}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Next</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {activeRound
                    ? `${activeRound.nextMultiplier.toFixed(2)}x`
                    : `${previewFirstMult.toFixed(2)}x`}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:border-t sm:border-slate-800/80 sm:pt-2">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Payout</span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  ₹
                  {activeRound
                    ? activeRound.potentialPayoutInr.toFixed(2)
                    : (Number(betInput || 0) * previewFirstMult).toFixed(2)}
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
                  disabled={busy}
                  onClick={() => void handlePump()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 via-amber-500 to-amber-400 hover:from-rose-400 hover:to-amber-300 active:scale-[0.98] disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_26px_rgba(251,191,36,0.3)] cursor-pointer transition-all"
                >
                  <ArrowUpCircle size={16} />
                  <span>
                    {busy
                      ? "Pumping..."
                      : `Pump Balloon (${activeRound.nextMultiplier.toFixed(2)}x)`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy || !activeRound.canCashout}
                  onClick={() => void handleCashout()}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] cursor-pointer transition-all"
                >
                  {activeRound.canCashout
                    ? `Cash Out ₹${activeRound.potentialPayoutInr.toFixed(2)} (${activeRound.currentMultiplier.toFixed(2)}x)`
                    : "Pump Once to Unlock Cash-out"}
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={busy || !config.enabled}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_26px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
              >
                {busy
                  ? "Preparing Balloon..."
                  : !config.enabled
                    ? "Balloon Paused"
                    : "Bet & Start Balloon"}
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

          {/* Recent Balloon Rounds — THIRD on mobile, Right 8 cols row 2 on desktop */}
          <div className="order-3 lg:order-none lg:col-start-5 lg:row-start-2 lg:col-span-8">
            <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Recent Balloon Rounds
              </h2>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No settled Balloon rounds yet.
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
                          <span className="uppercase text-amber-300">
                            {h.difficulty}
                          </span>{" "}
                          • {h.pumps} Pump{h.pumps === 1 ? "" : "s"}
                          {h.popAt ? ` • Burst @ #${h.popAt}` : ""}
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
          </div>
        </div>
      </main>

      <FairnessModal
        open={fairnessOpen}
        onClose={() => setFairnessOpen(false)}
        defaultGame="balloon"
      />
      <ResponsibleGamingModal
        open={!ageVerified}
        required
        onClose={() => {}}
        onSaved={() => setAgeVerified(true)}
      />
      <SiteFooter />
    </div>
  )
}
