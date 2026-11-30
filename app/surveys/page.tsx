"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Gift,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import SiteFooter from "@/components/SiteFooter"

interface UserProfile {
  id: string
  username: string
  balance: number
  surveys_completed: number
  total_earned: number
}

interface NativeSurvey {
  id: string
  provider: "cpx" | "bitlabs"
  title: string
  category: string
  minutes: number
  rating: number
  rewardInr: number
  clickUrl: string
  isHot?: boolean
}

interface ProviderWall {
  id: "cpx" | "bitlabs" | "torox" | "ayet"
  name: string
  kind: "survey" | "offerwall"
  badge: string
  description: string
  configured: boolean
  iframeUrl: string | null
  envHint: string
}

interface SurveyTransaction {
  id: string
  provider: string
  offer_name: string
  task_type: string
  user_reward_inr: number
  status: "completed" | "reversed"
  created_at: string
}

interface LiveFeedItem {
  id: string
  user: string
  provider: string
  offerName: string
  amountInr: number
  createdAt: string
}

interface StreakInfo {
  claimedToday: boolean
  currentStreak: number
  nextStreakDay: number
  nextReward: number
  rewards: number[]
}

const SAMPLE_SURVEYS: NativeSurvey[] = [
  {
    id: "sample-1",
    provider: "cpx",
    title: "Consumer Electronics & Smartphone Usage",
    category: "Tech & Gadgets",
    minutes: 7,
    rating: 4.8,
    rewardInr: 24.5,
    clickUrl: "#preview",
    isHot: true,
  },
  {
    id: "sample-2",
    provider: "bitlabs",
    title: "UPI & Digital Banking Preferences",
    category: "Finance",
    minutes: 5,
    rating: 4.6,
    rewardInr: 18.0,
    clickUrl: "#preview",
  },
  {
    id: "sample-3",
    provider: "cpx",
    title: "Online Food Delivery Habits",
    category: "Lifestyle",
    minutes: 4,
    rating: 4.5,
    rewardInr: 12.25,
    clickUrl: "#preview",
  },
  {
    id: "sample-4",
    provider: "bitlabs",
    title: "Streaming & Mobile Gaming Feedback",
    category: "Entertainment",
    minutes: 10,
    rating: 4.9,
    rewardInr: 36.0,
    clickUrl: "#preview",
    isHot: true,
  },
]

type TabId = "cards" | "cpx" | "bitlabs" | "offerwalls"

export default function SurveysPage() {
  const router = useRouter()
  const [user, setUser] = useState<UserProfile | null>(null)
  const [walls, setWalls] = useState<ProviderWall[]>([])
  const [nativeSurveys, setNativeSurveys] = useState<NativeSurvey[]>([])
  const [liveProviders, setLiveProviders] = useState<string[]>([])
  const [history, setHistory] = useState<SurveyTransaction[]>([])
  const [liveFeed, setLiveFeed] = useState<LiveFeedItem[]>([])
  const [streak, setStreak] = useState<StreakInfo | null>(null)

  const [activeTab, setActiveTab] = useState<TabId>("cards")
  const [selectedOfferwall, setSelectedOfferwall] = useState<"torox" | "ayet">(
    "torox"
  )
  const [showSamplePreview, setShowSamplePreview] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [claimingStreak, setClaimingStreak] = useState(false)
  const [streakMessage, setStreakMessage] = useState("")
  const [copiedPostback, setCopiedPostback] = useState<string | null>(null)

  const fetchSurveyPayload = useCallback(async () => {
    const [meRes, surveysRes] = await Promise.all([
      fetch("/api/me"),
      fetch("/api/surveys"),
    ])

    if (meRes.status === 401 || surveysRes.status === 401) {
      router.push("/login")
      return null
    }

    const [meData, surveysData] = await Promise.all([
      meRes.json(),
      surveysRes.json(),
    ])

    return { meData, surveysData }
  }, [router])

  const applyPayload = useCallback(
    (
      payload: {
        meData: { user?: UserProfile | null }
        surveysData: {
          walls?: ProviderWall[]
          nativeSurveys?: NativeSurvey[]
          liveProviders?: string[]
          history?: SurveyTransaction[]
          liveFeed?: LiveFeedItem[]
          streak?: StreakInfo | null
        }
      } | null
    ) => {
      if (!payload) return
      setUser(payload.meData.user || null)
      setWalls(payload.surveysData.walls || [])
      setNativeSurveys(payload.surveysData.nativeSurveys || [])
      setLiveProviders(payload.surveysData.liveProviders || [])
      setHistory(payload.surveysData.history || [])
      setLiveFeed(payload.surveysData.liveFeed || [])
      setStreak(payload.surveysData.streak || null)
    },
    []
  )

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      try {
        const payload = await fetchSurveyPayload()
        applyPayload(payload)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [applyPayload, fetchSurveyPayload]
  )

  useEffect(() => {
    let active = true
    fetchSurveyPayload()
      .then((payload) => {
        if (!active) return
        applyPayload(payload)
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyPayload, fetchSurveyPayload])

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  async function handleClaimStreak() {
    if (!streak || streak.claimedToday || claimingStreak) return
    setClaimingStreak(true)
    setStreakMessage("")

    try {
      const res = await fetch("/api/streak", { method: "POST" })
      const data = await res.json()
      if (!res.ok) {
        setStreakMessage(data.error || "Could not claim bonus.")
      } else {
        setStreakMessage(
          `Claimed Day ${data.streakDay} bonus (+₹${Number(data.rewardInr).toFixed(2)})!`
        )
        await loadData(true)
      }
    } catch {
      setStreakMessage("Network error claiming bonus.")
    } finally {
      setClaimingStreak(false)
    }
  }

  async function copyPostbackUrl(provider: string) {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://playhub4u.win"
    await navigator.clipboard.writeText(`${origin}/api/postback/${provider}`)
    setCopiedPostback(provider)
    setTimeout(() => setCopiedPostback(null), 2000)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-300 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <RefreshCw size={16} className="animate-spin text-indigo-400" />
          <span>Loading surveys &amp; offerwalls...</span>
        </div>
      </div>
    )
  }

  const cpxWall = walls.find((w) => w.id === "cpx")
  const bitlabsWall = walls.find((w) => w.id === "bitlabs")
  const offerwalls = walls.filter((w) => w.kind === "offerwall")
  const activeOfferwall =
    offerwalls.find((w) => w.id === selectedOfferwall) || offerwalls[0]

  const displayedSurveys =
    nativeSurveys.length > 0
      ? nativeSurveys
      : showSamplePreview
        ? SAMPLE_SURVEYS
        : []

  const hasAnyLiveProvider = liveProviders.length > 0

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        onLogout={handleLogout}
      />

      {/* Live Payout Marquee */}
      <div className="border-b border-slate-800/80 bg-[#0E131D] overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 shrink-0 rounded-full bg-emerald-500/15 border border-emerald-500/25 px-3 py-0.5 text-[11px] font-bold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live Payouts
          </span>

          {liveFeed.length === 0 ? (
            <span className="text-slate-400 truncate">
              Complete any survey or offer below — verified Server-to-Server
              rewards credit directly to your UPI wallet.
            </span>
          ) : (
            <div className="flex-1 overflow-hidden">
              <div className="animate-marquee gap-3">
                {[...liveFeed, ...liveFeed].map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="inline-flex items-center gap-1.5 shrink-0 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1 text-[11px]"
                  >
                    <span className="text-slate-200 font-semibold">
                      {item.user}
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="text-slate-400 truncate max-w-[140px]">
                      {item.offerName}
                    </span>
                    <span className="font-space font-bold text-emerald-400 tabular-nums">
                      +₹{item.amountInr.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Page Header */}
        <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                Surveys &amp; Offerwalls
              </h1>
              <span className="rounded-full bg-indigo-500/15 border border-indigo-500/25 px-3 py-0.5 text-[11px] font-bold text-indigo-300">
                55% Revenue Share
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400">
              Share feedback, test apps, and earn verified rewards credited via
              Server-to-Server postbacks.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#111827] hover:bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 cursor-pointer transition-all"
            >
              <RefreshCw
                size={13}
                className={
                  refreshing ? "animate-spin text-indigo-400" : "text-indigo-400"
                }
              />
              <span>{refreshing ? "Refreshing" : "Refresh"}</span>
            </button>
            <Link
              href="/withdraw"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-all"
            >
              <IndianRupee size={13} strokeWidth={2.5} />
              <span>Withdraw (₹50 Min)</span>
            </Link>
          </div>
        </div>

        {/* 7-Day Check-In Streak Card */}
        {streak && (
          <section className="animate-enter-delay-1 rounded-2xl border border-slate-800 bg-[#111827] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-300">
                  <Flame size={20} />
                </div>
                <div>
                  <h2 className="font-space text-base font-bold text-slate-100">
                    7-Day Check-In Streak
                  </h2>
                  <p className="text-xs text-slate-400">
                    Current streak:{" "}
                    <strong className="text-indigo-400">
                      {streak.currentStreak} day
                      {streak.currentStreak === 1 ? "" : "s"}
                    </strong>{" "}
                    — claim daily bonuses up to ₹3.00 on Day 7.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClaimStreak}
                disabled={streak.claimedToday || claimingStreak}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                  streak.claimedToday
                    ? "border border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed"
                    : "bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] text-white shadow-sm cursor-pointer"
                }`}
              >
                {streak.claimedToday ? (
                  <>
                    <CheckCircle2 size={14} className="text-emerald-400" />
                    <span>Claimed Today</span>
                  </>
                ) : (
                  <>
                    <Gift size={14} />
                    <span>
                      {claimingStreak
                        ? "Claiming..."
                        : `Claim Day ${streak.nextStreakDay} (+₹${streak.nextReward.toFixed(2)})`}
                    </span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {streak.rewards.map((reward, idx) => {
                const day = idx + 1
                const completed = day <= streak.currentStreak
                const isNext =
                  !streak.claimedToday && day === streak.nextStreakDay
                return (
                  <div
                    key={day}
                    className={`rounded-xl border p-2.5 text-center transition-all duration-200 ${
                      completed
                        ? "border-emerald-500/30 bg-emerald-500/10"
                        : isNext
                          ? "border-indigo-500/50 bg-indigo-500/15"
                          : "border-slate-800 bg-[#0B0F17] opacity-70"
                    }`}
                  >
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Day {day}
                    </span>
                    <span
                      className={`font-space text-xs sm:text-sm font-bold tabular-nums ${
                        completed ? "text-emerald-300" : "text-slate-100"
                      }`}
                    >
                      ₹{reward.toFixed(2)}
                    </span>
                  </div>
                )
              })}
            </div>

            {streakMessage && (
              <p className="animate-pop rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300">
                {streakMessage}
              </p>
            )}
          </section>
        )}

        {/* Segmented Provider Tabs */}
        <div
          role="tablist"
          aria-label="Earning methods"
          className="animate-enter-delay-2 inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-[#111827] p-1.5"
        >
          {[
            {
              id: "cards" as const,
              label: "Quick Surveys",
              icon: Sparkles,
              count: nativeSurveys.length,
            },
            {
              id: "cpx" as const,
              label: "CPX Research",
              icon: ClipboardList,
              live: cpxWall?.configured,
            },
            {
              id: "bitlabs" as const,
              label: "BitLabs",
              icon: Zap,
              live: bitlabsWall?.configured,
            },
            {
              id: "offerwalls" as const,
              label: "App Offerwalls",
              icon: Gift,
              live: offerwalls.some((w) => w.configured),
            },
          ].map((tab) => {
            const Icon = tab.icon
            const selected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={selected}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-all duration-200 ${
                  selected
                    ? "bg-indigo-500 text-white shadow-sm"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && tab.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      selected
                        ? "bg-white/20 text-white"
                        : "bg-indigo-500/20 text-indigo-300"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.live && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      selected ? "bg-emerald-300" : "bg-emerald-400"
                    }`}
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* TAB 1: Native Quick Surveys */}
        {activeTab === "cards" && (
          <section className="space-y-4 animate-pop">
            {!hasAnyLiveProvider && (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertCircle
                      size={18}
                      className="text-amber-400 shrink-0 mt-0.5"
                    />
                    <div className="space-y-1">
                      <h3 className="font-space text-sm font-bold text-slate-100">
                        Connect CPX Research or BitLabs Keys to Go Live
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Add{" "}
                        <code className="rounded bg-slate-900 px-1.5 py-0.5 border border-slate-700 text-amber-300">
                          CPX_APP_ID
                        </code>{" "}
                        +{" "}
                        <code className="rounded bg-slate-900 px-1.5 py-0.5 border border-slate-700 text-amber-300">
                          CPX_SECRET
                        </code>{" "}
                        or{" "}
                        <code className="rounded bg-slate-900 px-1.5 py-0.5 border border-slate-700 text-amber-300">
                          BITLABS_TOKEN
                        </code>{" "}
                        in your <code>.env</code> to load real paying surveys.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSamplePreview((prev) => !prev)}
                    className="shrink-0 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
                  >
                    {showSamplePreview
                      ? "Hide Sample Layout"
                      : "Preview Sample Cards"}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-amber-500/15">
                  {["cpx", "bitlabs", "torox", "ayet"].map((prov) => (
                    <div
                      key={prov}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B0F17] px-3 py-2 text-[11px]"
                    >
                      <span className="text-slate-300 font-mono truncate">
                        /api/postback/{prov}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyPostbackUrl(prov)}
                        className="inline-flex items-center gap-1 font-semibold text-indigo-400 hover:underline shrink-0 cursor-pointer"
                      >
                        {copiedPostback === prov ? (
                          <>
                            <Check size={12} className="text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>Copy Postback</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {displayedSurveys.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#111827] p-10 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-300">
                  <ClipboardList size={22} />
                </div>
                <p className="font-space text-base font-bold text-slate-100">
                  {hasAnyLiveProvider
                    ? "No surveys matched right now"
                    : "Survey feed is waiting for provider keys"}
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {hasAnyLiveProvider
                    ? "Try switching to the CPX Research, BitLabs, or App Offerwalls tabs for more tasks."
                    : "Click 'Preview Sample Cards' above to inspect the live survey card layout."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {displayedSurveys.map((survey) => {
                  const isSample = survey.clickUrl === "#preview"
                  return (
                    <div
                      key={survey.id}
                      className="rounded-2xl border border-slate-800 bg-[#111827] hover:border-indigo-500/50 hover:-translate-y-1 p-5 flex flex-col justify-between gap-4 transition-all duration-200"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                            {survey.provider}
                          </span>
                          {survey.isHot ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/25 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                              <Flame size={10} />
                              High Pay
                            </span>
                          ) : isSample ? (
                            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-400">
                              Preview
                            </span>
                          ) : null}
                        </div>

                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-indigo-400">
                            {survey.category}
                          </p>
                          <h3 className="font-space text-sm font-bold text-slate-100 leading-snug line-clamp-2">
                            {survey.title}
                          </h3>
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} />
                            {survey.minutes} min
                          </span>
                          <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                            <Star size={12} fill="currentColor" />
                            {survey.rating.toFixed(1)}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                            Payout
                          </span>
                          <span className="font-space text-lg font-bold text-emerald-400 tabular-nums">
                            ₹{survey.rewardInr.toFixed(2)}
                          </span>
                        </div>

                        {isSample ? (
                          <button
                            type="button"
                            disabled
                            className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-[11px] font-bold text-slate-500 cursor-not-allowed"
                          >
                            Sample
                          </button>
                        ) : (
                          <a
                            href={survey.clickUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-500 hover:bg-indigo-600 px-3.5 py-2 text-[11px] font-bold text-white shadow-sm transition-colors"
                          >
                            <span>Start</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2 & 3: CPX / BitLabs Iframe Walls */}
        {(activeTab === "cpx" || activeTab === "bitlabs") && (
          <div className="animate-pop">
            <ProviderIframePanel
              wall={activeTab === "cpx" ? cpxWall : bitlabsWall}
            />
          </div>
        )}

        {/* TAB 4: Offerwalls (ToroX & AyeT) */}
        {activeTab === "offerwalls" && (
          <section className="space-y-4 animate-pop">
            <div className="flex flex-wrap gap-2">
              {offerwalls.map((wall) => (
                <button
                  key={wall.id}
                  type="button"
                  onClick={() =>
                    setSelectedOfferwall(wall.id as "torox" | "ayet")
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-all ${
                    activeOfferwall?.id === wall.id
                      ? "bg-indigo-500 text-white shadow-sm"
                      : "border border-slate-800 bg-[#111827] text-slate-400 hover:text-slate-100"
                  }`}
                >
                  {wall.name} ({wall.badge})
                </button>
              ))}
            </div>

            <ProviderIframePanel wall={activeOfferwall} />
          </section>
        )}

        {/* Bottom 2-Col: Recent Earnings + Anti-Fraud Rules */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-enter-delay-3">
          <section className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-space text-base font-bold text-slate-100">
                Your Recent Survey &amp; Bonus Credits
              </h2>
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
                {history.length} recent
              </span>
            </div>

            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No completed surveys or bonuses yet. Claim your Day 1 check-in
                streak above or start a survey!
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {history.map((tx) => (
                  <div
                    key={tx.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-space text-sm font-bold text-slate-100 truncate">
                        {tx.offer_name}
                      </p>
                      <p className="text-[11px] text-slate-400 uppercase tracking-wider">
                        {tx.provider} • {tx.task_type} •{" "}
                        {new Date(tx.created_at).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`font-space text-sm font-bold tabular-nums ${
                          tx.status === "reversed"
                            ? "text-rose-400 line-through"
                            : "text-emerald-400"
                        }`}
                      >
                        {tx.status === "reversed" ? "-" : "+"}₹
                        {tx.user_reward_inr.toFixed(2)}
                      </span>
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                        {tx.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={17} className="text-indigo-400" />
              <h2 className="font-space text-sm font-bold uppercase tracking-wider text-slate-200">
                Quality &amp; Payout Rules
              </h2>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-400 leading-relaxed">
              <li>
                • <strong className="text-slate-100">No VPNs or Proxies:</strong>{" "}
                Survey networks block mismatched IP/geo traffic.
              </li>
              <li>
                • <strong className="text-slate-100">Answer Honestly:</strong>{" "}
                Speeding through surveys triggers advertiser reversals.
              </li>
              <li>
                • <strong className="text-slate-100">Verified Credits:</strong>{" "}
                All payouts arrive via encrypted S2S postbacks (typically
                within 1–5 minutes of completion).
              </li>
              <li>
                • <strong className="text-slate-100">UPI Minimum:</strong>{" "}
                Withdraw starting at ₹50.00 directly to your UPI ID.
              </li>
            </ul>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}

function ProviderIframePanel({ wall }: { wall?: ProviderWall }) {
  if (!wall) return null

  if (!wall.configured || !wall.iframeUrl) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#111827] p-10 text-center space-y-3">
        <p className="font-space text-lg font-bold text-slate-100">
          {wall.name}
        </p>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          {wall.description}
        </p>
        <div className="inline-block rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
          Set <code>{wall.envHint}</code> in <code>.env</code> to activate this
          wall.
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#111827] overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
        <div>
          <h3 className="font-space text-sm font-bold text-slate-100">
            {wall.name}
          </h3>
          <p className="text-[11px] text-slate-400">{wall.badge}</p>
        </div>
        <a
          href={wall.iframeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition-colors"
        >
          <span>Open Fullscreen</span>
          <ExternalLink size={12} className="text-indigo-400" />
        </a>
      </div>

      <iframe
        src={wall.iframeUrl}
        title={wall.name}
        className="w-full h-[640px] bg-[#0B0F17]"
        allow="clipboard-write"
      />
    </div>
  )
}
