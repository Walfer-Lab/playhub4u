"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Flame,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Send,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import SiteFooter from "@/components/SiteFooter"
import { collectDeviceFingerprint } from "@/lib/fingerprint"

interface OfferItem {
  id: string
  title: string
  network: string
  category: string
  description: string
  steps: string[]
  userRewardInr: number
  verificationTime: string
}

interface OfferClickItem {
  id: string
  clickId: string
  offerId: string
  offerTitle: string
  network: string
  expectedRewardInr: number
  creditedAmountInr: number
  status: "clicked" | "pending_verification" | "credited" | "rejected"
  userProofRef: string | null
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function OffersPage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [balance, setBalance] = useState<number>(0)
  const [offers, setOffers] = useState<OfferItem[]>([])
  const [clicks, setClicks] = useState<OfferClickItem[]>([])
  const [loading, setLoading] = useState(true)
  const [startingOfferId, setStartingOfferId] = useState<string | null>(null)
  const [lastLaunched, setLastLaunched] = useState<{
    title: string
    clickId: string
    url: string
  } | null>(null)
  const [proofInputs, setProofInputs] = useState<Record<string, string>>({})
  const [submittingProofId, setSubmittingProofId] = useState<string | null>(
    null
  )
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const loadData = useCallback(async () => {
    const [meRes, offersRes] = await Promise.all([
      fetch("/api/me"),
      fetch("/api/offers"),
    ])

    if (meRes.status === 401 || offersRes.status === 401) {
      router.push("/login")
      return
    }

    const [meData, offersData] = await Promise.all([
      meRes.json(),
      offersRes.json(),
    ])

    if (meData?.user) {
      setUsername(meData.user.username || null)
      setBalance(Number(meData.user.balance || 0))
    }
    if (Array.isArray(offersData?.offers)) {
      setOffers(offersData.offers)
    }
    if (Array.isArray(offersData?.clicks)) {
      setClicks(offersData.clicks)
    }
  }, [router])

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/me"), fetch("/api/offers")])
      .then(async ([meRes, offersRes]) => {
        if (!active) return
        if (meRes.status === 401 || offersRes.status === 401) {
          router.push("/login")
          return
        }
        const [meData, offersData] = await Promise.all([
          meRes.json(),
          offersRes.json(),
        ])
        if (!active) return
        if (meData?.user) {
          setUsername(meData.user.username || null)
          setBalance(Number(meData.user.balance || 0))
        }
        if (Array.isArray(offersData?.offers)) {
          setOffers(offersData.offers)
        }
        if (Array.isArray(offersData?.clicks)) {
          setClicks(offersData.clicks)
        }
      })
      .catch(() => {
        if (active) {
          setFeedback({
            type: "error",
            text: "Could not load partner tasks. Please refresh.",
          })
        }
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

  async function handleStartOffer(offer: OfferItem) {
    setFeedback(null)
    setStartingOfferId(offer.id)

    try {
      const fp = await collectDeviceFingerprint()
      const res = await fetch("/api/offers/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId: offer.id, fp }),
      })
      const data = await res.json()

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data?.error || "Could not start this task.",
        })
        return
      }

      setLastLaunched({
        title: offer.title,
        clickId: data.clickId,
        url: data.redirectUrl,
      })

      const win = window.open(
        data.redirectUrl,
        "_blank",
        "noopener,noreferrer"
      )
      if (!win) {
        setFeedback({
          type: "success",
          text: `Task tracking started (${data.clickId}). Tap "Open Partner Link" below if your browser blocked the popup.`,
        })
      } else {
        setFeedback({
          type: "success",
          text: `Tracking active (${data.clickId}). Complete the task on the opened page, then return here.`,
        })
      }

      await loadData()
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while starting offer tracking.",
      })
    } finally {
      setStartingOfferId(null)
    }
  }

  async function handleSubmitProof(clickId: string) {
    const proofRef = (proofInputs[clickId] || "").trim()
    if (proofRef.length < 3) {
      setFeedback({
        type: "error",
        text: "Enter your Order ID or registration reference (min 3 characters).",
      })
      return
    }

    setSubmittingProofId(clickId)
    setFeedback(null)

    try {
      const res = await fetch("/api/offers/proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clickId, proofRef }),
      })
      const data = await res.json()

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data?.error || "Could not submit verification reference.",
        })
        return
      }

      setFeedback({
        type: "success",
        text: `Reference saved for ${clickId}. It will be credited once the partner confirms it.`,
      })
      await loadData()
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while saving reference.",
      })
    } finally {
      setSubmittingProofId(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-300 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <RefreshCw size={16} className="animate-spin text-emerald-400" />
          <span>Loading partner tasks...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 font-sans flex flex-col">
      <AppHeader
        username={username}
        balance={balance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Header */}
        <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="font-space text-2xl sm:text-3xl font-bold text-zinc-50">
                Partner Tasks &amp; Offers
              </h1>
              <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                Live
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400">
              Complete verified app installs &amp; sign-ups via trusted Indian
              partners. Zero surveys required.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-zinc-800 bg-[#111113] hover:bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 cursor-pointer transition-colors"
          >
            <RefreshCw size={13} className="text-emerald-400" />
            <span>Refresh Status</span>
          </button>
        </div>

        {/* Simple 3-Step User Guide */}
        <section className="animate-enter-delay-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              step: "Step 1",
              title: "Tap Start Task",
              desc: "We assign your link a unique tracking ID automatically.",
            },
            {
              step: "Step 2",
              title: "Finish on Same Device",
              desc: "Register or install using this same browser with no VPN or adblock.",
            },
            {
              step: "Step 3",
              title: "Verified & Credited",
              desc: "Once the partner confirms completion, your ₹ reward credits to Wallet.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-zinc-800 bg-[#111113] p-4 space-y-1"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                {item.step}
              </span>
              <h2 className="font-space text-sm font-bold text-zinc-100">
                {item.title}
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </section>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              feedback.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>

            {lastLaunched && feedback.type === "success" && (
              <a
                href={lastLaunched.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-zinc-950 shrink-0"
              >
                <span>Open Partner Link</span>
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        )}

        {/* Active Offers List */}
        <section className="animate-enter-delay-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-space text-lg font-bold text-zinc-100">
              Available Tasks ({offers.length})
            </h2>
            <span className="text-xs text-zinc-500 inline-flex items-center gap-1">
              <ShieldCheck size={13} className="text-emerald-400" />
              No VPN • 1 user per offer
            </span>
          </div>

          {offers.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-[#111113] p-8 text-center space-y-3.5">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-400">
                <Flame size={20} />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="font-space text-base font-bold text-zinc-100">
                  New Partner Tasks Rolling Out
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  Fresh Indian affiliate &amp; app-install tasks are being added
                  right now. Until then, don&apos;t miss your daily check-in
                  streak rewards!
                </p>
              </div>
              <Link
                href="/home#daily-checkin"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors"
              >
                <Flame size={14} />
                <span>Claim Daily Check-in Bonus</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {offers.map((offer) => (
                <div
                  key={offer.id}
                  className="rounded-xl border border-zinc-800 bg-[#111113] p-5 flex flex-col justify-between gap-4 hover:border-zinc-700 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-zinc-800 bg-[#09090b] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                            {offer.category}
                          </span>
                          <span className="text-[11px] text-zinc-500 inline-flex items-center gap-1">
                            <Clock size={11} />
                            {offer.verificationTime}
                          </span>
                        </div>
                        <h3 className="font-space text-base font-bold text-zinc-50">
                          {offer.title}
                        </h3>
                      </div>

                      <span className="inline-flex items-center gap-0.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-space text-sm font-bold text-emerald-400 tabular-nums shrink-0">
                        +<IndianRupee size={12} />
                        {offer.userRewardInr.toFixed(2)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {offer.description}
                    </p>

                    <ol className="space-y-1.5 rounded-lg border border-zinc-800 bg-[#09090b] p-3 text-xs text-zinc-300">
                      {offer.steps.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-[11px] font-bold text-emerald-400 mt-0.5">
                            {idx + 1}.
                          </span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <button
                    type="button"
                    disabled={startingOfferId === offer.id}
                    onClick={() => void handleStartOffer(offer)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50 py-2.5 text-xs font-bold text-zinc-950 cursor-pointer transition-all"
                  >
                    <span>
                      {startingOfferId === offer.id
                        ? "Preparing Tracked Link..."
                        : `Start Task (+₹${offer.userRewardInr.toFixed(2)})`}
                    </span>
                    <ExternalLink size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* My Task Tracker */}
        <section className="animate-enter-delay-3 rounded-xl border border-zinc-800 bg-[#111113] overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck size={16} className="text-emerald-400" />
              <h2 className="font-space text-sm font-bold text-zinc-100">
                My Task Tracker ({clicks.length})
              </h2>
            </div>
            <span className="text-[11px] text-zinc-500">
              Automatic &amp; Partner-Verified Log
            </span>
          </div>

          {clicks.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No tasks started yet. Tap Start Task on any offer above to begin
              tracking.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800">
              {clicks.map((c) => {
                const statusBadge =
                  c.status === "credited"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : c.status === "rejected"
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-300"

                const statusLabel =
                  c.status === "credited"
                    ? "Verified & Credited"
                    : c.status === "pending_verification"
                      ? "Pending Verification"
                      : c.status === "rejected"
                        ? "Rejected"
                        : "Clicked • Waiting"

                const canAddProof =
                  c.status === "clicked" ||
                  (c.status === "pending_verification" && !c.userProofRef)

                return (
                  <div
                    key={c.id}
                    className="p-4 sm:px-5 space-y-3 hover:bg-zinc-900/40 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-space text-sm font-bold text-zinc-100">
                            {c.offerTitle}
                          </p>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusBadge}`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 font-mono">
                          ID: {c.clickId} • {formatShortDate(c.createdAt)} IST
                          {c.userProofRef ? ` • Ref: ${c.userProofRef}` : ""}
                        </p>
                        {c.rejectionReason && (
                          <p className="text-xs text-rose-400">
                            Reason: {c.rejectionReason}
                          </p>
                        )}
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p
                          className={`font-space text-sm font-bold tabular-nums ${
                            c.status === "credited"
                              ? "text-emerald-400"
                              : c.status === "rejected"
                                ? "text-zinc-500 line-through"
                                : "text-zinc-300"
                          }`}
                        >
                          +₹
                          {(c.status === "credited"
                            ? c.creditedAmountInr
                            : c.expectedRewardInr
                          ).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    {canAddProof && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={proofInputs[c.clickId] || ""}
                          onChange={(e) =>
                            setProofInputs((prev) => ({
                              ...prev,
                              [c.clickId]: e.target.value,
                            }))
                          }
                          placeholder="Already finished? Enter Order / Registration ID (optional)"
                          maxLength={64}
                          className="flex-1 rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-zinc-500 placeholder:text-zinc-600"
                        />
                        <button
                          type="button"
                          disabled={submittingProofId === c.clickId}
                          onClick={() => void handleSubmitProof(c.clickId)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 cursor-pointer disabled:opacity-50"
                        >
                          <Send size={11} />
                          <span>
                            {submittingProofId === c.clickId
                              ? "Saving..."
                              : "Submit Ref ID"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
