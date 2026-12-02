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
      <div className="min-h-screen bg-[#09090b] text-zinc-400 font-sans flex items-center justify-center">
        <p className="text-sm font-medium">Loading wallet...</p>
      </div>
    )
  }

  const canWithdraw = balance >= minWithdrawal
  const remaining = Math.max(0, minWithdrawal - balance)
  const progressPct = Math.min(100, Math.round((balance / minWithdrawal) * 100))

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 font-sans flex flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 sm:px-6 py-3.5 bg-[#09090b]/95 border-b border-zinc-800">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </Link>
        <span className="font-space font-bold text-base text-zinc-100">
          UPI Wallet
        </span>
        <Link
          href="/history"
          className="text-xs font-bold text-zinc-300 hover:text-zinc-50 transition-colors"
        >
          History
        </Link>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-7 space-y-5">
        {/* Balance Card */}
        <section className="animate-enter rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-zinc-400 font-semibold">
            <span>Available Balance</span>
            <Wallet size={16} className="text-emerald-400" />
          </div>

          <div className="flex items-baseline gap-1">
            <IndianRupee size={24} className="text-emerald-400" />
            <span className="font-space text-4xl font-bold tabular-nums text-zinc-50">
              {balance.toFixed(2)}
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-zinc-400 flex items-center justify-between">
              <span>
                Minimum withdrawal:{" "}
                <strong className="text-zinc-100 tabular-nums">
                  ₹{minWithdrawal.toFixed(2)}
                </strong>
              </span>
              <span className="text-emerald-400 font-bold tabular-nums">
                {progressPct}%
              </span>
            </p>
          </div>
        </section>

        {/* Withdraw Form or Minimum Notice */}
        <section className="animate-enter-delay-1 rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-4">
          {canWithdraw ? (
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  UPI ID
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  required
                  className="w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 py-3 text-sm text-zinc-100 outline-none focus:border-zinc-500 placeholder:text-zinc-600 transition-colors"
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
                className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 py-3 text-xs font-bold uppercase tracking-wider text-zinc-950 cursor-pointer transition-all"
              >
                {submitting
                  ? "Submitting..."
                  : `Withdraw ₹${balance.toFixed(2)} via UPI`}
              </button>
            </form>
          ) : (
            <div className="space-y-3.5 text-center py-2">
              <p className="text-sm text-zinc-400">
                You need{" "}
                <span className="font-space font-bold text-emerald-400 tabular-nums">
                  ₹{remaining.toFixed(2)}
                </span>{" "}
                more to unlock ₹{minWithdrawal} UPI withdrawals.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/offers"
                  className="inline-block rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-bold text-zinc-950 transition-colors"
                >
                  Open Partner Tasks
                </Link>
                <Link
                  href="/home#daily-checkin"
                  className="inline-block rounded-lg border border-zinc-800 bg-[#09090b] hover:bg-zinc-900 px-4 py-2.5 text-xs font-bold text-zinc-200 transition-colors"
                >
                  Daily Bonus
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Pending & Past Requests */}
        <section className="animate-enter-delay-2 rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-3">
          <h2 className="font-space text-sm font-bold uppercase tracking-wider text-zinc-300">
            Withdrawal Requests
          </h2>

          {withdrawals.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              No withdrawal requests yet.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800">
              {withdrawals.map((w) => {
                const isPaid = w.status === "paid" || w.status === "completed"
                return (
                  <div
                    key={w.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="font-space text-sm font-bold text-zinc-100 tabular-nums">
                        ₹{Number(w.amount).toFixed(2)}
                      </p>
                      <p className="text-xs text-zinc-400">{w.upi_id}</p>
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
