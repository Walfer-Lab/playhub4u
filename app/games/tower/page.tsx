"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Castle,
  Flame,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import FairnessModal from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"
import {
  calculateTowerMultiplier,
  getTowerSpec,
  TOWER_FLOORS,
} from "@/lib/game-fairness-extras"
import type { TowerDifficulty } from "@/lib/mongodb"
import { soundFx } from "@/lib/sound-fx"

interface TowerConfig {
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

interface ActiveTowerRound {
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

interface TowerHistoryItem {
  id: string
  difficulty: TowerDifficulty
  cols: number
  safePerRow: number
  floor: number
  picks: number[]
  board: number[][]
  betAmountInr: number
  payoutInr: number
  multiplier: number
  status: string
  nonce: number
  rtpPercent: number
  createdAt: string
}

const TOWER_DIFFICULTIES: {
  id: TowerDifficulty
  label: string
  ratio: string
}[] = [
  { id: "easy", label: "Easy", ratio: "3/4 Safe" },
  { id: "medium", label: "Medium", ratio: "2/3 Safe" },
  { id: "hard", label: "Hard", ratio: "1/2 Safe" },
  { id: "expert", label: "Expert", ratio: "1/3 Safe" },
  { id: "master", label: "Master", ratio: "1/4 Safe" },
]

export default function DragonTowerGamePage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [config, setConfig] = useState<TowerConfig>({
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

  const [difficulty, setDifficulty] = useState<TowerDifficulty>("medium")
  const [activeRound, setActiveRound] = useState<ActiveTowerRound | null>(null)
  const [lastSettled, setLastSettled] = useState<TowerHistoryItem | null>(null)
  const [history, setHistory] = useState<TowerHistoryItem[]>([])
  const [animKey, setAnimKey] = useState(0)

  const [betInput, setBetInput] = useState("10")
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [soundOn, setSoundOn] = useState(true)
  const [loading, setLoading] = useState(true)
  const [fairnessOpen, setFairnessOpen] = useState(false)
  const [ageVerified, setAgeVerified] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/games/tower"), fetch("/api/games/responsible")])
      .then(async ([tRes, rgRes]) => {
        if (!active) return
        if (tRes.status === 401) {
          router.push("/login")
          return
        }
        const tData = await tRes.json()
        if (!active) return
        setBalance(Number(tData.balance || 0))
        setUsername(tData.username || null)
        if (tData.config) setConfig(tData.config)
        if (tData.seedInfo) setSeedInfo(tData.seedInfo)
        setActiveRound(tData.activeRound || null)
        if (tData.activeRound?.difficulty) {
          setDifficulty(tData.activeRound.difficulty)
        }
        setHistory(tData.history || [])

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
      const res = await fetch("/api/games/tower/bet", {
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
        setErrorMsg(data.error || "Could not start Dragon Tower.")
        if (data.code === "requires_attestation") {
          setAgeVerified(false)
        }
        return
      }
      setActiveRound(data.round)
      setBalance(Number(data.newBalance))
      if (data.seedInfo) setSeedInfo(data.seedInfo)
      setAnimKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  async function handlePickTile(colIndex: number) {
    if (!activeRound || busy) return
    setErrorMsg("")
    setBusy(true)

    try {
      const res = await fetch("/api/games/tower/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roundId: activeRound.id, colIndex }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not pick tile.")
        return
      }

      setBalance(Number(data.newBalance))
      setAnimKey((k) => k + 1)

      if (data.settled) {
        setActiveRound(null)
        setLastSettled(data.settledRound || null)
        if (data.settledRound) {
          setHistory((prev) =>
            [data.settledRound as TowerHistoryItem, ...prev].slice(0, 15)
          )
        }
        if (data.outcome === "trap") {
          soundFx.playTowerTrap()
        } else {
          soundFx.playCashoutWin()
        }
      } else {
        setActiveRound(data.round)
        soundFx.playTowerClimb(data.round?.currentFloor || 1)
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
      const res = await fetch("/api/games/tower/cashout", {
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
          [data.settledRound as TowerHistoryItem, ...prev].slice(0, 15)
        )
      }
      setAnimKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  function handleRandomTile() {
    if (!activeRound || busy) return
    const col = Math.floor(Math.random() * activeRound.cols)
    void handlePickTile(col)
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
        Loading Dragon Tower...
      </div>
    )
  }

  const activeDifficulty =
    activeRound?.difficulty ?? lastSettled?.difficulty ?? difficulty
  const spec = getTowerSpec(activeDifficulty)
  const cols = activeRound?.cols ?? lastSettled?.cols ?? spec.cols
  const currentFloor = activeRound?.currentFloor ?? lastSettled?.floor ?? 0
  const picks = activeRound?.picks ?? lastSettled?.picks ?? []
  const revealedBoard = lastSettled?.board ?? null

  const firstFloorMult = calculateTowerMultiplier({
    floor: 1,
    difficulty,
    rtpPercent: config.rtpPercent,
  })
  const isBusted = lastSettled?.status === "busted"
  const isWon = lastSettled?.status === "cashed_out"

  // Display top-down: Floor 9 down to Floor 1 (index 8 down to 0)
  const floorIndices = Array.from(
    { length: TOWER_FLOORS },
    (_, i) => TOWER_FLOORS - 1 - i
  )

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={username}
        balance={balance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2.5 sm:py-6 space-y-2.5 sm:space-y-5">
        {/* Top Bar */}
        <div className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-amber-500/20 casino-card px-2.5 py-2 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
          <Image
            src="/images/game-tower.svg"
            alt="Dragon Tower artwork"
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
                src="/images/game-tower.svg"
                alt="Dragon Tower"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-space text-base sm:text-2xl font-bold text-slate-50 flex items-center gap-1.5 sm:gap-2">
                <span className="truncate">Dragon Tower</span>
                <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[11px] font-bold text-amber-300 shrink-0">
                  9 Floors
                </span>
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-400">
                Climb 9 floors of dragon eggs • Dodge fire traps and cash out
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle sound"
              className="rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/35 p-1.5 sm:p-2 text-slate-300 hover:text-slate-50 cursor-pointer transition-colors"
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

        {/* Main Split Layout: Stage first on mobile, side-by-side on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-5 items-start">
          {/* Tower Stage — FIRST on mobile, Right 8 cols row 1 on desktop */}
          <div className="order-1 lg:order-none lg:col-start-5 lg:row-start-1 lg:col-span-8">
            <div
              className={`rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-2.5 sm:p-6 space-y-2 sm:space-y-4 ${
                isBusted ? "casino-shake" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#060913]/90 px-2.5 sm:px-3 py-0.5 sm:py-1 font-semibold text-slate-300">
                  <Castle size={12} className="text-amber-400" />
                  <span>
                    {activeRound
                      ? `Climb Floor ${activeRound.currentFloor + 1} / ${TOWER_FLOORS}`
                      : lastSettled
                        ? isWon
                          ? `Cashed Out Floor ${lastSettled.floor}`
                          : `Burned Floor ${lastSettled.floor + 1}`
                        : "Pick Bet & Climb Tower"}
                  </span>
                </span>

                {(isWon || isBusted) && lastSettled && (
                  <span
                    key={`badge-${animKey}`}
                    className={`rounded-full border px-2.5 sm:px-3 py-0.5 sm:py-1 font-mono text-[11px] sm:text-xs font-bold casino-spring-pop ${
                      isWon
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {isWon
                      ? `+₹${lastSettled.payoutInr.toFixed(2)} (${lastSettled.multiplier.toFixed(2)}x)`
                      : `Trap Hit • -₹${lastSettled.betAmountInr.toFixed(2)}`}
                  </span>
                )}
              </div>

              {/* 9-Floor Staircase Grid */}
              <div className="space-y-1 sm:space-y-2 max-w-xl mx-auto">
                {floorIndices.map((floorIdx) => {
                  const isActiveFloor =
                    Boolean(activeRound) && floorIdx === activeRound?.currentFloor
                  const isClearedFloor = floorIdx < currentFloor
                  const pickedCol = picks[floorIdx]
                  const safeCols = revealedBoard ? revealedBoard[floorIdx] : null
                  const floorMult = calculateTowerMultiplier({
                    floor: floorIdx + 1,
                    difficulty: activeRound?.difficulty ?? difficulty,
                    rtpPercent: config.rtpPercent,
                  })

                  return (
                    <div
                      key={floorIdx}
                      className={`flex items-center gap-1.5 sm:gap-3 rounded-lg sm:rounded-xl px-1.5 py-0.5 sm:px-2.5 sm:py-1.5 transition-all ${
                        isActiveFloor
                          ? "bg-amber-500/10 border border-amber-400/50 shadow-[0_0_20px_rgba(251,191,36,0.16)]"
                          : "border border-transparent"
                      }`}
                    >
                      <span
                        className={`w-14 sm:w-16 shrink-0 font-mono text-[10px] sm:text-[11px] font-bold tabular-nums ${
                          isActiveFloor
                            ? "text-amber-300"
                            : isClearedFloor
                              ? "text-emerald-400"
                              : "text-slate-500"
                        }`}
                      >
                        F{floorIdx + 1} · {floorMult >= 100 ? floorMult.toFixed(0) : floorMult.toFixed(2)}x
                      </span>

                      <div
                        className="flex-1 grid gap-1.5 sm:gap-2"
                        style={{
                          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        }}
                      >
                        {Array.from({ length: cols }, (_, colIdx) => {
                          const wasPicked = pickedCol === colIdx
                          const isSafeRevealed = safeCols
                            ? safeCols.includes(colIdx)
                            : isClearedFloor && wasPicked
                          const isTrapRevealed = Boolean(safeCols && !safeCols.includes(colIdx))
                          const hitTrapHere = isBusted && wasPicked && isTrapRevealed

                          return (
                            <button
                              key={colIdx}
                              type="button"
                              disabled={!isActiveFloor || busy}
                              onClick={() => void handlePickTile(colIdx)}
                              className={`h-7 sm:h-11 rounded-md sm:rounded-lg border flex items-center justify-center transition-all ${
                                hitTrapHere
                                  ? "border-rose-400 bg-rose-500/30 text-rose-200 shadow-[0_0_18px_rgba(244,63,94,0.45)] casino-spring-pop"
                                  : wasPicked && isSafeRevealed
                                    ? "border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.3)] casino-spring-pop"
                                    : isSafeRevealed
                                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400/75"
                                      : isTrapRevealed
                                        ? "border-rose-500/25 bg-rose-500/10 text-rose-400/65"
                                        : isActiveFloor
                                          ? "border-amber-400/60 bg-[#0d1424] hover:bg-amber-500/20 hover:border-amber-300 hover:scale-[1.03] text-amber-300 cursor-pointer"
                                          : "border-slate-800/80 bg-[#060913]/85 text-slate-600 cursor-default"
                              }`}
                            >
                              {hitTrapHere || isTrapRevealed ? (
                                <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              ) : isSafeRevealed ? (
                                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              ) : isActiveFloor ? (
                                <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-amber-400/80 animate-pulse" />
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Left Controls — SECOND on mobile (right below tower), Left 4 cols on desktop */}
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
                <div className="grid grid-cols-5 sm:grid-cols-2 gap-1 sm:gap-2">
                  {TOWER_DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      disabled={Boolean(activeRound) || busy}
                      onClick={() => {
                        setDifficulty(d.id)
                        setLastSettled(null)
                      }}
                      className={`rounded-lg px-1.5 sm:px-3 py-1.5 sm:py-2 text-center sm:text-left border cursor-pointer disabled:opacity-50 transition-colors ${
                        (activeRound?.difficulty ?? difficulty) === d.id
                          ? "bg-amber-400 text-slate-950 border-amber-400"
                          : "bg-[#060913] text-slate-300 border-slate-800 hover:border-amber-500/35"
                      }`}
                    >
                      <span className="block text-[10px] sm:text-xs font-bold truncate">{d.label}</span>
                      <span
                        className={`hidden sm:block text-[10px] ${
                          (activeRound?.difficulty ?? difficulty) === d.id
                            ? "text-slate-900"
                            : "text-slate-500"
                        }`}
                      >
                        {d.ratio}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Multiplier Summary */}
            <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3.5 grid grid-cols-3 gap-2 sm:block sm:space-y-2 text-[11px] sm:text-xs">
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Current</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {activeRound
                    ? `${activeRound.currentMultiplier.toFixed(2)}x`
                    : "1.00x"}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Next Floor</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {activeRound
                    ? `${activeRound.nextMultiplier.toFixed(2)}x`
                    : `${firstFloorMult.toFixed(2)}x`}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between sm:border-t sm:border-slate-800/80 sm:pt-2">
                <span className="text-slate-500 sm:text-slate-400 text-[10px] sm:text-xs">Payout</span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  ₹
                  {activeRound
                    ? activeRound.potentialPayoutInr.toFixed(2)
                    : (Number(betInput || 0) * firstFloorMult).toFixed(2)}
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
                  onClick={handleRandomTile}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-[#060913] hover:bg-[#131c31] py-2 sm:py-2.5 text-xs font-bold text-amber-300 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Shuffle size={13} />
                  <span>Pick Random Tile (Floor {activeRound.currentFloor + 1})</span>
                </button>

                <button
                  type="button"
                  disabled={busy || !activeRound.canCashout}
                  onClick={() => void handleCashout()}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] cursor-pointer transition-all"
                >
                  {activeRound.canCashout
                    ? `Cash Out ₹${activeRound.potentialPayoutInr.toFixed(2)} (${activeRound.currentMultiplier.toFixed(2)}x)`
                    : "Clear Floor 1 to Cash Out"}
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={busy || !config.enabled}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
              >
                {busy
                  ? "Building Tower..."
                  : !config.enabled
                    ? "Dragon Tower Paused"
                    : "Bet & Climb Tower"}
              </button>
            )}

            {seedInfo && (
              <div className="hidden sm:block pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                <p className="font-semibold text-slate-400">
                  Pre-Committed Seed (Nonce #{activeRound?.nonce ?? seedInfo.nonce + 1})
                </p>
                <p className="font-mono truncate">
                  {activeRound?.serverSeedHash ?? seedInfo.serverSeedHash}
                </p>
              </div>
            )}
          </form>

          {/* Recent Tower Runs — THIRD on mobile, Right 8 cols row 2 on desktop */}
          <div className="order-3 lg:order-none lg:col-start-5 lg:row-start-2 lg:col-span-8">
            <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Recent Dragon Tower Runs
              </h2>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No settled Dragon Tower runs yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="py-2.5 flex items-center justify-between text-xs tabular-nums"
                    >
                      <div>
                        <p className="font-semibold text-slate-200">
                          <span className="uppercase text-amber-300">
                            {h.difficulty}
                          </span>{" "}
                          • Reached Floor {h.floor} / {TOWER_FLOORS}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          Bet ₹{h.betAmountInr.toFixed(2)} • Nonce #{h.nonce}
                        </p>
                      </div>
                      <span
                        className={`font-space font-bold ${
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
        defaultGame="tower"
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
