"use client"

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  CheckCircle2,
  LifeBuoy,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react"

export type SupportTopic =
  | "otp"
  | "suspension"
  | "withdrawal"
  | "game"
  | "account"
  | "fairness"
  | "other"

export type SupportThreadStatus = "open" | "resolved"

const SUPPORT_TOPIC_LABELS: Record<SupportTopic, string> = {
  otp: "OTP / Login",
  suspension: "Suspension",
  withdrawal: "Withdrawals",
  game: "Game issue",
  account: "Account",
  fairness: "Fairness",
  other: "Other",
}

export interface AdminSupportThread {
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
  isGuest?: boolean
}

export interface AdminSupportMessage {
  id: string
  senderType: "user" | "admin" | "system"
  senderName: string
  body: string
  createdAt: string
}

export interface AdminSupportDetail {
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

interface AdminSupportPanelProps {
  initialOpenCount: number
  initialResolvedCount?: number
  initialUnreadTotal: number
  onCountsChange: (
    openCount: number,
    unreadTotal: number,
    resolvedCount?: number
  ) => void
  onSessionExpired: () => void
  formatTime: (iso: string) => string
}

function threadsSignature(rows: AdminSupportThread[]): string {
  return rows
    .map(
      (t) =>
        `${t.id}:${t.status}:${t.messageCount}:${t.unreadForAdmin}:${t.lastMessageAt}`
    )
    .join("|")
}

function detailSignature(detail: AdminSupportDetail): string {
  const lastMsg = detail.messages[detail.messages.length - 1]
  return `${detail.thread.id}:${detail.thread.status}:${detail.thread.messageCount}:${detail.messages.length}:${lastMsg?.id || ""}:${detail.user?.status || ""}`
}

function AdminSupportPanel({
  initialOpenCount,
  initialResolvedCount = 0,
  initialUnreadTotal,
  onCountsChange,
  onSessionExpired,
  formatTime,
}: AdminSupportPanelProps) {
  const [threads, setThreads] = useState<AdminSupportThread[]>([])
  const [threadsLoaded, setThreadsLoaded] = useState(false)
  const [filter, setFilter] = useState<"open" | "resolved" | "all">("open")
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [openCount, setOpenCount] = useState(initialOpenCount)
  const [resolvedCount, setResolvedCount] = useState(initialResolvedCount)
  const [unreadTotal, setUnreadTotal] = useState(initialUnreadTotal)

  const [activeId, setActiveId] = useState<string | null>(null)
  const [detail, setDetail] = useState<AdminSupportDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [reply, setReply] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [rowDeleteId, setRowDeleteId] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null)
  const detailCacheRef = useRef<Map<string, AdminSupportDetail>>(new Map())
  const detailAbortRef = useRef<AbortController | null>(null)
  const detailReqSeqRef = useRef(0)
  const lastThreadsSigRef = useRef("")
  const lastDetailSigRef = useRef("")
  const lastReportedCountsRef = useRef({
    openCount: initialOpenCount,
    resolvedCount: initialResolvedCount,
    unreadTotal: initialUnreadTotal,
  })

  const reportCounts = useCallback(
    (nextOpen: number, nextUnread: number, nextResolved?: number) => {
      const resolvedVal =
        typeof nextResolved === "number" ? nextResolved : resolvedCount
      setOpenCount(nextOpen)
      setUnreadTotal(nextUnread)
      if (typeof nextResolved === "number") {
        setResolvedCount(nextResolved)
      }
      if (
        lastReportedCountsRef.current.openCount !== nextOpen ||
        lastReportedCountsRef.current.unreadTotal !== nextUnread ||
        lastReportedCountsRef.current.resolvedCount !== resolvedVal
      ) {
        lastReportedCountsRef.current = {
          openCount: nextOpen,
          unreadTotal: nextUnread,
          resolvedCount: resolvedVal,
        }
        onCountsChange(nextOpen, nextUnread, resolvedVal)
      }
    },
    [onCountsChange, resolvedCount]
  )

  const loadThreads = useCallback(
    async (statusFilter: string, query: string) => {
      try {
        const params = new URLSearchParams({ status: statusFilter })
        if (query.trim()) params.set("q", query.trim())
        const res = await fetch(`/api/admin/support?${params.toString()}`, {
          cache: "no-store",
        })
        if (res.status === 401) {
          onSessionExpired()
          return
        }
        if (!res.ok) return
        const data = await res.json()
        const nextRows: AdminSupportThread[] = Array.isArray(data?.threads)
          ? data.threads
          : []
        const nextSig = threadsSignature(nextRows)
        if (nextSig !== lastThreadsSigRef.current) {
          lastThreadsSigRef.current = nextSig
          setThreads(nextRows)
        }
        reportCounts(
          Number(data?.openCount || 0),
          Number(data?.unreadTotal || 0),
          typeof data?.resolvedCount === "number"
            ? Number(data.resolvedCount)
            : undefined
        )
      } catch {
        // Polling will retry cleanly.
      } finally {
        setThreadsLoaded(true)
      }
    },
    [onSessionExpired, reportCounts]
  )

  const loadDetail = useCallback(
    async (threadId: string, quiet = false) => {
      detailAbortRef.current?.abort()
      const controller = new AbortController()
      detailAbortRef.current = controller
      const seq = ++detailReqSeqRef.current

      if (!quiet) {
        setDetailLoading(true)
      }

      try {
        const res = await fetch(
          `/api/admin/support/${encodeURIComponent(threadId)}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        )
        if (seq !== detailReqSeqRef.current) return
        if (res.status === 401) {
          onSessionExpired()
          return
        }
        if (!res.ok) {
          if (res.status === 404) {
            detailCacheRef.current.delete(threadId)
            setActiveId(null)
            setDetail(null)
          }
          return
        }
        const data: AdminSupportDetail = await res.json()
        if (seq !== detailReqSeqRef.current) return

        detailCacheRef.current.set(threadId, data)
        const nextSig = detailSignature(data)
        if (nextSig !== lastDetailSigRef.current || !quiet) {
          lastDetailSigRef.current = nextSig
          setDetail(data)
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return
        // Polling will retry.
      } finally {
        if (seq === detailReqSeqRef.current) {
          setDetailLoading(false)
        }
      }
    },
    [onSessionExpired]
  )

  useEffect(() => {
    const kickoff = window.setTimeout(() => {
      void loadThreads(filter, search)
    }, 0)

    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void loadThreads(filter, search)
    }, 6_000)

    function handleVisibility() {
      if (!document.hidden) {
        void loadThreads(filter, search)
      }
    }
    document.addEventListener("visibilitychange", handleVisibility)

    return () => {
      window.clearTimeout(kickoff)
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", handleVisibility)
    }
  }, [filter, search, loadThreads])

  useEffect(() => {
    if (!activeId) return
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void loadDetail(activeId, true)
    }, 4_000)

    return () => {
      window.clearInterval(timer)
    }
  }, [activeId, loadDetail])

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [detail?.messages.length, activeId])

  const selectedThreadSummary = useMemo(
    () => threads.find((t) => t.id === activeId) || null,
    [threads, activeId]
  )

  const headerThread =
    detail?.thread?.id === activeId ? detail.thread : selectedThreadSummary

  function handleSelectThread(thread: AdminSupportThread) {
    if (thread.id === activeId) return

    setActiveId(thread.id)
    setReply("")
    setError("")
    setConfirmDelete(false)

    // Clear unread badge optimistically right away so it disappears on click.
    if (thread.unreadForAdmin > 0) {
      const unreadDelta = thread.unreadForAdmin
      setThreads((prev) => {
        const next = prev.map((row) =>
          row.id === thread.id ? { ...row, unreadForAdmin: 0 } : row
        )
        lastThreadsSigRef.current = threadsSignature(next)
        return next
      })
      reportCounts(openCount, Math.max(0, unreadTotal - unreadDelta))
    }

    const cached = detailCacheRef.current.get(thread.id)
    if (cached) {
      lastDetailSigRef.current = detailSignature(cached)
      setDetail(cached)
      setDetailLoading(false)
      void loadDetail(thread.id, true)
      requestAnimationFrame(() => replyInputRef.current?.focus())
    } else {
      lastDetailSigRef.current = ""
      setDetail(null)
      void loadDetail(thread.id, false)
    }
  }

  async function handleReply(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const body = reply.trim()
    if (!activeId || !body || busy) return

    setBusy(true)
    setError("")

    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(activeId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        }
      )
      if (res.status === 401) {
        onSessionExpired()
        return
      }
      const data: AdminSupportDetail | { error?: string } | null = await res
        .json()
        .catch(() => null)
      if (!res.ok || !data || !("thread" in data)) {
        setError(
          (data && "error" in data && data.error) ||
            "Could not send the reply."
        )
        return
      }
      detailCacheRef.current.set(activeId, data)
      lastDetailSigRef.current = detailSignature(data)
      setDetail(data)
      setReply("")
      setThreads((prev) => {
        const next = prev.map((row) =>
          row.id === activeId ? data.thread : row
        )
        lastThreadsSigRef.current = threadsSignature(next)
        return next
      })
      void loadThreads(filter, search)
      requestAnimationFrame(() => replyInputRef.current?.focus())
    } catch {
      setError("Network error while sending the reply.")
    } finally {
      setBusy(false)
    }
  }

  async function handleStatus(next: SupportThreadStatus) {
    if (!activeId || busy) return

    setBusy(true)
    setError("")

    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(activeId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: next }),
        }
      )
      if (res.status === 401) {
        onSessionExpired()
        return
      }
      const data: AdminSupportDetail | { error?: string } | null = await res
        .json()
        .catch(() => null)
      if (!res.ok || !data || !("thread" in data)) {
        setError(
          (data && "error" in data && data.error) ||
            "Could not update the conversation."
        )
        return
      }
      detailCacheRef.current.set(activeId, data)
      lastDetailSigRef.current = detailSignature(data)
      setDetail(data)
      void loadThreads(filter, search)
    } catch {
      setError("Network error while updating the conversation.")
    } finally {
      setBusy(false)
    }
  }

  async function deleteThreadById(threadId: string) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const res = await fetch(
        `/api/admin/support/${encodeURIComponent(threadId)}`,
        { method: "DELETE" }
      )
      if (res.status === 401) {
        onSessionExpired()
        return
      }
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error || "Could not delete the conversation.")
        return
      }
      detailCacheRef.current.delete(threadId)
      if (activeId === threadId) {
        lastDetailSigRef.current = ""
        setActiveId(null)
        setDetail(null)
        setConfirmDelete(false)
      }
      if (rowDeleteId === threadId) {
        setRowDeleteId(null)
      }
      void loadThreads(filter, search)
    } catch {
      setError("Network error while deleting the conversation.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4">
      <div className="flex max-h-[72vh] flex-col overflow-hidden rounded-2xl border border-amber-500/15 casino-card">
        <div className="space-y-2.5 border-b border-slate-800/80 bg-[#060913]/50 p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setSearch(searchInput.trim())
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#060913] px-2.5 py-2"
          >
            <Search size={13} className="text-slate-500" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search @user or email"
              className="w-full bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-600"
            />
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "open", label: `Open (${openCount})` },
                { id: "resolved", label: `Resolved (${resolvedCount})` },
                {
                  id: "all",
                  label: `All (${openCount + resolvedCount})`,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  filter === item.id
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                    : "border-slate-800 bg-[#0d1424] text-slate-400 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
            <span className="ml-auto text-[10px] font-semibold text-slate-500">
              {threads.length} shown
            </span>
          </div>
        </div>

        <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
          {!threadsLoaded ? (
            <div className="space-y-2 p-3 animate-pulse">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl border border-slate-800/70 bg-[#060913]/70"
                />
              ))}
            </div>
          ) : threads.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No conversations in this view.
            </p>
          ) : (
            threads.map((thread) => {
              const active = thread.id === activeId
              return (
                <div
                  key={thread.id}
                  className={`flex items-start gap-2 px-3.5 py-3 transition-colors ${
                    active ? "bg-[#131c31]" : "hover:bg-[#0d1424]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectThread(thread)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-space text-xs font-bold text-slate-100">
                        {thread.isGuest
                          ? thread.email || "Guest"
                          : `@${thread.username}`}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {thread.isGuest && (
                          <span className="rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300">
                            Guest
                          </span>
                        )}
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            thread.status === "open"
                              ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          }`}
                        >
                          {thread.status}
                        </span>
                      </div>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {thread.lastMessagePreview || "No messages yet"}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            thread.topic === "withdrawal" ||
                            thread.topic === "suspension"
                              ? "bg-rose-400"
                              : thread.topic === "game" ||
                                  thread.topic === "otp"
                                ? "bg-amber-400"
                                : "bg-emerald-400"
                          }`}
                        />
                        {SUPPORT_TOPIC_LABELS[thread.topic] || thread.topic}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatTime(thread.lastMessageAt)}
                      </span>
                    </div>
                    {thread.unreadForAdmin > 0 && (
                      <span className="mt-1 inline-flex rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        {thread.unreadForAdmin} new
                      </span>
                    )}
                  </button>

                  {thread.status === "resolved" &&
                    (rowDeleteId === thread.id ? (
                      <span className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteThreadById(thread.id)}
                          className="cursor-pointer rounded-md bg-rose-500 px-1.5 py-1 text-[9px] font-bold text-white hover:bg-rose-400 disabled:opacity-60"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setRowDeleteId(null)}
                          className="cursor-pointer rounded-md border border-slate-700/80 px-1.5 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/[0.04] disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRowDeleteId(thread.id)}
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
        {!activeId || !headerThread ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-xs text-slate-500">
            <LifeBuoy size={26} className="text-amber-400/70" />
            <p>Select a conversation to read and reply.</p>
            <p className="text-[11px] text-slate-600">
              Open tickets: {openCount} • Unread messages: {unreadTotal}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-500/15 bg-[#0d1424] px-4 py-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-space text-sm font-bold text-slate-50">
                    {headerThread.isGuest
                      ? detail?.user
                        ? `@${detail.user.username}`
                        : headerThread.email || "Guest"
                      : `@${headerThread.username}`}
                  </h2>
                  {headerThread.isGuest && (
                    <span className="rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[9px] font-bold uppercase text-sky-300">
                      Guest Ticket
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${
                      headerThread.status === "open"
                        ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    {headerThread.status}
                  </span>
                  <span className="rounded-full border border-slate-700/80 bg-[#060913] px-2 py-0.5 text-[9px] font-bold text-slate-300">
                    {SUPPORT_TOPIC_LABELS[headerThread.topic] ||
                      headerThread.topic}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-slate-400">
                  {headerThread.email || detail?.user?.email || "No email"} •{" "}
                  {headerThread.id.slice(0, 8)}
                </p>
                {detail?.user && (
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                    <span className="rounded border border-slate-800 bg-[#060913] px-1.5 py-0.5">
                      ₹{detail.user.balance.toFixed(2)}
                    </span>
                    <span className="rounded border border-slate-800 bg-[#060913] px-1.5 py-0.5">
                      status: {detail.user.status}
                    </span>
                    <span className="rounded border border-slate-800 bg-[#060913] px-1.5 py-0.5">
                      risk: {detail.user.riskScore}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleStatus(
                      headerThread.status === "open" ? "resolved" : "open"
                    )
                  }
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                    headerThread.status === "open"
                      ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                      : "border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                  }`}
                >
                  {headerThread.status === "open" ? (
                    <>
                      <CheckCircle2 size={12} />
                      <span>Resolve</span>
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
                    detailAbortRef.current?.abort()
                    setActiveId(null)
                    setDetail(null)
                    setDetailLoading(false)
                  }}
                  aria-label="Close conversation"
                  className="cursor-pointer rounded-lg border border-slate-700/80 bg-[#060913] p-1.5 text-slate-400 hover:text-slate-100"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div
              ref={scrollRef}
              className="flex-1 space-y-3 overflow-y-auto bg-[#060913]/60 px-4 py-4"
            >
              {detailLoading && !detail ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-16 w-3/5 rounded-2xl bg-[#131c31]/80 border border-slate-800/70" />
                  <div className="ml-auto h-14 w-2/3 rounded-2xl bg-amber-500/10 border border-amber-500/20" />
                </div>
              ) : !detail || detail.messages.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  No messages in this conversation yet.
                </p>
              ) : (
                detail.messages.map((message) => {
                  if (message.senderType === "system") {
                    return (
                      <div key={message.id} className="flex justify-center">
                        <div className="max-w-[90%] rounded-xl border border-slate-800/90 bg-[#0d1424]/85 px-3.5 py-2 text-center text-[11px] leading-relaxed text-slate-300">
                          <p className="mb-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300/85">
                            Auto-Welcome • {message.senderName || "Support"}
                          </p>
                          <p className="whitespace-pre-wrap break-words">
                            {message.body}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-500 tabular-nums">
                            {formatTime(message.createdAt)}
                          </p>
                        </div>
                      </div>
                    )
                  }

                  const isAdmin = message.senderType === "admin"
                  return (
                    <div
                      key={message.id}
                      className={`flex ${
                        isAdmin ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed ${
                          isAdmin
                            ? "rounded-br-sm border-amber-500/30 bg-gradient-to-br from-amber-500/25 to-amber-400/10 text-amber-50"
                            : "rounded-bl-sm border-slate-700/70 bg-[#131c31] text-slate-100"
                        }`}
                      >
                        <p
                          className={`mb-1 text-[10px] font-bold uppercase tracking-wider ${
                            isAdmin ? "text-amber-300" : "text-emerald-300"
                          }`}
                        >
                          {message.senderName || (isAdmin ? "Support" : "User")}
                        </p>
                        <p className="whitespace-pre-wrap break-words">
                          {message.body}
                        </p>
                        <p
                          className={`mt-1 text-right text-[10px] tabular-nums ${
                            isAdmin ? "text-amber-200/60" : "text-slate-500"
                          }`}
                        >
                          {formatTime(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {headerThread.status === "resolved" && (
              <div className="shrink-0 border-t border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-[11px] text-emerald-200">
                    <CheckCircle2
                      size={14}
                      className="shrink-0 text-emerald-400"
                    />
                    <span className="font-semibold">This query is resolved</span>
                    {headerThread.resolvedAt && (
                      <span className="text-emerald-200/60">
                        · {formatTime(headerThread.resolvedAt)}
                      </span>
                    )}
                  </div>

                  {!confirmDelete ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDelete(true)}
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
                        disabled={busy}
                        onClick={() => void deleteThreadById(headerThread.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-rose-400 disabled:opacity-60"
                      >
                        {busy ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Trash2 size={12} />
                        )}
                        Yes, delete
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDelete(false)}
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
              onSubmit={handleReply}
              className="shrink-0 space-y-2 border-t border-amber-500/15 bg-[#0d1424] px-3 py-3"
            >
              {error && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                  {error}
                </p>
              )}
              <div className="flex items-end gap-2 rounded-2xl border border-slate-700/80 bg-[#060913] p-2 transition-colors focus-within:border-amber-400/70">
                <textarea
                  ref={replyInputRef}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault()
                      void handleReply()
                    }
                  }}
                  rows={1}
                  maxLength={2000}
                  placeholder="Write a reply... (Enter to send)"
                  className="max-h-28 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2 text-[13px] text-slate-100 outline-none placeholder:text-slate-600"
                />
                <button
                  type="submit"
                  disabled={!reply.trim() || busy}
                  aria-label="Send reply"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.28)] transition-all disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Send size={15} />
                  )}
                </button>
              </div>
              <p className="text-[10px] text-slate-500">
                Admin replies are sent as{" "}
                <span className="text-emerald-300">playhub4u Support</span> and
                reopen the ticket.
              </p>
            </form>
          </>
        )}
      </div>
    </section>
  )
}

export default memo(AdminSupportPanel)
