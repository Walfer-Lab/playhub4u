"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  Flame,
  Gift,
  History,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import SiteFooter from "@/components/SiteFooter"

interface UserProfile {
  id: string
  username: string
  balance: number
  total_earned: number
  total_withdrawn: number
}

interface StreakInfo {
  claimedToday: boolean
  currentStreak: number
  nextStreakDay: number
  nextReward: number
  rewards: number[]
}

type GameCategory = "all" | "popular" | "crash" | "classic"

interface CasinoGame {
  href: string
  title: string
  badge: string
  subtitle: string
  image: string
  badgeClass: string
  categories: readonly Exclude<GameCategory, "all">[]
}

const GAME_CATEGORIES: readonly { id: GameCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "popular", label: "Popular" },
  { id: "crash", label: "Crash & Instant" },
  { id: "classic", label: "Classic" },
]

const CASINO_ORIGINALS: readonly CasinoGame[] = [
  {
    href: "/games/mines",
    title: "Mines",
    badge: "4×4 – 6×6",
    subtitle: "Dodge mines • Cash out anytime",
    image: "/images/game-mines.jpg",
    badgeClass: "text-emerald-300",
    categories: ["popular", "classic"],
  },
  {
    href: "/games/aviator",
    title: "Aviator Crash",
    badge: "Live Crash",
    subtitle: "Synced flight • Auto cash-out",
    image: "/images/game-aviator.svg",
    badgeClass: "text-rose-300",
    categories: ["popular", "crash"],
  },
  {
    href: "/games/dice",
    title: "Dice",
    badge: "00–99 Roll",
    subtitle: "Slide odds • Instant fair rolls",
    image: "/images/game-dice.svg",
    badgeClass: "text-emerald-300",
    categories: ["crash", "classic"],
  },
  {
    href: "/games/coinflip",
    title: "Head or Tail",
    badge: "1.92x Flip",
    subtitle: "Animated 50/50 coin toss",
    image: "/images/game-coinflip.jpg",
    badgeClass: "text-amber-300",
    categories: ["classic"],
  },
  {
    href: "/games/rps",
    title: "Stone Paper Scissors",
    badge: "1.92x+ Streak",
    subtitle: "Chain streaks up to 7.68x+",
    image: "/images/game-rps.svg",
    badgeClass: "text-emerald-300",
    categories: ["classic"],
  },
  {
    href: "/games/limbo",
    title: "Limbo Multiplier",
    badge: "Up to 1000x",
    subtitle: "Set target • Beat random roll",
    image: "/images/game-limbo.svg",
    badgeClass: "text-amber-300",
    categories: ["crash"],
  },
  {
    href: "/games/balloon",
    title: "Balloon Pump",
    badge: "Stake Pump",
    subtitle: "Inflate risk tiers • Cash out fast",
    image: "/images/game-balloon.svg",
    badgeClass: "text-rose-300",
    categories: ["crash"],
  },
  {
    href: "/games/plinko",
    title: "Plinko",
    badge: "Up to 1000x",
    subtitle: "Drop balls • Hit edge multipliers",
    image: "/images/game-plinko.svg",
    badgeClass: "text-amber-300",
    categories: ["popular"],
  },
  {
    href: "/games/tower",
    title: "Dragon Tower",
    badge: "9 Floors",
    subtitle: "Climb 9 floors • Dodge fire traps",
    image: "/images/game-tower.svg",
    badgeClass: "text-emerald-300",
    categories: ["popular"],
  },
]

function GamePosterTile({
  game,
  href,
  featured = false,
}: {
  game: CasinoGame
  href: string
  featured?: boolean
}) {
  return (
    <Link
      href={href}
      className={`group relative overflow-hidden rounded-2xl bg-[#0e1526] border border-white/10 hover:border-amber-400/50 md:hover:-translate-y-0.5 md:hover:shadow-[0_14px_34px_-12px_rgba(251,191,36,0.22)] active:scale-[0.97] transition-all cursor-pointer block ${
        featured
          ? "col-span-2 aspect-[16/9] md:col-span-1 md:aspect-[16/10]"
          : "aspect-[4/5] md:aspect-[16/10]"
      }`}
    >
      <Image
        src={game.image}
        alt={game.title}
        fill
        sizes={
          featured
            ? "(max-width: 767px) 100vw, (max-width: 1023px) 33vw, 380px"
            : "(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 380px"
        }
        className="object-cover object-center w-full h-full group-hover:scale-105 transition-transform duration-300"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/65 to-transparent"
      />
      <span
        className={`absolute top-2.5 right-2.5 z-10 backdrop-blur-md bg-black/55 border border-white/10 text-[10px] font-bold px-2 py-0.5 rounded-full ${game.badgeClass}`}
      >
        {featured ? `Featured • ${game.badge}` : game.badge}
      </span>
      <div className="absolute inset-x-0 bottom-0 z-10 p-3 sm:p-3.5 md:p-4">
        <h3
          className={`font-space font-bold text-white leading-tight group-hover:text-amber-300 transition-colors ${
            featured ? "text-base" : "text-sm md:text-base"
          }`}
        >
          {game.title}
        </h3>
        <p className="text-[11px] md:text-xs text-slate-400 line-clamp-1 mt-0.5">
          {game.subtitle}
        </p>
      </div>
    </Link>
  )
}

function formatInr(amount: number): string {
  return Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default function Home() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [withdrawalsLocked, setWithdrawalsLocked] = useState(true)
  const [streak, setStreak] = useState<StreakInfo | null>(null)
  const [streakExpanded, setStreakExpanded] = useState(false)
  const [claimingStreak, setClaimingStreak] = useState(false)
  const [streakMessage, setStreakMessage] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [activeCategory, setActiveCategory] = useState<GameCategory>("all")
  const [trustExpanded, setTrustExpanded] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch("/api/me").then((r) => (r.ok ? r.json() : { user: null })),
      fetch("/api/streak").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([meData, streakData]) => {
        setUser(meData.user || null)
        if (typeof meData?.betaConfig?.withdrawalsLocked === "boolean") {
          setWithdrawalsLocked(meData.betaConfig.withdrawalsLocked)
        }
        if (streakData && Array.isArray(streakData.rewards)) {
          setStreak(streakData)
          setStreakExpanded(!streakData.claimedToday)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  async function handleClaimStreak() {
    if (!streak || streak.claimedToday || claimingStreak) return
    setClaimingStreak(true)
    setStreakMessage(null)

    try {
      const res = await fetch("/api/streak", { method: "POST" })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setStreakMessage({
          type: "error",
          text: data?.error || "Could not claim check-in bonus.",
        })
        if (res.status === 409) {
          setStreak((prev) => (prev ? { ...prev, claimedToday: true } : prev))
        }
        return
      }

      const claimedDay = Number(data?.streakDay || streak.nextStreakDay)
      const rewardInr = Number(data?.rewardInr || streak.nextReward)
      setStreak({
        claimedToday: true,
        currentStreak: claimedDay,
        nextStreakDay: claimedDay,
        nextReward: rewardInr,
        rewards: streak.rewards,
      })

      setUser((prev) =>
        prev
          ? {
              ...prev,
              balance:
                typeof data?.newBalance === "number"
                  ? data.newBalance
                  : prev.balance + rewardInr,
              total_earned: (prev.total_earned || prev.balance) + rewardInr,
            }
          : prev
      )
      setStreakMessage({
        type: "success",
        text: `Day ${claimedDay} check-in bonus (+₹${rewardInr.toFixed(2)}) added to your wallet!`,
      })
    } catch {
      setStreakMessage({
        type: "error",
        text: "Network error while claiming check-in bonus.",
      })
    } finally {
      setClaimingStreak(false)
    }
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    setUser(null)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950">
            <Play size={16} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            playhub<span className="text-amber-400">4u</span>
          </span>
        </div>
      </div>
    )
  }

  const walletPct = user
    ? Math.min(100, Math.round((user.balance / 50) * 100))
    : 0
  const filteredGames =
    activeCategory === "all"
      ? CASINO_ORIGINALS
      : CASINO_ORIGINALS.filter((g) => g.categories.includes(activeCategory))

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col pb-28 md:pb-10">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 pt-3.5 sm:pt-6 pb-4 space-y-5 sm:space-y-6">
        {!user ? (
          <div className="space-y-8">
            {/* Cool Beta Launch Bonus Banner */}
            <section className="animate-enter relative overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-r from-[#131c31] via-[#18233c] to-[#0f2629] px-5 py-4 sm:px-7 sm:py-4.5 shadow-[0_0_32px_rgba(251,191,36,0.14)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-400/20 text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.22)]">
                  <Gift size={21} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Beta Launch Offer
                    </span>
                    <p className="font-space text-sm sm:text-base font-bold text-slate-50">
                      Sign in now and get{" "}
                      <span className="text-amber-300">₹500</span> to play!
                    </p>
                  </div>
                  <p className="text-xs text-slate-300/85 mt-0.5">
                    Create your account with Email OTP to unlock ₹500 beta chips
                    instantly and play all {CASINO_ORIGINALS.length} casino
                    originals.
                  </p>
                </div>
              </div>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-1.5 shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] px-4 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.3)] transition-all"
              >
                <span>Claim ₹500 Now</span>
                <ArrowRight size={14} />
              </Link>
            </section>

            {/* Flagship Luxury Casino Landing Hero */}
            <section className="animate-enter relative overflow-hidden rounded-3xl border border-amber-500/25 casino-card p-7 sm:p-11">
              <Image
                src="/images/hero-casino.jpg"
                alt="VIP casino atmosphere"
                fill
                priority
                sizes="(max-width: 1200px) 100vw, 1152px"
                className="object-cover opacity-30 pointer-events-none select-none"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/85 to-[#060913]/65" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-9 items-center">
                <div className="lg:col-span-7 space-y-6">
                  <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/15 px-3.5 py-1 text-xs font-bold text-amber-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 casino-glow-pulse" />
                    <span>18+ • PROVABLY FAIR CRYPTOGRAPHY</span>
                  </span>

                  <h1 className="font-space text-4xl sm:text-5xl lg:text-[3.25rem] font-bold tracking-tight text-slate-50 leading-[1.08]">
                    Play original{" "}
                    <span className="casino-gold-gradient">
                      Casino Games
                    </span>{" "}
                    with instant UPI payouts
                  </h1>

                  <p className="text-sm sm:text-base text-slate-300/90 max-w-xl leading-relaxed">
                    Experience server-authoritative Mines, Aviator Crash, Dice,
                    Head or Tail, Stake-style Stone Paper Scissors, and Limbo —
                    verified via HMAC-SHA256 seeds with full ledger audit logs.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] px-6 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_32px_rgba(251,191,36,0.34)] transition-all"
                    >
                      <Sparkles size={16} />
                      <span>Start Playing Free</span>
                      <ArrowRight size={16} />
                    </Link>
                    <Link
                      href="/games/fairness"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0d1424]/90 hover:border-amber-400/50 px-5 py-3.5 text-sm font-semibold text-slate-100 transition-colors"
                    >
                      <ShieldCheck size={16} className="text-emerald-400" />
                      <span>Verify Fairness</span>
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-medium text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-amber-400" />
                      {CASINO_ORIGINALS.length} Original Games
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-emerald-400" />
                      HMAC-SHA256 Fair
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-amber-400" />
                      ₹50 Min UPI Payout
                    </span>
                  </div>
                </div>

                {/* Live VIP Visual Artwork Card */}
                <div className="lg:col-span-5">
                  <div className="rounded-2xl border border-amber-500/30 bg-[#0d1424]/90 overflow-hidden shadow-[0_24px_60px_rgba(2,6,23,0.75)] casino-float">
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-amber-500/20">
                      <Image
                        src="/images/hero-casino.jpg"
                        alt="Luxury casino chips, dice and emeralds"
                        fill
                        sizes="(max-width: 1024px) 100vw, 440px"
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#060913]/90 via-transparent to-black/25" />
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-[#060913]/85 backdrop-blur-md px-3 py-1 text-[11px] font-bold text-emerald-300">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                        <span>Live Tables Active</span>
                      </div>
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 block">
                            Aviator Live Preview
                          </span>
                          <span className="font-space text-lg font-bold text-amber-300 tabular-nums">
                            4.82x Climbing
                          </span>
                        </div>
                        <span className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                          VIP Suite
                        </span>
                      </div>
                    </div>

                    <div className="p-4 flex items-center justify-between bg-[#060913]/85">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Sample Casino Wallet
                        </span>
                        <span className="font-space text-xl font-bold text-slate-50 tabular-nums">
                          ₹248.50
                        </span>
                      </div>
                      <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-[11px] font-bold text-emerald-300">
                        UPI Ready
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Original Games Showcase with Poster Tiles */}
            <section className="space-y-4 animate-enter-delay-1">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                    Original Lineup
                  </span>
                  <h2 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                    {CASINO_ORIGINALS.length} Server-Authoritative Casino Games
                  </h2>
                </div>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300"
                >
                  <span>Sign In to Play All</span>
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                {CASINO_ORIGINALS.map((g, index) => (
                  <GamePosterTile
                    key={g.title}
                    game={g}
                    href="/login"
                    featured={index === 0}
                  />
                ))}
              </div>
            </section>

            {/* Security & Fairness Architecture Pillars */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-enter-delay-2">
              {[
                {
                  icon: ShieldCheck,
                  tint: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
                  title: "Provably Fair SHA-256",
                  desc: "Your active server seed hash is committed before every round. Rotate anytime to reveal and verify historical outcomes.",
                },
                {
                  icon: Lock,
                  tint: "bg-amber-500/15 text-amber-400 border-amber-500/30",
                  title: "Atomic Server Ledger",
                  desc: "All bets, multipliers, and cashouts settle exclusively on the backend inside ACID transactions with full history audit trails.",
                },
                {
                  icon: Wallet,
                  tint: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
                  title: "Direct ₹50 UPI Payouts",
                  desc: "Track your withdrawal readiness live on your dashboard and cash out directly to your verified UPI ID from ₹50.",
                },
              ].map((card) => {
                const Icon = card.icon
                return (
                  <div
                    key={card.title}
                    className="rounded-2xl border border-amber-500/15 casino-card p-6 space-y-3"
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${card.tint}`}
                    >
                      <Icon size={19} />
                    </div>
                    <h3 className="font-space text-base font-bold text-slate-100">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                )
              })}
            </section>

            {/* Final CTA Banner */}
            <section className="animate-enter-delay-3 rounded-2xl border border-amber-500/25 casino-card casino-stage-surface p-7 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-xl">
                <h2 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                  Ready to enter the casino floor?
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Sign in instantly using your email OTP — no password required
                  — and claim your daily check-in bonus chips.
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] px-6 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.28)] transition-all"
              >
                <span>Sign In with Email OTP</span>
                <ArrowRight size={16} />
              </Link>
            </section>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6">
            {/* Desktop Side-by-Side Row (unchanged vertical stack on mobile < lg) */}
            <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12 lg:items-stretch">
              {/* 1. Sleek Compact Hero / Wallet Summary Card */}
              <section
                className={`animate-enter relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f172a] via-[#0e1526] to-[#0a101d] border border-white/10 p-4 sm:p-5 shadow-xl flex flex-col justify-between space-y-3 ${
                  streak ? "lg:col-span-5" : "lg:col-span-12"
                }`}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-10 h-32 w-32 rounded-full bg-amber-400/10 blur-2xl"
                />

                <div className="space-y-3">
                  {/* Top row: Small greeting + ₹50 Min UPI pill */}
                  <div className="relative flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-400 truncate">
                      Welcome back,{" "}
                      <span className="font-semibold text-amber-300">
                        @{user.username}
                      </span>
                    </p>
                    <span className="inline-flex items-center gap-1 shrink-0 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      <Zap size={10} className="text-amber-400" />
                      <span>₹50 Min UPI</span>
                    </span>
                  </div>

                  {/* Middle row: Balance + compact Withdraw button */}
                  <div className="relative flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Wallet Balance
                      </span>
                      <p className="font-space text-2xl sm:text-3xl font-extrabold text-slate-50 tabular-nums tracking-tight mt-0.5">
                        ₹{formatInr(user.balance)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href="/history"
                        className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#060913]/70 hover:border-amber-400/40 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors"
                      >
                        <History size={13} className="text-amber-400" />
                        <span>History</span>
                      </Link>

                      <Link
                        href="/withdraw"
                        aria-label={
                          !withdrawalsLocked && user.balance >= 50
                            ? "Withdraw funds"
                            : "Withdraw (currently locked)"
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.97] ${
                          !withdrawalsLocked && user.balance >= 50
                            ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            : "border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:border-amber-400/50"
                        }`}
                      >
                        {!withdrawalsLocked && user.balance >= 50 ? (
                          <>
                            <Wallet size={13} />
                            <span>Withdraw</span>
                          </>
                        ) : (
                          <>
                            <Lock size={12} />
                            <span>Withdraw</span>
                          </>
                        )}
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Bottom row: Slim 2-col stat strip + inline h-1.5 UPI payout progress bar */}
                <div className="relative pt-2.5 border-t border-white/[0.07] space-y-2">
                  <div className="grid grid-cols-2 items-center divide-x divide-white/[0.08]">
                    <div className="pr-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Total Credited
                      </span>
                      <span className="font-space text-xs sm:text-sm font-bold text-slate-100 tabular-nums">
                        ₹{formatInr(user.total_earned || user.balance)}
                      </span>
                    </div>
                    <div className="pl-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Withdrawn
                      </span>
                      <span className="font-space text-xs sm:text-sm font-bold text-emerald-400 tabular-nums">
                        ₹{formatInr(user.total_withdrawn || 0)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-500 ease-out"
                        style={{ width: `${walletPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-amber-300 tabular-nums shrink-0">
                      {walletPct}%
                    </span>
                  </div>
                </div>
              </section>

              {/* 2. Smart Collapsible Daily Check-in Bonus Strip (side-by-side companion card on lg desktop) */}
              {streak && (
                <section
                  id="daily-checkin"
                  className={`animate-enter scroll-mt-20 rounded-xl lg:col-span-7 lg:rounded-2xl lg:p-5 lg:flex lg:flex-col lg:justify-between transition-all ${
                    !streak.claimedToday
                      ? "bg-gradient-to-br from-[#131b2e] via-[#0e1526] to-[#0a101d] border border-amber-400/40 p-3.5 sm:p-4 shadow-[0_8px_28px_-8px_rgba(251,191,36,0.18)] space-y-3"
                      : "bg-[#0e1526] border border-emerald-500/20 lg:space-y-3"
                  }`}
                >
                  {streak.claimedToday ? (
                    <>
                      {/* Mobile collapsible single-row toggle */}
                      <button
                        type="button"
                        onClick={() => setStreakExpanded((prev) => !prev)}
                        aria-expanded={streakExpanded}
                        className="lg:hidden w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-white/[0.02] transition-colors rounded-xl"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Flame size={15} className="text-emerald-400 shrink-0" />
                          <span className="font-space text-xs sm:text-sm font-bold text-slate-100 truncate">
                            Daily Bonus
                          </span>
                          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300 tabular-nums shrink-0">
                            Day {streak.currentStreak}/7
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <Check size={10} strokeWidth={2.75} />
                            <span>Claimed</span>
                          </span>
                          <ChevronDown
                            size={15}
                            className={`text-slate-400 transition-transform duration-200 ${
                              streakExpanded ? "rotate-180 text-amber-300" : ""
                            }`}
                          />
                        </div>
                      </button>

                      {/* Desktop static header inside right companion card */}
                      <div className="hidden lg:flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Flame size={16} className="text-emerald-400 shrink-0" />
                            <span className="font-space text-base font-bold text-slate-100">
                              Daily Check-in Bonus
                            </span>
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 tabular-nums">
                              Day {streak.currentStreak}/7
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1">
                            Streak active — come back tomorrow to unlock your
                            next daily reward up to ₹128.
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                          <Check size={12} strokeWidth={2.75} />
                          <span>Claimed Today</span>
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStreakExpanded((prev) => !prev)}
                        aria-expanded={streakExpanded}
                        className="flex items-center justify-between sm:justify-start gap-2 text-left cursor-pointer lg:cursor-default"
                      >
                        <div>
                          <div className="flex items-center gap-2 min-w-0">
                            <Flame
                              size={16}
                              className="text-amber-400 animate-pulse shrink-0"
                            />
                            <span className="font-space text-sm sm:text-base font-bold text-slate-50">
                              Daily Bonus
                            </span>
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                              Day {streak.nextStreakDay}/7
                            </span>
                          </div>
                          <p className="hidden lg:block text-xs text-slate-400 mt-1">
                            Claim free wallet chips every 24h (UTC) up to a
                            ₹128 Day 7 jackpot.
                          </p>
                        </div>
                        <ChevronDown
                          size={15}
                          className={`sm:hidden text-slate-400 transition-transform duration-200 shrink-0 ${
                            streakExpanded ? "rotate-180 text-amber-300" : ""
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={handleClaimStreak}
                        disabled={claimingStreak}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 shrink-0 rounded-xl px-4 py-2 text-xs font-bold bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] text-slate-950 shadow-[0_0_22px_rgba(251,191,36,0.28)] transition-all cursor-pointer disabled:opacity-60"
                      >
                        <Gift size={14} />
                        <span>
                          {claimingStreak
                            ? "Claiming..."
                            : `Claim Day ${streak.nextStreakDay} (₹${streak.nextReward.toFixed(0)})`}
                        </span>
                      </button>
                    </div>
                  )}

                  <div
                    className={`${
                      streakExpanded ? "block" : "hidden lg:block"
                    } ${
                      streak.claimedToday
                        ? "px-3.5 pb-3 pt-1 border-t border-white/[0.06] lg:px-0 lg:pb-0 lg:pt-3 space-y-2.5"
                        : "space-y-2.5"
                    }`}
                  >
                    <div
                      role="region"
                      aria-label="7-day check-in tracker"
                      tabIndex={0}
                      className="flex gap-2 overflow-x-auto no-scrollbar snap-x py-1 sm:grid sm:grid-cols-7"
                    >
                      {streak.rewards.map((amt, index) => {
                        const day = index + 1
                        const completedDays =
                          !streak.claimedToday && streak.currentStreak >= 7
                            ? 0
                            : streak.currentStreak
                        const isClaimedDay = day <= completedDays
                        const isNextDay =
                          !streak.claimedToday && day === streak.nextStreakDay
                        const isJackpotDay = day === 7

                        return (
                          <div
                            key={day}
                            className={`min-w-[68px] sm:min-w-0 shrink-0 snap-start rounded-xl border p-2 lg:py-2.5 text-center transition-colors ${
                              isClaimedDay
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                                : isNextDay
                                  ? "border-amber-400/70 bg-amber-400/10 shadow-[0_0_14px_rgba(251,191,36,0.18)]"
                                  : isJackpotDay
                                    ? "border-amber-400/45 bg-gradient-to-b from-amber-500/20 via-amber-400/5 to-[#080d18]"
                                    : "border-white/[0.07] bg-[#080d18]/90"
                            }`}
                          >
                            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {isJackpotDay && (
                                <Crown
                                  size={10}
                                  className="text-amber-300 shrink-0"
                                />
                              )}
                              <span
                                className={
                                  isJackpotDay
                                    ? "text-amber-200 font-bold"
                                    : ""
                                }
                              >
                                Day {day}
                              </span>
                              {isClaimedDay && (
                                <Check
                                  size={10}
                                  strokeWidth={3}
                                  className="text-emerald-400 shrink-0"
                                />
                              )}
                            </div>
                            <span
                              className={`mt-1 block font-space text-xs sm:text-sm font-bold tabular-nums ${
                                isClaimedDay
                                  ? "text-emerald-300"
                                  : isNextDay || isJackpotDay
                                    ? "text-amber-300"
                                    : "text-slate-300"
                              }`}
                            >
                              ₹{amt.toFixed(0)}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    {streakMessage && (
                      <p
                        className={`rounded-lg border px-3 py-2 text-xs font-medium casino-spring-pop ${
                          streakMessage.type === "success"
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                            : "border-rose-500/25 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        {streakMessage.text}
                      </p>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* 3. Games Lobby Grid (2-col mobile untouched, clean 3×3 / 4×1 widescreen grid on md+ desktop) */}
            <section className="animate-enter-delay-1 space-y-3 md:space-y-4">
              <div className="space-y-2.5 md:flex md:items-center md:justify-between md:space-y-0 md:gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h1 className="font-space text-base sm:text-xl font-bold text-slate-50 tracking-tight">
                      PlayHub Originals
                    </h1>
                    <span className="inline-flex items-center justify-center rounded-full border border-white/10 bg-[#0e1526] px-2 py-0.5 text-[11px] font-bold text-amber-300 tabular-nums">
                      {filteredGames.length}
                    </span>
                  </div>
                  <Link
                    href="/games"
                    className="hidden sm:inline-flex md:hidden items-center gap-1 text-xs font-semibold text-slate-400 hover:text-amber-300 transition-colors"
                  >
                    <span>All Games</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>

                {/* Horizontal Scrollable Category Filter Pills */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x py-0.5">
                  {GAME_CATEGORIES.map((cat) => {
                    const isSelected = activeCategory === cat.id
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveCategory(cat.id)}
                        aria-pressed={isSelected}
                        className={`snap-start shrink-0 rounded-full px-3 py-1 md:px-3.5 md:py-1.5 text-xs font-semibold border transition-all cursor-pointer active:scale-95 ${
                          isSelected
                            ? "border-amber-400/60 bg-amber-400/15 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.14)]"
                            : "border-white/10 bg-[#0e1526] text-slate-400 hover:text-slate-100 hover:border-white/20"
                        }`}
                      >
                        {cat.label}
                      </button>
                    )
                  })}
                  <Link
                    href="/games"
                    className="hidden md:inline-flex items-center gap-1 ml-2 shrink-0 text-xs font-semibold text-slate-400 hover:text-amber-300 transition-colors"
                  >
                    <span>All Games</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>
              </div>

              <div
                className={`grid gap-3 md:gap-4 ${
                  activeCategory === "all"
                    ? "grid-cols-2 md:grid-cols-3"
                    : "grid-cols-2 md:grid-cols-4"
                }`}
              >
                {filteredGames.map((g, index) => (
                  <GamePosterTile
                    key={g.href}
                    game={g}
                    href={g.href}
                    featured={activeCategory === "all" && index === 0}
                  />
                ))}
              </div>
            </section>

            {/* 4. Low-Profile Trust & Fair Play Bar */}
            <section className="animate-enter-delay-2 rounded-xl border border-white/[0.08] bg-[#0e1526]/85 px-3.5 py-2.5 md:px-4 md:py-3">
              <button
                type="button"
                onClick={() => setTrustExpanded((prev) => !prev)}
                aria-expanded={trustExpanded}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#060913]/85 px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-slate-300">
                    <ShieldCheck size={11} className="text-amber-400 shrink-0" />
                    <span>18+ Only</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-emerald-300">
                    <Lock size={11} className="text-emerald-400 shrink-0" />
                    <span>HMAC-SHA256 Fair</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold text-amber-300">
                    <Wallet size={11} className="text-amber-400 shrink-0" />
                    <span>₹50 Min UPI</span>
                  </span>
                </div>
                <span className="hidden md:inline text-[11px] font-medium text-slate-400 ml-auto mr-1">
                  {trustExpanded ? "Hide guidelines" : "Platform guidelines"}
                </span>
                <ChevronDown
                  size={15}
                  className={`shrink-0 text-slate-400 transition-transform duration-200 ${
                    trustExpanded ? "rotate-180 text-amber-300" : ""
                  }`}
                />
              </button>

              {trustExpanded && (
                <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-400 leading-relaxed">
                  <p>• Must be 18+ to enter Casino games and play responsibly.</p>
                  <p>
                    • All rounds verify via{" "}
                    <Link
                      href="/games/fairness"
                      className="text-emerald-300 hover:underline font-semibold"
                    >
                      HMAC-SHA256 fair seeds
                    </Link>
                    .
                  </p>
                  <p>
                    • Minimum UPI withdrawal is ₹50.00 (1 verified UPI ID per
                    account).
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter className="mt-8 sm:mt-12 pb-0 md:pb-0" />
    </div>
  )
}
