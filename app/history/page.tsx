"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  History,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import SiteFooter from "@/components/SiteFooter"

interface LedgerEntry {
  id: string
  direction: "CREDIT" | "DEBIT"
  source: string
  externalTxId: string
  description: string
  amountInr: number
  balanceBefore: number
  balanceAfter: number
  status: string
  createdAt: string
}

interface HistorySummary {
  currentBalance: number
  totalCredited: number
  totalDebited: number
  accountStatus: string
}

function formatIstDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function HistoryPage() {
  const router = useRouter()
  const [username, setUsername] = useState<string | null>(null)
  const [summary, setSummary] = useState<HistorySummary>({
    currentBalance: 0,
    totalCredited: 0,
    totalDebited: 0,
    accountStatus: "active",
  })
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL")
  const [sourceFilter, setSourceFilter] = useState<string>("all")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchHistory = useCallback(
    async (dir: string, src: string) => {
      const params = new URLSearchParams()
      if (dir === "CREDIT" || dir === "DEBIT") params.set("direction", dir)
      if (src !== "all") params.set("source", src)

      const [meRes, histRes] = await Promise.all([
        fetch("/api/me"),
        fetch(`/api/history?${params.toString()}`),
      ])

      if (meRes.status === 401 || histRes.status === 401) {
        router.push("/login")
        return null
      }

      const [meData, histData] = await Promise.all([
        meRes.json(),
        histRes.json(),
      ])

      return { meData, histData }
    },
    [router]
  )

  useEffect(() => {
    let active = true
    fetchHistory(directionFilter, sourceFilter)
      .then((res) => {
        if (!active || !res) return
        setUsername(res.meData.user?.username || null)
        if (res.histData.summary) setSummary(res.histData.summary)
        setEntries(res.histData.entries || [])
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [directionFilter, sourceFilter, fetchHistory])

  async function handleRefresh() {
    setRefreshing(true)
    try {
      const res = await fetchHistory(directionFilter, sourceFilter)
      if (res) {
        if (res.histData.summary) setSummary(res.histData.summary)
        setEntries(res.histData.entries || [])
      }
    } finally {
      setRefreshing(false)
    }
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-300 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <RefreshCw size={16} className="animate-spin text-emerald-400" />
          <span>Loading transaction audit log...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 font-sans flex flex-col">
      <AppHeader
        username={username}
        balance={summary.currentBalance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Header */}
        <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-space text-2xl sm:text-3xl font-bold text-zinc-50 flex items-center gap-2.5">
              <History size={24} className="text-emerald-400" />
              <span>Transaction History &amp; Audit</span>
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              Immutable ledger showing exact source, date &amp; time (IST), and
              before/after wallet balances.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-zinc-800 bg-[#111113] hover:bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-200 cursor-pointer transition-colors"
          >
            <RefreshCw
              size={13}
              className={
                refreshing ? "animate-spin text-emerald-400" : "text-emerald-400"
              }
            />
            <span>{refreshing ? "Refreshing..." : "Refresh Log"}</span>
          </button>
        </div>

        {/* Summary Cards */}
        <section className="animate-enter-delay-1 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block">
              Available Balance
            </span>
            <p className="font-space text-2xl font-bold text-zinc-50 inline-flex items-center gap-1 tabular-nums">
              <IndianRupee size={18} className="text-emerald-400" />
              {summary.currentBalance.toFixed(2)}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 block">
              Total Credited
            </span>
            <p className="font-space text-2xl font-bold text-emerald-300 inline-flex items-center gap-1 tabular-nums">
              <IndianRupee size={18} className="text-emerald-400" />
              {summary.totalCredited.toFixed(2)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#111113] p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Total Debited / Withdrawn
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-900 border border-zinc-700 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-300">
                <ShieldCheck size={10} className="text-emerald-400" />
                {summary.accountStatus}
              </span>
            </div>
            <p className="font-space text-2xl font-bold text-zinc-100 inline-flex items-center gap-1 tabular-nums">
              <IndianRupee size={18} className="text-zinc-400" />
              {summary.totalDebited.toFixed(2)}
            </p>
          </div>
        </section>

        {/* Filters */}
        <section className="animate-enter-delay-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#111113] p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "CREDIT", "DEBIT"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirectionFilter(dir)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  directionFilter === dir
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                {dir === "ALL"
                  ? "All Entries"
                  : dir === "CREDIT"
                    ? "Money Earned (+)"
                    : "Withdrawals & Reversals (-)"}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-2 text-xs font-semibold text-zinc-200 outline-none focus:border-zinc-500"
          >
            <option value="all">All Sources</option>
            <option value="daily_streak">Daily Streak</option>
            <option value="cuelinks">Cuelinks</option>
            <option value="vcommission">vCommission</option>
            <option value="admitad">Admitad</option>
            <option value="mylead">MyLead</option>
            <option value="affiliate">Partner Affiliate</option>
            <option value="cpx">CPX Research</option>
            <option value="bitlabs">BitLabs</option>
            <option value="torox">ToroX Offerwall</option>
            <option value="ayet">AyeT-Studios</option>
            <option value="referral">Referral Commission</option>
            <option value="video">Bonus Video</option>
            <option value="withdrawal">UPI Withdrawal</option>
            <option value="withdrawal_refund">Withdrawal Refund</option>
            <option value="reversal">Reversal</option>
          </select>
        </section>

        {/* Ledger Rows */}
        <section className="animate-enter-delay-3 rounded-xl border border-zinc-800 bg-[#111113] overflow-hidden">
          {entries.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-space text-base font-bold text-zinc-200">
                No ledger entries match your filter
              </p>
              <p className="text-xs text-zinc-400">
                Every check-in bonus, referral commission, and UPI withdrawal
                appears here with exact timestamps.
              </p>
              <Link
                href="/home#daily-checkin"
                className="inline-block rounded-lg bg-zinc-100 hover:bg-white px-4 py-2 text-xs font-bold text-zinc-950 transition-colors"
              >
                Claim Daily Check-in Bonus
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800">
              {entries.map((entry) => {
                const isCredit = entry.direction === "CREDIT"
                return (
                  <div
                    key={entry.id}
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-zinc-900/50 transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                          isCredit
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                            : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft size={18} />
                        ) : (
                          <ArrowUpRight size={18} />
                        )}
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-space text-sm font-bold text-zinc-100 truncate">
                            {entry.description}
                          </p>
                          <span className="rounded-md border border-zinc-800 bg-[#09090b] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                            {entry.source}
                          </span>
                          {entry.status === "reversed" && (
                            <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                              reversed
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} />
                            {formatIstDateTime(entry.createdAt)} IST
                          </span>
                          <span className="font-mono text-zinc-500">
                            Ref: {entry.externalTxId.slice(0, 18)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 pl-13 sm:pl-0">
                      <p
                        className={`font-space text-base font-bold tabular-nums ${
                          entry.status === "reversed"
                            ? "text-rose-400 line-through"
                            : isCredit
                              ? "text-emerald-400"
                              : "text-amber-300"
                        }`}
                      >
                        {isCredit ? "+" : "-"}₹{entry.amountInr.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-zinc-400 tabular-nums">
                        ₹{entry.balanceBefore.toFixed(2)} →{" "}
                        <span className="text-zinc-200 font-semibold">
                          ₹{entry.balanceAfter.toFixed(2)}
                        </span>
                      </p>
                    </div>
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
