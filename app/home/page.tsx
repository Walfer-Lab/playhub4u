"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Flame,
  Gift,
  IndianRupee,
  Play,
  Share2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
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

interface VideoItem {
  id: string
  embed_url: string
  duration_seconds: number
  reward: number
  completed: boolean
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

export default function Home() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [videos, setVideos] = useState<VideoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    Promise.all([
      fetch("/api/me").then((r) => (r.ok ? r.json() : { user: null })),
      fetch("/api/videos").then((r) => (r.ok ? r.json() : { videos: [] })),
    ])
      .then(([meData, vidData]) => {
        setUser(meData.user || null)
        setVideos(vidData.videos || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    setUser(null)
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://playhub4u.win"
  const referralLink = user ? `${siteUrl}/login?ref=${user.username}` : ""
  const shareMessage = referralLink
    ? `Complete quick surveys & app tasks on playhub4u.win and withdraw via UPI from ₹50! Join using my link: ${referralLink}`
    : ""

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm">
            <Play size={16} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            playhub<span className="text-indigo-400">4u</span>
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
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {!user ? (
          <div className="space-y-8">
            {/* Calm Dark Fintech Hero */}
            <section className="animate-enter relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-[#111827] via-[#0F172A] to-[#0B1320] p-7 sm:p-12 shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7 space-y-5">
                  <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300">
                    <ShieldCheck size={14} />
                    Verified S2S Surveys &amp; Instant UPI Rewards
                  </span>

                  <h1 className="font-space text-3xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.12]">
                    Earn real UPI cash from{" "}
                    <span className="text-indigo-400">paid surveys</span> &amp;
                    partner apps
                  </h1>

                  <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
                    Share your opinions in 3–10 minute questionnaires, claim
                    daily check-in streaks, and withdraw directly to your UPI ID
                    starting at just ₹50.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-all duration-200"
                    >
                      <span>Start Earning Free</span>
                      <ArrowRight size={16} />
                    </Link>
                    <Link
                      href="/privacy"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 hover:border-slate-600 hover:bg-slate-800 px-5 py-3.5 text-sm font-semibold text-slate-200 transition-all duration-200"
                    >
                      <span>How Payouts Work</span>
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-medium text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-emerald-400" />
                      55% Revenue Share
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

                {/* Floating Live Preview Card */}
                <div className="lg:col-span-5">
                  <div className="animate-float rounded-2xl border border-slate-800 bg-[#0B0F17]/90 p-5 shadow-[0_16px_40px_rgba(0,0,0,0.45)] space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Sample Wallet
                        </p>
                        <p className="font-space text-2xl font-bold text-slate-50 tabular-nums">
                          ₹148.50
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/25 px-3 py-1 text-xs font-semibold text-emerald-300">
                        UPI Ready
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {[
                        {
                          name: "Tech Usage Survey",
                          source: "CPX Research • 6m",
                          pay: "+₹24.50",
                        },
                        {
                          name: "UPI Banking Feedback",
                          source: "BitLabs • 4m",
                          pay: "+₹18.00",
                        },
                        {
                          name: "Day 7 Streak Bonus",
                          source: "Daily Check-in",
                          pay: "+₹3.00",
                        },
                      ].map((row) => (
                        <div
                          key={row.name}
                          className="flex items-center justify-between rounded-xl bg-slate-900/80 px-3.5 py-2.5 border border-slate-800"
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-100">
                              {row.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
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
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                {
                  icon: ClipboardList,
                  tint: "bg-indigo-500/15 text-indigo-300 border-indigo-500/25",
                  title: "Paid Surveys (₹10 – ₹45)",
                  desc: "Match with CPX Research & BitLabs questionnaires tailored to your profile.",
                  delay: "animate-enter-delay-1",
                },
                {
                  icon: Gift,
                  tint: "bg-amber-500/15 text-amber-300 border-amber-500/25",
                  title: "App Quests & Daily Streak",
                  desc: "Try partner apps via ToroX & AyeT offerwalls plus 7-day check-in bonuses.",
                  delay: "animate-enter-delay-2",
                },
                {
                  icon: Wallet,
                  tint: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
                  title: "₹50 UPI Withdrawals",
                  desc: "Verified Server-to-Server credits that unlock quick payouts to any UPI ID.",
                  delay: "animate-enter-delay-3",
                },
              ].map((card) => {
                const Icon = card.icon
                return (
                  <div
                    key={card.title}
                    className={`${card.delay} rounded-2xl border border-slate-800 bg-[#111827] p-6 hover:border-slate-700 hover:-translate-y-0.5 transition-all duration-200 space-y-3`}
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${card.tint}`}
                    >
                      <Icon size={19} />
                    </div>
                    <h2 className="font-space text-base font-bold text-slate-100">
                      {card.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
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
                <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                  Dashboard
                </h1>
                <p className="text-sm text-slate-400">
                  Welcome back,{" "}
                  <span className="text-indigo-400 font-semibold">
                    @{user.username}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/surveys"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-all duration-200"
                >
                  <ClipboardList size={15} />
                  <span>Open Surveys &amp; Offers</span>
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#111827] hover:border-slate-700 hover:bg-slate-800/80 px-4 py-2.5 text-xs font-bold text-slate-200 transition-all duration-200"
                >
                  <Wallet size={14} className="text-emerald-400" />
                  <span>Withdraw</span>
                </Link>
              </div>
            </div>

            {/* Featured Surveys Spotlight */}
            <section className="animate-enter-delay-1 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/80 via-[#151C38] to-slate-900 p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-[11px] font-semibold text-indigo-200">
                  <Flame size={12} />
                  Fastest Way to Reach ₹50
                </span>
                <h2 className="font-space text-xl sm:text-2xl font-bold text-slate-50">
                  Earn ₹10–₹150 per verified Survey or App Offer
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Browse live CPX Research &amp; BitLabs surveys, complete ToroX
                  &amp; AyeT app quests, and claim your 7-day check-in streak.
                </p>
              </div>

              <Link
                href="/surveys"
                className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] px-5 py-3 text-xs font-bold text-white shadow-sm transition-all duration-200"
              >
                <span>Browse Surveys</span>
                <ArrowRight size={14} />
              </Link>
            </section>

            {/* 12-Col Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Balance + Rules */}
              <div className="lg:col-span-4 space-y-5 animate-enter-delay-2">
                <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="uppercase tracking-wider font-semibold">
                      Wallet Balance
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <TrendingUp size={11} />
                      ₹50 Min UPI
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <IndianRupee size={24} className="text-emerald-400" />
                    <span className="font-space text-4xl font-bold tabular-nums text-slate-50">
                      {user.balance.toFixed(2)}
                    </span>
                  </div>

                  {/* UPI Unlock Progress */}
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
                        style={{ width: `${walletPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 flex justify-between">
                      <span>UPI Payout Progress</span>
                      <span className="font-semibold text-emerald-400">
                        {walletPct}%
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800 text-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        Surveys
                      </span>
                      <span className="font-space text-base font-bold text-slate-100 tabular-nums">
                        {user.surveys_completed || 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        Earned
                      </span>
                      <span className="font-space text-base font-bold text-slate-100 tabular-nums">
                        ₹{(user.total_earned || user.balance).toFixed(0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        Friends
                      </span>
                      <span className="font-space text-base font-bold text-indigo-400 tabular-nums">
                        {user.referrals_count || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Rules */}
                <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-indigo-400" />
                    Platform Guidelines
                  </h2>
                  <div className="space-y-1.5 text-xs text-slate-400 leading-relaxed">
                    <p>• Surveys &amp; offers credit automatically via S2S.</p>
                    <p>• No VPNs, proxies, or duplicate accounts.</p>
                    <p>• Minimum UPI withdrawal is ₹50.00.</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Secondary Video Tasks */}
              <div className="lg:col-span-8 animate-enter-delay-2 rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
                  <div>
                    <h2 className="font-space text-base font-bold text-slate-100">
                      Bonus Video Tasks
                    </h2>
                    <p className="text-xs text-slate-400">
                      Optional mini-tasks — visit Surveys &amp; Offers for
                      higher payouts
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
                    {videos.length} available
                  </span>
                </div>

                {videos.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-300">
                      <Sparkles size={20} />
                    </div>
                    <p className="text-sm font-medium text-slate-400">
                      No bonus video tasks queued right now.
                    </p>
                    <Link
                      href="/surveys"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors"
                    >
                      <ClipboardList size={14} />
                      <span>Go to Paid Surveys</span>
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800">
                    {videos.map((v, idx) => (
                      <div
                        key={v.id}
                        className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-300">
                            <Play size={14} fill="currentColor" />
                          </div>
                          <div>
                            <p className="font-space text-sm font-bold text-slate-100">
                              Video #{idx + 1}
                            </p>
                            <p className="text-xs text-slate-400 inline-flex items-center gap-1">
                              <Clock size={11} />
                              {formatTime(v.duration_seconds)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-space text-sm font-bold text-emerald-400 tabular-nums">
                            +₹{v.reward.toFixed(2)}
                          </span>

                          {v.completed ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-500 cursor-not-allowed"
                            >
                              <CheckCircle2 size={13} />
                              <span>Completed</span>
                            </button>
                          ) : (
                            <Link
                              href={`/watch?v=${v.id}`}
                              className="rounded-xl bg-indigo-500 hover:bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white transition-colors"
                            >
                              Earn ₹{v.reward.toFixed(2)}
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Referral Program */}
            <section className="animate-enter-delay-3 rounded-2xl border border-slate-800 bg-[#111827] p-6">
              {user.referred_by ? (
                <div className="space-y-1.5">
                  <h2 className="font-space text-lg font-bold text-slate-100">
                    Referral Program
                  </h2>
                  <p className="text-sm text-slate-400">
                    Your account joined via an invite link. Complete surveys and
                    offers in the Earn Hub to unlock instant UPI withdrawals at
                    ₹50.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                  <div className="space-y-4 flex-1">
                    <div className="space-y-1">
                      <h2 className="font-space text-xl font-bold text-slate-100">
                        Earn 10% Lifetime Commission on Referrals
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                        Share your invite link. Every time a friend completes a
                        verified survey or offerwall task, you automatically
                        receive{" "}
                        <strong className="text-emerald-400">10% bonus</strong>{" "}
                        in your wallet — with no earning cap.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 max-w-sm gap-3">
                      <div className="rounded-xl border border-slate-800 bg-[#0B0F17] px-4 py-3">
                        <span className="text-[11px] uppercase tracking-wider text-slate-500 block">
                          Invited Friends
                        </span>
                        <span className="font-space text-lg font-bold text-slate-100 tabular-nums">
                          {user.referrals_count || 0}
                        </span>
                      </div>
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                        <span className="text-[11px] uppercase tracking-wider text-emerald-300 block">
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
                        className="flex-1 rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-2.5 text-xs text-slate-300 outline-none"
                      />
                      <button
                        type="button"
                        onClick={copyReferralLink}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
                      >
                        {copied ? (
                          <>
                            <Check size={13} className="text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} className="text-indigo-400" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={shareReferralMessage}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] px-4 py-2.5 text-xs font-bold text-white cursor-pointer transition-all"
                      >
                        <Share2 size={13} />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {referralLink && (
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <ReferralQR url={referralLink} size={156} />
                      <span className="text-[11px] font-medium text-slate-400">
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
