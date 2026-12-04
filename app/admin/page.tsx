"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  Gamepad2,
  IndianRupee,
  KeyRound,
  Layers,
  LifeBuoy,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react"

type GameSlug =
  | "mines"
  | "aviator"
  | "dice"
  | "coinflip"
  | "rps"
  | "limbo"
  | "balloon"
  | "plinko"
  | "tower"

const GAME_LABELS: Record<GameSlug, string> = {
  mines: "Mines",
  aviator: "Aviator",
  dice: "Dice",
  coinflip: "Head or Tail",
  rps: "Stone Paper Scissors",
  limbo: "Limbo Multiplier",
  balloon: "Balloon Pump",
  plinko: "Plinko",
  tower: "Dragon Tower",
}

type SupportTopic = "withdrawal" | "game" | "account" | "fairness" | "other"
type SupportThreadStatus = "open" | "resolved"

const SUPPORT_TOPIC_LABELS: Record<SupportTopic, string> = {
  withdrawal: "Withdrawals",
  game: "Game issue",
  account: "Account",
  fairness: "Fairness",
  other: "Other",
}

interface AdminGameConfig {
  game: GameSlug
  rtpPercent: number
  houseEdgePercent: number
  minBetInr: number
  maxBetInr: number
  maxPayoutInr: number
  enabled: boolean
}

interface AdminGameStat {
  totalBets: number
  totalWageredInr: number
  totalPaidOutInr: number
  netHouseProfitInr: number
  observedRtpPercent: number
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

interface AdminUserItem {
  id: string
  username: string
  email: string
  status: "active" | "flagged" | "suspended"
  balance: number
  totalEarned: number
  totalWithdrawn: number
  riskScore: number
  lastRiskReason?: string | null
  deviceClusterId?: string | null
  deviceClusterFp?: string | null
  deviceClusterSize?: number
  sharedDeviceUsers?: string[]
  lastLoginAt: string | null
  createdAt: string | null
}

interface AdminUserDetail {
  user: AdminUserItem
  security: {
    deviceCount: number
    knownIpCount: number
    reversalCount: number
    lastRiskReason: string | null
    sharedDeviceUsers?: string[]
  } | null
  ledger: {
    id: string
    direction: "CREDIT" | "DEBIT"
    source: string
    description: string
    amountInr: number
    balanceBefore: number
    balanceAfter: number
    status: string
    createdAt: string
  }[]
  withdrawals: {
    id: string
    amountInr: number
    upiId: string
    status: string
    utrNumber: string | null
    createdAt: string
  }[]
  games: {
    id: string
    game: string
    betAmountInr: number
    payoutInr: number
    multiplier: number
    status: string
    nonce: number
    createdAt: string
  }[]
}

interface AdminSupportThread {
  id: string
  userId: string
  username: string
  email: string
  topic: SupportTopic
  status: SupportThreadStatus
  unreadForAdmin: number
  messageCount: number
  lastMessageAt: string
  lastMessagePreview: string
  lastSenderType: string
  createdAt: string
  resolvedAt: string | null
}

interface AdminSupportMessage {
  id: string
  senderType: "user" | "admin" | "system"
  senderName: string
  body: string
  createdAt: string
}

interface AdminSupportDetail {
  thread: AdminSupportThread
  messages: AdminSupportMessage[]
  user: {
    id: string
    username: string
    email: string
    status: string
    balance: number
    riskScore: number
  } | null
}

function formatRiskReason(reason: string | null | undefined): string {
  if (!reason) return "Manual or score-based risk threshold triggered"
  if (reason === "shared_device_fingerprint") {
    return "Shared device fingerprint (3+ accounts on same device)"
  }
  return reason.replace(/_/g, " ")
}

function formatAdminIst(iso: string | null): string {
  if (!iso) return "—"
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function AdminPage() {
  const [configured, setConfigured] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const [checking, setChecking] = useState(true)
  const [secretInput, setSecretInput] = useState("")
  const [authError, setAuthError] = useState("")
  const [tab, setTab] = useState<
    "withdrawals" | "users" | "games" | "support"
  >("withdrawals")

  const [withdrawals, setWithdrawals] = useState<AdminWithdrawal[]>([])
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [totalUsersCount, setTotalUsersCount] = useState(0)
  const [userSearchInput, setUserSearchInput] = useState("")
  const [appliedUserSearch, setAppliedUserSearch] = useState("")
  const [userStatusFilter, setUserStatusFilter] = useState<
    "all" | "active" | "flagged" | "suspended"
  >("all")
  const [usersBusy, setUsersBusy] = useState(false)
  const [clubDevices, setClubDevices] = useState(true)

  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null)
  const [userDetailLoading, setUserDetailLoading] = useState(false)
  const [userDetailTab, setUserDetailTab] = useState<
    "ledger" | "games" | "withdrawals"
  >("ledger")
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<{
    id: string
    username: string
    email: string
  } | null>(null)

  const [gameConfigs, setGameConfigs] = useState<AdminGameConfig[]>([])
  const [gameStats, setGameStats] = useState<Record<string, AdminGameStat> | null>(
    null
  )
  const [bannerMsg, setBannerMsg] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({})

  const [supportThreads, setSupportThreads] = useState<AdminSupportThread[]>([])
  const [supportFilter, setSupportFilter] = useState<
    "open" | "resolved" | "all"
  >("open")
  const [supportSearchInput, setSupportSearchInput] = useState("")
  const [supportSearch, setSupportSearch] = useState("")
  const [supportOpenCount, setSupportOpenCount] = useState(0)
  const [supportResolvedCount, setSupportResolvedCount] = useState(0)
  const [supportUnreadTotal, setSupportUnreadTotal] = useState(0)
  const [supportActiveId, setSupportActiveId] = useState<string | null>(null)
  const [supportDetail, setSupportDetail] = useState<AdminSupportDetail | null>(
    null
  )
  const [supportReply, setSupportReply] = useState("")
  const [supportBusy, setSupportBusy] = useState(false)
  const [supportLoading, setSupportLoading] = useState(false)
  const [supportError, setSupportError] = useState("")
  const [supportConfirmDelete, setSupportConfirmDelete] = useState(false)
  const [supportRowDeleteId, setSupportRowDeleteId] = useState<string | null>(
    null
  )
  const supportScrollRef = useRef<HTMLDivElement | null>(null)

  const loadUsers = useCallback(async (q: string, status: string) => {
    setUsersBusy(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set("q", q.trim())
      if (status !== "all") params.set("status", status)
      const res = await fetch(`/api/admin/users?${params.toString()}`)
      if (res.status === 401) {
        setAuthenticated(false)
        return
      }
      if (res.ok) {
        const data = await res.json()
        setUsers(data.users || [])
        setTotalUsersCount(Number(data.totalUsers || 0))
      }
    } finally {
      setUsersBusy(false)
    }
  }, [])

  const loadOverview = useCallback(async () => {
    const [res, gamesRes, usersRes, supportRes] = await Promise.all([
      fetch("/api/admin/overview"),
      fetch("/api/admin/games"),
      fetch("/api/admin/users"),
      fetch("/api/admin/support?status=open"),
    ])
    if (res.status === 401) {
      setAuthenticated(false)
      return
    }
    if (res.ok) {
      const data = await res.json()
      setWithdrawals(data.withdrawals || [])
    }
    if (gamesRes.ok) {
      const gData = await gamesRes.json()
      setGameConfigs(gData.configs || [])
      setGameStats(gData.stats || null)
    }
    if (usersRes.ok) {
      const uData = await usersRes.json()
      setUsers(uData.users || [])
      setTotalUsersCount(Number(uData.totalUsers || 0))
    }
    if (supportRes.ok) {
      const sData = await supportRes.json()
      setSupportOpenCount(Number(sData.openCount || 0))
      setSupportResolvedCount(Number(sData.resolvedCount || 0))
      setSupportUnreadTotal(Number(sData.unreadTotal || 0))
    }
  }, [])

  const loadSupportThreads = useCallback(
    async (filter: string, query: string) => {
      const params = new URLSearchParams({ status: filter })
      if (query.trim()) params.set("q", query.trim())
      const res = await fetch(
        `/api/admin/support?${params.toString()}`,
        { cache: "no-store" }
      )
      if (res.status === 401) {
        setAuthenticated(false)
        return
      }
      if (!res.ok) return
      const data = await res.json()
      setSupportThreads(Array.isArray(data?.threads) ? data.threads : [])
      setSupportOpenCount(Number(data?.openCount || 0))
      setSupportResolvedCount(Number(data?.resolvedCount || 0))
      setSupportUnreadTotal(Number(data?.unreadTotal || 0))
    },
    []
  )

  const loadSupportDetail = useCallback(
    async (threadId: string, quiet = false) => {
      if (!quiet) setSupportLoading(true)
      try {
        const res = await fetch(
          `/api/admin/support/${encodeURIComponent(threadId)}`,
          { cache: "no-store" }
        )
        if (res.status === 401) {
          setAuthenticated(false)
          return
        }
        if (!res.ok) {
          if (res.status === 404) {
            setSupportActiveId(null)
            setSupportDetail(null)
          }
          return
        }
        const data = await res.json()
        setSupportDetail(data)
      } catch {
        // Polling will retry.
      } finally {
        if (!quiet) setSupportLoading(false)
      }
    },
    []
  )

  function handleSelectSupportThread(threadId: string) {
    setSupportActiveId(threadId)
    setSupportDetail(null)
    setSupportReply("")
    setSupportError("")
    setSupportConfirmDelete(false)
    void loadSupportDetail(threadId)
  }

  async function handleSupportReply(e: React.FormEvent) {
    e.preventDefault()
    const body = supportReply.trim()
    if (!supportActiveId || !body || supportBusy) return

    setSupportBusy(true)
    setSupportError("")

    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(supportActiveId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        }
      )
      if (handleExpiredSession(res)) return
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setSupportError(data?.error || "Could not send the reply.")
        return
      }
      setSupportDetail(data)
      setSupportReply("")
      void loadSupportThreads(supportFilter, supportSearch)
    } catch {
      setSupportError("Network error while sending the reply.")
    } finally {
      setSupportBusy(false)
    }
  }

  async function handleSupportStatus(next: SupportThreadStatus) {
    if (!supportActiveId || supportBusy) return

    setSupportBusy(true)
    setSupportError("")

    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(supportActiveId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: next }),
        }
      )
      if (handleExpiredSession(res)) return
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setSupportError(data?.error || "Could not update the conversation.")
        return
      }
      setSupportDetail(data)
      void loadSupportThreads(supportFilter, supportSearch)
    } catch {
      setSupportError("Network error while updating the conversation.")
    } finally {
      setSupportBusy(false)
    }
  }

  async function handleSupportDelete() {
    if (!supportActiveId || supportBusy) return

    setSupportBusy(true)
    setSupportError("")

    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(supportActiveId)}`,
        { method: "DELETE" }
      )
      if (handleExpiredSession(res)) return
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setSupportError(data?.error || "Could not delete the conversation.")
        return
      }
      setSupportActiveId(null)
      setSupportDetail(null)
      setSupportConfirmDelete(false)
      void loadSupportThreads(supportFilter, supportSearch)
    } catch {
      setSupportError("Network error while deleting the conversation.")
    } finally {
      setSupportBusy(false)
    }
  }

  async function handleSupportRowDelete(threadId: string) {
    if (supportBusy) return

    setSupportBusy(true)
    setSupportError("")

    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(threadId)}`,
        { method: "DELETE" }
      )
      if (handleExpiredSession(res)) return
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setSupportError(data?.error || "Could not delete the conversation.")
        return
      }
      if (supportActiveId === threadId) {
        setSupportActiveId(null)
        setSupportDetail(null)
      }
      setSupportRowDeleteId(null)
      void loadSupportThreads(supportFilter, supportSearch)
    } catch {
      setSupportError("Network error while deleting the conversation.")
    } finally {
      setSupportBusy(false)
    }
  }

  async function handleSearchUsers(e: React.FormEvent) {
    e.preventDefault()
    setAppliedUserSearch(userSearchInput.trim())
    await loadUsers(userSearchInput.trim(), userStatusFilter)
  }

  function handleExpiredSession(res: Response): boolean {
    if (res.status !== 401) return false
    setConfirmDeleteUser(null)
    setUserDetail(null)
    setAuthError("Admin session expired. Please unlock again.")
    setAuthenticated(false)
    return true
  }

  async function handleOpenUserProfile(userId: string) {
    setUserDetailLoading(true)
    setUserDetailTab("ledger")
    setBannerMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`)
      if (handleExpiredSession(res)) return
      const data = await res.json()
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data?.error || "Could not load user profile.",
        })
        return
      }
      setUserDetail(data)
    } finally {
      setUserDetailLoading(false)
    }
  }

  async function handleToggleUserSuspend(
    userId: string,
    action: "suspend" | "unsuspend" | "clear_flag"
  ) {
    setBusyId(`user:${userId}`)
    setBannerMsg(null)
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      if (handleExpiredSession(res)) return
      const data = await res.json()
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data?.error || "Could not update account status.",
        })
        return
      }
      setBannerMsg({
        type: "success",
        text:
          action === "clear_flag"
            ? `Cleared risk flag for @${data.username} (marked active, Risk: 0).`
            : `@${data.username} has been ${data.status === "suspended" ? "suspended" : "unsuspended (active)"}.`,
      })
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                status: data.status,
                ...(action === "clear_flag"
                  ? { riskScore: 0, lastRiskReason: null }
                  : {}),
              }
            : u
        )
      )
      setUserDetail((prev) =>
        prev && prev.user.id === userId
          ? {
              ...prev,
              user: {
                ...prev.user,
                status: data.status,
                ...(action === "clear_flag" ? { riskScore: 0 } : {}),
              },
              ...(action === "clear_flag" && prev.security
                ? {
                    security: {
                      ...prev.security,
                      lastRiskReason: null,
                    },
                  }
                : {}),
            }
          : prev
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmDeleteUser() {
    if (!confirmDeleteUser) return
    const target = confirmDeleteUser
    setBusyId(`delete:${target.id}`)
    setBannerMsg(null)
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(target.id)}`,
        {
          method: "DELETE",
        }
      )
      if (handleExpiredSession(res)) return
      const data = await res.json()
      if (!res.ok) {
        setConfirmDeleteUser(null)
        setBannerMsg({
          type: "error",
          text: data?.error || "Could not delete user account.",
        })
        return
      }
      setConfirmDeleteUser(null)
      setUsers((prev) => prev.filter((u) => u.id !== target.id))
      setTotalUsersCount((c) => Math.max(0, c - 1))
      if (userDetail?.user.id === target.id) {
        setUserDetail(null)
      }
      setBannerMsg({
        type: "success",
        text: `Permanently deleted account @${data.username} and all associated user records.`,
      })
      await loadOverview()
    } finally {
      setBusyId(null)
    }
  }

  async function handleSaveGameConfig(cfg: AdminGameConfig) {
    setBusyId(`game:${cfg.game}`)
    setBannerMsg(null)
    try {
      const res = await fetch("/api/admin/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      })
      if (handleExpiredSession(res)) return
      const data = await res.json()
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data?.error || "Could not update game config.",
        })
        return
      }
      setBannerMsg({
        type: "success",
        text: `Updated ${cfg.game.toUpperCase()} config (${data.config.rtpPercent}% RTP / ${data.config.houseEdgePercent}% Edge).`,
      })
      await loadOverview()
    } finally {
      setBusyId(null)
    }
  }

  useEffect(() => {
    let active = true
    fetch("/api/admin/auth")
      .then((r) => r.json())
      .then(async (data) => {
        if (!active) return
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

  useEffect(() => {
    if (!authenticated || tab !== "support") return
    const kickoff = window.setTimeout(() => {
      void loadSupportThreads(supportFilter, supportSearch)
    }, 0)
    const timer = window.setInterval(() => {
      void loadSupportThreads(supportFilter, supportSearch)
    }, 6_000)
    return () => {
      window.clearTimeout(kickoff)
      window.clearInterval(timer)
    }
  }, [
    authenticated,
    tab,
    supportFilter,
    supportSearch,
    loadSupportThreads,
  ])

  useEffect(() => {
    if (!authenticated || tab !== "support" || !supportActiveId) return
    const timer = window.setInterval(() => {
      void loadSupportDetail(supportActiveId, true)
    }, 4_000)
    return () => window.clearInterval(timer)
  }, [authenticated, tab, supportActiveId, loadSupportDetail])

  useEffect(() => {
    const el = supportScrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [supportDetail?.messages.length, supportActiveId])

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
      if (handleExpiredSession(res)) return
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

  if (checking) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-400 flex items-center justify-center text-sm">
        Checking admin session...
      </div>
    )
  }

  if (!configured) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-amber-500/20 casino-card p-7 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-space font-bold text-lg">
            <AlertTriangle size={20} />
            <span>ADMIN_SECRET Not Configured</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            To protect your admin console, set{" "}
            <code className="text-slate-200 bg-[#060913] px-1.5 py-0.5 rounded">
              ADMIN_SECRET
            </code>{" "}
            (at least 16 random characters) in{" "}
            <code className="text-slate-200">.env</code> and your hosting
            Environment Variables.
          </p>
          <Link
            href="/home"
            className="inline-block rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-bold text-slate-950"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 flex items-center justify-center px-4">
        <form
          onSubmit={handleAdminLogin}
          className="max-w-md w-full rounded-2xl border border-amber-500/20 casino-card p-7 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h1 className="font-space text-lg font-bold text-slate-50">
                Owner Admin Console
              </h1>
              <p className="text-xs text-slate-400">
                Sign in with your ADMIN_SECRET key
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-slate-700/80 bg-[#060913] px-3.5 py-3">
            <KeyRound size={16} className="text-slate-500" />
            <input
              type="password"
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="Enter ADMIN_SECRET..."
              required
              className="w-full bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-600"
            />
          </div>

          {authError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 py-3 text-xs font-bold uppercase tracking-wider text-slate-950 cursor-pointer"
          >
            Unlock Console
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans">
      <header className="border-b border-amber-500/15 bg-[#060913]/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck size={20} className="text-amber-400" />
            <span className="font-space font-bold text-base text-slate-50">
              playhub4u Admin
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424] hover:border-amber-500/35 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424] hover:text-rose-400 px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer"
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
                id: "withdrawals",
                label: `UPI Withdrawals (${withdrawals.length})`,
                icon: Wallet,
              },
              {
                id: "users",
                label: `Users (${totalUsersCount})`,
                icon: Users,
              },
              {
                id: "support",
                label:
                  supportOpenCount + supportResolvedCount > 0
                    ? `Support (${supportOpenCount} open · ${supportResolvedCount} solved)`
                    : "Support",
                icon: LifeBuoy,
              },
              {
                id: "games",
                label: "Games & RTP",
                icon: Gamepad2,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold border cursor-pointer transition-colors ${
                  tab === item.id
                    ? "bg-amber-400 text-slate-950 border-amber-400"
                    : "bg-[#0d1424] text-slate-400 border-slate-800 hover:text-slate-100"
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
            className={`rounded-lg border px-4 py-3 text-xs font-medium ${
              bannerMsg.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            {bannerMsg.text}
          </p>
        )}

        {tab === "withdrawals" && (
          <section className="rounded-2xl border border-amber-500/15 casino-card divide-y divide-slate-800/80">
            {withdrawals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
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
                      <span className="font-mono text-xs text-slate-200 bg-[#060913] border border-slate-800 px-2 py-0.5 rounded">
                        {w.upiId}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          w.status === "paid"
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
                    <p className="text-xs text-slate-400">
                      User:{" "}
                      <strong className="text-slate-200">@{w.username}</strong> •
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
                        className="w-40 rounded-lg border border-slate-700/80 bg-[#060913] px-2.5 py-1.5 text-xs text-slate-100 outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyId === w.id}
                        onClick={() =>
                          void handleWithdrawalAction(w.id, "paid")
                        }
                        className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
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

        {tab === "users" && (
          <section className="space-y-4">
            {/* Search & Filter Toolbar */}
            <form
              onSubmit={handleSearchUsers}
              className="rounded-2xl border border-amber-500/15 casino-card p-4 flex flex-col md:flex-row md:items-center gap-3"
            >
              <div className="flex-1 flex items-center gap-2.5 rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 focus-within:border-amber-400">
                <Search size={15} className="text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={userSearchInput}
                  onChange={(e) => setUserSearchInput(e.target.value)}
                  placeholder="Search by username or email..."
                  className="w-full bg-transparent text-xs sm:text-sm text-slate-100 outline-none placeholder:text-slate-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter user status"
                  value={userStatusFilter}
                  onChange={(e) => {
                    const next = e.target.value as
                      | "all"
                      | "active"
                      | "flagged"
                      | "suspended"
                    setUserStatusFilter(next)
                    void loadUsers(appliedUserSearch, next)
                  }}
                  className="rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-semibold text-slate-200 outline-none focus:border-amber-400"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="flagged">Flagged</option>
                  <option value="suspended">Suspended</option>
                </select>

                <button
                  type="button"
                  onClick={() => setClubDevices((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    clubDevices
                      ? "border-amber-400/55 bg-amber-500/15 text-amber-200"
                      : "border-slate-700/80 bg-[#060913] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Layers size={13} />
                  <span>{clubDevices ? "Clubbed by Device" : "Flat List"}</span>
                </button>

                <button
                  type="submit"
                  disabled={usersBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-50"
                >
                  <Search size={13} />
                  <span>{usersBusy ? "Searching..." : "Search"}</span>
                </button>

                {(appliedUserSearch || userStatusFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserSearchInput("")
                      setAppliedUserSearch("")
                      setUserStatusFilter("all")
                      void loadUsers("", "all")
                    }}
                    className="rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-3 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </form>

            {/* Users Table / Device Clusters */}
            {(() => {
              const renderUserRow = (u: AdminUserItem) => {
                const isSuspended = u.status === "suspended"
                return (
                  <div
                    key={u.id}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#131c31]/45 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-space text-sm font-bold text-slate-50">
                          @{u.username}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isSuspended
                              ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                              : u.status === "flagged"
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                          }`}
                        >
                          {u.status}
                        </span>
                        {u.deviceClusterFp && (
                          <span className="rounded-full border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                            Device #{u.deviceClusterFp} ({u.deviceClusterSize})
                          </span>
                        )}
                        <span className="font-mono text-xs text-slate-300 truncate">
                          {u.email}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                        <span>
                          Joined:{" "}
                          <strong className="text-slate-300">
                            {formatAdminIst(u.createdAt)}
                          </strong>
                        </span>
                        <span>
                          Last Login:{" "}
                          <strong className="text-slate-300">
                            {formatAdminIst(u.lastLoginAt)}
                          </strong>
                        </span>
                        <span>
                          Risk:{" "}
                          <strong className="text-amber-300 tabular-nums">
                            {u.riskScore}
                          </strong>
                        </span>
                        {(u.status === "flagged" ||
                          u.riskScore > 0 ||
                          u.lastRiskReason) && (
                          <span className="text-amber-300 font-medium">
                            Reason: {formatRiskReason(u.lastRiskReason)}
                          </span>
                        )}
                        {!clubDevices &&
                          u.sharedDeviceUsers &&
                          u.sharedDeviceUsers.length > 0 && (
                            <span className="text-rose-300 font-mono">
                              Same Device:{" "}
                              {u.sharedDeviceUsers
                                .map((name) => `@${name}`)
                                .join(", ")}
                            </span>
                          )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="rounded-lg border border-amber-500/20 bg-[#060913] px-3 py-1.5 text-right tabular-nums">
                        <span className="block text-[9px] uppercase tracking-wider text-slate-500">
                          Wallet Balance
                        </span>
                        <span className="font-space text-sm font-bold text-amber-300 inline-flex items-center gap-0.5">
                          <IndianRupee size={12} />
                          {u.balance.toFixed(2)}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={userDetailLoading}
                        onClick={() => void handleOpenUserProfile(u.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424] hover:border-amber-400/50 px-3 py-2 text-xs font-bold text-slate-100 cursor-pointer transition-colors"
                      >
                        <Eye size={13} className="text-amber-400" />
                        <span>Open Profile</span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          busyId === `user:${u.id}` || busyId === `delete:${u.id}`
                        }
                        onClick={() =>
                          void handleToggleUserSuspend(
                            u.id,
                            isSuspended ? "unsuspend" : "suspend"
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                          isSuspended
                            ? "border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300"
                            : "border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300"
                        }`}
                      >
                        {isSuspended ? (
                          <>
                            <CheckCircle2 size={13} />
                            <span>Unsuspend</span>
                          </>
                        ) : (
                          <>
                            <Ban size={13} />
                            <span>Suspend</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={busyId === `delete:${u.id}`}
                        onClick={() =>
                          setConfirmDeleteUser({
                            id: u.id,
                            username: u.username,
                            email: u.email,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-bold text-rose-300 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                )
              }

              if (users.length === 0) {
                return (
                  <div className="rounded-2xl border border-amber-500/15 casino-card p-8 text-center text-xs text-slate-500">
                    {usersBusy
                      ? "Loading users..."
                      : "No users match your search criteria."}
                  </div>
                )
              }

              if (!clubDevices) {
                return (
                  <div className="rounded-2xl border border-amber-500/15 casino-card overflow-hidden divide-y divide-slate-800/80">
                    {users.map(renderUserRow)}
                  </div>
                )
              }

              const clusterBuckets = new Map<string, AdminUserItem[]>()
              const standaloneUsers: AdminUserItem[] = []
              for (const u of users) {
                if (u.deviceClusterId) {
                  const arr = clusterBuckets.get(u.deviceClusterId)
                  if (arr) arr.push(u)
                  else clusterBuckets.set(u.deviceClusterId, [u])
                } else {
                  standaloneUsers.push(u)
                }
              }

              const multiAccountClusters = Array.from(
                clusterBuckets.entries()
              ).filter(([, members]) => members.length >= 2)
              const leftoverFromFilter = Array.from(
                clusterBuckets.entries()
              )
                .filter(([, members]) => members.length < 2)
                .flatMap(([, members]) => members)
              const uniqueUsers = [...leftoverFromFilter, ...standaloneUsers]

              return (
                <div className="space-y-4">
                  {multiAccountClusters.map(([clusterId, members], idx) => {
                    const combinedBal = members.reduce(
                      (sum, m) => sum + m.balance,
                      0
                    )
                    const fpShort = members[0]?.deviceClusterFp || clusterId
                    return (
                      <div
                        key={clusterId}
                        className="rounded-2xl border border-rose-500/35 casino-card overflow-hidden shadow-[0_0_24px_rgba(244,63,94,0.08)]"
                      >
                        <div className="px-4 sm:px-5 py-3 bg-rose-500/10 border-b border-rose-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 font-space font-bold text-rose-300">
                              <Layers size={14} />
                              Shared Device Group #{idx + 1}
                            </span>
                            <span className="rounded-full border border-rose-400/40 bg-[#060913] px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
                              {members.length} Accounts • Device #{fpShort}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-amber-300 tabular-nums">
                            Combined Wallet: ₹{combinedBal.toFixed(2)}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-800/80">
                          {members.map(renderUserRow)}
                        </div>
                      </div>
                    )
                  })}

                  {uniqueUsers.length > 0 && (
                    <div className="rounded-2xl border border-amber-500/15 casino-card overflow-hidden">
                      {multiAccountClusters.length > 0 && (
                        <div className="px-4 sm:px-5 py-2.5 bg-[#060913]/60 border-b border-slate-800/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Unique Device Accounts ({uniqueUsers.length})
                        </div>
                      )}
                      <div className="divide-y divide-slate-800/80">
                        {uniqueUsers.map(renderUserRow)}
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}
          </section>
        )}

        {tab === "games" && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {gameConfigs.map((cfg) => {
              const stat = gameStats?.[cfg.game]
              return (
                <div
                  key={cfg.game}
                  className="rounded-2xl border border-amber-500/15 casino-card p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-space text-lg font-bold text-slate-50">
                        {GAME_LABELS[cfg.game] || cfg.game} Economics
                      </h2>
                      <p className="text-xs text-slate-400">
                        Theoretical RTP {cfg.rtpPercent}% • House Edge{" "}
                        {cfg.houseEdgePercent}%
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={(e) =>
                          setGameConfigs((prev) =>
                            prev.map((c) =>
                              c.game === cfg.game
                                ? { ...c, enabled: e.target.checked }
                                : c
                            )
                          )
                        }
                        className="accent-amber-400"
                      />
                      <span>{cfg.enabled ? "Enabled" : "Paused"}</span>
                    </label>
                  </div>

                  {stat && (
                    <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-800/80 bg-[#060913] p-3 text-xs tabular-nums">
                      <div>
                        <span className="text-slate-500 block">Total Bets</span>
                        <span className="font-mono font-bold text-slate-100">
                          {stat.totalBets} (₹{stat.totalWageredInr.toFixed(2)})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          Paid Out / House P&amp;L
                        </span>
                        <span className="font-mono font-bold text-emerald-400">
                          ₹{stat.totalPaidOutInr.toFixed(2)} / ₹
                          {stat.netHouseProfitInr.toFixed(2)}
                        </span>
                      </div>
                      <div className="col-span-2 pt-1 border-t border-slate-800/80 flex justify-between">
                        <span className="text-slate-500">Observed RTP</span>
                        <span className="font-mono font-bold text-amber-300">
                          {stat.observedRtpPercent.toFixed(2)}% (target{" "}
                          {cfg.rtpPercent}%)
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[11px] uppercase text-slate-400 block mb-1">
                        Theoretical RTP (80–99%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="80"
                        max="99"
                        value={cfg.rtpPercent}
                        onChange={(e) =>
                          setGameConfigs((prev) =>
                            prev.map((c) =>
                              c.game === cfg.game
                                ? {
                                    ...c,
                                    rtpPercent: Number(e.target.value),
                                    houseEdgePercent:
                                      Math.round(
                                        (100 - Number(e.target.value)) * 100
                                      ) / 100,
                                  }
                                : c
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] uppercase text-slate-400 block mb-1">
                        Max Payout / Round (₹)
                      </label>
                      <input
                        type="number"
                        min="10"
                        value={cfg.maxPayoutInr}
                        onChange={(e) =>
                          setGameConfigs((prev) =>
                            prev.map((c) =>
                              c.game === cfg.game
                                ? { ...c, maxPayoutInr: Number(e.target.value) }
                                : c
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] uppercase text-slate-400 block mb-1">
                        Min Bet (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={cfg.minBetInr}
                        onChange={(e) =>
                          setGameConfigs((prev) =>
                            prev.map((c) =>
                              c.game === cfg.game
                                ? { ...c, minBetInr: Number(e.target.value) }
                                : c
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] uppercase text-slate-400 block mb-1">
                        Max Bet (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={cfg.maxBetInr}
                        onChange={(e) =>
                          setGameConfigs((prev) =>
                            prev.map((c) =>
                              c.game === cfg.game
                                ? { ...c, maxBetInr: Number(e.target.value) }
                                : c
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-slate-100 outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === `game:${cfg.game}`}
                    onClick={() => void handleSaveGameConfig(cfg)}
                    className="w-full rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 py-2.5 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    Save {(GAME_LABELS[cfg.game] || cfg.game).toUpperCase()} Settings
                  </button>
                </div>
              )
            })}
          </section>
        )}

        {tab === "support" && (
          <section className="animate-enter grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4">
            <div className="flex max-h-[72vh] flex-col overflow-hidden rounded-2xl border border-amber-500/15 casino-card">
              <div className="space-y-2.5 border-b border-slate-800/80 bg-[#060913]/50 p-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    setSupportSearch(supportSearchInput.trim())
                  }}
                  className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#060913] px-2.5 py-2"
                >
                  <Search size={13} className="text-slate-500" />
                  <input
                    type="search"
                    value={supportSearchInput}
                    onChange={(e) => setSupportSearchInput(e.target.value)}
                    placeholder="Search @user or email"
                    className="w-full bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-600"
                  />
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "open", label: `Open (${supportOpenCount})` },
                      {
                        id: "resolved",
                        label: `Resolved (${supportResolvedCount})`,
                      },
                      {
                        id: "all",
                        label: `All (${supportOpenCount + supportResolvedCount})`,
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSupportFilter(item.id)}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                        supportFilter === item.id
                          ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                          : "border-slate-800 bg-[#0d1424] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  <span className="ml-auto text-[10px] font-semibold text-slate-500">
                    {supportThreads.length} shown
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-slate-500">
                  {supportFilter === "resolved"
                    ? "Open a resolved query to read it, then delete it from the banner or the row trash icon."
                    : supportFilter === "open"
                      ? "Solved queries are under the Resolved filter and can be deleted there."
                      : "Solved queries can be deleted from the row trash icon or the detail banner."}
                </p>
              </div>

              <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
                {supportThreads.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    {supportFilter === "open"
                      ? "No open queries right now. Check Resolved to review closed ones."
                      : supportFilter === "resolved"
                        ? "No resolved queries yet."
                        : "No conversations yet."}
                  </p>
                ) : (
                  supportThreads.map((thread) => {
                    const active = thread.id === supportActiveId
                    return (
                      <div
                        key={thread.id}
                        className={`flex items-start gap-2 px-3.5 py-3 transition-colors ${
                          active ? "bg-[#131c31]" : "hover:bg-[#0d1424]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSupportThread(thread.id)}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-space text-xs font-bold text-slate-100">
                              @{thread.username}
                            </span>
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                thread.status === "open"
                                  ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              }`}
                            >
                              {thread.status}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            {thread.lastMessagePreview || "No messages yet"}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  thread.topic === "withdrawal"
                                    ? "bg-rose-400"
                                    : thread.topic === "game"
                                      ? "bg-amber-400"
                                      : "bg-emerald-400"
                                }`}
                              />
                              {SUPPORT_TOPIC_LABELS[thread.topic] ||
                                thread.topic}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {formatAdminIst(thread.lastMessageAt)}
                            </span>
                          </div>
                          {thread.unreadForAdmin > 0 && (
                            <span className="mt-1 inline-flex rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              {thread.unreadForAdmin} new
                            </span>
                          )}
                        </button>

                        {thread.status === "resolved" &&
                          (supportRowDeleteId === thread.id ? (
                            <span className="flex shrink-0 flex-col gap-1">
                              <button
                                type="button"
                                disabled={supportBusy}
                                onClick={() => void handleSupportRowDelete(thread.id)}
                                className="cursor-pointer rounded-md bg-rose-500 px-1.5 py-1 text-[9px] font-bold text-white hover:bg-rose-400 disabled:opacity-60"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                disabled={supportBusy}
                                onClick={() => setSupportRowDeleteId(null)}
                                className="cursor-pointer rounded-md border border-slate-700/80 px-1.5 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/[0.04] disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSupportRowDeleteId(thread.id)}
                              aria-label={`Delete resolved conversation with ${thread.username}`}
                              title="Delete resolved query"
                              className="shrink-0 cursor-pointer rounded-md border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-300 transition-colors hover:bg-rose-500/20"
                            >
                              <Trash2 size={12} />
                            </button>
                          ))}
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div className="flex min-h-[420px] max-h-[72vh] flex-col overflow-hidden rounded-2xl border border-amber-500/15 casino-card">
              {!supportDetail ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-xs text-slate-500">
                  <LifeBuoy size={26} className="text-amber-400/70" />
                  <p>Select a conversation to read and reply.</p>
                  <p className="text-[11px] text-slate-600">
                    Open tickets: {supportOpenCount} • Unread messages:{" "}
                    {supportUnreadTotal}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-500/15 bg-[#0d1424] px-4 py-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-space text-sm font-bold text-slate-50">
                          @{supportDetail.thread.username}
                        </h2>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${
                            supportDetail.thread.status === "open"
                              ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          }`}
                        >
                          {supportDetail.thread.status}
                        </span>
                        <span className="rounded-full border border-slate-700/80 bg-[#060913] px-2 py-0.5 text-[9px] font-bold text-slate-300">
                          {SUPPORT_TOPIC_LABELS[supportDetail.thread.topic] ||
                            supportDetail.thread.topic}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-400">
                        {supportDetail.thread.email ||
                          supportDetail.user?.email ||
                          "No email"}{" "}
                        • {supportDetail.thread.id.slice(0, 8)}
                      </p>
                      {supportDetail.user && (
                        <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                          <span className="rounded border border-slate-800 bg-[#060913] px-1.5 py-0.5">
                            ₹{supportDetail.user.balance.toFixed(2)}
                          </span>
                          <span className="rounded border border-slate-800 bg-[#060913] px-1.5 py-0.5">
                            status: {supportDetail.user.status}
                          </span>
                          <span className="rounded border border-slate-800 bg-[#060913] px-1.5 py-0.5">
                            risk: {supportDetail.user.riskScore}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={supportBusy}
                        onClick={() =>
                          void handleSupportStatus(
                            supportDetail.thread.status === "open"
                              ? "resolved"
                              : "open"
                          )
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                          supportDetail.thread.status === "open"
                            ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            : "border border-slate-700/80 bg-[#060913] text-slate-300 hover:border-amber-500/40 hover:text-amber-300"
                        }`}
                      >
                        {supportDetail.thread.status === "open" ? (
                          <>
                            <CheckCircle2 size={12} />
                            <span>Mark resolved</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw size={12} />
                            <span>Reopen</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSupportActiveId(null)
                          setSupportDetail(null)
                          setSupportConfirmDelete(false)
                        }}
                        aria-label="Close conversation"
                        className="cursor-pointer rounded-lg border border-slate-700/80 bg-[#060913] p-1.5 text-slate-400 hover:text-slate-100"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={supportScrollRef}
                    className="flex-1 space-y-3 overflow-y-auto bg-[#060913]/60 px-4 py-4"
                  >
                    {supportLoading ? (
                      <div className="flex h-full items-center justify-center text-xs text-slate-500">
                        <Loader2
                          size={16}
                          className="mr-2 animate-spin text-amber-400"
                        />
                        Loading messages...
                      </div>
                    ) : supportDetail.messages.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        No messages in this conversation yet.
                      </p>
                    ) : (
                      supportDetail.messages.map((message) => {
                        const isAdmin = message.senderType === "admin"
                        return (
                          <div
                            key={message.id}
                            className={`flex ${
                              isAdmin ? "justify-end" : "justify-start"
                            }`}
                          >
                            <div
                              className={`flex max-w-[80%] flex-col ${
                                isAdmin ? "items-end" : "items-start"
                              }`}
                            >
                              <span
                                className={`mb-1 px-1 text-[10px] font-bold ${
                                  isAdmin ? "text-amber-300" : "text-emerald-300"
                                }`}
                              >
                                {isAdmin
                                  ? "You · Support"
                                  : `@${supportDetail.thread.username}`}
                              </span>
                              <div
                                className={`w-full rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed ${
                                  isAdmin
                                    ? "rounded-tr-sm border-amber-500/30 bg-gradient-to-br from-amber-500/25 to-amber-400/10 text-amber-50"
                                    : "rounded-tl-sm border-slate-700/70 bg-[#131c31] text-slate-100"
                                }`}
                              >
                                <p className="whitespace-pre-wrap break-words">
                                  {message.body}
                                </p>
                                <p
                                  className={`mt-1 text-right text-[10px] tabular-nums ${
                                    isAdmin
                                      ? "text-amber-200/60"
                                      : "text-slate-500"
                                  }`}
                                >
                                  {formatAdminIst(message.createdAt)}
                                </p>
                              </div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>

                  {supportDetail.thread.status === "resolved" && (
                    <div className="shrink-0 border-t border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2 text-[11px] text-emerald-200">
                          <CheckCircle2
                            size={14}
                            className="shrink-0 text-emerald-400"
                          />
                          <span className="font-semibold">
                            This query is resolved
                          </span>
                          {supportDetail.thread.resolvedAt && (
                            <span className="text-emerald-200/60">
                              · {formatAdminIst(supportDetail.thread.resolvedAt)}
                            </span>
                          )}
                        </div>

                        {!supportConfirmDelete ? (
                          <button
                            type="button"
                            disabled={supportBusy}
                            onClick={() => setSupportConfirmDelete(true)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Trash2 size={12} />
                            Delete resolved query
                          </button>
                        ) : (
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-semibold text-slate-400">
                              Delete permanently?
                            </span>
                            <button
                              type="button"
                              disabled={supportBusy}
                              onClick={() => void handleSupportDelete()}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-rose-400 disabled:opacity-60"
                            >
                              {supportBusy ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Trash2 size={12} />
                              )}
                              Yes, delete
                            </button>
                            <button
                              type="button"
                              disabled={supportBusy}
                              onClick={() => setSupportConfirmDelete(false)}
                              className="cursor-pointer rounded-lg border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-white/[0.04] disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleSupportReply}
                    className="shrink-0 space-y-2 border-t border-amber-500/15 bg-[#0d1424] px-3 py-3"
                  >
                    {supportError && (
                      <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                        {supportError}
                      </p>
                    )}
                    <div className="flex items-end gap-2 rounded-2xl border border-slate-700/80 bg-[#060913] p-2 transition-colors focus-within:border-amber-400/70">
                      <textarea
                        value={supportReply}
                        onChange={(e) => setSupportReply(e.target.value)}
                        rows={1}
                        maxLength={2000}
                        placeholder="Write a reply..."
                        className="max-h-28 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2 text-[13px] text-slate-100 outline-none placeholder:text-slate-600"
                      />
                      <button
                        type="submit"
                        disabled={!supportReply.trim() || supportBusy}
                        aria-label="Send reply"
                        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.28)] transition-all disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {supportBusy ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Send size={15} />
                        )}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Admin replies are sent as{" "}
                      <span className="text-emerald-300">
                        playhub4u Support
                      </span>{" "}
                      and reopen the ticket.
                    </p>
                  </form>
                </>
              )}
            </div>
          </section>
        )}
      </main>

      {/* User Profile & Full History Modal */}
      {userDetail && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-4xl rounded-2xl border border-amber-500/25 casino-card p-6 space-y-5 my-8 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-500/15 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-space text-xl font-bold text-slate-50">
                    @{userDetail.user.username}
                  </h2>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      userDetail.user.status === "suspended"
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                        : userDetail.user.status === "flagged"
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                          : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    {userDetail.user.status}
                  </span>
                </div>
                <p className="font-mono text-xs text-slate-300">
                  {userDetail.user.email} • ID: {userDetail.user.id}
                </p>
                <p className="text-[11px] text-slate-400">
                  Joined {formatAdminIst(userDetail.user.createdAt)} • Last Login{" "}
                  {formatAdminIst(userDetail.user.lastLoginAt)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {userDetail.user.status === "flagged" && (
                  <button
                    type="button"
                    disabled={busyId === `user:${userDetail.user.id}`}
                    onClick={() =>
                      void handleToggleUserSuspend(
                        userDetail.user.id,
                        "clear_flag"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-300 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <CheckCircle2 size={14} />
                    <span>Clear Flag</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === `user:${userDetail.user.id}`}
                  onClick={() =>
                    void handleToggleUserSuspend(
                      userDetail.user.id,
                      userDetail.user.status === "suspended"
                        ? "unsuspend"
                        : "suspend"
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                    userDetail.user.status === "suspended"
                      ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                      : "bg-amber-400 hover:bg-amber-300 text-slate-950"
                  }`}
                >
                  {userDetail.user.status === "suspended" ? (
                    <>
                      <CheckCircle2 size={14} />
                      <span>Unsuspend Account</span>
                    </>
                  ) : (
                    <>
                      <Ban size={14} />
                      <span>Suspend Account</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busyId === `delete:${userDetail.user.id}`}
                  onClick={() =>
                    setConfirmDeleteUser({
                      id: userDetail.user.id,
                      username: userDetail.user.username,
                      email: userDetail.user.email,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Trash2 size={14} />
                  <span>Delete Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUserDetail(null)}
                  aria-label="Close user profile"
                  className="rounded-lg border border-slate-700/80 bg-[#060913] p-2 text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Profile Summary Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-amber-500/20 bg-[#060913] p-3.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                  Wallet Balance
                </span>
                <span className="font-space text-lg font-bold text-amber-300 tabular-nums">
                  ₹{userDetail.user.balance.toFixed(2)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-[#060913] p-3.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                  Total Credited
                </span>
                <span className="font-space text-lg font-bold text-emerald-400 tabular-nums">
                  ₹{userDetail.user.totalEarned.toFixed(2)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-[#060913] p-3.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                  Total Withdrawn
                </span>
                <span className="font-space text-lg font-bold text-slate-100 tabular-nums">
                  ₹{userDetail.user.totalWithdrawn.toFixed(2)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-[#060913] p-3.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                  Security Signals
                </span>
                <span className="font-mono text-xs font-bold text-slate-200">
                  {userDetail.security
                    ? `${userDetail.security.deviceCount} dev • ${userDetail.security.knownIpCount} IPs`
                    : "No signals"}
                </span>
              </div>
            </div>

            {(userDetail.user.status === "flagged" ||
              userDetail.user.riskScore > 0 ||
              userDetail.security?.lastRiskReason) && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-300 uppercase tracking-wider text-[11px]">
                    Risk / Flag Reason (Score: {userDetail.user.riskScore})
                  </span>
                  <span className="font-medium text-amber-100">
                    {formatRiskReason(userDetail.security?.lastRiskReason)}
                  </span>
                </div>
                {userDetail.security?.sharedDeviceUsers &&
                  userDetail.security.sharedDeviceUsers.length > 0 && (
                    <p className="text-[11px] text-amber-200/85">
                      Other accounts on this same device fingerprint:{" "}
                      <span className="font-mono font-semibold text-amber-100">
                        {userDetail.security.sharedDeviceUsers
                          .map((u) => `@${u}`)
                          .join(", ")}
                      </span>
                    </p>
                  )}
              </div>
            )}

            {/* History Sub-tabs */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  {
                    id: "ledger",
                    label: `Wallet Ledger (${userDetail.ledger.length})`,
                  },
                  {
                    id: "games",
                    label: `Game History (${userDetail.games.length})`,
                  },
                  {
                    id: "withdrawals",
                    label: `Withdrawals (${userDetail.withdrawals.length})`,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setUserDetailTab(t.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold border cursor-pointer transition-colors ${
                    userDetailTab === t.id
                      ? "bg-amber-400 text-slate-950 border-amber-400"
                      : "bg-[#060913] text-slate-400 border-slate-800 hover:text-slate-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Scrollable History Area */}
            <div className="flex-1 overflow-y-auto rounded-xl border border-slate-800/80 bg-[#060913] divide-y divide-slate-800/80 min-h-[220px] max-h-[340px]">
              {userDetailTab === "ledger" &&
                (userDetail.ledger.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No ledger transactions for this user.
                  </p>
                ) : (
                  userDetail.ledger.map((e) => (
                    <div
                      key={e.id}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-100 truncate">
                          {e.description}{" "}
                          <span className="font-mono text-[10px] text-slate-400 uppercase ml-1">
                            [{e.source}]
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                          <Clock size={10} />
                          {formatAdminIst(e.createdAt)} IST
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p
                          className={`font-space font-bold ${
                            e.direction === "CREDIT"
                              ? "text-emerald-400"
                              : "text-amber-300"
                          }`}
                        >
                          {e.direction === "CREDIT" ? "+" : "-"}₹
                          {e.amountInr.toFixed(2)}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          ₹{e.balanceBefore.toFixed(2)} → ₹
                          {e.balanceAfter.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))
                ))}

              {userDetailTab === "games" &&
                (userDetail.games.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No game rounds played yet.
                  </p>
                ) : (
                  userDetail.games.map((g) => {
                    const won = g.status === "cashed_out"
                    return (
                      <div
                        key={g.id}
                        className="p-3.5 flex items-center justify-between gap-3 text-xs tabular-nums"
                      >
                        <div>
                          <p className="font-semibold text-slate-100 uppercase">
                            {g.game}{" "}
                            <span className="text-[11px] font-mono text-slate-400 normal-case">
                              • Bet ₹{g.betAmountInr.toFixed(2)}
                              {g.nonce > 0 ? ` • Nonce #${g.nonce}` : ""}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatAdminIst(g.createdAt)} IST • Status: {g.status}
                          </p>
                        </div>
                        <span
                          className={`font-space font-bold ${
                            won
                              ? "text-emerald-400"
                              : g.status === "draw"
                                ? "text-amber-300"
                                : "text-rose-400"
                          }`}
                        >
                          {won
                            ? `+₹${g.payoutInr.toFixed(2)} (${g.multiplier.toFixed(2)}x)`
                            : g.status === "draw"
                              ? `₹${g.payoutInr.toFixed(2)}`
                              : `-₹${g.betAmountInr.toFixed(2)}`}
                        </span>
                      </div>
                    )
                  })
                ))}

              {userDetailTab === "withdrawals" &&
                (userDetail.withdrawals.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No withdrawal requests from this user.
                  </p>
                ) : (
                  userDetail.withdrawals.map((w) => (
                    <div
                      key={w.id}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs tabular-nums"
                    >
                      <div>
                        <p className="font-semibold text-slate-100">
                          ₹{w.amountInr.toFixed(2)} •{" "}
                          <span className="font-mono text-amber-300">
                            {w.upiId}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatAdminIst(w.createdAt)} IST
                          {w.utrNumber ? ` • UTR: ${w.utrNumber}` : ""}
                        </p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          w.status === "paid"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : w.status === "rejected"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {w.status}
                      </span>
                    </div>
                  ))
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Permanent Account Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 casino-card p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
                <Trash2 size={18} />
              </div>
              <div>
                <h3 className="font-space text-base font-bold text-slate-50">
                  Delete Account Permanently?
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  @{confirmDeleteUser.username} ({confirmDeleteUser.email})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              This will permanently delete the user account along with their
              wallet balance, ledger entries, game rounds, daily claims,
              withdrawals, fairness seeds, and security logs. This action cannot
              be undone.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyId === `delete:${confirmDeleteUser.id}`}
                onClick={() => setConfirmDeleteUser(null)}
                className="rounded-lg border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-4 py-2 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `delete:${confirmDeleteUser.id}`}
                onClick={() => void handleConfirmDeleteUser()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={13} />
                <span>
                  {busyId === `delete:${confirmDeleteUser.id}`
                    ? "Deleting..."
                    : "Confirm Delete"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
