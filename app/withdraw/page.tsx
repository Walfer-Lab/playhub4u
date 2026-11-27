"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Clock, IndianRupee, Wallet } from "lucide-react"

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
      const res = await fetch("/api/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upiId }),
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
      setSuccess("Withdrawal request submitted!")
      setSubmitting(false)
    } catch {
      setError("Network error. Please try again.")
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka flex items-center justify-center">
        <p className="text-white/60">Loading wallet...</p>
      </div>
    )
  }

  const canWithdraw = balance >= 1000
  const remaining = Math.max(0, 1000 - balance)

  return (
    <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka pb-16">
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#0c0c0c] border-b border-[#2C3640]">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-sm text-white/80 hover:text-white"
        >
          <ArrowLeft size={18} />
          <span>Home</span>
        </Link>
        <span className="font-space font-bold text-lg text-[#74CC1D]">
          Withdraw
        </span>
        <div className="w-12" />
      </header>

      <main className="max-w-lg mx-auto px-4 pt-6 space-y-6">
        {/* Balance Card */}
        <section className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 space-y-3">
          <div className="flex items-center justify-between text-sm text-white/60">
            <span>Available Balance</span>
            <Wallet size={16} className="text-[#74CC1D]" />
          </div>

          <div className="flex items-baseline gap-1">
            <IndianRupee size={24} className="text-[#74CC1D]" />
            <span className="font-space text-4xl font-bold">
              {balance.toFixed(2)}
            </span>
          </div>

          <p className="text-xs text-white/60">
            Minimum withdrawal: <strong className="text-white">₹1,000.00</strong>
          </p>
        </section>

        {/* Withdraw Form or Minimum Notice */}
        <section className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 space-y-4">
          {canWithdraw ? (
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs text-white/70">
                  Enter your UPI ID
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@upi"
                  required
                  className="w-full rounded-xl border border-[#2C3640] bg-[#0c0c0c] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#74CC1D] placeholder:text-white/30"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                  {error}
                </p>
              )}

              {success && (
                <p className="rounded-lg border border-[#74CC1D]/40 bg-[#74CC1D]/10 px-3 py-2 text-xs text-[#74CC1D]">
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#74CC1D] hover:bg-[#65b517] disabled:opacity-50 py-3 text-sm font-semibold text-black cursor-pointer transition-colors"
              >
                {submitting
                  ? "Submitting..."
                  : `Withdraw ₹${balance.toFixed(2)}`}
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-center py-2">
              <p className="text-sm text-white/80">
                You need{" "}
                <span className="font-space font-bold text-[#74CC1D]">
                  ₹{remaining.toFixed(2)}
                </span>{" "}
                more to reach the ₹1,000 minimum withdrawal.
              </p>
              <Link
                href="/watch"
                className="inline-block rounded-full bg-[#74CC1D] hover:bg-[#65b517] px-6 py-2.5 text-sm font-semibold text-black transition-colors"
              >
                Watch Videos to Earn
              </Link>
            </div>
          )}
        </section>

        {/* Pending & Past Requests */}
        <section className="space-y-3">
          <h2 className="font-space text-base font-bold text-white">
            Withdrawal Requests
          </h2>

          {withdrawals.length === 0 ? (
            <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-5 text-center text-xs text-white/50">
              No withdrawal requests yet.
            </div>
          ) : (
            <div className="space-y-2">
              {withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl border border-[#2C3640] bg-[#121212] px-4 py-3 flex items-center justify-between"
                >
                  <div className="space-y-0.5">
                    <p className="font-space text-base font-semibold text-white">
                      ₹{Number(w.amount).toFixed(2)}
                    </p>
                    <p className="text-xs text-white/50">{w.upi_id}</p>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300 capitalize">
                    <Clock size={12} />
                    {w.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
