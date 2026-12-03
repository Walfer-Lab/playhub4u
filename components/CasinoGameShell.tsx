"use client"

import { type ReactNode, useCallback, useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ShieldCheck, Volume2, VolumeX } from "lucide-react"
import AppHeader from "@/components/AppHeader"
import FairnessModal, { type FairnessGameSlug } from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"
import { soundFx } from "@/lib/sound-fx"

export interface InstantGameConfig {
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

export interface InstantSeedInfo {
  serverSeedHash: string
  clientSeed: string
  nonce: number
}

export interface InstantRoundItem {
  id: string
  game: "dice" | "coinflip" | "limbo" | "plinko"
  betAmountInr: number
  payoutInr: number
  multiplier: number
  rtpPercent: number
  status: "cashed_out" | "busted" | "draw"
  serverSeedHash: string
  clientSeed: string
  nonce: number
  diceRoll?: number
  diceTarget?: number
  diceCondition?: "over" | "under"
  coinChoice?: "heads" | "tails"
  coinResult?: "heads" | "tails"
  limboTarget?: number
  limboCrashPoint?: number
  plinkoRisk?: "low" | "medium" | "high"
  plinkoRows?: 8 | 10 | 12 | 14 | 16
  plinkoBucket?: number
  plinkoPath?: number[]
  createdAt: string
}

export function useInstantGameSession(
  game: "dice" | "coinflip" | "limbo" | "plinko"
) {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [config, setConfig] = useState<InstantGameConfig>({
    rtpPercent: 96,
    houseEdgePercent: 4,
    minBetInr: 1,
    maxBetInr: 500,
    maxPayoutInr: 5000,
    enabled: true,
  })
  const [seedInfo, setSeedInfo] = useState<InstantSeedInfo | null>(null)
  const [history, setHistory] = useState<InstantRoundItem[]>([])
  const [betInput, setBetInput] = useState("10")
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [soundOn, setSoundOn] = useState(true)
  const [loading, setLoading] = useState(true)
  const [fairnessOpen, setFairnessOpen] = useState(false)
  const [ageVerified, setAgeVerified] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([
      fetch(`/api/games/${game}`),
      fetch("/api/games/responsible"),
    ])
      .then(async ([gameRes, rgRes]) => {
        if (!active) return
        if (gameRes.status === 401) {
          router.push("/login")
          return
        }
        const gData = await gameRes.json()
        setBalance(Number(gData.balance || 0))
        setUsername(gData.username || null)
        if (gData.config) setConfig(gData.config)
        if (gData.seedInfo) setSeedInfo(gData.seedInfo)
        setHistory(gData.history || [])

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
  }, [game, router])

  const submitRound = useCallback(
    async (payload: Record<string, unknown>) => {
      if (busy) return null
      setErrorMsg("")
      setBusy(true)
      try {
        const res = await fetch(`/api/games/${game}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            betAmountInr: Number(betInput || 0),
            idempotencyKey: crypto.randomUUID(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setErrorMsg(data.error || "Could not place bet.")
          if (data.code === "requires_attestation") {
            setAgeVerified(false)
          }
          return null
        }

        const round = data.round as InstantRoundItem
        setBalance(Number(data.newBalance))
        if (data.seedInfo) setSeedInfo(data.seedInfo)
        setHistory((prev) => [round, ...prev].slice(0, 15))
        return round
      } catch {
        setErrorMsg("Network error while settling bet.")
        return null
      } finally {
        setBusy(false)
      }
    },
    [betInput, busy, game]
  )

  function toggleSound() {
    const next = !soundOn
    soundFx.enabled = next
    setSoundOn(next)
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  return {
    username,
    balance,
    config,
    seedInfo,
    history,
    betInput,
    setBetInput,
    busy,
    errorMsg,
    setErrorMsg,
    soundOn,
    toggleSound,
    loading,
    fairnessOpen,
    setFairnessOpen,
    ageVerified,
    setAgeVerified,
    submitRound,
    handleLogout,
  }
}

interface CasinoGameFrameProps {
  game: FairnessGameSlug
  title: string
  accentBadge: string
  bannerImage?: string
  username: string | null
  balance: number
  config: InstantGameConfig
  seedInfo: InstantSeedInfo | null
  betInput: string
  setBetInput: (v: string) => void
  busy: boolean
  errorMsg: string
  soundOn: boolean
  toggleSound: () => void
  loading: boolean
  fairnessOpen: boolean
  setFairnessOpen: (v: boolean) => void
  ageVerified: boolean
  setAgeVerified: (v: boolean) => void
  onLogout: () => Promise<void>
  onSubmitBet: (e: React.FormEvent) => void
  submitLabel: string
  betControls?: ReactNode
  children: ReactNode
}

export function CasinoGameFrame({
  game,
  title,
  accentBadge,
  bannerImage,
  username,
  balance,
  config,
  seedInfo,
  betInput,
  setBetInput,
  busy,
  errorMsg,
  soundOn,
  toggleSound,
  loading,
  fairnessOpen,
  setFairnessOpen,
  ageVerified,
  setAgeVerified,
  onLogout,
  onSubmitBet,
  submitLabel,
  betControls,
  children,
}: CasinoGameFrameProps) {
  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-400 flex items-center justify-center text-sm">
        Loading {title} Arena...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader username={username} balance={balance} onLogout={onLogout} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Top Bar with Artwork Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-500/20 casino-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          {bannerImage && (
            <>
              <Image
                src={bannerImage}
                alt={`${title} artwork`}
                fill
                sizes="(max-width: 1200px) 100vw, 1152px"
                className="object-cover opacity-25 pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/85 to-[#060913]/70 pointer-events-none" />
            </>
          )}

          <div className="relative z-10 flex items-center gap-3.5">
            <Link
              href="/games"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/40 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
            >
              <ArrowLeft size={14} className="text-amber-400" />
              <span>Games</span>
            </Link>
            {bannerImage && (
              <div className="hidden sm:block relative h-11 w-16 rounded-lg overflow-hidden border border-amber-500/30 shrink-0 shadow-[0_0_16px_rgba(251,191,36,0.16)]">
                <Image
                  src={bannerImage}
                  alt={title}
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-space text-xl font-bold text-slate-50">
                  {title}
                </h1>
                <span className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {accentBadge}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                100% server-authoritative • Bet ₹{config.minBetInr} – ₹
                {config.maxBetInr} • Max Payout ₹{config.maxPayoutInr}
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle sound"
              className="rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/35 p-2 text-slate-300 cursor-pointer transition-colors"
            >
              {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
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
            onSubmit={onSubmitBet}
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
                  disabled={busy}
                  value={betInput}
                  onChange={(e) => setBetInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2.5 font-mono text-sm font-bold text-slate-50 outline-none focus:border-amber-400 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={busy}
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
                  disabled={busy}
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
                    disabled={busy}
                    onClick={() =>
                      setBetInput(
                        String(Math.min(config.maxBetInr, Math.max(config.minBetInr, amt)))
                      )
                    }
                    className="rounded-md border border-slate-800 bg-[#060913] hover:border-amber-500/35 py-1 text-[11px] font-bold text-slate-400 hover:text-amber-300 cursor-pointer transition-colors"
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {betControls}

            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 [overflow-wrap:anywhere]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !config.enabled}
              className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
            >
              {!config.enabled ? `${title} Paused` : submitLabel}
            </button>

            {seedInfo && (
              <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                <p className="font-semibold text-slate-400">
                  Pre-Committed Fair Hash (Next Nonce #{seedInfo.nonce + 1})
                </p>
                <p className="font-mono truncate">{seedInfo.serverSeedHash}</p>
              </div>
            )}
          </form>

          {/* Right 8 Columns: Arena Stage & History */}
          <div className="lg:col-span-8 space-y-5">{children}</div>
        </div>
      </main>

      <FairnessModal
        open={fairnessOpen}
        onClose={() => setFairnessOpen(false)}
        defaultGame={game}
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
