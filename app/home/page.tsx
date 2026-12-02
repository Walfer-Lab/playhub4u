"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Flame,
  Gift,
  IndianRupee,
  Lock,
  Play,
  Share2,
  ShieldCheck,
  TrendingUp,
  Tv,
  Wallet,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import EarlyAccessBanner from "@/components/EarlyAccessBanner"
import ReferralQR from "@/components/ReferralQR"
import SiteFooter from "@/components/SiteFooter"

interface UserProfile {
  id: string
  username: string
  balance: number
  videos_watched: number
  watch_seconds: number
  surveys_completed: number
  total_earned: number
  referral_earnings: number
  referrals_count: number
  referred_by: string | null
}

interface StreakInfo {
  claimedToday: boolean
  currentStreak: number
  nextStreakDay: number
  nextReward: number
  rewards: number[]
}

export default function Home() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [streak, setStreak] = useState<StreakInfo | null>(null)
  const [claimingStreak, setClaimingStreak] = useState(false)
  const [streakMessage, setStreakMessage] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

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

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://playhub4u.win"
  const referralLink = user ? `${siteUrl}/login?ref=${user.username}` : ""
  const shareMessage = referralLink
    ? `Claim daily check-in rewards on playhub4u.win and withdraw via UPI from ₹50! Join using my link: ${referralLink}`
    : ""

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
            <Play size={16} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-zinc-50">
            playhub<span className="text-emerald-400">4u</span>
          </span>
        </div>
      </div>
    )
  }

  async function copyReferralLink() {
    if (!referralLink) return
    await navigator.clipboard.writeText(referralLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function shareReferralMessage() {
    if (!referralLink) return
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join playhub4u",
          text: shareMessage,
          url: referralLink,
        })
        return
      } catch {
        // fallback to WhatsApp
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareMessage)}`,
      "_blank",
      "noopener,noreferrer"
    )
  }

  const walletPct = user
    ? Math.min(100, Math.round((user.balance / 50) * 100))
    : 0

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 font-sans flex flex-col">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <EarlyAccessBanner
          loggedIn={Boolean(user)}
          claimedToday={Boolean(streak?.claimedToday)}
          ctaHref={user ? "#daily-checkin" : "/login"}
        />

        {!user ? (
          <div className="space-y-6">
            {/* Utilitarian Dark Fintech Hero */}
            <section className="animate-enter rounded-2xl border border-zinc-800 bg-[#111113] p-7 sm:p-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-5">
                  <span className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-[#09090b] px-3 py-1 text-xs font-semibold text-emerald-400">
                    <ShieldCheck size={14} />
                    Early Access • Daily Streak Rewards Active
                  </span>

                  <h1 className="font-space text-3xl sm:text-5xl font-bold tracking-tight text-zinc-50 leading-[1.12]">
                    Earn real UPI cash from{" "}
                    <span className="text-emerald-400">daily bonuses</span> &amp;
                    upcoming tasks
                  </h1>

                  <p className="text-sm sm:text-base text-zinc-400 max-w-xl leading-relaxed">
                    Claim your 7-day check-in streak rewards today while partner
                    surveys and video tasks roll out, then withdraw directly to
                    any UPI ID starting at ₹50.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 hover:bg-white active:scale-[0.98] px-6 py-3 text-sm font-bold text-zinc-950 transition-all"
                    >
                      <span>Start Claiming Free</span>
                      <ArrowRight size={16} />
                    </Link>
                    <Link
                      href="/privacy"
                      className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#09090b] hover:border-zinc-700 hover:bg-zinc-900 px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors"
                    >
                      <span>How Payouts Work</span>
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-medium text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-emerald-400" />
                      Daily Streak Active
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-emerald-400" />
                      ₹50 Min UPI Payout
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-emerald-400" />
                      10% Friend Commission
                    </span>
                  </div>
                </div>

                {/* Static Wallet Preview Card */}
                <div className="lg:col-span-5">
                  <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Sample Wallet
                        </p>
                        <p className="font-space text-2xl font-bold text-zinc-50 tabular-nums">
                          ₹148.50
                        </p>
                      </div>
                      <span className="rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                        UPI Ready
                      </span>
                    </div>

                    <div className="space-y-2">
                      {[
                        {
                          name: "Day 7 Streak Bonus",
                          source: "Daily Check-in • Active Now",
                          pay: "+₹3.00",
                        },
                        {
                          name: "Day 6 Streak Bonus",
                          source: "Daily Check-in • Active Now",
                          pay: "+₹2.00",
                        },
                        {
                          name: "Partner Survey Payout",
                          source: "CPX & BitLabs • Launching Soon",
                          pay: "+₹24.50",
                        },
                      ].map((row) => (
                        <div
                          key={row.name}
                          className="flex items-center justify-between rounded-lg bg-[#111113] px-3.5 py-2.5 border border-zinc-800"
                        >
                          <div>
                            <p className="text-xs font-bold text-zinc-100">
                              {row.name}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              {row.source}
                            </p>
                          </div>
                          <span className="font-space text-sm font-bold text-emerald-400 tabular-nums">
                            {row.pay}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 3-Step Value Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  icon: Gift,
                  tint: "bg-amber-500/10 text-amber-400 border-amber-500/25",
                  title: "Daily Check-in Bonuses",
                  desc: "Active right now — claim free daily rewards up to ₹3.00 on Day 7 every 24 hours.",
                  delay: "animate-enter-delay-1",
                },
                {
                  icon: ClipboardList,
                  tint: "bg-zinc-900 text-zinc-300 border-zinc-800",
                  title: "Surveys & Videos (Coming Soon)",
                  desc: "Partner survey walls and video reward tasks are locked while verification upgrades finish.",
                  delay: "animate-enter-delay-2",
                },
                {
                  icon: Wallet,
                  tint: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
                  title: "₹50 UPI Withdrawals",
                  desc: "Verified ledger balances unlock quick payouts directly to your UPI ID.",
                  delay: "animate-enter-delay-3",
                },
              ].map((card) => {
                const Icon = card.icon
                return (
                  <div
                    key={card.title}
                    className={`${card.delay} rounded-xl border border-zinc-800 bg-[#111113] p-5 hover:border-zinc-700 transition-colors space-y-3`}
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border ${card.tint}`}
                    >
                      <Icon size={18} />
                    </div>
                    <h2 className="font-space text-base font-bold text-zinc-100">
                      {card.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                )
              })}
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Bar */}
            <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="font-space text-2xl sm:text-3xl font-bold text-zinc-50">
                  Dashboard
                </h1>
                <p className="text-sm text-zinc-400">
                  Welcome back,{" "}
                  <span className="text-zinc-100 font-semibold">
                    @{user.username}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/surveys"
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 hover:bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 transition-colors"
                >
                  <Lock size={13} />
                  <span>Surveys • Soon</span>
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#111113] hover:border-zinc-700 hover:bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-100 transition-colors"
                >
                  <Wallet size={14} className="text-emerald-400" />
                  <span>Withdraw</span>
                </Link>
              </div>
            </div>

            {/* Locked Surveys Spotlight */}
            <section className="animate-enter-delay-1 rounded-xl border border-zinc-800 bg-[#111113] p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  <Lock size={11} />
                  Surveys &amp; Offers • Coming Soon
                </span>
                <h2 className="font-space text-lg sm:text-xl font-bold text-zinc-50">
                  Surveys &amp; Offerwalls are temporarily locked
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  CPX Research, BitLabs, ToroX, and AyeT walls are locked while
                  we finalize partner integration and verification checks.
                </p>
              </div>

              <Link
                href="/surveys"
                className="inline-flex items-center justify-center gap-2 shrink-0 rounded-lg border border-zinc-800 bg-[#09090b] hover:border-zinc-700 hover:bg-zinc-900 px-4 py-2.5 text-xs font-bold text-zinc-200 transition-colors"
              >
                <Lock size={13} className="text-amber-400" />
                <span>View Status</span>
              </Link>
            </section>

            {/* 12-Col Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Balance + Rules */}
              <div className="lg:col-span-4 space-y-5 animate-enter-delay-2">
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-5">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="uppercase tracking-wider font-semibold">
                      Wallet Balance
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                      <TrendingUp size={11} />
                      ₹50 Min UPI
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <IndianRupee size={22} className="text-emerald-400" />
                    <span className="font-space text-4xl font-bold tabular-nums text-zinc-50">
                      {user.balance.toFixed(2)}
                    </span>
                  </div>

                  {/* UPI Unlock Progress */}
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
                        style={{ width: `${walletPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-zinc-400 flex justify-between">
                      <span>UPI Payout Progress</span>
                      <span className="font-semibold text-emerald-400 tabular-nums">
                        {walletPct}%
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-zinc-800 text-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        Surveys
                      </span>
                      <span className="font-space text-base font-bold text-zinc-100 tabular-nums">
                        {user.surveys_completed || 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        Earned
                      </span>
                      <span className="font-space text-base font-bold text-zinc-100 tabular-nums">
                        ₹{(user.total_earned || user.balance).toFixed(0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        Friends
                      </span>
                      <span className="font-space text-base font-bold text-emerald-400 tabular-nums">
                        {user.referrals_count || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Rules */}
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-emerald-400" />
                    Platform Guidelines
                  </h2>
                  <div className="space-y-1.5 text-xs text-zinc-400 leading-relaxed">
                    <p>• Daily check-in bonuses credit once per UTC day.</p>
                    <p>• No VPNs, proxies, or duplicate accounts.</p>
                    <p>• Minimum UPI withdrawal is ₹50.00.</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Daily Check-in Bonus + Locked Video Tasks */}
              <div className="lg:col-span-8 animate-enter-delay-2 space-y-5">
                {streak && (
                  <div
                    id="daily-checkin"
                    className="scroll-mt-24 rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h2 className="font-space text-base sm:text-lg font-bold text-zinc-50 flex items-center gap-2">
                            <Flame size={18} className="text-amber-400" />
                            <span>Daily Check-in Bonus</span>
                          </h2>
                          <span className="rounded-md border border-zinc-800 bg-[#09090b] px-2 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
                            Day {streak.currentStreak} / 7
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          Claim free daily wallet rewards every 24 hours (UTC)
                          and build up to a ₹3.00 Day 7 bonus.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleClaimStreak}
                        disabled={streak.claimedToday || claimingStreak}
                        className={`inline-flex items-center justify-center gap-2 shrink-0 rounded-lg px-4 py-2.5 text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed ${
                          streak.claimedToday
                            ? "border border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                            : "bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-zinc-950"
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
                            className={`rounded-lg border px-2.5 py-3 text-center transition-colors ${
                              isClaimedDay
                                ? "border-emerald-500/30 bg-emerald-500/10"
                                : isNextDay
                                  ? "border-amber-500/45 bg-amber-500/10"
                                  : "border-zinc-800 bg-[#09090b]"
                            }`}
                          >
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                              Day {day}
                            </span>
                            <span
                              className={`mt-1 block font-space text-xs sm:text-sm font-bold tabular-nums ${
                                isClaimedDay
                                  ? "text-emerald-400"
                                  : isNextDay
                                    ? "text-amber-300"
                                    : "text-zinc-300"
                              }`}
                            >
                              ₹{amt.toFixed(2)}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    {streakMessage && (
                      <p
                        className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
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

                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
                    <div>
                      <h2 className="font-space text-base font-bold text-zinc-100">
                        Bonus Video Tasks
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Partner video rewards &amp; ad-supported viewing hub
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
                      <Lock size={12} />
                      Coming Soon
                    </span>
                  </div>

                  <div className="py-8 text-center space-y-3.5">
                    <div className="relative mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#09090b] border border-zinc-800 text-zinc-300">
                      <Tv size={20} />
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-zinc-800 bg-[#111113] text-amber-400">
                        <Lock size={10} />
                      </span>
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                      <h3 className="font-space text-base font-bold text-zinc-100">
                        Video Section Locked — Coming Soon
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                        We&apos;ve temporarily locked video watching while we
                        complete ad network and payout verification updates.
                      </p>
                    </div>
                    <Link
                      href="/watch"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] hover:border-zinc-700 hover:bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-200 transition-colors"
                    >
                      <Lock size={13} className="text-amber-400" />
                      <span>Open Video Hub Status</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Referral Program */}
            <section className="animate-enter-delay-3 rounded-xl border border-zinc-800 bg-[#111113] p-6">
              {user.referred_by ? (
                <div className="space-y-1.5">
                  <h2 className="font-space text-lg font-bold text-zinc-100">
                    Referral Program
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Your account joined via an invite link. Claim your daily
                    check-in bonuses while new earning tasks roll out to reach
                    the ₹50 UPI payout threshold.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                  <div className="space-y-4 flex-1">
                    <div className="space-y-1">
                      <h2 className="font-space text-xl font-bold text-zinc-100">
                        Earn 10% Lifetime Commission on Referrals
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-400 max-w-xl leading-relaxed">
                        Share your invite link. Every time a friend completes a
                        verified survey or offerwall task, you automatically
                        receive{" "}
                        <strong className="text-emerald-400">10% bonus</strong>{" "}
                        in your wallet — with no earning cap.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 max-w-sm gap-3">
                      <div className="rounded-lg border border-zinc-800 bg-[#09090b] px-4 py-3">
                        <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                          Invited Friends
                        </span>
                        <span className="font-space text-lg font-bold text-zinc-100 tabular-nums">
                          {user.referrals_count || 0}
                        </span>
                      </div>
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                        <span className="text-[11px] uppercase tracking-wider text-emerald-400 block">
                          Commission Earned
                        </span>
                        <span className="font-space text-lg font-bold text-emerald-300 tabular-nums">
                          ₹{(user.referral_earnings || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        readOnly
                        value={referralLink}
                        className="flex-1 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 py-2.5 text-xs text-zinc-300 outline-none"
                      />
                      <button
                        type="button"
                        onClick={copyReferralLink}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] hover:bg-zinc-900 px-4 py-2.5 text-xs font-bold text-zinc-200 cursor-pointer transition-colors"
                      >
                        {copied ? (
                          <>
                            <Check size={13} className="text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} className="text-zinc-400" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={shareReferralMessage}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-100 hover:bg-white active:scale-[0.98] px-4 py-2.5 text-xs font-bold text-zinc-950 cursor-pointer transition-all"
                      >
                        <Share2 size={13} />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {referralLink && (
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <ReferralQR url={referralLink} size={156} />
                      <span className="text-[11px] font-medium text-zinc-500">
                        Scan to Join
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
