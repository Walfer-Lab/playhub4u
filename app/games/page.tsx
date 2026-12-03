"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRight,
  ArrowUpCircle,
  Bomb,
  Castle,
  Coins,
  Dices,
  Hand,
  Layers,
  Plane,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import FairnessModal from "@/components/FairnessModal"
import ResponsibleGamingModal from "@/components/ResponsibleGamingModal"
import SiteFooter from "@/components/SiteFooter"

type GameSlug =
  | "mines"
  | "aviator"
  | "dice"
  | "coinflip"
  | "rps"
  | "limbo"
  | "balloon"
  | "plinko"
  | "tower"

interface GameConfigItem {
  game: GameSlug
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

const GAME_CARDS: {
  id: GameSlug
  href: string
  title: string
  cta: string
  tag: string
  desc: string
  image: string
  icon: typeof Bomb
  accent: "emerald" | "rose" | "amber"
}[] = [
  {
    id: "mines",
    href: "/games/mines",
    title: "Mines",
    cta: "Play Mines",
    tag: "4×4 – 6×6 Grid",
    desc: "Reveal multiplier gems step by step, customize mines count, and cash out cleanly anytime.",
    image: "/images/game-mines.jpg",
    icon: Bomb,
    accent: "emerald",
  },
  {
    id: "aviator",
    href: "/games/aviator",
    title: "Aviator Crash",
    cta: "Play Aviator",
    tag: "Live Synced",
    desc: "Watch the multiplier climb in real time with synced live flights and manual or auto cash-out.",
    image: "/images/game-aviator.svg",
    icon: Plane,
    accent: "rose",
  },
  {
    id: "dice",
    href: "/games/dice",
    title: "Dice",
    cta: "Play Dice",
    tag: "00.00 – 99.99",
    desc: "Slide your Roll Over / Roll Under probability target from 2% to 98% with instant outcomes.",
    image: "/images/game-dice.svg",
    icon: Dices,
    accent: "emerald",
  },
  {
    id: "coinflip",
    href: "/games/coinflip",
    title: "Head or Tail",
    cta: "Play Head or Tail",
    tag: "1.92x Payout",
    desc: "Classic 50/50 coin toss with animated 3D flips, instant settlement, and verifiable seed hashes.",
    image: "/images/game-coinflip.jpg",
    icon: Coins,
    accent: "amber",
  },
  {
    id: "rps",
    href: "/games/rps",
    title: "Stone Paper Scissors",
    cta: "Play RPS",
    tag: "1.92x+ Streak",
    desc: "Win 1.92x on round 1 and keep playing to double multipliers (3.84x, 7.68x...) just like Stake. Ties replay free.",
    image: "/images/game-rps.svg",
    icon: Hand,
    accent: "emerald",
  },
  {
    id: "limbo",
    href: "/games/limbo",
    title: "Limbo Multiplier",
    cta: "Play Limbo",
    tag: "Up to 1000x",
    desc: "Pick any target multiplier up to 1000x. Clear your target on the roll to win scaled payouts.",
    image: "/images/game-limbo.svg",
    icon: Zap,
    accent: "amber",
  },
  {
    id: "balloon",
    href: "/games/balloon",
    title: "Balloon Pump",
    cta: "Play Balloon",
    tag: "Stake Pump",
    desc: "Inflate the balloon pump-by-pump across Easy to Expert risk modes and cash out before it bursts.",
    image: "/images/game-balloon.svg",
    icon: ArrowUpCircle,
    accent: "rose",
  },
  {
    id: "plinko",
    href: "/games/plinko",
    title: "Plinko",
    cta: "Play Plinko",
    tag: "Up to 1000x",
    desc: "Drop balls down an 8 to 16-row Galton peg pyramid across Low, Medium, or High risk multipliers.",
    image: "/images/game-plinko.svg",
    icon: Layers,
    accent: "amber",
  },
  {
    id: "tower",
    href: "/games/tower",
    title: "Dragon Tower",
    cta: "Play Dragon Tower",
    tag: "9 Floors",
    desc: "Climb 9 floors of dragon eggs from Easy to Master risk, dodging traps and cashing out anytime.",
    image: "/images/game-tower.svg",
    icon: Castle,
    accent: "emerald",
  },
]

const ACCENT_CLASSES = {
  emerald: {
    cardHover: "hover:border-emerald-500/50 hover:-translate-y-0.5",
    iconBox:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.2)]",
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
    titleHover: "group-hover:text-emerald-300",
    cta: "text-emerald-400",
  },
  rose: {
    cardHover: "hover:border-rose-500/50 hover:-translate-y-0.5",
    iconBox:
      "border-rose-500/35 bg-rose-500/15 text-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.2)]",
    badge: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    titleHover: "group-hover:text-rose-300",
    cta: "text-rose-400",
  },
  amber: {
    cardHover: "hover:border-amber-500/50 hover:-translate-y-0.5",
    iconBox:
      "border-amber-500/35 bg-amber-500/15 text-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.2)]",
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    titleHover: "group-hover:text-amber-300",
    cta: "text-amber-400",
  },
}

export default function GamesHubPage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [configs, setConfigs] = useState<GameConfigItem[]>([])
  const [ageVerified, setAgeVerified] = useState(true)
  const [loading, setLoading] = useState(true)
  const [fairnessOpen, setFairnessOpen] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/me"), fetch("/api/games/responsible")])
      .then(async ([meRes, rgRes]) => {
        if (!active) return
        if (meRes.status === 401 || rgRes.status === 401) {
          router.push("/login")
          return
        }
        const [meData, rgData] = await Promise.all([meRes.json(), rgRes.json()])
        if (!active) return
        if (meData?.user) {
          setUsername(meData.user.username || null)
          setBalance(Number(meData.user.balance || 0))
        }
        setConfigs(rgData?.configs || [])
        setAgeVerified(Boolean(rgData?.ageVerified))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [router])

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-300 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <RefreshCw size={16} className="animate-spin text-amber-400" />
          <span>Loading Casino &amp; Games Hub...</span>
        </div>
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        <section className="animate-enter relative overflow-hidden rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                playhub4u Casino
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                <Sparkles size={11} />
                7 Originals • Provably Fair
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400">
              100% server-authoritative games powered by your wallet balance and
              verifiable HMAC-SHA256 seeds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFairnessOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-[#060913] hover:border-emerald-400/55 px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>Fairness &amp; Seeds</span>
            </button>
          </div>
        </section>

        {/* Game Cards Grid with Custom Artwork Covers */}
        <section className="animate-enter-delay-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {GAME_CARDS.map((card) => {
            const cfg = configs.find((c) => c.game === card.id)
            const Icon = card.icon
            const styles = ACCENT_CLASSES[card.accent]
            return (
              <Link
                key={card.id}
                href={card.href}
                className={`group relative overflow-hidden rounded-2xl border border-amber-500/15 casino-card ${styles.cardHover} flex flex-col justify-between transition-all duration-200`}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-amber-500/15 bg-[#060913]">
                  <Image
                    src={card.image}
                    alt={`${card.title} cover artwork`}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 360px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0d1424] via-transparent to-black/30" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md ${styles.iconBox}`}
                    >
                      <Icon size={18} />
                    </div>
                    <span
                      className={`rounded-full border backdrop-blur-md px-2.5 py-1 text-[10px] font-bold ${styles.badge}`}
                    >
                      {card.tag}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h2
                      className={`font-space text-xl font-bold text-slate-50 ${styles.titleHover} transition-colors`}
                    >
                      {card.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3.5 border-t border-slate-800/80 text-xs">
                    <span className="text-slate-500 font-mono tabular-nums">
                      Bet ₹{cfg?.minBetInr ?? 1} – ₹{cfg?.maxBetInr ?? 500}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-bold ${styles.cta} group-hover:translate-x-0.5 transition-transform`}
                    >
                      <span>{cfg && !cfg.enabled ? "Paused" : card.cta}</span>
                      <ArrowRight size={14} />
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </section>

        {/* Provably Fair Verification Summary */}
        <section className="animate-enter-delay-2 rounded-2xl border border-amber-500/15 casino-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="space-y-1">
            <p className="font-bold text-slate-200 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-400" />
              Provably Fair Verification (18+ Only)
            </p>
            <p className="leading-relaxed">
              Every round commits to a cryptographic SHA-256 hash prior to play.
              All outcomes derive deterministically from committed seeds and
              nonces. You must be 18+ to play.
            </p>
          </div>
          <Link
            href="/games/fairness"
            className="inline-flex items-center gap-1.5 shrink-0 rounded-lg border border-amber-500/25 bg-[#060913] hover:border-amber-400/50 px-4 py-2 text-xs font-bold text-slate-200 transition-colors"
          >
            Public Verifier
            <ArrowRight size={13} className="text-amber-400" />
          </Link>
        </section>
      </main>

      <FairnessModal open={fairnessOpen} onClose={() => setFairnessOpen(false)} />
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
