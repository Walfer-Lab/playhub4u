"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gamepad2,
  History,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import SiteFooter from "@/components/SiteFooter"

type HistoryTab = "wallet" | "betting"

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

interface AccountInfo {
  username: string | null
  currentBalance: number
  accountStatus: string
}

interface WalletSummary {
  bonusesTotal: number
  refundsTotal: number
  totalCredited: number
  withdrawnTotal: number
  totalDebited: number
  transactionCount: number
}

interface BettingSummary {
  totalWagered: number
  totalWon: number
  betsCount: number
  winsCount: number
}

interface PaginationInfo {
  page: number
  limit: number
  totalItems: number
  totalPages: number
  hasPrev: boolean
  hasNext: boolean
}

const PAGE_SIZE = 12

const GAME_OPTIONS = [
  { value: "all", label: "All Casino Games" },
  { value: "mines", label: "Mines" },
  { value: "aviator", label: "Aviator Crash" },
  { value: "dice", label: "Dice" },
  { value: "coinflip", label: "Head or Tail" },
  { value: "rps", label: "Stone Paper Scissors" },
  { value: "limbo", label: "Limbo Multiplier" },
  { value: "balloon", label: "Balloon Pump" },
  { value: "plinko", label: "Plinko" },
  { value: "tower", label: "Dragon Tower" },
] as const

const WALLET_SOURCE_OPTIONS = [
  { value: "all", label: "All Wallet Sources" },
  { value: "beta_bonus", label: "Beta Welcome Bonus" },
  { value: "daily_streak", label: "Daily Check-in Streak" },
  { value: "withdrawal", label: "UPI Withdrawal" },
  { value: "withdrawal_refund", label: "Withdrawal Refund" },
  { value: "reversal", label: "Reversal" },
] as const

function formatInr(amount: number): string {
  return Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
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

function formatSourceLabel(source: string): string {
  if (source.startsWith("game_")) {
    return source
      .replace(/^game_/, "")
      .replace(/_bet$/, " bet")
      .replace(/_win$/, " win")
  }
  return source.replace(/_/g, " ")
}

function getPageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages: (number | "ellipsis")[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) pages.push("ellipsis")
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push("ellipsis")
  pages.push(total)
  return pages
}

export default function HistoryPage() {
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<HistoryTab>("wallet")
  const [page, setPage] = useState(1)
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL")
  const [sourceFilter, setSourceFilter] = useState<string>("all")
  const [gameFilter, setGameFilter] = useState<string>("all")

  const [account, setAccount] = useState<AccountInfo>({
    username: null,
    currentBalance: 0,
    accountStatus: "active",
  })
  const [walletSummary, setWalletSummary] = useState<WalletSummary>({
    bonusesTotal: 0,
    refundsTotal: 0,
    totalCredited: 0,
    withdrawnTotal: 0,
    totalDebited: 0,
    transactionCount: 0,
  })
  const [bettingSummary, setBettingSummary] = useState<BettingSummary>({
    totalWagered: 0,
    totalWon: 0,
    betsCount: 0,
    winsCount: 0,
  })
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  })
  const [entries, setEntries] = useState<LedgerEntry[]>([])

  const [initialLoading, setInitialLoading] = useState(true)
  const [entriesLoading, setEntriesLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const summaryKeyRef = useRef("")
  const listTopRef = useRef<HTMLDivElement | null>(null)

  const fetchChunk = useCallback(
    async (opts: {
      tab: HistoryTab
      targetPage: number
      direction: string
      source: string
      game: string
      forceSummary?: boolean
    }) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      const nextSummaryKey =
        opts.tab === "betting" ? `betting:${opts.game}` : "wallet"
      const needSummary =
        opts.forceSummary || summaryKeyRef.current !== nextSummaryKey

      const params = new URLSearchParams({
        tab: opts.tab,
        page: String(opts.targetPage),
        limit: String(PAGE_SIZE),
        includeSummary: needSummary ? "1" : "0",
      })
      if (opts.direction === "CREDIT" || opts.direction === "DEBIT") {
        params.set("direction", opts.direction)
      }
      if (opts.tab === "wallet" && opts.source !== "all") {
        params.set("source", opts.source)
      }
      if (opts.tab === "betting" && opts.game !== "all") {
        params.set("game", opts.game)
      }

      const res = await fetch(`/api/history?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      })

      if (res.status === 401) {
        router.push("/login")
        return null
      }
      if (!res.ok) return null

      const data = await res.json()
      if (needSummary) {
        summaryKeyRef.current = nextSummaryKey
      }
      return data
    },
    [router]
  )

  useEffect(() => {
    let active = true

    fetchChunk({
      tab: activeTab,
      targetPage: page,
      direction: directionFilter,
      source: sourceFilter,
      game: gameFilter,
    })
      .then((data) => {
        if (!active || !data) return
        if (data.account) setAccount(data.account)
        if (data.walletSummary) setWalletSummary(data.walletSummary)
        if (data.bettingSummary) setBettingSummary(data.bettingSummary)
        if (data.pagination) {
          setPagination(data.pagination)
          if (data.pagination.page !== page) {
            setPage(data.pagination.page)
          }
        }
        setEntries(Array.isArray(data.entries) ? data.entries : [])
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return
      })
      .finally(() => {
        if (!active) return
        setInitialLoading(false)
        setEntriesLoading(false)
      })

    return () => {
      active = false
    }
  }, [activeTab, page, directionFilter, sourceFilter, gameFilter, fetchChunk])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  function handleSwitchTab(nextTab: HistoryTab) {
    if (nextTab === activeTab) return
    setEntriesLoading(true)
    setActiveTab(nextTab)
    setDirectionFilter("ALL")
    setPage(1)
  }

  function handleChangePage(nextPage: number) {
    if (nextPage === page || nextPage < 1 || nextPage > pagination.totalPages) {
      return
    }
    setEntriesLoading(true)
    setPage(nextPage)
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }

  async function handleRefresh() {
    setRefreshing(true)
    try {
      const data = await fetchChunk({
        tab: activeTab,
        targetPage: page,
        direction: directionFilter,
        source: sourceFilter,
        game: gameFilter,
        forceSummary: true,
      })
      if (data) {
        if (data.account) setAccount(data.account)
        if (data.walletSummary) setWalletSummary(data.walletSummary)
        if (data.bettingSummary) setBettingSummary(data.bettingSummary)
        if (data.pagination) setPagination(data.pagination)
        setEntries(Array.isArray(data.entries) ? data.entries : [])
      }
    } catch {
      // Ignore abort errors cleanly on rapid refresh.
    } finally {
      setRefreshing(false)
    }
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/login")
  }

  if (initialLoading) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-300 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <RefreshCw size={16} className="animate-spin text-amber-400" />
          <span>Loading transaction history...</span>
        </div>
      </div>
    )
  }

  const startItem =
    pagination.totalItems === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1
  const endItem = Math.min(
    pagination.totalItems,
    pagination.page * pagination.limit
  )
  const pageNumbers = getPageNumbers(pagination.page, pagination.totalPages)
  const activeGameLabel =
    GAME_OPTIONS.find((g) => g.value === gameFilter)?.label || "All Casino Games"

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col pb-28 md:pb-10">
      <AppHeader
        username={account.username}
        balance={account.currentBalance}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 pt-5 sm:pt-7 pb-4 space-y-5">
        {/* Header & Primary Mode Tabs */}
        <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div className="space-y-1">
            <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50 flex items-center gap-2.5">
              <History size={22} className="text-amber-400 shrink-0" />
              <span>History &amp; Audit</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Separate wallet ledger and betting breakdown loaded in fast
              chunks.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || entriesLoading}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-amber-500/25 bg-[#0d1424] hover:border-amber-400/50 px-3.5 py-2 text-xs font-bold text-slate-200 cursor-pointer transition-colors disabled:opacity-60"
          >
            <RefreshCw
              size={13}
              className={
                refreshing ? "animate-spin text-amber-400" : "text-amber-400"
              }
            />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>

        {/* Normal Wallet History vs Betting History Segmented Switcher */}
        <section
          aria-label="History sections"
          className="animate-enter grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#0d1424] p-1.5"
        >
          <button
            type="button"
            onClick={() => handleSwitchTab("wallet")}
            aria-pressed={activeTab === "wallet"}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold cursor-pointer transition-all ${
              activeTab === "wallet"
                ? "bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.22)]"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
            }`}
          >
            <Wallet size={15} />
            <span>Wallet History</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab("betting")}
            aria-pressed={activeTab === "betting"}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold cursor-pointer transition-all ${
              activeTab === "betting"
                ? "bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.22)]"
                : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
            }`}
          >
            <Gamepad2 size={15} />
            <span>Betting History</span>
          </button>
        </section>

        {/* Separated Summary Cards */}
        {activeTab === "wallet" ? (
          <section className="animate-enter-delay-1 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-amber-500/20 casino-card p-4 sm:p-5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Available Balance
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#060913] border border-slate-700/80 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                  <ShieldCheck size={10} className="text-emerald-400" />
                  {account.accountStatus}
                </span>
              </div>
              <p className="font-space text-2xl font-bold text-amber-300 inline-flex items-center gap-1 tabular-nums">
                <IndianRupee size={17} className="text-amber-400" />
                {formatInr(account.currentBalance)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 sm:p-5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 block">
                Bonuses &amp; Check-ins
              </span>
              <p className="font-space text-2xl font-bold text-emerald-300 inline-flex items-center gap-1 tabular-nums">
                <IndianRupee size={17} className="text-emerald-400" />
                {formatInr(walletSummary.bonusesTotal)}
              </p>
              {walletSummary.refundsTotal > 0 && (
                <p className="text-[11px] text-emerald-300/80 tabular-nums">
                  + ₹{formatInr(walletSummary.refundsTotal)} withdrawal refunds
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                UPI Withdrawn
              </span>
              <p className="font-space text-2xl font-bold text-slate-100 inline-flex items-center gap-1 tabular-nums">
                <IndianRupee size={17} className="text-slate-400" />
                {formatInr(walletSummary.withdrawnTotal)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {walletSummary.transactionCount} wallet entries
              </p>
            </div>
          </section>
        ) : (
          <section className="animate-enter-delay-1 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-amber-500/20 casino-card p-4 sm:p-5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Available Balance
                </span>
                <span className="rounded-md bg-[#060913] border border-slate-700/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300 truncate max-w-[120px]">
                  {activeGameLabel}
                </span>
              </div>
              <p className="font-space text-2xl font-bold text-amber-300 inline-flex items-center gap-1 tabular-nums">
                <IndianRupee size={17} className="text-amber-400" />
                {formatInr(account.currentBalance)}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-500/15 casino-card p-4 sm:p-5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Wagered
                </span>
                <span className="rounded-md bg-[#060913] border border-slate-700/80 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                  {bettingSummary.betsCount} bets
                </span>
              </div>
              <p className="font-space text-2xl font-bold text-slate-100 inline-flex items-center gap-1 tabular-nums">
                <IndianRupee size={17} className="text-slate-400" />
                {formatInr(bettingSummary.totalWagered)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 sm:p-5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Total Payouts Won
                </span>
                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  {bettingSummary.winsCount} wins
                </span>
              </div>
              <p className="font-space text-2xl font-bold text-emerald-300 inline-flex items-center gap-1 tabular-nums">
                <IndianRupee size={17} className="text-emerald-400" />
                {formatInr(bettingSummary.totalWon)}
              </p>
            </div>
          </section>
        )}

        {/* Filters */}
        <section
          ref={listTopRef}
          className="animate-enter-delay-2 scroll-mt-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/15 casino-card p-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "CREDIT", "DEBIT"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => {
                  setEntriesLoading(true)
                  setDirectionFilter(dir)
                  setPage(1)
                }}
                className={`rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-bold cursor-pointer transition-colors ${
                  directionFilter === dir
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-400 hover:bg-[#131c31] hover:text-slate-100"
                }`}
              >
                {activeTab === "betting"
                  ? dir === "ALL"
                    ? "All Activity"
                    : dir === "CREDIT"
                      ? "Wins (+)"
                      : "Wagers (-)"
                  : dir === "ALL"
                    ? "All Entries"
                    : dir === "CREDIT"
                      ? "Bonuses & Refunds (+)"
                      : "Withdrawals (-)"}
              </button>
            ))}
          </div>

          {activeTab === "wallet" ? (
            <select
              aria-label="Filter wallet transactions by source"
              value={sourceFilter}
              onChange={(e) => {
                setEntriesLoading(true)
                setSourceFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-semibold text-slate-200 outline-none focus:border-amber-400"
            >
              {WALLET_SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Filter betting history by game"
              value={gameFilter}
              onChange={(e) => {
                setEntriesLoading(true)
                setGameFilter(e.target.value)
                setPage(1)
              }}
              className="rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-semibold text-slate-200 outline-none focus:border-amber-400"
            >
              {GAME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </section>

        {/* Paginated Ledger Rows */}
        <section className="animate-enter-delay-3 rounded-2xl border border-amber-500/15 casino-card overflow-hidden">
          {entriesLoading && entries.length === 0 ? (
            <div className="p-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <RefreshCw size={15} className="animate-spin text-amber-400" />
              <span>Loading page {page}...</span>
            </div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-space text-base font-bold text-slate-200">
                {activeTab === "betting"
                  ? "No betting entries match your filter"
                  : "No wallet transactions match your filter"}
              </p>
              <p className="text-xs text-slate-400">
                {activeTab === "betting"
                  ? "Every game bet and payout appears here with exact timestamps."
                  : "Welcome bonuses, daily check-ins, and UPI withdrawals appear here."}
              </p>
              <Link
                href={activeTab === "betting" ? "/games" : "/home"}
                className="inline-block rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-4 py-2 text-xs font-bold text-slate-950 transition-colors"
              >
                {activeTab === "betting"
                  ? "Open Casino Games"
                  : "Back to Dashboard"}
              </Link>
            </div>
          ) : (
            <div className="relative">
              {entriesLoading && (
                <div className="absolute inset-x-0 top-0 z-10 h-0.5 bg-amber-400/80 animate-pulse" />
              )}
              <div
                className={`divide-y divide-slate-800/80 transition-opacity ${
                  entriesLoading ? "opacity-60" : "opacity-100"
                }`}
              >
                {entries.map((entry) => {
                  const isCredit = entry.direction === "CREDIT"
                  return (
                    <div
                      key={entry.id}
                      className="p-3.5 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-[#131c31]/50 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg border ${
                            isCredit
                              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                              : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft size={17} />
                          ) : (
                            <ArrowUpRight size={17} />
                          )}
                        </div>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-space text-sm font-bold text-slate-100 truncate">
                              {entry.description}
                            </p>
                            <span className="rounded-md border border-slate-800 bg-[#060913] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                              {formatSourceLabel(entry.source)}
                            </span>
                            {entry.status === "reversed" && (
                              <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                                reversed
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Clock size={11} />
                              {formatIstDateTime(entry.createdAt)} IST
                            </span>
                            <span className="font-mono text-slate-500">
                              Ref: {entry.externalTxId.slice(0, 18)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 pl-12 sm:pl-0">
                        <p
                          className={`font-space text-base font-bold tabular-nums ${
                            entry.status === "reversed"
                              ? "text-rose-400 line-through"
                              : isCredit
                                ? "text-emerald-400"
                                : "text-amber-300"
                          }`}
                        >
                          {isCredit ? "+" : "-"}₹{formatInr(entry.amountInr)}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          ₹{formatInr(entry.balanceBefore)} →{" "}
                          <span className="text-slate-200 font-semibold">
                            ₹{formatInr(entry.balanceAfter)}
                          </span>
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Chunked Page Navigation Bar */}
          {pagination.totalItems > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-800/80 bg-[#080d18]/90 px-4 py-3 sm:px-6">
              <p className="text-[11px] text-slate-400 tabular-nums text-center sm:text-left">
                Showing{" "}
                <span className="font-semibold text-slate-200">
                  {startItem}–{endItem}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-200">
                  {pagination.totalItems}
                </span>{" "}
                <span className="text-slate-600">•</span> Page{" "}
                <span className="font-semibold text-amber-300">
                  {pagination.page}
                </span>{" "}
                of {pagination.totalPages}
              </p>

              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={!pagination.hasPrev || entriesLoading}
                  onClick={() => handleChangePage(pagination.page - 1)}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#0d1424] px-3 text-xs font-semibold text-slate-200 hover:border-amber-400/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>

                {pageNumbers.map((item, idx) =>
                  item === "ellipsis" ? (
                    <span
                      key={`e-${idx}`}
                      className="px-1.5 text-xs text-slate-500 select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      disabled={entriesLoading}
                      onClick={() => handleChangePage(item)}
                      aria-current={
                        item === pagination.page ? "page" : undefined
                      }
                      className={`h-9 min-w-9 rounded-lg border px-2.5 text-xs font-bold tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        item === pagination.page
                          ? "border-amber-400/70 bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.22)]"
                          : "border-white/10 bg-[#0d1424] text-slate-300 hover:border-amber-400/40 hover:text-slate-100"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={!pagination.hasNext || entriesLoading}
                  onClick={() => handleChangePage(pagination.page + 1)}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-[#0d1424] px-3 text-xs font-semibold text-slate-200 hover:border-amber-400/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <SiteFooter className="mt-8 sm:mt-12 pb-0 md:pb-0" />
    </div>
  )
}
