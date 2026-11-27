"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Play,
  Share2,
  Tv,
  Wallet,
} from "lucide-react"
import ReferralQR from "@/components/ReferralQR"

interface UserProfile {
  id: string
  username: string
  balance: number
  videos_watched: number
  watch_seconds: number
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

const BANNER_IMG =
  "https://images.unsplash.com/photo-1616588589676-62b3bd4ff6d2?auto=format&fit=crop&w=1000&q=80"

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

  const watchHours = user ? (user.watch_seconds / 3600).toFixed(2) : "0.00"
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://playhub4u.win"
  const referralLink = user ? `${siteUrl}/login?ref=${user.username}` : ""
  const shareMessage = referralLink
    ? `Watch videos on playhub4u.win and earn ₹100/hour! Join using my link: ${referralLink}`
    : ""

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0F0E] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#74CC1D] text-black">
            <Play size={16} strokeWidth={3} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-white">
            playhub<span className="text-[#74CC1D]">4u</span>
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

  return (
    <div className="min-h-screen bg-[#0D0F0E] text-white font-sans">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 w-full bg-[#0D0F0E] border-b border-[#1E2320]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link href="/home" className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded bg-[#74CC1D] text-black">
                <Play size={12} strokeWidth={3} fill="currentColor" />
              </div>
              <span className="font-space font-bold text-lg tracking-tight text-white">
                playhub<span className="text-[#74CC1D]">4u</span>
              </span>
            </Link>

            {user && (
              <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-white/55">
                <Link
                  href="/home"
                  className="inline-flex items-center gap-1.5 text-[#74CC1D]"
                >
                  <LayoutDashboard size={14} />
                  <span>Dashboard</span>
                </Link>
                <Link
                  href="/watch"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Tv size={14} />
                  <span>Watch</span>
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Wallet size={14} />
                  <span>Wallet</span>
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  href="/withdraw"
                  className="flex items-center gap-1 text-sm font-space font-bold text-white border border-[#262D28] bg-[#141715] px-3.5 py-1.5 rounded-lg hover:border-[#74CC1D] transition-colors"
                >
                  <IndianRupee
                    size={13}
                    strokeWidth={2.5}
                    className="text-[#74CC1D]"
                  />
                  <span>{user.balance.toFixed(2)}</span>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="p-2 rounded-lg border border-[#262D28] bg-[#141715] text-white/60 hover:text-red-400 hover:border-red-500/40 cursor-pointer transition-colors"
                >
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="rounded-lg bg-[#74CC1D] hover:bg-[#82df24] px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-black transition-colors"
              >
                {loading ? "..." : "Log In"}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {!user ? (
          /* Logged-out Hero Banner (BoxBet style: clean text + dark photo) */
          <section className="overflow-hidden rounded-xl border border-[#1E2320] bg-[#141715] grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-4">
              <h1 className="font-space text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Earn ₹100/hour watching videos &amp; ₹200 per referral
              </h1>
              <p className="text-sm text-white/60 max-w-md leading-relaxed">
                Complete video tasks, track your watch time in real time, and
                withdraw directly to your UPI ID.
              </p>
              <div className="pt-1">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#74CC1D] hover:bg-[#82df24] px-6 py-3 text-xs font-bold uppercase tracking-wider text-black transition-colors"
                >
                  <Play size={14} fill="currentColor" />
                  <span>Start Earning</span>
                </Link>
              </div>
            </div>

            <div className="md:col-span-5 relative min-h-[220px] bg-black">
              <img
                src={BANNER_IMG}
                alt="Streaming setup"
                className="w-full h-full object-cover opacity-70"
              />
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <h1 className="font-space text-2xl font-bold text-white">
                Dashboard
              </h1>

              <div className="flex items-center gap-2.5">
                <Link
                  href="/watch"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#74CC1D] hover:bg-[#82df24] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black transition-colors"
                >
                  <Play size={13} fill="currentColor" />
                  <span>Start Watching</span>
                </Link>
                <Link
                  href="/withdraw"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#262D28] bg-[#141715] hover:border-[#74CC1D] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                >
                  <Wallet size={13} className="text-[#74CC1D]" />
                  <span>Withdraw</span>
                </Link>
              </div>
            </div>

            {/* Bet-Warrior style 12-col layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Balance + Rules */}
              <div className="lg:col-span-4 space-y-5">
                <div className="rounded-xl border border-[#1E2320] bg-[#141715] p-5 space-y-5">
                  <div className="flex items-center justify-between text-xs text-white/50">
                    <span className="uppercase tracking-wider font-semibold">
                      Balance
                    </span>
                    <span className="text-[#74CC1D] font-semibold">
                      ₹100 / hr
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <IndianRupee size={24} className="text-[#74CC1D]" />
                    <span className="font-space text-4xl font-bold text-white">
                      {user.balance.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#1E2320] text-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-white/45 block">
                        Videos
                      </span>
                      <span className="font-space text-base font-bold text-white">
                        {user.videos_watched}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-white/45 block">
                        Hours
                      </span>
                      <span className="font-space text-base font-bold text-white">
                        {watchHours}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-white/45 block">
                        Refers
                      </span>
                      <span className="font-space text-base font-bold text-[#74CC1D]">
                        {user.referrals_count || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Rules */}
                <div className="rounded-xl border border-[#1E2320] bg-[#141715] p-5 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-white/70">
                    Rules
                  </h2>
                  <div className="space-y-1.5 text-xs text-white/55">
                    <p>• Watch 100% of a video to earn its reward.</p>
                    <p>• Leaving or pausing stops the watch timer.</p>
                    <p>• Minimum UPI withdrawal is ₹1,000.00.</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Clean Compact Video Task Rows (no fake thumbnails) */}
              <div className="lg:col-span-8 rounded-xl border border-[#1E2320] bg-[#141715] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#1E2320] pb-3">
                  <h2 className="font-space text-base font-bold text-white">
                    Video Tasks
                  </h2>
                  <span className="text-xs text-white/50">
                    {videos.length} available
                  </span>
                </div>

                {videos.length === 0 ? (
                  <p className="py-8 text-center text-sm text-white/50">
                    No video tasks available right now.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1E2320]">
                    {videos.map((v, idx) => (
                      <div
                        key={v.id}
                        className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0D0F0E] border border-[#262D28] text-[#74CC1D]">
                            <Play size={14} fill="currentColor" />
                          </div>
                          <div>
                            <p className="font-space text-sm font-bold text-white">
                              Video #{idx + 1}
                            </p>
                            <p className="text-xs text-white/50 inline-flex items-center gap-1">
                              <Clock size={11} />
                              {formatTime(v.duration_seconds)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-space text-sm font-bold text-[#74CC1D]">
                            +₹{v.reward.toFixed(2)}
                          </span>

                          {v.completed ? (
                            <button
                              disabled
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/40 cursor-not-allowed"
                            >
                              <CheckCircle2 size={13} />
                              <span>Completed</span>
                            </button>
                          ) : (
                            <Link
                              href={`/watch?v=${v.id}`}
                              className="rounded-lg bg-[#74CC1D] hover:bg-[#82df24] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-black transition-colors"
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
            <section className="rounded-xl border border-[#1E2320] bg-[#141715] p-6">
              {user.referred_by ? (
                <div className="space-y-2">
                  <h2 className="font-space text-lg font-bold text-white">
                    Referral Program
                  </h2>
                  <p className="text-xs sm:text-sm text-white/60">
                    Your account was created using a referral link. Under
                    platform rules, referred accounts cannot refer others.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                  <div className="space-y-4 flex-1">
                    <div className="space-y-1">
                      <h2 className="font-space text-xl font-bold text-white">
                        Earn up to ₹1,000 through Referrals
                      </h2>
                      <p className="text-xs sm:text-sm text-white/60 max-w-xl leading-relaxed">
                        How it works: Share your invite link. When a new friend
                        signs up and earns at least{" "}
                        <strong className="text-white">₹200</strong> watching
                        videos, you receive{" "}
                        <strong className="text-[#74CC1D]">₹100</strong> (₹100
                        per referral, max 10 referrals). Referred users cannot
                        refer back.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 max-w-sm gap-3">
                      <div className="rounded-lg border border-[#1E2320] bg-[#0D0F0E] px-4 py-2.5">
                        <span className="text-[11px] uppercase tracking-wider text-white/45 block">
                          Qualified Refers
                        </span>
                        <span className="font-space text-lg font-bold text-white">
                          {user.referrals_count || 0} / 10
                        </span>
                      </div>
                      <div className="rounded-lg border border-[#1E2320] bg-[#0D0F0E] px-4 py-2.5">
                        <span className="text-[11px] uppercase tracking-wider text-white/45 block">
                          Referral Payout
                        </span>
                        <span className="font-space text-lg font-bold text-[#74CC1D]">
                          ₹{((user.referrals_count || 0) * 100).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        readOnly
                        value={referralLink}
                        className="flex-1 rounded-lg border border-[#262D28] bg-[#0D0F0E] px-3.5 py-2 text-xs text-white/80 outline-none"
                      />
                      <button
                        type="button"
                        onClick={copyReferralLink}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#262D28] bg-[#1A1F1C] hover:border-[#74CC1D] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer transition-colors"
                      >
                        {copied ? (
                          <>
                            <Check size={13} className="text-[#74CC1D]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} className="text-[#74CC1D]" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={shareReferralMessage}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#74CC1D] hover:bg-[#82df24] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black cursor-pointer transition-colors"
                      >
                        <Share2 size={13} />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {referralLink && (
                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                      <ReferralQR url={referralLink} size={164} />
                      <span className="text-[10px] uppercase tracking-wider text-white/45">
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
    </div>
  )
}
