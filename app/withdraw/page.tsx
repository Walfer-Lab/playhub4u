"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  IndianRupee,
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
      <div className="min-h-screen bg-[#0B0F17] text-slate-400 font-sans flex items-center justify-center">
        <p className="text-sm font-medium">Loading wallet...</p>
      </div>
    )
  }

  const canWithdraw = balance >= minWithdrawal
  const remaining = Math.max(0, minWithdrawal - balance)
  const progressPct = Math.min(100, Math.round((balance / minWithdrawal) * 100))

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans flex flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 sm:px-6 py-3.5 bg-[#0B0F17]/85 backdrop-blur-md border-b border-slate-800/80">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-100 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </Link>
        <span className="font-space font-bold text-base text-slate-100">
          UPI Wallet
        </span>
        <Link
          href="/surveys"
          className="text-xs font-bold text-indigo-400 hover:underline"
        >
          Surveys
        </Link>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-7 space-y-5">
        {/* Balance Card */}
        <section className="animate-enter rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>Available Balance</span>
            <Wallet size={16} className="text-indigo-400" />
          </div>

          <div className="flex items-baseline gap-1">
            <IndianRupee size={24} className="text-emerald-400" />
            <span className="font-space text-4xl font-bold tabular-nums text-slate-50">
              {balance.toFixed(2)}
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 flex items-center justify-between">
              <span>
                Minimum withdrawal:{" "}
                <strong className="text-slate-100">
                  ₹{minWithdrawal.toFixed(2)}
                </strong>
              </span>
              <span className="text-emerald-400 font-bold">
                {progressPct}%
              </span>
            </p>
          </div>
        </section>

        {/* Withdraw Form or Minimum Notice */}
        <section className="animate-enter-delay-1 rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-4">
          {canWithdraw ? (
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
                  className="w-full rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-3 text-sm text-slate-100 outline-none focus:border-indigo-500 placeholder:text-slate-600 transition-colors"
                />
              </div>

              {error && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </p>
              )}

              {success && (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm cursor-pointer transition-all"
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
                <span className="font-space font-bold text-emerald-400">
                  ₹{remaining.toFixed(2)}
                </span>{" "}
                more to unlock ₹{minWithdrawal} UPI withdrawals.
              </p>
              <Link
                href="/surveys"
                className="inline-block rounded-xl bg-indigo-500 hover:bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors"
              >
                Complete Surveys &amp; Offers
              </Link>
            </div>
          )}
        </section>

        {/* Pending & Past Requests */}
        <section className="animate-enter-delay-2 rounded-2xl border border-slate-800 bg-[#111827] p-6 space-y-3">
          <h2 className="font-space text-sm font-bold uppercase tracking-wider text-slate-300">
            Withdrawal Requests
          </h2>

          {withdrawals.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No withdrawal requests yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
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
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${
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
