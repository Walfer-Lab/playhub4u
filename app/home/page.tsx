"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  ArrowUpCircle,
  Bomb,
  Castle,
  CheckCircle2,
  Coins,
  Dices,
  Flame,
  Gamepad2,
  Gift,
  Hand,
  History,
  IndianRupee,
  Layers,
  Lock,
  Plane,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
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

const CASINO_ORIGINALS = [
  {
    href: "/games/mines",
    title: "Mines",
    badge: "4×4 – 6×6",
    desc: "Reveal multiplier gems and dodge hidden mines. Cash out anytime.",
    cta: "Launch",
    image: "/images/game-mines.jpg",
    icon: Bomb,
    borderHover: "hover:border-emerald-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-emerald-500/35 bg-emerald-500/20 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]",
    badgeClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    ctaClass: "text-emerald-400",
  },
  {
    href: "/games/aviator",
    title: "Aviator Crash",
    badge: "Live Crash",
    desc: "Synced live multiplier flight with manual or auto cash-out.",
    cta: "Launch",
    image: "/images/game-aviator.svg",
    icon: Plane,
    borderHover: "hover:border-rose-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-rose-500/35 bg-rose-500/20 text-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.2)]",
    badgeClass: "border-rose-500/30 bg-rose-500/15 text-rose-300",
    ctaClass: "text-rose-400",
  },
  {
    href: "/games/dice",
    title: "Dice",
    badge: "00–99 Roll",
    desc: "Slide Over / Under odds with instant provably fair rolls.",
    cta: "Launch",
    image: "/images/game-dice.svg",
    icon: Dices,
    borderHover: "hover:border-emerald-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-emerald-500/35 bg-emerald-500/20 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]",
    badgeClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    ctaClass: "text-emerald-400",
  },
  {
    href: "/games/coinflip",
    title: "Head or Tail",
    badge: "1.92x Flip",
    desc: "Pick Heads or Tails for an animated 50/50 coin toss.",
    cta: "Launch",
    image: "/images/game-coinflip.jpg",
    icon: Coins,
    borderHover: "hover:border-amber-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-amber-500/35 bg-amber-500/20 text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.2)]",
    badgeClass: "border-amber-500/30 bg-amber-500/15 text-amber-300",
    ctaClass: "text-amber-400",
  },
  {
    href: "/games/rps",
    title: "Stone Paper Scissors",
    badge: "1.92x+ Streak",
    desc: "Win 1.92x and keep chaining rounds up to 7.68x+ multipliers.",
    cta: "Launch",
    image: "/images/game-rps.svg",
    icon: Hand,
    borderHover: "hover:border-emerald-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-emerald-500/35 bg-emerald-500/20 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]",
    badgeClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    ctaClass: "text-emerald-400",
  },
  {
    href: "/games/limbo",
    title: "Limbo Multiplier",
    badge: "Up to 1000x",
    desc: "Set any target multiplier and beat the random roll.",
    cta: "Launch",
    image: "/images/game-limbo.svg",
    icon: Zap,
    borderHover: "hover:border-amber-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-amber-500/35 bg-amber-500/20 text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.2)]",
    badgeClass: "border-amber-500/30 bg-amber-500/15 text-amber-300",
    ctaClass: "text-amber-400",
  },
  {
    href: "/games/balloon",
    title: "Balloon Pump",
    badge: "Stake Pump",
    desc: "Inflate step by step across 4 risk tiers and cash out before it pops.",
    cta: "Launch",
    image: "/images/game-balloon.svg",
    icon: ArrowUpCircle,
    borderHover: "hover:border-rose-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-rose-500/35 bg-rose-500/20 text-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.2)]",
    badgeClass: "border-rose-500/30 bg-rose-500/15 text-rose-300",
    ctaClass: "text-rose-400",
  },
  {
    href: "/games/plinko",
    title: "Plinko",
    badge: "Up to 1000x",
    desc: "Drop balls down an 8–16 row peg board for edge multipliers.",
    cta: "Launch",
    image: "/images/game-plinko.svg",
    icon: Layers,
    borderHover: "hover:border-amber-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-amber-500/35 bg-amber-500/20 text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.2)]",
    badgeClass: "border-amber-500/30 bg-amber-500/15 text-amber-300",
    ctaClass: "text-amber-400",
  },
  {
    href: "/games/tower",
    title: "Dragon Tower",
    badge: "9 Floors",
    desc: "Climb 9 dragon floors across 5 risk levels and dodge fire traps.",
    cta: "Launch",
    image: "/images/game-tower.svg",
    icon: Castle,
    borderHover: "hover:border-emerald-400/55 hover:-translate-y-0.5",
    iconClass:
      "border-emerald-500/35 bg-emerald-500/20 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]",
    badgeClass: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
    ctaClass: "text-emerald-400",
  },
] as const

export default function Home() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [streak, setStreak] = useState<StreakInfo | null>(null)
  const [claimingStreak, setClaimingStreak] = useState(false)
  const [streakMessage, setStreakMessage] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch("/api/me").then((r) => (r.ok ? r.json() : { user: null })),
      fetch("/api/streak").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([meData, streakData]) => {
        setUser(meData.user || null)
        if (streakData && Array.isArray(streakData.rewards)) {
          setStreak(streakData)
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

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-10">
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
                    instantly and play all 7 casino originals.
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
                      7 Original Games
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

            {/* All 6 Original Games Showcase with Artwork */}
            <section className="space-y-4 animate-enter-delay-1">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                    Original Lineup
                  </span>
                  <h2 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                    7 Server-Authoritative Casino Games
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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {CASINO_ORIGINALS.map((g) => {
                  const Icon = g.icon
                  return (
                    <Link
                      key={g.title}
                      href="/login"
                      className={`group overflow-hidden rounded-2xl border border-amber-500/15 casino-card ${g.borderHover} flex flex-col justify-between transition-all duration-200`}
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-amber-500/15 bg-[#060913]">
                        <Image
                          src={g.image}
                          alt={g.title}
                          fill
                          sizes="(max-width: 768px) 100vw, 360px"
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1424] via-transparent to-black/25" />
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                          <div
                            className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md ${g.iconClass}`}
                          >
                            <Icon size={17} />
                          </div>
                          <span
                            className={`rounded-full border backdrop-blur-md px-2.5 py-0.5 text-[10px] font-bold ${g.badgeClass}`}
                          >
                            {g.badge}
                          </span>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <h3 className="font-space text-lg font-bold text-slate-50 group-hover:text-amber-300 transition-colors">
                            {g.title}
                          </h3>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {g.desc}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${g.ctaClass} group-hover:translate-x-0.5 transition-transform`}
                        >
                          <span>Play {g.title}</span>
                          <ArrowRight size={13} />
                        </span>
                      </div>
                    </Link>
                  )
                })}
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
          <div className="space-y-6">
            {/* Dashboard Top Bar */}
            <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                  Dashboard
                </h1>
                <p className="text-sm text-slate-400">
                  Welcome back,{" "}
                  <span className="text-amber-300 font-semibold">
                    @{user.username}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/games"
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-4 py-2 text-xs font-bold text-slate-950 transition-colors shadow-[0_0_18px_rgba(251,191,36,0.24)]"
                >
                  <Gamepad2 size={14} />
                  <span>Play Games</span>
                </Link>
                <Link
                  href="/history"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0d1424] hover:border-amber-500/40 px-4 py-2 text-xs font-bold text-slate-100 transition-colors"
                >
                  <History size={14} className="text-amber-400" />
                  <span>History</span>
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-[#0d1424] hover:border-amber-400/50 px-4 py-2 text-xs font-bold text-amber-300 transition-all"
                >
                  <Lock size={13} />
                  <span>Withdraw (Beta Locked)</span>
                </Link>
              </div>
            </div>

            {/* Daily Check-in Bonus — Spotlighted Above the Fold */}
            {streak && (
              <div
                id="daily-checkin"
                className={`animate-enter scroll-mt-24 rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-all ${
                  !streak.claimedToday
                    ? "border-amber-400/45 casino-card casino-stage-surface shadow-[0_0_28px_rgba(251,191,36,0.14)]"
                    : "border-emerald-500/25 casino-card"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-space text-base sm:text-lg font-bold text-slate-50 flex items-center gap-2">
                        <Flame
                          size={18}
                          className={
                            !streak.claimedToday
                              ? "text-amber-400 animate-pulse"
                              : "text-emerald-400"
                          }
                        />
                        <span>Daily Check-in Bonus</span>
                      </h2>
                      <span className="rounded-md border border-amber-500/30 bg-[#060913] px-2 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
                        Day {streak.currentStreak} / 7
                      </span>
                      {!streak.claimedToday && (
                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Ready to Claim
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      Claim free daily wallet chips every 24 hours (UTC) up to a
                      ₹128.00 Day 7 bonus.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleClaimStreak}
                    disabled={streak.claimedToday || claimingStreak}
                    className={`inline-flex items-center justify-center gap-2 shrink-0 rounded-xl px-5 py-2.5 text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed ${
                      streak.claimedToday
                        ? "border border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                        : "bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.3)]"
                    }`}
                  >
                    {streak.claimedToday ? (
                      <>
                        <CheckCircle2 size={14} />
                        <span>Claimed Today</span>
                      </>
                    ) : claimingStreak ? (
                      <span>Claiming...</span>
                    ) : (
                      <>
                        <Gift size={14} />
                        <span>
                          Claim Day {streak.nextStreakDay} (+₹
                          {streak.nextReward.toFixed(2)})
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {streak.rewards.map((amt, index) => {
                    const day = index + 1
                    const completedDays =
                      !streak.claimedToday && streak.currentStreak >= 7
                        ? 0
                        : streak.currentStreak
                    const isClaimedDay = day <= completedDays
                    const isNextDay =
                      !streak.claimedToday && day === streak.nextStreakDay
                    return (
                      <div
                        key={day}
                        className={`rounded-lg border px-2 py-2 text-center transition-colors ${
                          isClaimedDay
                            ? "border-emerald-500/35 bg-emerald-500/10"
                            : isNextDay
                              ? "border-amber-400/60 bg-amber-500/15 shadow-[0_0_14px_rgba(251,191,36,0.18)]"
                              : "border-slate-800/80 bg-[#060913]"
                        }`}
                      >
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Day {day}
                        </span>
                        <span
                          className={`mt-0.5 block font-space text-xs sm:text-sm font-bold tabular-nums ${
                            isClaimedDay
                              ? "text-emerald-400"
                              : isNextDay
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
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium casino-spring-pop ${
                      streakMessage.type === "success"
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                        : "border-rose-500/25 bg-rose-500/10 text-rose-300"
                    }`}
                  >
                    {streakMessage.text}
                  </p>
                )}
              </div>
            )}

            {/* 12-Col Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Wallet Balance + Rules */}
              <div className="lg:col-span-4 space-y-5 animate-enter-delay-1">
                <div className="rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-6 space-y-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="uppercase tracking-wider font-semibold">
                      Wallet Balance
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                      <TrendingUp size={11} />
                      ₹50 Min UPI
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <IndianRupee size={22} className="text-amber-400" />
                    <span className="font-space text-4xl font-bold tabular-nums text-slate-50">
                      {user.balance.toFixed(2)}
                    </span>
                  </div>

                  {/* UPI Unlock Progress */}
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-slate-800/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-500 ease-out"
                        style={{ width: `${walletPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 flex justify-between">
                      <span>UPI Payout Progress</span>
                      <span className="font-semibold text-amber-300 tabular-nums">
                        {walletPct}%
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/80 text-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        Total Credited
                      </span>
                      <span className="font-space text-base font-bold text-slate-100 tabular-nums">
                        ₹{(user.total_earned || user.balance).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        Withdrawn
                      </span>
                      <span className="font-space text-base font-bold text-emerald-400 tabular-nums">
                        ₹{(user.total_withdrawn || 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Platform Guidelines */}
                <div className="rounded-2xl border border-amber-500/15 casino-card p-5 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-emerald-400" />
                    Platform Guidelines
                  </h2>
                  <div className="space-y-1.5 text-xs text-slate-400 leading-relaxed">
                    <p>• Must be 18+ to enter Casino games.</p>
                    <p>• All rounds verify via HMAC-SHA256 fair seeds.</p>
                    <p>• Minimum UPI withdrawal is ₹50.00 (1 UPI per account).</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Featured Casino Games with Artwork */}
              <div className="lg:col-span-8 animate-enter-delay-2 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {CASINO_ORIGINALS.map((g) => {
                    const Icon = g.icon
                    return (
                      <Link
                        key={g.href}
                        href={g.href}
                        className={`group overflow-hidden rounded-2xl border border-amber-500/15 casino-card ${g.borderHover} flex flex-col justify-between transition-all duration-200`}
                      >
                        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-amber-500/15 bg-[#060913]">
                          <Image
                            src={g.image}
                            alt={g.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 260px"
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1424] via-transparent to-black/25" />
                          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border backdrop-blur-md ${g.iconClass}`}
                            >
                              <Icon size={15} />
                            </div>
                            <span
                              className={`rounded-full border backdrop-blur-md px-2 py-0.5 text-[10px] font-bold ${g.badgeClass}`}
                            >
                              {g.badge}
                            </span>
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                          <div>
                            <h2 className="font-space text-sm font-bold text-slate-50 group-hover:text-amber-300 transition-colors">
                              {g.title}
                            </h2>
                            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                              {g.desc}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${g.ctaClass} group-hover:translate-x-0.5 transition-transform`}
                          >
                            <span>{g.cta}</span>
                            <ArrowRight size={12} />
                          </span>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
