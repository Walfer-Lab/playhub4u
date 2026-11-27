"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  LogOut,
  Play,
  ShieldCheck,
  Tv,
  Wallet,
} from "lucide-react"

interface UserProfile {
  id: string
  username: string
  balance: number
  videos_watched: number
  watch_seconds: number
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

  return (
    <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka">
      {/* Top Navbar */}
      <header className="fixed top-0 left-0 z-50 w-full flex flex-row items-center justify-between px-4 sm:px-8 py-3 bg-[#0c0c0c] border-b border-[#2C3640]">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#74CC1D] text-black">
            <Play size={13} strokeWidth={3} fill="currentColor" />
          </div>
          <p className="font-space font-bold text-xl tracking-tight text-[#74CC1D]">
            playhub4u
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <div className="flex flex-row items-center justify-center gap-1 text-[16px] text-white font-fredoka font-medium border-2 border-[#74CC1D] bg-[#121212] px-3.5 py-1 rounded-full">
                <IndianRupee
                  size={15}
                  strokeWidth={2.5}
                  className="text-[#74CC1D]"
                />
                <span>{user.balance.toFixed(2)}</span>
              </div>
              <button
                onClick={handleLogout}
                title="Logout"
                className="p-2 rounded-full border border-[#2C3640] bg-[#121212] text-white/70 hover:text-white cursor-pointer"
              >
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="text-sm font-medium border-2 border-[#74CC1D] text-white px-4 py-1.5 rounded-full hover:bg-[#74CC1D] hover:text-black transition-colors"
            >
              {loading ? "..." : "Login"}
            </Link>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-24 pb-16 space-y-8">
        {/* Hero / Start Earning Card */}
        <section className="rounded-2xl border border-[#2C3640] bg-[#121212] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-4 max-w-xl">
            <div className="inline-block rounded-full border border-[#74CC1D] px-3 py-1 text-xs font-medium text-[#74CC1D]">
              Verified Watch-to-Earn • ₹100 / hour
            </div>

            <h1 className="font-actor text-3xl sm:text-4xl font-bold text-white leading-tight">
              Watch Videos.{" "}
              <span className="text-[#74CC1D]">Earn Real Money.</span>
            </h1>

            <p className="text-white/65 text-sm sm:text-base">
              Complete each video from start to finish. Your watch time is
              tracked in real time and credited directly to your wallet.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={user ? "/watch" : "/login"}
                className="inline-flex items-center gap-2 rounded-full bg-[#74CC1D] hover:bg-[#65b517] px-7 py-3 text-base font-semibold text-black transition-colors"
              >
                <Play size={18} strokeWidth={2.5} fill="currentColor" />
                <span>Start Earning</span>
              </Link>

              <Link
                href={user ? "/withdraw" : "/login"}
                className="inline-flex items-center gap-2 rounded-full border border-[#2C3640] bg-[#161616] px-6 py-3 text-sm font-medium text-white/90 hover:border-[#74CC1D] transition-colors"
              >
                <Wallet size={16} className="text-[#74CC1D]" />
                <span>Withdraw</span>
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-[#2C3640] bg-[#0c0c0c] p-5 min-w-[210px] space-y-2">
            <span className="text-xs uppercase tracking-wider text-white/50">
              Payout Rate
            </span>
            <p className="font-actor text-3xl font-bold text-[#74CC1D]">
              ₹100.00
            </p>
            <p className="text-xs text-white/60">
              per 60 minutes of completed video watch time
            </p>
          </div>
        </section>

        {/* Dashboard & Videos: only shown when logged in */}
        {user && (
          <>
            {/* Stats Grid */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 space-y-1.5">
                <div className="flex items-center justify-between text-white/60 text-sm">
                  <span>Current Balance</span>
                  <Wallet size={16} className="text-[#74CC1D]" />
                </div>
                <div className="flex items-baseline gap-1">
                  <IndianRupee size={20} className="text-white" />
                  <span className="font-space text-3xl font-bold">
                    {user.balance.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 space-y-1.5">
                <div className="flex items-center justify-between text-white/60 text-sm">
                  <span>Videos Watched</span>
                  <Tv size={16} className="text-[#74CC1D]" />
                </div>
                <p className="font-space text-3xl font-bold">
                  {user.videos_watched}
                </p>
              </div>

              <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 space-y-1.5">
                <div className="flex items-center justify-between text-white/60 text-sm">
                  <span>Watch Time</span>
                  <Clock size={16} className="text-[#74CC1D]" />
                </div>
                <p className="font-space text-3xl font-bold">
                  {watchHours} <span className="text-sm text-white/50">hrs</span>
                </p>
              </div>
            </section>

            {/* Available Videos List */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-space text-xl sm:text-2xl font-bold text-white">
                  Available Videos
                </h2>
                <Link
                  href="/watch"
                  className="inline-flex items-center gap-1 text-sm text-[#74CC1D] hover:underline"
                >
                  <span>Open Player</span>
                  <ArrowUpRight size={15} />
                </Link>
              </div>

              {videos.length === 0 ? (
                <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-6 text-center text-sm text-white/60">
                  No videos available right now. Check back soon.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {videos.map((v, idx) => (
                    <div
                      key={v.id}
                      className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-space text-lg font-semibold text-white">
                          Video #{idx + 1}
                        </span>
                        <span className="rounded-full bg-[#74CC1D] px-3 py-0.5 text-xs font-semibold text-black">
                          +₹{v.reward.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-white/60">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={13} className="text-[#74CC1D]" />
                          {formatTime(v.duration_seconds)}
                        </span>
                        <span>
                          {v.completed ? (
                            <span className="inline-flex items-center gap-1 text-[#74CC1D]">
                              <CheckCircle2 size={13} />
                              Completed
                            </span>
                          ) : (
                            "Unwatched"
                          )}
                        </span>
                      </div>

                      <Link
                        href="/watch"
                        className="w-full text-center rounded-xl border border-[#2C3640] bg-[#161616] hover:bg-[#74CC1D] hover:text-black hover:border-[#74CC1D] transition-colors py-2.5 text-sm font-medium"
                      >
                        {v.completed ? "Watch Again" : "Watch & Earn"}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* How It Works */}
        <section className="rounded-2xl border border-[#2C3640] bg-[#121212] p-6 space-y-4">
          <div className="flex items-center gap-2 text-white">
            <ShieldCheck size={18} className="text-[#74CC1D]" />
            <h2 className="font-actor text-lg font-bold">Earning Rules</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-white/70">
            <div className="rounded-xl border border-[#2C3640] bg-[#0c0c0c] p-4 space-y-1">
              <p className="font-semibold text-white">1. Play Full Video</p>
              <p className="text-xs text-white/60">
                Timer runs only while the video is actively playing.
              </p>
            </div>
            <div className="rounded-xl border border-[#2C3640] bg-[#0c0c0c] p-4 space-y-1">
              <p className="font-semibold text-white">2. 100% Completion</p>
              <p className="text-xs text-white/60">
                Rewards are credited only after the full duration is reached.
              </p>
            </div>
            <div className="rounded-xl border border-[#2C3640] bg-[#0c0c0c] p-4 space-y-1">
              <p className="font-semibold text-white">3. Instant Wallet</p>
              <p className="text-xs text-white/60">
                Earnings are calculated at ₹100/hr and added to your balance.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
