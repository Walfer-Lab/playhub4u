"use client"

import { useCallback, useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Bomb,
  ChevronDown,
  Gem,
  History,
  ShieldCheck,
  Shuffle,
  Volume2,
  VolumeX,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import BetAmountControl from "@/components/BetAmountControl"
import FairnessModal from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"
import { soundFx } from "@/lib/sound-fx"

interface MinesConfig {
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

interface ActiveMinesRound {
  id: string
  gridSize: number
  mineCount: number
  betAmountInr: number
  revealedSafeTiles: number[]
  currentMultiplier: number
  nextMultiplier: number
  canCashout: boolean
  potentialPayoutInr: number
  rtpPercent: number
  houseEdgePercent: number
  serverSeedHash: string
  clientSeed: string
  nonce: number
  status: string
}

interface MinesHistoryItem {
  id: string
  gridSize: number
  mineCount: number
  betAmountInr: number
  payoutInr: number
  multiplier: number
  status: "cashed_out" | "busted"
  revealedCount: number
  minePositions: number[]
  revealedSafeTiles: number[]
  hitMineTile: number | null
  serverSeedHash: string
  clientSeed: string
  nonce: number
  rtpPercent: number
  createdAt: string
}

export default function MinesGamePage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [config, setConfig] = useState<MinesConfig>({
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

  const [activeRound, setActiveRound] = useState<ActiveMinesRound | null>(null)
  const [settledBoard, setSettledBoard] = useState<{
    gridSize: number
    minePositions: number[]
    revealedSafeTiles: number[]
    hitMineTile: number | null
    outcome: "mine" | "cashed_out" | "cleared"
    payoutInr: number
    multiplier: number
  } | null>(null)
  const [history, setHistory] = useState<MinesHistoryItem[]>([])

  const [betInput, setBetInput] = useState("10")
  const [gridSize, setGridSize] = useState(5)
  const [mineCount, setMineCount] = useState(3)
  const [busy, setBusy] = useState(false)
  const [revealingTile, setRevealingTile] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState("")
  const [soundOn, setSoundOn] = useState(true)
  const [loading, setLoading] = useState(true)
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)

  const [fairnessOpen, setFairnessOpen] = useState(false)
  const [ageVerified, setAgeVerified] = useState(true)

  const refreshState = useCallback(async () => {
    const [minesRes, rgRes] = await Promise.all([
      fetch("/api/games/mines"),
      fetch("/api/games/responsible"),
    ])

    if (minesRes.status === 401) {
      router.push("/login")
      return
    }

    const minesData = await minesRes.json()
    setBalance(Number(minesData.balance || 0))
    setUsername(minesData.username || null)
    if (minesData.config) setConfig(minesData.config)
    if (minesData.seedInfo) setSeedInfo(minesData.seedInfo)
    setActiveRound(minesData.activeRound || null)
    setHistory(minesData.history || [])

    if (rgRes.ok) {
      const rgData = await rgRes.json()
      setAgeVerified(Boolean(rgData?.ageVerified))
    }
  }, [router])

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/games/mines"), fetch("/api/games/responsible")])
      .then(async ([minesRes, rgRes]) => {
        if (!active) return
        if (minesRes.status === 401) {
          router.push("/login")
          return
        }
        const minesData = await minesRes.json()
        if (!active) return
        setBalance(Number(minesData.balance || 0))
        setUsername(minesData.username || null)
        if (minesData.config) setConfig(minesData.config)
        if (minesData.seedInfo) setSeedInfo(minesData.seedInfo)
        setActiveRound(minesData.activeRound || null)
        setHistory(minesData.history || [])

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

  function toggleSound() {
    const next = !soundOn
    soundFx.enabled = next
    setSoundOn(next)
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  async function handleStartBet(e: React.FormEvent) {
    e.preventDefault()
    if (busy || activeRound) return
    setErrorMsg("")
    setSettledBoard(null)
    setBusy(true)
    soundFx.playClick()

    try {
      const res = await fetch("/api/games/mines/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          betAmountInr: Number(betInput || 0),
          gridSize,
          mineCount,
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Could not place bet.")
        if (data.code === "requires_attestation") {
          setAgeVerified(false)
        }
        return
      }
      setActiveRound(data.round)
      setBalance(Number(data.newBalance))
    } finally {
      setBusy(false)
    }
  }

  async function handleRevealTile(tileIndex: number) {
    if (!activeRound || busy || revealingTile !== null) return
    if (activeRound.revealedSafeTiles.includes(tileIndex)) return

    setRevealingTile(tileIndex)
    setErrorMsg("")

    try {
      const res = await fetch("/api/games/mines/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: activeRound.id,
          tileIndex,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Tile action failed.")
        await refreshState()
        return
      }

      setBalance(Number(data.newBalance))

      if (data.outcome === "gem") {
        soundFx.playGem(data.round.revealedSafeTiles.length)
        setActiveRound(data.round)
        return
      }

      if (data.outcome === "mine") {
        soundFx.playMineBoom()
        const settledSnapshot = {
          id: activeRound.id,
          gridSize: activeRound.gridSize,
          mineCount: activeRound.mineCount,
          betAmountInr: activeRound.betAmountInr,
          payoutInr: 0,
          multiplier: 0,
          status: "busted" as const,
          revealedCount: (data.revealedSafeTiles || []).length,
          minePositions: data.minePositions,
          revealedSafeTiles: data.revealedSafeTiles,
          hitMineTile: data.tileIndex,
          serverSeedHash: activeRound.serverSeedHash,
          clientSeed: activeRound.clientSeed,
          nonce: activeRound.nonce,
          rtpPercent: activeRound.rtpPercent,
          createdAt: new Date().toISOString(),
        }
        setSettledBoard({
          gridSize: activeRound.gridSize,
          minePositions: data.minePositions,
          revealedSafeTiles: data.revealedSafeTiles,
          hitMineTile: data.tileIndex,
          outcome: "mine",
          payoutInr: 0,
          multiplier: 0,
        })
        setActiveRound(null)
        setHistory((prev) => [settledSnapshot, ...prev].slice(0, 20))
        return
      }

      if (data.outcome === "cleared") {
        soundFx.playCashoutWin()
        const settledSnapshot = {
          id: activeRound.id,
          gridSize: activeRound.gridSize,
          mineCount: activeRound.mineCount,
          betAmountInr: activeRound.betAmountInr,
          payoutInr: data.payoutInr,
          multiplier: data.multiplier,
          status: "cashed_out" as const,
          revealedCount: (data.revealedSafeTiles || []).length,
          minePositions: data.minePositions,
          revealedSafeTiles: data.revealedSafeTiles,
          hitMineTile: null,
          serverSeedHash: activeRound.serverSeedHash,
          clientSeed: activeRound.clientSeed,
          nonce: activeRound.nonce,
          rtpPercent: activeRound.rtpPercent,
          createdAt: new Date().toISOString(),
        }
        setSettledBoard({
          gridSize: activeRound.gridSize,
          minePositions: data.minePositions,
          revealedSafeTiles: data.revealedSafeTiles,
          hitMineTile: null,
          outcome: "cleared",
          payoutInr: data.payoutInr,
          multiplier: data.multiplier,
        })
        setActiveRound(null)
        setHistory((prev) => [settledSnapshot, ...prev].slice(0, 20))
      }
    } finally {
      setRevealingTile(null)
    }
  }

  async function handleCashout() {
    if (!activeRound || !activeRound.canCashout || busy) return
    setBusy(true)
    setErrorMsg("")

    try {
      const res = await fetch("/api/games/mines/cashout", {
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
      setBalance(Number(data.newBalance))
      const settledSnapshot = {
        id: activeRound.id,
        gridSize: activeRound.gridSize,
        mineCount: activeRound.mineCount,
        betAmountInr: activeRound.betAmountInr,
        payoutInr: data.payoutInr,
        multiplier: data.multiplier,
        status: "cashed_out" as const,
        revealedCount: (data.revealedSafeTiles || []).length,
        minePositions: data.minePositions,
        revealedSafeTiles: data.revealedSafeTiles,
        hitMineTile: null,
        serverSeedHash: activeRound.serverSeedHash,
        clientSeed: activeRound.clientSeed,
        nonce: activeRound.nonce,
        rtpPercent: activeRound.rtpPercent,
        createdAt: new Date().toISOString(),
      }
      setSettledBoard({
        gridSize: activeRound.gridSize,
        minePositions: data.minePositions,
        revealedSafeTiles: data.revealedSafeTiles,
        hitMineTile: null,
        outcome: "cashed_out",
        payoutInr: data.payoutInr,
        multiplier: data.multiplier,
      })
      setActiveRound(null)
      setHistory((prev) => [settledSnapshot, ...prev].slice(0, 20))
    } finally {
      setBusy(false)
    }
  }

  function handlePickRandomTile() {
    if (!activeRound || busy || revealingTile !== null) return
    const total = activeRound.gridSize * activeRound.gridSize
    const unpicked: number[] = []
    for (let i = 0; i < total; i++) {
      if (!activeRound.revealedSafeTiles.includes(i)) {
        unpicked.push(i)
      }
    }
    if (unpicked.length === 0) return
    const choice = unpicked[Math.floor(Math.random() * unpicked.length)]
    void handleRevealTile(choice)
  }

  const displayGridSize = activeRound?.gridSize ?? settledBoard?.gridSize ?? gridSize
  const totalTiles = displayGridSize * displayGridSize
  const maxMinesAllowed = totalTiles - 1
  const safeMineCount = Math.min(mineCount, maxMinesAllowed)
  const minePresets = [1, 3, 5, Math.min(10, maxMinesAllowed)]

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
        <div className="h-12 sm:h-16 border-b border-white/[0.07] bg-[#060913]/90">
          <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-full flex items-center justify-between animate-pulse">
            <div className="h-6 w-28 rounded-lg bg-slate-800/80" />
            <div className="h-8 w-24 rounded-lg bg-amber-400/15" />
          </div>
        </div>
        <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-3 sm:pt-6 space-y-3 sm:space-y-5 animate-pulse">
          <div className="h-11 sm:h-16 rounded-2xl border border-white/[0.07] bg-[#0e1526]/70" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5">
            <div className="lg:col-start-5 lg:col-span-8 h-72 sm:h-[430px] rounded-2xl border border-white/[0.07] bg-[#0e1526]/70" />
            <div className="lg:col-start-1 lg:row-start-1 lg:col-span-4 h-72 sm:h-[430px] rounded-2xl border border-white/[0.07] bg-[#0e1526]/70" />
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col overflow-x-clip">
      <AppHeader
        username={username}
        balance={balance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-2 sm:pt-6 pb-8 space-y-2 sm:space-y-5">
        {/* Compact Game Header */}
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1526]/95 px-2.5 py-2 sm:px-5 sm:py-4 flex items-center justify-between gap-2 sm:gap-4 shadow-[0_10px_30px_rgba(2,6,23,0.45)]">
          <Image
            src="/images/game-mines.jpg"
            alt="Mines artwork"
            fill
            sizes="(max-width: 1200px) 100vw, 1152px"
            className="object-cover opacity-20 pointer-events-none select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090e1a]/95 via-[#090e1a]/88 to-[#090e1a]/75 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2 sm:gap-3.5 min-w-0">
            <Link
              href="/games"
              className="inline-flex h-8 sm:h-9 items-center gap-1 sm:gap-1.5 rounded-xl border border-white/[0.09] bg-[#090e1a]/90 hover:border-amber-400/40 px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold text-slate-200 transition-colors shrink-0"
            >
              <ArrowLeft size={13} className="text-amber-400" />
              <span>Games</span>
            </Link>

            <div className="hidden sm:block relative h-10 w-14 rounded-xl overflow-hidden border border-amber-500/25 shrink-0">
              <Image
                src="/images/game-mines.jpg"
                alt="Mines"
                fill
                sizes="56px"
                className="object-cover"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="font-space text-base sm:text-xl font-bold tracking-tight text-slate-50 truncate">
                  Mines
                </h1>
                <span className="rounded-md bg-amber-400/12 border border-amber-400/30 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
                  Provably Fair
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400 mt-0.5">
                Uncover gems cleanly and cash out before triggering a mine
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle sound"
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-white/[0.09] bg-[#090e1a]/90 hover:border-amber-400/40 text-slate-300 hover:text-slate-50 cursor-pointer transition-colors"
            >
              {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button
              type="button"
              onClick={() => setFairnessOpen(true)}
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-[#090e1a]/90 hover:border-emerald-400/55 px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              <ShieldCheck size={13} className="text-emerald-400" />
              <span>Fairness</span>
            </button>
          </div>
        </div>

        {/* 12-Col Responsive Arena: Board top on mobile, side-by-side on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 sm:gap-5 items-start">
          {/* Interactive Minefield Board — Centerpiece on mobile & top-right on desktop */}
          <div className="order-1 lg:order-none lg:col-start-5 lg:row-start-1 lg:col-span-8">
            <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#131b2e] to-[#0b1120] p-2.5 sm:p-6 flex flex-col items-center justify-center relative overflow-hidden shadow-[0_18px_48px_-14px_rgba(0,0,0,0.75)]">
              {/* Board Status Micro-Bar (Fixed height slot prevents vertical layout jumps) */}
              <div className="w-full max-w-[308px] min-[400px]:max-w-[336px] sm:max-w-[404px] mb-1.5 sm:mb-4">
                {settledBoard ? (
                  <div
                    className={`rounded-xl border px-3 py-1.5 sm:py-2 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold tabular-nums ${
                      settledBoard.outcome === "mine"
                        ? "border-rose-500/35 bg-rose-500/12 text-rose-300 casino-shake"
                        : "border-emerald-500/40 bg-emerald-500/12 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.16)] casino-spring-pop"
                    }`}
                  >
                    <span>
                      {settledBoard.outcome === "mine"
                        ? "Boom! Hit a Mine"
                        : "Round Won"}
                    </span>
                    <span className="font-space">
                      {settledBoard.outcome === "mine"
                        ? "0.00x"
                        : `+₹${settledBoard.payoutInr.toFixed(2)} (${settledBoard.multiplier.toFixed(2)}x)`}
                    </span>
                  </div>
                ) : activeRound ? (
                  <div className="rounded-xl border border-white/[0.07] bg-[#080d18]/90 px-3 py-1.5 sm:py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs tabular-nums">
                    <span className="font-semibold text-slate-300">
                      Gems:{" "}
                      <span className="font-mono font-bold text-emerald-300">
                        {activeRound.revealedSafeTiles.length}
                      </span>{" "}
                      / {totalTiles - activeRound.mineCount}
                    </span>
                    <span className="font-mono font-bold text-amber-300">
                      Next: {activeRound.nextMultiplier.toFixed(2)}x
                    </span>
                  </div>
                ) : (
                  <div className="px-1 py-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-medium">
                      {displayGridSize}×{displayGridSize} Board
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {safeMineCount} Mine{safeMineCount === 1 ? "" : "s"} •{" "}
                      <span className="text-emerald-400/90">
                        {totalTiles - safeMineCount} Gems
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {/* Balanced Square Minefield Grid */}
              <div
                className={`grid gap-2 sm:gap-2.5 w-full max-w-[308px] min-[400px]:max-w-[336px] sm:max-w-[404px] ${
                  settledBoard?.outcome === "mine" ? "casino-shake" : ""
                }`}
                style={{
                  gridTemplateColumns: `repeat(${displayGridSize}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: totalTiles }, (_, idx) => {
                  const isSafeRevealed = activeRound
                    ? activeRound.revealedSafeTiles.includes(idx)
                    : settledBoard
                      ? settledBoard.revealedSafeTiles.includes(idx)
                      : false

                  const isRevealedMine = settledBoard
                    ? settledBoard.minePositions.includes(idx)
                    : false
                  const isHitMine = settledBoard?.hitMineTile === idx
                  const isUnpickedSafePostRound =
                    settledBoard !== null && !isRevealedMine && !isSafeRevealed

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={
                        !activeRound ||
                        isSafeRevealed ||
                        revealingTile !== null
                      }
                      onClick={() => void handleRevealTile(idx)}
                      aria-label={`Tile ${idx + 1}`}
                      className={`group aspect-square rounded-xl border flex items-center justify-center relative overflow-hidden transition-all duration-150 select-none ${
                        isHitMine
                          ? "border-rose-400/80 bg-gradient-to-br from-rose-500/30 via-rose-600/15 to-[#1a0d14] text-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.28),inset_0_1px_0_rgba(253,164,175,0.16)] casino-spring-pop"
                          : isRevealedMine
                            ? "border-rose-500/30 bg-rose-950/35 text-rose-400/80 animate-pop"
                            : isSafeRevealed
                              ? "border-emerald-400/65 bg-gradient-to-br from-emerald-500/22 via-emerald-500/10 to-[#0c161d] text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(110,231,183,0.18)] casino-spring-pop"
                              : isUnpickedSafePostRound
                                ? "border-white/[0.05] bg-[#090f1b]/75 text-emerald-400/35"
                                : activeRound
                                  ? "border-white/[0.09] bg-gradient-to-b from-[#1d2842] to-[#131b2e] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_10px_rgba(2,6,23,0.55)] hover:from-[#243252] hover:to-[#172138] hover:border-amber-400/60 hover:-translate-y-0.5 active:scale-[0.94] cursor-pointer"
                                  : "border-white/[0.05] bg-[#0a101d] text-slate-700"
                      }`}
                    >
                      {revealingTile === idx ? (
                        <span className="h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full bg-amber-400 animate-ping" />
                      ) : isRevealedMine ? (
                        <Bomb
                          className={
                            displayGridSize === 6
                              ? "w-4 h-4 sm:w-4 sm:h-4"
                              : "w-5 h-5 sm:w-6 sm:h-6"
                          }
                        />
                      ) : isSafeRevealed || isUnpickedSafePostRound ? (
                        <Gem
                          className={
                            displayGridSize === 6
                              ? "w-4 h-4 sm:w-4 sm:h-4"
                              : "w-5 h-5 sm:w-6 sm:h-6"
                          }
                        />
                      ) : activeRound ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-white/15 group-hover:bg-amber-300/70 transition-colors" />
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Redesigned Betting & Cashout Panel — Directly beneath board on mobile, Left column on desktop */}
          <form
            onSubmit={handleStartBet}
            className="order-2 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:col-span-4 rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#131b2e] to-[#0b1120] p-2.5 sm:p-5 flex flex-col gap-2 sm:gap-4 shadow-[0_18px_48px_-14px_rgba(0,0,0,0.75)]"
          >
            {/* Bet Amount Control (quick amount presets tuck into expandable drawer on mobile) */}
            <div className={activeRound ? "hidden lg:block order-1" : "order-1"}>
              <BetAmountControl
                inputId="mines-bet-amount"
                value={betInput}
                onChange={setBetInput}
                balance={balance}
                minBet={config.minBetInr}
                maxBet={config.maxBetInr}
                disabled={Boolean(activeRound)}
                presetsClassName={
                  mobileSettingsOpen ? "grid" : "hidden lg:grid"
                }
              />
            </div>

            {/* Compact Arrow Toggle for Secondary Settings on Mobile */}
            {!activeRound && (
              <button
                type="button"
                onClick={() => setMobileSettingsOpen((prev) => !prev)}
                aria-expanded={mobileSettingsOpen}
                className="order-3 lg:hidden w-full flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#080d18]/90 px-3 py-2 text-xs transition-colors hover:border-white/[0.12] cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
                    Mines
                  </span>
                  <span className="rounded-md bg-rose-500/12 border border-rose-500/25 px-1.5 py-0.5 font-mono text-[11px] font-bold text-rose-300 tabular-nums">
                    {safeMineCount}
                  </span>
                  <span className="text-slate-600">•</span>
                  <span className="rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
                    {gridSize}×{gridSize} Grid
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 shrink-0">
                  <span>{mobileSettingsOpen ? "Hide" : "Settings"}</span>
                  <ChevronDown
                    size={15}
                    className={`text-amber-400 transition-transform duration-200 ${
                      mobileSettingsOpen ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>
            )}

            {/* D. Round Settings Group (Grid Size + Mines; collapsible on mobile, always open on desktop) */}
            <div
              className={`${
                activeRound
                  ? "hidden lg:block"
                  : mobileSettingsOpen
                    ? "block"
                    : "hidden lg:block"
              } order-4 lg:order-2 rounded-xl border border-white/[0.06] bg-[#080d18]/90 p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3`}
            >
              {/* Grid Size */}
              <div className="flex items-center justify-between gap-3 sm:block sm:space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400 shrink-0 sm:block">
                  GRID SIZE
                </span>
                <div className="grid grid-cols-3 gap-1 flex-1 sm:flex-none rounded-xl border border-white/[0.06] bg-[#050811] p-1">
                  {[4, 5, 6].map((sz) => {
                    const active = gridSize === sz
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={Boolean(activeRound)}
                        onClick={() => {
                          setGridSize(sz)
                          setSettledBoard(null)
                          if (mineCount >= sz * sz) {
                            setMineCount(sz * sz - 1)
                          }
                        }}
                        className={`h-7 sm:h-8 rounded-lg text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 transition-all ${
                          active
                            ? "bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 shadow-sm"
                            : "text-slate-300 hover:text-amber-200"
                        }`}
                      >
                        {sz}×{sz}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Mine Count Selector */}
              <div className="space-y-1.5 sm:space-y-2 pt-0.5 sm:border-t sm:border-white/[0.05] sm:pt-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold uppercase tracking-[0.08em] text-slate-400">
                    MINES
                  </span>
                  <div className="flex items-center gap-1.5 font-mono tabular-nums">
                    <span className="rounded-md bg-rose-500/12 border border-rose-500/25 px-1.5 py-0.5 font-bold text-rose-300">
                      {activeRound ? activeRound.mineCount : safeMineCount}{" "}
                      Mines
                    </span>
                    <span className="text-slate-500">•</span>
                    <span className="font-semibold text-emerald-400/90">
                      {totalTiles -
                        (activeRound ? activeRound.mineCount : safeMineCount)}{" "}
                      Gems
                    </span>
                  </div>
                </div>

                <input
                  type="range"
                  aria-label="Mine count slider"
                  min={1}
                  max={maxMinesAllowed}
                  disabled={Boolean(activeRound)}
                  value={safeMineCount}
                  onChange={(e) => {
                    setMineCount(Number(e.target.value))
                    setSettledBoard(null)
                  }}
                  className="w-full h-1.5 accent-amber-400 cursor-pointer disabled:opacity-40"
                />

                <div className="grid grid-cols-4 gap-1.5">
                  {minePresets.map((preset) => {
                    const selected = safeMineCount === preset
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={Boolean(activeRound)}
                        onClick={() => {
                          setMineCount(preset)
                          setSettledBoard(null)
                        }}
                        className={`h-7 sm:h-8 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold tabular-nums border cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 transition-all active:scale-95 ${
                          selected
                            ? "border-amber-400/80 bg-amber-400/15 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.14)]"
                            : "border-white/[0.07] bg-[#0b1120] text-slate-300 hover:border-amber-400/35 hover:text-amber-200"
                        }`}
                      >
                        {preset}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Active Round Cashout + Primary Action (right below Bet Amount on mobile) */}
            <div className="order-2 lg:order-3 space-y-2 sm:space-y-3">
              {activeRound && (
                <div className="rounded-xl border border-emerald-500/25 bg-[#08131a] p-3 sm:p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        Current Cashout
                      </p>
                      <p className="font-space text-xl sm:text-2xl font-bold text-emerald-300 tabular-nums leading-tight mt-0.5">
                        ₹{activeRound.potentialPayoutInr.toFixed(2)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-space text-xs sm:text-sm font-bold text-emerald-300 tabular-nums">
                        {activeRound.currentMultiplier.toFixed(2)}x
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06] text-[11px] tabular-nums">
                    <div className="flex items-center justify-between rounded-lg bg-[#050a11] px-2.5 py-1.5">
                      <span className="text-slate-400">Gems</span>
                      <span className="font-mono font-bold text-slate-100">
                        {activeRound.revealedSafeTiles.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#050a11] px-2.5 py-1.5">
                      <span className="text-slate-400">Next Gem</span>
                      <span className="font-mono font-bold text-amber-300">
                        {activeRound.nextMultiplier.toFixed(2)}x
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 [overflow-wrap:anywhere]">
                  {errorMsg}
                </p>
              )}

              {/* E. Prominent Primary Action Button */}
              {activeRound ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={busy || !activeRound.canCashout}
                    onClick={() => void handleCashout()}
                    className="w-full h-11 sm:h-12 rounded-xl bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-400 hover:brightness-105 active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed text-xs sm:text-sm font-bold text-slate-950 shadow-[0_8px_24px_-6px_rgba(16,185,129,0.45)] cursor-pointer transition-all tabular-nums"
                  >
                    {activeRound.canCashout
                      ? `Cash Out ₹${activeRound.potentialPayoutInr.toFixed(2)} (${activeRound.currentMultiplier.toFixed(2)}x)`
                      : "Tap a Tile to Uncover a Gem"}
                  </button>
                  <button
                    type="button"
                    disabled={busy || revealingTile !== null}
                    onClick={handlePickRandomTile}
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#080d18] hover:border-amber-400/40 hover:bg-[#0f1729] text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-40 transition-all active:scale-[0.985]"
                  >
                    <Shuffle size={13} className="text-amber-400" />
                    <span>Pick Random Tile</span>
                  </button>
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={busy || !config.enabled}
                  className="w-full h-11 sm:h-12 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 hover:brightness-105 active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold tracking-wide text-slate-950 shadow-[0_8px_26px_-6px_rgba(245,158,11,0.48)] cursor-pointer transition-all"
                >
                  {busy
                    ? "Starting Round..."
                    : !config.enabled
                      ? "Mines Paused"
                      : "Bet & Play"}
                </button>
              )}
            </div>

            {seedInfo && (
              <div className="order-5 hidden sm:block pt-2 border-t border-white/[0.06] text-[11px] text-slate-500 space-y-1">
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

          {/* Recent Rounds Section — Distinct cleaner card layout */}
          <div className="order-3 lg:order-none lg:col-start-5 lg:row-start-2 lg:col-span-8 pt-1 sm:pt-0">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c1220] overflow-hidden shadow-[0_12px_36px_-14px_rgba(0,0,0,0.65)]">
              <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-white/[0.06] bg-[#101829]/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History size={14} className="text-amber-400" />
                  <h2 className="font-space text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-200">
                    Recent Rounds
                  </h2>
                  <span className="rounded-full border border-white/[0.08] bg-[#080d18] px-2 py-0.5 text-[10px] font-mono font-bold text-slate-300 tabular-nums">
                    {history.length}
                  </span>
                </div>
                <span className="hidden sm:inline text-[11px] text-slate-400">
                  Rotate seed in Fairness to reveal seeds
                </span>
              </div>

              {history.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No Mines rounds settled yet. Place a bet above to get started.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.05] max-h-80 overflow-y-auto">
                  {history.map((h) => {
                    const won = h.status === "cashed_out"
                    return (
                      <div
                        key={h.id}
                        className="px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                              won
                                ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-300"
                                : "border-rose-500/25 bg-rose-500/10 text-rose-300"
                            }`}
                          >
                            {won ? <Gem size={15} /> : <Bomb size={15} />}
                          </div>

                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                              {h.gridSize}×{h.gridSize} Grid • {h.mineCount} Mines{" "}
                              <span className="text-slate-400 font-normal">
                                ({h.revealedCount} gems)
                              </span>
                            </p>
                            <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                              Bet ₹{h.betAmountInr.toFixed(2)} • Nonce #{h.nonce}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <p
                            className={`font-space text-xs sm:text-sm font-bold ${
                              won ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {won
                              ? `+₹${h.payoutInr.toFixed(2)}`
                              : `-₹${h.betAmountInr.toFixed(2)}`}
                          </p>
                          <span
                            className={`inline-block mt-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-mono font-semibold ${
                              won
                                ? "bg-emerald-500/12 text-emerald-300"
                                : "bg-rose-500/10 text-rose-300/85"
                            }`}
                          >
                            {won ? `${h.multiplier.toFixed(2)}x` : "Bust"}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <FairnessModal
        open={fairnessOpen}
        onClose={() => setFairnessOpen(false)}
        defaultGame="mines"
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
