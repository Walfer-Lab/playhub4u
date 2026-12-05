"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Plane,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import FairnessModal from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"
import { AVIATOR_GROWTH_RATE } from "@/lib/game-fairness"
import { soundFx } from "@/lib/sound-fx"

interface AviatorRoundView {
  id: string
  roundNumber: number
  phase: "betting" | "flying" | "crashed"
  serverNowMs: number
  bettingRemainingMs: number
  elapsedMs: number
  currentMultiplier: number
  rtpPercent: number
  houseEdgePercent: number
  serverSeedHash: string
  clientSalt: string
  crashPoint: number | null
  serverSeed: string | null
}

interface AviatorMyBet {
  id: string
  betAmountInr: number
  autoCashout: number | null
  status: "active" | "cashed_out" | "lost"
  cashoutMultiplier: number | null
  payoutInr: number
}

interface AviatorLivePlayer {
  id: string
  user: string
  betAmountInr: number
  status: "active" | "cashed_out" | "lost"
  cashoutMultiplier: number | null
  payoutInr: number
}

interface RecentRoundItem {
  id: string
  roundNumber: number
  crashPoint: number
  rtpPercent: number
  serverSeedHash: string
  serverSeed: string
  clientSalt: string
}

interface AviatorHistoryItem {
  id: string
  roundId: string
  betAmountInr: number
  autoCashout: number | null
  status: "active" | "cashed_out" | "lost"
  cashoutMultiplier: number | null
  payoutInr: number
  createdAt: string
}

export default function AviatorGamePage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [config, setConfig] = useState({
    rtpPercent: 95,
    houseEdgePercent: 5,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  })
  const [round, setRound] = useState<AviatorRoundView | null>(null)
  const [myBet, setMyBet] = useState<AviatorMyBet | null>(null)
  const [liveBets, setLiveBets] = useState<AviatorLivePlayer[]>([])
  const [recentRounds, setRecentRounds] = useState<RecentRoundItem[]>([])
  const [myHistory, setMyHistory] = useState<AviatorHistoryItem[]>([])

  const [betInput, setBetInput] = useState("10")
  const [autoEnabled, setAutoEnabled] = useState(false)
  const [autoCashoutInput, setAutoCashoutInput] = useState("2.00")
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [soundOn, setSoundOn] = useState(true)
  const [loading, setLoading] = useState(true)

  const [fairnessOpen, setFairnessOpen] = useState(false)
  const [fairnessPrefill, setFairnessPrefill] = useState<{
    game: "aviator"
    serverSeed: string
    clientSeed: string
    rtpPercent: number
  } | null>(null)
  const [ageVerified, setAgeVerified] = useState(true)

  const roundSyncRef = useRef<{
    phase: string
    elapsedMsAtSync: number
    bettingRemAtSync: number
    syncedClientMs: number
    betAmountInr: number
    maxPayoutInr: number
    hasActiveBet: boolean
    crashPoint: number | null
  }>({
    phase: "betting",
    elapsedMsAtSync: 0,
    bettingRemAtSync: 0,
    syncedClientMs: 0,
    betAmountInr: 0,
    maxPayoutInr: 5000,
    hasActiveBet: false,
    crashPoint: null,
  })
  const prevPhaseRef = useRef<string | null>(null)
  const prevMyBetStatusRef = useRef<string | null>(null)
  const actionInFlightRef = useRef(false)
  const pollAbortRef = useRef<AbortController | null>(null)

  // Direct DOM refs for zero-rerender 60fps animations
  const multDisplayRef = useRef<HTMLParagraphElement | null>(null)
  const cashoutLabelRef = useRef<HTMLSpanElement | null>(null)
  const countdownTextRef = useRef<HTMLParagraphElement | null>(null)
  const countdownBarRef = useRef<HTMLDivElement | null>(null)
  const areaPathRef = useRef<SVGPathElement | null>(null)
  const linePathRef = useRef<SVGPathElement | null>(null)
  const planeWrapRef = useRef<HTMLDivElement | null>(null)

  const applyStatePayload = useCallback((data: Record<string, unknown>) => {
    const r = data.round as AviatorRoundView
    const bet = (data.myBet as AviatorMyBet | null) ?? null
    const cfg = (data.config as typeof config | undefined) || undefined

    if (prevPhaseRef.current && prevPhaseRef.current !== r.phase) {
      if (r.phase === "flying") soundFx.playTakeoff()
      if (r.phase === "crashed") soundFx.playCrash()
    }
    prevPhaseRef.current = r.phase

    if (
      prevMyBetStatusRef.current === "active" &&
      bet?.status === "cashed_out"
    ) {
      soundFx.playCashoutWin()
    }
    prevMyBetStatusRef.current = bet?.status || null

    roundSyncRef.current = {
      phase: r.phase,
      elapsedMsAtSync: r.elapsedMs,
      bettingRemAtSync: r.bettingRemainingMs,
      syncedClientMs: performance.now(),
      betAmountInr: bet?.betAmountInr || 0,
      maxPayoutInr: cfg?.maxPayoutInr ?? 5000,
      hasActiveBet: r.phase === "flying" && bet?.status === "active",
      crashPoint: r.crashPoint,
    }

    setBalance(Number(data.balance || 0))
    setUsername((data.username as string | null) || null)
    if (cfg) setConfig(cfg)
    setRound(r)
    setMyBet(bet)
    setLiveBets((data.liveBets as AviatorLivePlayer[]) || [])
    setRecentRounds((data.recentRounds as RecentRoundItem[]) || [])
    setMyHistory((data.myHistory as AviatorHistoryItem[]) || [])
  }, [])

  // Initial load + RG check
  useEffect(() => {
    let active = true
    Promise.all([
      fetch("/api/games/aviator/state"),
      fetch("/api/games/responsible"),
    ])
      .then(async ([stRes, rgRes]) => {
        if (!active) return
        if (stRes.status === 401) {
          router.push("/login")
          return
        }
        const stData = await stRes.json()
        if (!active) return
        if (stData?.round) {
          applyStatePayload(stData)
        }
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
  }, [router, applyStatePayload])

  // Non-overlapping sequential server state sync loop (never piles up requests)
  useEffect(() => {
    let active = true
    let timeoutId: number | null = null

    const scheduleNext = (delayMs: number) => {
      if (!active) return
      timeoutId = window.setTimeout(() => {
        void pollOnce()
      }, delayMs)
    }

    const pollOnce = async () => {
      if (!active) return
      if (actionInFlightRef.current) {
        scheduleNext(350)
        return
      }

      const controller = new AbortController()
      pollAbortRef.current = controller

      try {
        const res = await fetch("/api/games/aviator/state", {
          cache: "no-store",
          signal: controller.signal,
        })
        if (!active) return
        if (res.ok) {
          const data = await res.json()
          if (active && data?.round && !actionInFlightRef.current) {
            applyStatePayload(data)
            const r = data.round as AviatorRoundView
            if (r.phase === "betting") {
              const rem = Math.max(120, Math.min(750, r.bettingRemainingMs + 60))
              scheduleNext(rem)
              return
            }
            scheduleNext(r.phase === "flying" ? 750 : 850)
            return
          }
        }
      } catch {
        // Ignore aborts or transient errors and retry cleanly
      } finally {
        if (pollAbortRef.current === controller) {
          pollAbortRef.current = null
        }
      }

      scheduleNext(900)
    }

    scheduleNext(700)

    return () => {
      active = false
      if (timeoutId !== null) window.clearTimeout(timeoutId)
      pollAbortRef.current?.abort()
    }
  }, [applyStatePayload])

  // 60fps DOM-direct animation loop (zero React re-renders per frame)
  useEffect(() => {
    let rafId = 0
    const tick = () => {
      const s = roundSyncRef.current
      const dt = Math.max(0, performance.now() - s.syncedClientMs)

      if (s.phase === "flying") {
        const ms = s.elapsedMsAtSync + dt
        const raw = Math.exp(AVIATOR_GROWTH_RATE * ms)
        const mult = Math.max(1.0, Math.floor(raw * 100) / 100)

        if (multDisplayRef.current) {
          multDisplayRef.current.textContent = `${mult.toFixed(2)}x`
        }
        if (s.hasActiveBet && cashoutLabelRef.current) {
          const cashVal = Math.min(
            s.maxPayoutInr,
            Math.round(s.betAmountInr * mult * 100) / 100
          )
          cashoutLabelRef.current.textContent = `CASH OUT ₹${cashVal.toFixed(2)} (${mult.toFixed(2)}x)`
        }

        const progress = Math.min(1, Math.log(Math.max(1, mult)) / Math.log(10))
        const px = 12 + progress * 76
        const py = 82 - Math.pow(progress, 0.8) * 64

        if (areaPathRef.current) {
          areaPathRef.current.setAttribute(
            "d",
            `M 8 88 Q ${(8 + px) / 2} 88, ${px} ${py} L ${px} 88 Z`
          )
        }
        if (linePathRef.current) {
          linePathRef.current.setAttribute(
            "d",
            `M 8 88 Q ${(8 + px) / 2} 88, ${px} ${py}`
          )
        }
        if (planeWrapRef.current) {
          planeWrapRef.current.style.left = `${px}%`
          planeWrapRef.current.style.top = `${py}%`
        }
      } else if (s.phase === "betting") {
        const remSec = Math.max(0, (s.bettingRemAtSync - dt) / 1000)
        if (countdownTextRef.current) {
          countdownTextRef.current.textContent = `${remSec.toFixed(1)}s`
        }
        if (countdownBarRef.current) {
          countdownBarRef.current.style.transform = `scaleX(${Math.min(1, remSec / 6)})`
        }
      }

      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

  function toggleSound() {
    const next = !soundOn
    soundFx.enabled = next
    setSoundOn(next)
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  async function handlePlaceBet(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !round || round.phase !== "betting") return
    setErrorMsg("")
    setBusy(true)
    actionInFlightRef.current = true
    pollAbortRef.current?.abort()
    soundFx.playClick()

    try {
      const res = await fetch("/api/games/aviator/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          betAmountInr: Number(betInput || 0),
          autoCashout: autoEnabled ? Number(autoCashoutInput || 0) : null,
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
      setBalance(Number(data.newBalance))
      setMyBet(data.bet)
      roundSyncRef.current.betAmountInr = Number(data.bet?.betAmountInr || 0)
    } finally {
      actionInFlightRef.current = false
      setBusy(false)
    }
  }

  async function handleCashout() {
    if (busy || !round || round.phase !== "flying" || myBet?.status !== "active")
      return
    setBusy(true)
    actionInFlightRef.current = true
    pollAbortRef.current?.abort()
    setErrorMsg("")

    try {
      const res = await fetch("/api/games/aviator/cashout", {
        method: "POST",
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Cash out failed.")
        return
      }
      soundFx.playCashoutWin()
      setBalance(Number(data.newBalance))
      roundSyncRef.current.hasActiveBet = false
      setMyBet((prev) =>
        prev
          ? {
              ...prev,
              status: "cashed_out",
              cashoutMultiplier: data.cashoutMultiplier,
              payoutInr: data.payoutInr,
            }
          : null
      )
    } finally {
      actionInFlightRef.current = false
      setBusy(false)
    }
  }

  if (loading || !round) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-400 flex items-center justify-center text-sm">
        Connecting to Aviator Flight Engine...
      </div>
    )
  }

  const initialMult =
    round.phase === "crashed" && round.crashPoint !== null
      ? round.crashPoint
      : Math.max(1.0, round.currentMultiplier || 1.0)
  const initialCountdownSec = Math.max(
    0,
    Math.round((round.bettingRemainingMs / 1000) * 10) / 10
  )
  const flightProgress =
    round.phase === "flying"
      ? Math.min(1, Math.log(Math.max(1, initialMult)) / Math.log(10))
      : round.phase === "crashed"
        ? 0.9
        : 0.05

  const planeX = 12 + flightProgress * 76
  const planeY = 82 - Math.pow(flightProgress, 0.8) * 64

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={username}
        balance={balance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2.5 sm:py-6 space-y-2 sm:space-y-5">
        {/* Top Bar with Artwork Banner */}
        <div className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-amber-500/20 casino-card px-2.5 py-2 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
          <Image
            src="/images/game-aviator.svg"
            alt="Aviator Crash artwork"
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
                src="/images/game-aviator.svg"
                alt="Aviator Crash"
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-space text-base sm:text-2xl font-bold text-slate-50 flex items-center gap-1.5 sm:gap-2">
                <span className="truncate">Aviator Crash</span>
                <span className="rounded bg-rose-500/15 border border-rose-500/30 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[11px] font-bold text-rose-300 shrink-0">
                  Live Crash
                </span>
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-400">
                Real-time synced curve • Cash out before flyaway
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
              onClick={() => {
                setFairnessPrefill(null)
                setFairnessOpen(true)
              }}
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-emerald-500/30 bg-[#0d1424]/90 hover:border-emerald-400/50 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              <ShieldCheck size={13} className="text-emerald-400" />
              <span>Fairness</span>
            </button>
          </div>
        </div>

        {/* Recent Multipliers Strip */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500 shrink-0">
            Recent:
          </span>
          {recentRounds.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setFairnessPrefill({
                  game: "aviator",
                  serverSeed: r.serverSeed,
                  clientSeed: r.clientSalt,
                  rtpPercent: r.rtpPercent,
                })
                setFairnessOpen(true)
              }}
              title="Click to verify round fairness"
              className={`rounded-md border px-2 sm:px-2.5 py-0.5 sm:py-1 font-mono text-[11px] sm:text-xs font-bold tabular-nums shrink-0 cursor-pointer transition-colors ${
                r.crashPoint >= 5
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : r.crashPoint >= 2
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {r.crashPoint.toFixed(2)}x
            </button>
          ))}
        </div>

        {/* Main Flight Stage + Controls: Stage first on mobile, side-by-side on desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-5 items-start">
          {/* Animated Flight Stage — FIRST on mobile, Right 8 cols row 1 on desktop */}
          <div className="order-1 lg:order-none lg:col-start-5 lg:row-start-1 lg:col-span-8">
            <div
              className={`relative aspect-[16/9] sm:aspect-[16/10] w-full rounded-2xl border border-amber-500/20 casino-grid-bg overflow-hidden shadow-[0_24px_64px_rgba(2,6,23,0.7)] ${
                round.phase === "crashed" ? "casino-shake" : ""
              }`}
              style={{
                backgroundColor: "#060913",
                backgroundImage:
                  round.phase === "crashed"
                    ? "radial-gradient(circle at 50% 50%, rgba(244,63,94,0.18), transparent 65%), linear-gradient(to right, rgba(51,65,85,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.16) 1px, transparent 1px)"
                    : round.phase === "flying"
                      ? "radial-gradient(circle at 55% 45%, rgba(16,185,129,0.16), transparent 65%), linear-gradient(to right, rgba(51,65,85,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.16) 1px, transparent 1px)"
                      : "radial-gradient(circle at 50% 45%, rgba(251,191,36,0.11), transparent 65%), linear-gradient(to right, rgba(51,65,85,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.16) 1px, transparent 1px)",
                backgroundSize: "100% 100%, 36px 36px, 36px 36px",
              }}
            >
              {/* Faint Cockpit Artwork Texture */}
              <Image
                src="/images/game-aviator.svg"
                alt="Aviator atmosphere"
                fill
                sizes="(max-width: 1200px) 100vw, 760px"
                className="object-cover opacity-15 pointer-events-none select-none"
              />

              {/* Flight Curve SVG */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="relative z-10 w-full h-full pointer-events-none"
              >
                <defs>
                  <linearGradient id="aviatorArea" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={
                        round.phase === "crashed" ? "#F43F5E" : "#10B981"
                      }
                      stopOpacity="0.34"
                    />
                    <stop
                      offset="100%"
                      stopColor={
                        round.phase === "crashed" ? "#F43F5E" : "#10B981"
                      }
                      stopOpacity="0"
                    />
                  </linearGradient>
                </defs>

                {[20, 40, 60, 80].map((pos) => (
                  <line
                    key={pos}
                    x1="0"
                    y1={pos}
                    x2="100"
                    y2={pos}
                    stroke="#334155"
                    strokeOpacity="0.35"
                    strokeWidth="0.3"
                  />
                ))}

                {round.phase !== "betting" && (
                  <>
                    <path
                      ref={areaPathRef}
                      d={`M 8 88 Q ${(8 + planeX) / 2} 88, ${planeX} ${planeY} L ${planeX} 88 Z`}
                      fill="url(#aviatorArea)"
                    />
                    <path
                      ref={linePathRef}
                      d={`M 8 88 Q ${(8 + planeX) / 2} 88, ${planeX} ${planeY}`}
                      fill="none"
                      stroke={
                        round.phase === "crashed" ? "#F43F5E" : "#34D399"
                      }
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </>
                )}
              </svg>

              {/* Animated Plane */}
              {round.phase === "flying" && (
                <div
                  ref={planeWrapRef}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2 will-change-[left,top]"
                  style={{ left: `${planeX}%`, top: `${planeY}%` }}
                >
                  <span className="absolute inset-0 rounded-full bg-rose-500/30 blur-md casino-glow-pulse" />
                  <div className="relative flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-rose-500/25 border border-rose-400 text-rose-300 shadow-[0_0_28px_rgba(244,63,94,0.55)] -rotate-12">
                    <Plane size={18} className="sm:w-[22px] sm:h-[22px]" fill="currentColor" />
                  </div>
                </div>
              )}

              {/* Center Live Multiplier / Countdown Overlay */}
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 sm:p-6 text-center pointer-events-none">
                {round.phase === "betting" ? (
                  <div className="space-y-2 sm:space-y-3 max-w-xs w-full animate-pop">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-0.5 sm:py-1 text-[11px] sm:text-xs font-bold text-amber-300">
                      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                      Accepting Bets • Flight #{round.roundNumber}
                    </span>
                    <p
                      ref={countdownTextRef}
                      className="font-space text-3xl sm:text-5xl font-bold text-slate-50 tabular-nums"
                    >
                      {initialCountdownSec.toFixed(1)}s
                    </p>
                    <div className="h-1.5 sm:h-2 w-full rounded-full bg-slate-800/90 overflow-hidden border border-slate-700/50">
                      <div
                        ref={countdownBarRef}
                        className="h-full w-full origin-left bg-gradient-to-r from-amber-500 to-amber-300"
                        style={{
                          transform: `scaleX(${Math.min(1, initialCountdownSec / 6)})`,
                        }}
                      />
                    </div>
                  </div>
                ) : round.phase === "flying" ? (
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                      Flight #{round.roundNumber} Airborne
                    </span>
                    <p
                      ref={multDisplayRef}
                      className="font-space text-4xl sm:text-7xl font-bold text-slate-50 tabular-nums drop-shadow-[0_0_32px_rgba(16,185,129,0.35)]"
                    >
                      {initialMult.toFixed(2)}x
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5 sm:space-y-2 casino-spring-pop">
                    <span className="inline-block rounded-full border border-rose-500/45 bg-rose-500/20 px-3.5 py-0.5 sm:px-4 sm:py-1 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.3)]">
                      Flew Away!
                    </span>
                    <p className="font-space text-4xl sm:text-7xl font-bold text-rose-400 tabular-nums drop-shadow-[0_0_24px_rgba(244,63,94,0.35)]">
                      {(round.crashPoint ?? initialMult).toFixed(2)}x
                    </p>
                    {round.serverSeed && (
                      <p className="font-mono text-[10px] text-slate-400">
                        Seed Revealed • Verify Fairness Above
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bet & Auto Cashout Form — SECOND on mobile, Left 4 cols row 1 on desktop */}
          <form
            onSubmit={handlePlaceBet}
            className="order-2 lg:order-none lg:col-start-1 lg:row-start-1 lg:col-span-4 rounded-2xl border border-amber-500/15 casino-card p-3 sm:p-5 space-y-2.5 sm:space-y-4"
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
                disabled={round.phase !== "betting" || Boolean(myBet)}
                value={betInput}
                onChange={(e) => setBetInput(e.target.value)}
                className="flex-1 min-w-0 rounded-lg border border-slate-700/80 bg-[#060913] px-2.5 sm:px-3 py-1.5 sm:py-2.5 font-mono text-xs sm:text-sm font-bold text-slate-50 outline-none focus:border-amber-400 disabled:opacity-50"
              />
              <button
                type="button"
                disabled={round.phase !== "betting" || Boolean(myBet)}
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
                disabled={round.phase !== "betting" || Boolean(myBet)}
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
                  disabled={round.phase !== "betting" || Boolean(myBet)}
                  onClick={() =>
                    setBetInput(
                      String(Math.min(config.maxBetInr, Math.max(config.minBetInr, amt)))
                    )
                  }
                  className="rounded-md border border-slate-800 bg-[#060913] hover:border-amber-500/35 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-slate-400 hover:text-amber-300 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  ₹{amt}
                </button>
              ))}
            </div>

            {/* Auto Cashout */}
            <div className="rounded-lg border border-slate-800/80 bg-[#060913] px-3 py-2 sm:p-3 flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[11px] sm:text-xs cursor-pointer">
                <input
                  type="checkbox"
                  disabled={round.phase !== "betting" || Boolean(myBet)}
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                  className="accent-amber-400"
                />
                <span className="font-semibold text-slate-300">
                  Auto Cash-out
                </span>
              </label>
              {autoEnabled && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.05"
                    min="1.01"
                    max="1000"
                    disabled={round.phase !== "betting" || Boolean(myBet)}
                    value={autoCashoutInput}
                    onChange={(e) => setAutoCashoutInput(e.target.value)}
                    className="w-20 rounded border border-slate-700/80 bg-[#0d1424] px-2 py-1 font-mono text-xs font-bold text-amber-300 outline-none focus:border-amber-400"
                  />
                  <span className="text-xs font-mono text-slate-500">x</span>
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 sm:py-2 text-xs text-rose-300 [overflow-wrap:anywhere]">
                {errorMsg}
              </p>
            )}

            {round.phase === "flying" && myBet?.status === "active" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCashout()}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.35)] cursor-pointer transition-all tabular-nums"
              >
                <span ref={cashoutLabelRef}>
                  CASH OUT ₹
                  {Math.min(
                    config.maxPayoutInr,
                    Math.round(myBet.betAmountInr * initialMult * 100) / 100
                  ).toFixed(2)}{" "}
                  ({initialMult.toFixed(2)}x)
                </span>
              </button>
            ) : myBet?.status === "cashed_out" ? (
              <div className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 sm:py-3 text-center text-xs font-bold text-emerald-300">
                Cashed Out +₹{myBet.payoutInr.toFixed(2)} @{" "}
                {myBet.cashoutMultiplier?.toFixed(2)}x
              </div>
            ) : round.phase === "betting" && !myBet ? (
              <button
                type="submit"
                disabled={busy || !config.enabled}
                className="w-full rounded-xl bg-gradient-to-r from-rose-500 via-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-white shadow-[0_0_24px_rgba(244,63,94,0.3)] cursor-pointer transition-all"
              >
                {busy
                  ? "Placing Bet..."
                  : !config.enabled
                    ? "Aviator Paused"
                    : "Place Bet for Next Flight"}
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full rounded-xl border border-slate-800 bg-[#060913] py-2.5 sm:py-3.5 text-xs font-bold text-slate-400 cursor-not-allowed"
              >
                {myBet?.status === "active"
                  ? `Bet Active (₹${myBet.betAmountInr.toFixed(2)}) — Preparing Takeoff`
                  : round.phase === "flying"
                    ? "Flight in Progress — Wait for Next Round"
                    : "Next Flight Preparing..."}
              </button>
            )}

            <div className="hidden sm:block pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
              <p className="font-semibold text-slate-400">
                Flight #{round.roundNumber} Hash Commitment
              </p>
              <p className="font-mono truncate">{round.serverSeedHash}</p>
            </div>
          </form>

          {/* Live Bets in Current Round — THIRD on mobile, Left 4 cols row 2 on desktop */}
          <div className="order-3 lg:order-none lg:col-start-1 lg:row-start-2 lg:col-span-4 rounded-2xl border border-amber-500/15 casino-card p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Users size={13} className="text-amber-400" />
                <span>Flight #{round.roundNumber} Bets</span>
              </span>
              <span className="font-mono text-slate-500">
                {liveBets.length} players
              </span>
            </div>
            {liveBets.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Waiting for bets on this flight...
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {liveBets.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg bg-[#060913] border border-slate-800/80 px-3 py-1.5 tabular-nums"
                  >
                    <span className="text-slate-300 font-medium">{b.user}</span>
                    <span className="text-slate-400 font-mono">
                      ₹{b.betAmountInr.toFixed(0)}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        b.status === "cashed_out"
                          ? "text-emerald-400"
                          : b.status === "lost"
                            ? "text-rose-400"
                            : "text-slate-500"
                      }`}
                    >
                      {b.status === "cashed_out"
                        ? `${b.cashoutMultiplier?.toFixed(2)}x`
                        : b.status === "lost"
                          ? "Bust"
                          : "In"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Personal Aviator Bet History — FOURTH on mobile, Right 8 cols row 2 on desktop */}
          <div className="order-4 lg:order-none lg:col-start-5 lg:row-start-2 lg:col-span-8 rounded-2xl border border-amber-500/15 casino-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h2 className="font-space text-xs sm:text-sm font-bold text-slate-100">
                Your Recent Flights ({myHistory.length})
              </h2>
            </div>

            {myHistory.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                Place a bet during the 6s takeoff countdown to see your flight
                log.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-64 overflow-y-auto">
                {myHistory.map((h) => (
                  <div
                    key={h.id}
                    className="px-4 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-3 text-xs tabular-nums"
                  >
                    <div>
                      <p className="font-bold text-slate-200">
                        {h.roundId.replace("aviator_", "Flight #")}
                        {h.autoCashout
                          ? ` • Auto ${h.autoCashout.toFixed(2)}x`
                          : ""}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        Bet ₹{h.betAmountInr.toFixed(2)}
                      </p>
                    </div>
                    <span
                      className={`font-space font-bold ${
                        h.status === "cashed_out"
                          ? "text-emerald-400"
                          : h.status === "lost"
                            ? "text-rose-400"
                            : "text-amber-300"
                      }`}
                    >
                      {h.status === "cashed_out"
                        ? `+₹${h.payoutInr.toFixed(2)} (${h.cashoutMultiplier?.toFixed(2)}x)`
                        : h.status === "lost"
                          ? `-₹${h.betAmountInr.toFixed(2)}`
                          : "Airborne"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <FairnessModal
        open={fairnessOpen}
        onClose={() => setFairnessOpen(false)}
        defaultGame="aviator"
        prefill={fairnessPrefill}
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
