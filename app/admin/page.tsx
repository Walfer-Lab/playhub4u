

"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react"

interface AdminOffer {
  id: string
  title: string
  network: string
  category: string
  trackingUrlTemplate: string
  grossPayoutInr: number
  userRewardInr: number
  verificationTime: string
  isActive: boolean
}

interface AdminConversion {
  id: string
  clickId: string
  username: string
  userStatus: string
  userRiskScore: number
  offerTitle: string
  network: string
  grossPayoutInr: number
  expectedRewardInr: number
  creditedAmountInr: number
  status: string
  userProofRef: string | null
  rejectionReason: string | null
  createdAt: string
}

interface AdminWithdrawal {
  id: string
  username: string
  userStatus: string
  userRiskScore: number
  amountInr: number
  upiId: string
  status: string
  riskFlagged: boolean
  utrNumber: string | null
  createdAt: string
}

export default function AdminPage() {
  const [configured, setConfigured] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const [checking, setChecking] = useState(true)
  const [secretInput, setSecretInput] = useState("")
  const [authError, setAuthError] = useState("")
  const [tab, setTab] = useState<"conversions" | "withdrawals" | "offers">(
    "conversions"
  )

  const [offers, setOffers] = useState<AdminOffer[]>([])
  const [conversions, setConversions] = useState<AdminConversion[]>([])
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawal[]>([])
  const [bannerMsg, setBannerMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [grossOverrides, setGrossOverrides] = useState<Record<string, string>>(
    {}
  )
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({})
  const [siteOrigin, setSiteOrigin] = useState("https://playhub4u.win")

  // New Offer form state
  const [title, setTitle] = useState("")
  const [network, setNetwork] = useState("cuelinks")
  const [category, setCategory] = useState("Finance / App")
  const [trackingUrlTemplate, setTrackingUrlTemplate] = useState("")
  const [grossPayoutInr, setGrossPayoutInr] = useState("100")
  const [userRewardInr, setUserRewardInr] = useState("55")
  const [verificationTime, setVerificationTime] = useState("15 mins – 24 hrs")
  const [description, setDescription] = useState("")
  const [stepsText, setStepsText] = useState(
    "Tap Start Task and open the official partner page.\nSign up with fresh details on this same device.\nWait for partner confirmation (usually 15 mins – 24 hrs)."
  )

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview")
    if (res.status === 401) {
      setAuthenticated(false)
      return
    }
    if (!res.ok) return
    const data = await res.json()
    setOffers(data.offers || [])
    setConversions(data.conversions || [])
    setWithdrawals(data.withdrawals || [])
  }, [])

  useEffect(() => {
    let active = true
    fetch("/api/admin/auth")
      .then((r) => r.json())
      .then(async (data) => {
        if (!active) return
        setSiteOrigin(window.location.origin)
        setConfigured(Boolean(data.configured))
        setAuthenticated(Boolean(data.authenticated))
        if (data.authenticated) {
          await loadOverview()
        }
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [loadOverview])

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault()
    setAuthError("")
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: secretInput }),
    })
    const data = await res.json()
    if (!res.ok) {
      setAuthError(data?.error || "Authentication failed.")
      return
    }
    setSecretInput("")
    setAuthenticated(true)
    await loadOverview()
  }

  async function handleAdminLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" })
    setAuthenticated(false)
  }

  async function handleConversionAction(
    clickId: string,
    action: "approve" | "reject"
  ) {
    setBusyId(clickId)
    setBannerMsg(null)
    try {
      const overrideVal = grossOverrides[clickId]
        ? Number(grossOverrides[clickId])
        : undefined
      const res = await fetch("/api/admin/conversions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clickId,
          action,
          grossInr: overrideVal,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data?.error || "Failed to update conversion.",
        })
        return
      }
      setBannerMsg({
        type: "success",
        text:
          action === "approve"
            ? `Credited +₹${Number(data.creditedAmountInr).toFixed(2)} to user wallet.`
            : `Marked ${clickId} as rejected.`,
      })
      await loadOverview()
    } finally {
      setBusyId(null)
    }
  }

  async function handleWithdrawalAction(
    withdrawalId: string,
    action: "paid" | "rejected"
  ) {
    setBusyId(withdrawalId)
    setBannerMsg(null)
    try {
      const res = await fetch("/api/admin/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          withdrawalId,
          action,
          utrNumber: utrInputs[withdrawalId] || "",
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data?.error || "Could not settle withdrawal.",
        })
        return
      }
      setBannerMsg({
        type: "success",
        text:
          action === "paid"
            ? "Withdrawal marked paid and ledger updated."
            : "Withdrawal rejected and funds refunded atomically to user wallet.",
      })
      await loadOverview()
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateOffer(e: React.FormEvent) {
    e.preventDefault()
    setBannerMsg(null)
    setBusyId("create-offer")
    try {
      const res = await fetch("/api/admin/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          network,
          category,
          trackingUrlTemplate,
          grossPayoutInr: Number(grossPayoutInr),
          userRewardInr: Number(userRewardInr),
          verificationTime,
          description,
          stepsText,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data?.error || "Could not create offer.",
        })
        return
      }
      setTitle("")
      setTrackingUrlTemplate("")
      setDescription("")
      setBannerMsg({
        type: "success",
        text: `Published "${data.offer.title}" (+₹${data.offer.userRewardInr} user reward).`,
      })
      await loadOverview()
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleOffer(offerId: string, isActive: boolean) {
    setBusyId(offerId)
    try {
      await fetch("/api/admin/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId, isActive }),
      })
      await loadOverview()
    } finally {
      setBusyId(null)
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-400 flex items-center justify-center text-sm">
        Checking admin session...
      </div>
    )
  }

  if (!configured) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-xl border border-zinc-800 bg-[#111113] p-7 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-space font-bold text-lg">
            <AlertTriangle size={20} />
            <span>ADMIN_SECRET Not Configured</span>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed">
            To protect your verification &amp; payout console, set{" "}
            <code className="text-zinc-200 bg-zinc-900 px-1.5 py-0.5 rounded">
              ADMIN_SECRET
            </code>{" "}
            (at least 16 random characters) and{" "}
            <code className="text-zinc-200 bg-zinc-900 px-1.5 py-0.5 rounded">
              AFFILIATE_POSTBACK_SECRET
            </code>{" "}
            in <code className="text-zinc-200">.env</code> and your hosting
            Environment Variables.
          </p>
          <Link
            href="/home"
            className="inline-block rounded-lg bg-zinc-100 px-4 py-2 text-xs font-bold text-zinc-950"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100 flex items-center justify-center px-4">
        <form
          onSubmit={handleAdminLogin}
          className="max-w-md w-full rounded-xl border border-zinc-800 bg-[#111113] p-7 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h1 className="font-space text-lg font-bold text-zinc-50">
                Owner Verification Console
              </h1>
              <p className="text-xs text-zinc-400">
                Sign in with your ADMIN_SECRET key
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 py-3">
            <KeyRound size={16} className="text-zinc-500" />
            <input
              type="password"
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="Enter ADMIN_SECRET..."
              required
              className="w-full bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-600"
            />
          </div>

          {authError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-zinc-100 hover:bg-white py-3 text-xs font-bold uppercase tracking-wider text-zinc-950 cursor-pointer"
          >
            Unlock Console
          </button>
        </form>
      </div>
    )
  }

  const maxAllowedReward =
    Math.floor(Math.max(0, Number(grossPayoutInr || 0)) * 0.55 * 100) / 100
  const postbackTemplateUrl =
    network === "mylead"
      ? `${siteOrigin}/api/postback/mylead?token=YOUR_AFFILIATE_POSTBACK_SECRET&click_id=[ml_sub1]&tx_id=[transaction_id]&payout_usd=[payout]&status=[status]`
      : `${siteOrigin}/api/postback/${network === "earnkaro" || network === "custom" ? "affiliate" : network}?token=YOUR_AFFILIATE_POSTBACK_SECRET&click_id={subid}&tx_id={tx_id}&payout_inr={payout}&status=approved`

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 font-sans">
      <header className="border-b border-zinc-800 bg-[#09090b] sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck size={20} className="text-emerald-400" />
            <span className="font-space font-bold text-base text-zinc-50">
              playhub4u Admin
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111113] hover:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111113] hover:text-rose-400 px-3 py-1.5 text-xs font-semibold text-zinc-300 cursor-pointer"
            >
              <LogOut size={13} />
              <span>Lock</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "conversions",
                label: `Conversions (${conversions.length})`,
                icon: ClipboardCheck,
              },
              {
                id: "withdrawals",
                label: `UPI Withdrawals (${withdrawals.length})`,
                icon: Wallet,
              },
              {
                id: "offers",
                label: `Manage Offers (${offers.length})`,
                icon: Plus,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold border cursor-pointer transition-colors ${tab === item.id
                  ? "bg-zinc-100 text-zinc-950 border-zinc-100"
                  : "bg-[#111113] text-zinc-400 border-zinc-800 hover:text-zinc-100"
                  }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>

        {bannerMsg && (
          <p
            className={`rounded-lg border px-4 py-3 text-xs font-medium ${bannerMsg.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
          >
            {bannerMsg.text}
          </p>
        )}

        {tab === "conversions" && (
          <section className="rounded-xl border border-zinc-800 bg-[#111113] divide-y divide-zinc-800">
            {conversions.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No tracked task clicks yet.
              </div>
            ) : (
              conversions.map((c) => {
                const isOpen =
                  c.status === "clicked" || c.status === "pending_verification"
                return (
                  <div
                    key={c.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-space text-sm font-bold text-zinc-100">
                          {c.offerTitle}
                        </span>
                        <span className="rounded bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-300">
                          {c.network}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${c.status === "credited"
                            ? "bg-emerald-500/10 text-emerald-300"
                            : c.status === "rejected"
                              ? "bg-rose-500/10 text-rose-300"
                              : "bg-amber-500/10 text-amber-300"
                            }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">
                        User:{" "}
                        <strong className="text-zinc-200">@{c.username}</strong>{" "}
                        ({c.userStatus}, risk {c.userRiskScore}) • Gross: ₹
                        {c.grossPayoutInr.toFixed(2)} → User Share: ₹
                        {c.expectedRewardInr.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-zinc-500 font-mono">
                        clickId: {c.clickId}
                        {c.userProofRef
                          ? ` • User Ref Proof: ${c.userProofRef}`
                          : ""}
                      </p>
                    </div>

                    {isOpen && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="number"
                          step="0.01"
                          value={grossOverrides[c.clickId] ?? ""}
                          onChange={(e) =>
                            setGrossOverrides((prev) => ({
                              ...prev,
                              [c.clickId]: e.target.value,
                            }))
                          }
                          placeholder={`Gross ₹ (${c.grossPayoutInr})`}
                          className="w-32 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                        />
                        <button
                          type="button"
                          disabled={busyId === c.clickId}
                          onClick={() =>
                            void handleConversionAction(c.clickId, "approve")
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-zinc-950 cursor-pointer"
                        >
                          <CheckCircle2 size={13} />
                          <span>Approve &amp; Credit</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === c.clickId}
                          onClick={() =>
                            void handleConversionAction(c.clickId, "reject")
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-300 cursor-pointer"
                        >
                          <XCircle size={13} />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </section>
        )}

        {tab === "withdrawals" && (
          <section className="rounded-xl border border-zinc-800 bg-[#111113] divide-y divide-zinc-800">
            {withdrawals.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No withdrawal requests yet.
              </div>
            ) : (
              withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-space text-base font-bold text-emerald-400 tabular-nums">
                        ₹{w.amountInr.toFixed(2)}
                      </span>
                      <span className="font-mono text-xs text-zinc-200 bg-[#09090b] border border-zinc-800 px-2 py-0.5 rounded">
                        {w.upiId}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${w.status === "paid"
                          ? "bg-emerald-500/10 text-emerald-300"
                          : w.status === "rejected"
                            ? "bg-rose-500/10 text-rose-300"
                            : "bg-amber-500/10 text-amber-300"
                          }`}
                      >
                        {w.status}
                      </span>
                      {(w.riskFlagged || w.userStatus === "flagged") && (
                        <span className="rounded bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          RISK FLAG ({w.userRiskScore})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">
                      User:{" "}
                      <strong className="text-zinc-200">@{w.username}</strong> •
                      Status: {w.userStatus}
                      {w.utrNumber ? ` • UTR: ${w.utrNumber}` : ""}
                    </p>
                  </div>

                  {w.status === "pending_review" && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={utrInputs[w.id] || ""}
                        onChange={(e) =>
                          setUtrInputs((prev) => ({
                            ...prev,
                            [w.id]: e.target.value,
                          }))
                        }
                        placeholder="UPI UTR Number"
                        className="w-40 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyId === w.id}
                        onClick={() =>
                          void handleWithdrawalAction(w.id, "paid")
                        }
                        className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-zinc-950 cursor-pointer"
                      >
                        Mark Paid
                      </button>
                      <button
                        type="button"
                        disabled={busyId === w.id}
                        onClick={() =>
                          void handleWithdrawalAction(w.id, "rejected")
                        }
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-300 cursor-pointer"
                      >
                        Reject &amp; Refund
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {tab === "offers" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateOffer}
              className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-4"
            >
              <h2 className="font-space text-base font-bold text-zinc-100">
                Publish Affiliate / App Offer
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Open Kotak 811 Zero Account"
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    Network
                  </label>
                  <select
                    value={network}
                    onChange={(e) => setNetwork(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    <option value="cuelinks">Cuelinks</option>
                    <option value="vcommission">vCommission</option>
                    <option value="admitad">Admitad</option>
                    <option value="mylead">MyLead</option>
                    <option value="earnkaro">EarnKaro</option>
                    <option value="custom">Custom Affiliate</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    Your Gross Payout (₹)
                  </label>
                  <input
                    type="number"
                    min="2"
                    step="0.5"
                    required
                    value={grossPayoutInr}
                    onChange={(e) => setGrossPayoutInr(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    User Reward (Max ₹{maxAllowedReward.toFixed(2)})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={Math.max(1, maxAllowedReward)}
                    step="0.5"
                    required
                    value={userRewardInr}
                    onChange={(e) => setUserRewardInr(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                  Tracking URL (use {"{click_id}"} where subid goes)
                </label>
                <input
                  type="url"
                  required
                  value={trackingUrlTemplate}
                  onChange={(e) => setTrackingUrlTemplate(e.target.value)}
                  placeholder="https://links.cuelinks.com/...&subid={click_id}"
                  className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    Verification Time
                  </label>
                  <input
                    type="text"
                    value={verificationTime}
                    onChange={(e) => setVerificationTime(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Valid for new users only."
                    className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase text-zinc-400 block mb-1">
                  Steps (1 per line)
                </label>
                <textarea
                  rows={3}
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs text-zinc-100 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busyId === "create-offer"}
                className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-bold text-zinc-950 cursor-pointer"
              >
                {busyId === "create-offer" ? "Publishing..." : "Publish Offer"}
              </button>
            </form>

            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-space text-sm font-bold text-zinc-100">
                    S2S Postback URL Template
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      void navigator.clipboard.writeText(postbackTemplateUrl)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>Copy</span>
                  </button>
                </div>
                <p className="text-[11px] font-mono break-all text-zinc-400 bg-[#09090b] border border-zinc-800 rounded-lg p-3">
                  {postbackTemplateUrl}
                </p>
                <p className="text-[11px] text-zinc-500">
                  Set <code className="text-zinc-300">AFFILIATE_POSTBACK_SECRET</code>{" "}
                  in your environment variables and paste this postback URL in
                  your affiliate network dashboard.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-[#111113] divide-y divide-zinc-800">
                {offers.map((o) => (
                  <div
                    key={o.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-zinc-100">
                        {o.title}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {o.network} • Gross ₹{o.grossPayoutInr} → User ₹
                        {o.userRewardInr}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() =>
                        void handleToggleOffer(o.id, !o.isActive)
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer ${o.isActive
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-zinc-700 bg-zinc-900 text-zinc-400"
                        }`}
                    >
                      {o.isActive ? "Active" : "Paused"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
