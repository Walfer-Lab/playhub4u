"use client"

import { type ReactNode, useCallback, useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ShieldCheck, Volume2, VolumeX } from "lucide-react"
import AppHeader from "@/components/AppHeader"
import BetAmountControl from "@/components/BetAmountControl"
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
  history?: ReactNode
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
  history,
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2.5 sm:py-6 space-y-2.5 sm:space-y-5">
        {/* Top Bar with Artwork Banner (Single-row compact on mobile) */}
        <div className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-amber-500/20 casino-card px-2.5 py-2 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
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

          <div className="relative z-10 flex items-center gap-2 sm:gap-3.5 min-w-0">
            <Link
              href="/games"
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-500/40 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-200 transition-colors shrink-0"
            >
              <ArrowLeft size={13} className="text-amber-400" />
              <span className="hidden xs:inline sm:inline">Games</span>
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
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="font-space text-base sm:text-xl font-bold text-slate-50 truncate">
                  {title}
                </h1>
                <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-amber-300 shrink-0">
                  {accentBadge}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">
                100% server-authoritative • Bet ₹{config.minBetInr} – ₹
                {config.maxBetInr} • Max Payout ₹{config.maxPayoutInr}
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
          {/* Arena Stage — FIRST on mobile, Right 8 cols row 1 on desktop */}
          <div className="order-1 lg:order-none lg:col-start-5 lg:row-start-1 lg:col-span-8 space-y-2.5 sm:space-y-4">
            {children}
          </div>

          {/* Bet Controls — SECOND on mobile (right below game), Left 4 cols on desktop */}
          <form
            onSubmit={onSubmitBet}
            className="order-2 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:col-span-4 rounded-2xl border border-amber-500/15 casino-card p-3 sm:p-5 space-y-2.5 sm:space-y-4"
          >
            <BetAmountControl
              inputId={`${game}-bet-amount`}
              value={betInput}
              onChange={setBetInput}
              balance={balance}
              minBet={config.minBetInr}
              maxBet={config.maxBetInr}
              disabled={busy}
            />

            {betControls}

            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 sm:py-2 text-xs text-rose-300 [overflow-wrap:anywhere]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !config.enabled}
              className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
            >
              {!config.enabled ? `${title} Paused` : submitLabel}
            </button>

            {seedInfo && (
              <div className="hidden sm:block pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                <p className="font-semibold text-slate-400">
                  Pre-Committed Fair Hash (Next Nonce #{seedInfo.nonce + 1})
                </p>
                <p className="font-mono truncate">{seedInfo.serverSeedHash}</p>
              </div>
            )}
          </form>

          {/* Recent History — THIRD on mobile, Right 8 cols row 2 on desktop */}
          {history && (
            <div className="order-3 lg:order-none lg:col-start-5 lg:row-start-2 lg:col-span-8">
              {history}
            </div>
          )}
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
