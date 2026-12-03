"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Gamepad2,
  IndianRupee,
  Lock,
  Wallet,
} from "lucide-react"
import SiteFooter from "@/components/SiteFooter"
import { collectDeviceFingerprint } from "@/lib/fingerprint"

interface Withdrawal {
  id: string
  amount: number
  upi_id: string
  status: string
  created_at: string
}

export default function WithdrawPage() {
  const router = useRouter()
  const [balance, setBalance] = useState(0)
  const [minWithdrawal, setMinWithdrawal] = useState(50)
  const [withdrawalsLocked, setWithdrawalsLocked] = useState(true)
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [upiId, setUpiId] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetch("/api/withdraw")
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login")
          return
        }
        const data = await res.json()
        setBalance(data.balance || 0)
        setMinWithdrawal(data.minWithdrawal || 50)
        setWithdrawalsLocked(data.withdrawalsLocked ?? true)
        setWithdrawals(data.withdrawals || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [router])

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setSuccess("")
    setSubmitting(true)

    try {
      const fp = await collectDeviceFingerprint()
      const res = await fetch("/api/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upiId, fp }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Withdrawal failed.")
        setSubmitting(false)
        return
      }

      setBalance(0)
      setWithdrawals((prev) => [data.withdrawal, ...prev])
      setUpiId("")
      setSuccess("Withdrawal request submitted! Verification usually takes 24h.")
      setSubmitting(false)
    } catch {
      setError("Network error. Please try again.")
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-400 font-sans flex items-center justify-center">
        <p className="text-sm font-medium">Loading wallet...</p>
      </div>
    )
  }

  const canWithdraw = balance >= minWithdrawal
  const remaining = Math.max(0, minWithdrawal - balance)
  const progressPct = Math.min(100, Math.round((balance / minWithdrawal) * 100))

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 sm:px-6 py-3.5 bg-[#060913]/90 backdrop-blur-xl border-b border-amber-500/15">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-amber-300 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </Link>
        <span className="font-space font-bold text-base text-slate-50">
          UPI Wallet
        </span>
        <Link
          href="/history"
          className="text-xs font-bold text-slate-300 hover:text-amber-300 transition-colors"
        >
          History
        </Link>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-7 pb-10 space-y-5">
        {/* Balance Card */}
        <section className="animate-enter rounded-2xl border border-amber-500/20 casino-card casino-stage-surface p-6 space-y-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>Available Balance</span>
            <Wallet size={16} className="text-amber-400" />
          </div>

          <div className="flex items-baseline gap-1">
            <IndianRupee size={24} className="text-amber-400" />
            <span className="font-space text-4xl font-bold tabular-nums text-slate-50">
              {balance.toFixed(2)}
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="h-2 w-full rounded-full bg-slate-800/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 flex items-center justify-between">
              <span>
                Minimum withdrawal:{" "}
                <strong className="text-slate-100 tabular-nums">
                  ₹{minWithdrawal.toFixed(2)}
                </strong>
              </span>
              <span className="text-amber-300 font-bold tabular-nums">
                {progressPct}%
              </span>
            </p>
          </div>
        </section>

        {/* Withdraw Form or Beta Lock Notice */}
        <section className="animate-enter-delay-1 rounded-2xl border border-amber-500/20 casino-card p-6 space-y-4">
          {withdrawalsLocked ? (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.2)]">
                <Lock size={22} />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Locked During Beta Phase
                </span>
                <h2 className="font-space text-lg font-bold text-slate-50">
                  Withdrawals Unlock at Official Launch
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
                  UPI withdrawals are temporarily locked while playhub4u is in
                  Beta. Play with your credited funds, grow your wallet
                  balance, and withdraw your eligible winnings once we launch.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Link
                  href="/games"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.24)] transition-all"
                >
                  <Gamepad2 size={14} />
                  <span>Play Games &amp; Collect</span>
                </Link>
                <Link
                  href="/home"
                  className="inline-block rounded-xl border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-4 py-2.5 text-xs font-bold text-slate-200 transition-colors"
                >
                  Back to Dashboard
                </Link>
              </div>
            </div>
          ) : canWithdraw ? (
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  UPI ID
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  required
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3.5 py-3 text-sm text-slate-100 outline-none focus:border-amber-400 placeholder:text-slate-600 transition-colors"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </p>
              )}

              {success && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
              >
                {submitting
                  ? "Submitting..."
                  : `Withdraw ₹${balance.toFixed(2)} via UPI`}
              </button>
            </form>
          ) : (
            <div className="space-y-3.5 text-center py-2">
              <p className="text-sm text-slate-400">
                You need{" "}
                <span className="font-space font-bold text-amber-300 tabular-nums">
                  ₹{remaining.toFixed(2)}
                </span>{" "}
                more to unlock ₹{minWithdrawal} UPI withdrawals.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/games"
                  className="inline-block rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors"
                >
                  Play Games
                </Link>
                <Link
                  href="/home#daily-checkin"
                  className="inline-block rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-4 py-2.5 text-xs font-bold text-slate-200 transition-colors"
                >
                  Daily Bonus
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Pending & Past Requests */}
        <section className="animate-enter-delay-2 rounded-2xl border border-amber-500/15 casino-card p-6 space-y-3">
          <h2 className="font-space text-sm font-bold uppercase tracking-wider text-slate-300">
            Withdrawal Requests
          </h2>

          {withdrawals.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No withdrawal requests yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {withdrawals.map((w) => {
                const isPaid = w.status === "paid" || w.status === "completed"
                return (
                  <div
                    key={w.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="font-space text-sm font-bold text-slate-100 tabular-nums">
                        ₹{Number(w.amount).toFixed(2)}
                      </p>
                      <p className="text-xs text-slate-400">{w.upi_id}</p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${
                        isPaid
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {isPaid ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                      {w.status}
                    </span>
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
