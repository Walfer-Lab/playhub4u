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
  Search,
  ShieldCheck,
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

type MobileFilter =
  | "all"
  | "originals"
  | "crash"
  | "mines"
  | "dice"
  | "high"

const MOBILE_FILTERS: { id: MobileFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "originals", label: "Originals" },
  { id: "crash", label: "Crash" },
  { id: "mines", label: "Mines" },
  { id: "dice", label: "Dice" },
  { id: "high", label: "High Multiplier" },
]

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
  stat: string
  filters: Exclude<MobileFilter, "all">[]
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
    stat: "1000x",
    filters: ["originals", "mines", "high"],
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
    stat: "Max",
    filters: ["originals", "crash", "high"],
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
    stat: "Max",
    filters: ["originals", "dice"],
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
    stat: "Max",
    filters: ["originals"],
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
    stat: "Max",
    filters: ["originals"],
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
    stat: "Max",
    filters: ["originals", "high"],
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
    stat: "1000x",
    filters: ["originals", "high"],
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
    stat: "1000x",
    filters: ["originals", "high"],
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
    stat: "1000x",
    filters: ["originals", "high"],
  },
]

const ACCENT_CLASSES = {
  emerald: {
    iconBox:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-400",
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
    cta: "text-emerald-400",
  },
  rose: {
    iconBox: "border-rose-500/35 bg-rose-500/15 text-rose-400",
    badge: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    cta: "text-rose-400",
  },
  amber: {
    iconBox: "border-amber-500/35 bg-amber-500/15 text-amber-400",
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-300",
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
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<MobileFilter>("all")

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

  const normalizedSearch = search.trim().toLowerCase()
  const visibleGames = GAME_CARDS.filter((card) => {
    if (filter !== "all" && !card.filters.includes(filter)) return false
    if (!normalizedSearch) return true
    return `${card.title} ${card.tag} ${card.desc}`
      .toLowerCase()
      .includes(normalizedSearch)
  })

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={username}
        balance={balance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 pt-3 pb-28 md:py-7">
        {/* Mobile games browser: search, quick filters, and a compact 3-up grid */}
        <section className="md:hidden animate-enter space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setFairnessOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300"
            >
              <ShieldCheck size={12} />
              Fairness &amp; Seeds
            </button>
          </div>

          <label className="relative block">
            <span className="sr-only">Search games</span>
            <Search
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              inputMode="search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Search games..."
              className="h-12 w-full rounded-full border border-amber-500/45 bg-[#080d19] pl-11 pr-4 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition-colors focus:border-amber-400"
            />
          </label>

          <div className="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {MOBILE_FILTERS.map((item) => {
              const active = filter === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  aria-pressed={active}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wide transition-colors ${
                    active
                      ? "border-amber-400 bg-amber-400 text-slate-950"
                      : "border-white/15 bg-[#0b1120] text-slate-200"
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {visibleGames.length > 0 ? (
            <div className="grid grid-cols-3 gap-2.5">
              {visibleGames.map((card) => (
                <Link
                  key={card.id}
                  href={card.href}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0a0f1d] transition-transform active:scale-[0.98]"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-[#0d1424]">
                    <Image
                      src={card.image}
                      alt={`${card.title} game artwork`}
                      fill
                      sizes="(max-width: 768px) 33vw, 200px"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 px-2.5 py-2">
                    <h2 className="line-clamp-2 min-h-[2.6em] text-[13px] font-bold leading-tight text-slate-50">
                      {card.title}
                    </h2>
                    <p className="mt-1 text-[11px] font-semibold text-emerald-400">
                      {card.stat}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#0a0f1d] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-slate-200">
                No games found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try a different search or filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("")
                  setFilter("all")
                }}
                className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300"
              >
                Reset
              </button>
            </div>
          )}
        </section>

        <div className="hidden md:block animate-enter space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-space text-2xl font-bold text-slate-50">
                Casino Games
              </h1>
              <p className="mt-0.5 text-sm text-slate-400">
                {visibleGames.length} of {GAME_CARDS.length} originals • Provably
                fair
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFairnessOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/15"
            >
              <ShieldCheck size={14} />
              Fairness &amp; Seeds
            </button>
          </div>

          <label className="relative block">
            <span className="sr-only">Search games</span>
            <Search
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Search games..."
              className="h-12 w-full rounded-full border border-amber-500/45 bg-[#080d19] pl-12 pr-4 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition-colors focus:border-amber-400"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            {MOBILE_FILTERS.map((item) => {
              const active = filter === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  aria-pressed={active}
                  className={`rounded-full border px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide transition-colors ${
                    active
                      ? "border-amber-400 bg-amber-400 text-slate-950"
                      : "border-white/15 bg-[#0b1120] text-slate-200 hover:border-white/25 hover:bg-[#111a2c]"
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {visibleGames.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {visibleGames.map((card) => {
                const cfg = configs.find((c) => c.game === card.id)
                const Icon = card.icon
                const styles = ACCENT_CLASSES[card.accent]
                return (
                  <Link
                    key={card.id}
                    href={card.href}
                    className="group flex h-[270px] min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101622] transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/40"
                  >
                    <div className="relative h-[115px] w-full shrink-0 overflow-hidden border-b border-white/10 bg-[#060913]">
                      <Image
                        src={card.image}
                        alt={`${card.title} game artwork`}
                        fill
                        sizes="(max-width: 1024px) 50vw, 25vw, 300px"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#101622] via-transparent to-black/25" />
                      <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border backdrop-blur-md ${styles.iconBox}`}
                        >
                          <Icon size={16} />
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md ${styles.badge}`}
                        >
                          {card.tag}
                        </span>
                      </div>
                    </div>

                    <div className="min-h-0 flex-1 px-4 pt-3">
                      <h2 className="line-clamp-1 text-base font-bold leading-snug text-slate-50">
                        {card.title}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                        {card.desc}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center justify-between border-t border-white/5 px-4 py-3 text-xs">
                      <span className="text-slate-400">
                        Bet ₹{cfg?.minBetInr ?? 1} – ₹{cfg?.maxBetInr ?? 500}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${styles.cta}`}
                      >
                        <span>
                          {cfg && !cfg.enabled ? "Paused" : card.cta}
                        </span>
                        <ArrowRight size={13} />
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#0a0f1d] px-6 py-12 text-center">
              <p className="text-base font-semibold text-slate-200">
                No games found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try a different search or filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("")
                  setFilter("all")
                }}
                className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
              >
                Reset filters
              </button>
            </div>
          )}

          <section className="rounded-2xl border border-amber-500/15 casino-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-slate-400">
            <div className="space-y-1">
              <p className="font-bold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-400" />
                Provably Fair Verification (18+ Only)
              </p>
              <p className="leading-relaxed">
                Every round commits to a cryptographic SHA-256 hash prior to
                play. All outcomes derive deterministically from committed seeds
                and nonces. You must be 18+ to play.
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
        </div>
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
