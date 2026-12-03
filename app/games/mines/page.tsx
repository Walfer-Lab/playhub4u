"use client"

import { useCallback, useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Bomb,
  Gem,
  ShieldCheck,
  Shuffle,
  Volume2,
  VolumeX,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-400 flex items-center justify-center text-sm">
        Loading Mines Arena...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={username}
        balance={balance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Bar with Artwork Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-500/20 casino-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <Image
            src="/images/game-mines.jpg"
            alt="Mines artwork"
            fill
            sizes="(max-width: 1200px) 100vw, 1152px"
            className="object-cover opacity-25 pointer-events-none select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/85 to-[#060913]/70 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-3.5">
            <Link
              href="/games"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/40 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
            >
              <ArrowLeft size={14} className="text-amber-400" />
              <span>Games</span>
            </Link>
            <div className="hidden sm:block relative h-11 w-16 rounded-lg overflow-hidden border border-amber-500/30 shrink-0 shadow-[0_0_16px_rgba(251,191,36,0.16)]">
              <Image
                src="/images/game-mines.jpg"
                alt="Mines"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div>
              <h1 className="font-space text-xl sm:text-2xl font-bold text-slate-50 flex items-center gap-2">
                <span>Mines</span>
                <span className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  Provably Fair
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Uncover multiplier diamonds and cash out before hitting a mine
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle sound"
              className="rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/35 p-2 text-slate-300 hover:text-slate-50 cursor-pointer transition-colors"
            >
              {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button
              type="button"
              onClick={() => setFairnessOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-[#0d1424]/90 hover:border-emerald-400/50 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>Fairness</span>
            </button>
          </div>
        </div>

        {/* 12-Col Casino Arena */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 4 Columns: Controls */}
          <form
            onSubmit={handleStartBet}
            className="lg:col-span-4 rounded-2xl border border-amber-500/15 casino-card p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-400">
                  Bet Amount (₹)
                </span>
                <span className="font-mono text-amber-300/90 tabular-nums">
                  Bal: ₹{balance.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min={config.minBetInr}
                  max={config.maxBetInr}
                  disabled={Boolean(activeRound)}
                  value={betInput}
                  onChange={(e) => setBetInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2.5 font-mono text-sm font-bold text-slate-50 outline-none focus:border-amber-400 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={Boolean(activeRound)}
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
                  className="rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-2.5 py-2.5 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-40"
                >
                  ½
                </button>
                <button
                  type="button"
                  disabled={Boolean(activeRound)}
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
                  className="rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-2.5 py-2.5 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-40"
                >
                  2×
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {[5, 10, 25, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={Boolean(activeRound)}
                    onClick={() =>
                      setBetInput(
                        String(Math.min(config.maxBetInr, Math.max(config.minBetInr, amt)))
                      )
                    }
                    className="rounded-md border border-slate-800 bg-[#060913] hover:border-amber-500/35 py-1 text-[11px] font-bold text-slate-400 hover:text-amber-300 cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid Size */}
            <div className="space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block">
                Grid Size
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[4, 5, 6].map((sz) => (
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
                    className={`rounded-lg py-2 text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                      gridSize === sz
                        ? "bg-amber-400 text-slate-950 border-amber-400"
                        : "bg-[#060913] text-slate-300 border-slate-800 hover:border-amber-500/35"
                    }`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Mines Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-400">
                  Mines
                </span>
                <span className="font-mono font-bold text-rose-400 tabular-nums">
                  {activeRound ? activeRound.mineCount : safeMineCount} /{" "}
                  {totalTiles}
                </span>
              </div>

              <input
                type="range"
                min={1}
                max={maxMinesAllowed}
                disabled={Boolean(activeRound)}
                value={safeMineCount}
                onChange={(e) => {
                  setMineCount(Number(e.target.value))
                  setSettledBoard(null)
                }}
                className="w-full accent-amber-400 cursor-pointer disabled:opacity-40"
              />

              <div className="grid grid-cols-4 gap-1.5">
                {[1, 3, 5, Math.min(10, maxMinesAllowed)].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={Boolean(activeRound)}
                    onClick={() => setMineCount(preset)}
                    className={`rounded-md py-1 text-[11px] font-bold border cursor-pointer disabled:opacity-40 ${
                      safeMineCount === preset
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                        : "border-slate-800 bg-[#060913] text-slate-400"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Multipliers Info */}
            {activeRound && (
              <div className="rounded-lg border border-slate-800/80 bg-[#060913] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Multiplier</span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    {activeRound.currentMultiplier.toFixed(2)}x
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Next Safe Tile</span>
                  <span className="font-mono font-bold text-slate-200 tabular-nums">
                    {activeRound.nextMultiplier.toFixed(2)}x
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800/80 pt-2">
                  <span className="text-slate-400">Current Payout</span>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    ₹{activeRound.potentialPayoutInr.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 [overflow-wrap:anywhere]">
                {errorMsg}
              </p>
            )}

            {activeRound ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || !activeRound.canCashout}
                  onClick={() => void handleCashout()}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.3)] cursor-pointer transition-all"
                >
                  {activeRound.canCashout
                    ? `Cash Out ₹${activeRound.potentialPayoutInr.toFixed(2)} (${activeRound.currentMultiplier.toFixed(2)}x)`
                    : activeRound.revealedSafeTiles.length === 0
                      ? "Pick a Tile to Start"
                      : "Reveal 1 More Tile to Unlock Cashout"}
                </button>
                <button
                  type="button"
                  disabled={busy || revealingTile !== null}
                  onClick={handlePickRandomTile}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] py-2.5 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-40"
                >
                  <Shuffle size={13} className="text-amber-400" />
                  <span>Pick Random Tile</span>
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={busy || !config.enabled}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
              >
                {busy
                  ? "Starting Round..."
                  : !config.enabled
                    ? "Mines Paused"
                    : "Bet & Play"}
              </button>
            )}

            {seedInfo && (
              <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                <p className="font-semibold text-slate-400">
                  Pre-Committed Fair Hash (Nonce #{activeRound?.nonce ?? seedInfo.nonce + 1})
                </p>
                <p className="font-mono truncate">
                  {activeRound?.serverSeedHash ?? seedInfo.serverSeedHash}
                </p>
              </div>
            )}
          </form>

          {/* Right 8 Columns: Interactive Minefield */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-5 sm:p-7 flex flex-col items-center justify-center relative overflow-hidden">
              {/* Settled Win / Bust Banner */}
              {settledBoard && (
                <div
                  className={`w-full max-w-md mb-5 rounded-xl border px-4 py-3 text-center ${
                    settledBoard.outcome === "mine"
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-300 casino-shake"
                      : "border-emerald-500/45 bg-emerald-500/15 text-emerald-300 shadow-[0_0_28px_rgba(16,185,129,0.24)] casino-spring-pop"
                  }`}
                >
                  <p className="font-space text-lg font-bold tabular-nums">
                    {settledBoard.outcome === "mine"
                      ? "BOOM! Hit a Mine"
                      : `Cashed Out +₹${settledBoard.payoutInr.toFixed(2)} (${settledBoard.multiplier.toFixed(2)}x)`}
                  </p>
                </div>
              )}

              <div
                className={`grid gap-2.5 w-full max-w-md ${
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
                      className={`aspect-square rounded-xl border flex items-center justify-center transition-all duration-150 ${
                        isHitMine
                          ? "border-rose-400 bg-gradient-to-br from-rose-500/40 to-rose-600/20 text-rose-300 shadow-[0_0_26px_rgba(244,63,94,0.45)] casino-spring-pop"
                          : isRevealedMine
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-400/80 animate-pop"
                            : isSafeRevealed
                              ? "border-emerald-400 bg-gradient-to-br from-emerald-500/30 to-emerald-600/10 text-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.34)] casino-spring-pop"
                              : isUnpickedSafePostRound
                                ? "border-slate-800/70 bg-[#060913]/60 text-emerald-500/35"
                                : activeRound
                                  ? "border-slate-700/80 bg-gradient-to-b from-[#1a2540] to-[#0f172a] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_rgba(0,0,0,0.5)] hover:from-[#223052] hover:to-[#131c31] hover:border-amber-400/60 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
                                  : "border-slate-800/80 bg-[#060913]/80 text-slate-700"
                      }`}
                    >
                      {revealingTile === idx ? (
                        <span className="h-3.5 w-3.5 rounded-full bg-amber-400 animate-ping" />
                      ) : isRevealedMine ? (
                        <Bomb size={displayGridSize === 6 ? 18 : 22} />
                      ) : isSafeRevealed || isUnpickedSafePostRound ? (
                        <Gem size={displayGridSize === 6 ? 18 : 22} />
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Recent Mines History */}
            <div className="rounded-2xl border border-amber-500/15 casino-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
                <h2 className="font-space text-sm font-bold text-slate-100">
                  Your Recent Mines Rounds ({history.length})
                </h2>
                <span className="text-[11px] text-slate-500">
                  Rotate seed in Fairness to reveal server seed
                </span>
              </div>

              {history.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No Mines rounds settled yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80 max-h-72 overflow-y-auto">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-200">
                          {h.gridSize}×{h.gridSize} • {h.mineCount} Mines •{" "}
                          {h.revealedCount} Gems
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          Nonce #{h.nonce} • Bet ₹{h.betAmountInr.toFixed(2)}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p
                          className={`font-space font-bold ${
                            h.status === "cashed_out"
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {h.status === "cashed_out"
                            ? `+₹${h.payoutInr.toFixed(2)} (${h.multiplier.toFixed(2)}x)`
                            : `-₹${h.betAmountInr.toFixed(2)}`}
                        </p>
                      </div>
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
