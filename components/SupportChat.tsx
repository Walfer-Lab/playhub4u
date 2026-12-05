"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react"

type SupportSenderType = "user" | "admin" | "system"
type SupportThreadStatus = "open" | "resolved"
type SupportTopic =
  | "otp"
  | "suspension"
  | "withdrawal"
  | "game"
  | "account"
  | "fairness"
  | "other"

interface SupportMessage {
  id: string
  senderType: SupportSenderType
  senderName: string
  body: string
  createdAt: string
}

interface SupportThread {
  id: string
  topic: SupportTopic
  status: SupportThreadStatus
  messageCount: number
  lastMessageAt: string
  lastMessagePreview: string
  lastSenderType: SupportSenderType
  createdAt: string
  resolvedAt: string | null
  isGuest?: boolean
  email?: string
}

interface SupportChatPayload {
  thread: SupportThread | null
  messages: SupportMessage[]
  guestEmail?: string | null
}

const MAX_MESSAGE_LENGTH = 2000

const LOGGED_IN_TOPICS: { id: SupportTopic; label: string; hint: string }[] = [
  { id: "withdrawal", label: "Withdrawals", hint: "UPI payout help" },
  { id: "game", label: "Game issue", hint: "Rounds & results" },
  { id: "account", label: "Account", hint: "Login & security" },
  { id: "fairness", label: "Fairness", hint: "Seeds & proofs" },
  { id: "other", label: "Something else", hint: "We're listening" },
]

const GUEST_TOPICS: { id: SupportTopic; label: string; hint: string }[] = [
  {
    id: "otp",
    label: "OTP / Login Issue",
    hint: "Code not arriving, expired, or email error",
  },
  {
    id: "suspension",
    label: "Account Suspension",
    hint: "Account suspended or flagged review",
  },
  {
    id: "withdrawal",
    label: "Withdrawal / UPI Issue",
    hint: "Pending payout or UPI status",
  },
  {
    id: "account",
    label: "Account & Access",
    hint: "Email access or login problem",
  },
  {
    id: "other",
    label: "Other Question",
    hint: "General help before signing in",
  },
]

const TOPIC_LABELS: Record<SupportTopic, string> = {
  otp: "OTP / Login Issue",
  suspension: "Account Suspension",
  withdrawal: "Withdrawal / UPI Issue",
  game: "Game Issue",
  account: "Account & Access",
  fairness: "Fairness & Seeds",
  other: "Other Question",
}

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso))
  } catch {
    return ""
  }
}

function formatDay(iso: string): string {
  try {
    const date = new Date(iso)
    const today = new Date()
    const sameDay =
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate()
    if (sameDay) return "Today"
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
    }).format(date)
  } catch {
    return ""
  }
}

interface SupportChatProps {
  mode?: "floating" | "page"
  username?: string | null
  defaultEmail?: string
}

export default function SupportChat({
  mode = "floating",
  username,
  defaultEmail = "",
}: SupportChatProps) {
  const pathname = usePathname()
  const isPage = mode === "page"
  const isAuthenticated = Boolean(username)
  const isGameArena =
    pathname.startsWith("/games/") && pathname !== "/games"

  const [open, setOpen] = useState(isPage)
  const [chat, setChat] = useState<SupportChatPayload>({
    thread: null,
    messages: [],
    guestEmail: null,
  })
  const [unread, setUnread] = useState(0)
  const [guestPollingActive, setGuestPollingActive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState("")
  const [topic, setTopic] = useState<SupportTopic>("other")
  const [error, setError] = useState("")

  // Guided guest intake states
  const [guestStep, setGuestStep] = useState<"topic" | "email">("topic")
  const [guestTopic, setGuestTopic] = useState<SupportTopic | null>(null)
  const [guestEmail, setGuestEmail] = useState(defaultEmail)
  const [guestEmailEdited, setGuestEmailEdited] = useState(false)
  const [guestResetRequested, setGuestResetRequested] = useState(false)

  const resolvedGuestEmail = guestEmailEdited
    ? guestEmail
    : guestEmail || defaultEmail

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const emailInputRef = useRef<HTMLInputElement | null>(null)
  const lastChatSigRef = useRef("")

  useEffect(() => {
    if (isPage) return
    function onOpenSupport(e: Event) {
      const detail = (e as CustomEvent<{ email?: string }>).detail
      if (detail?.email) {
        setGuestEmail(detail.email)
        setGuestEmailEdited(true)
      }
      setOpen(true)
    }
    function onToggleSupport() {
      setOpen((value) => !value)
    }
    window.addEventListener("playhub:open-support", onOpenSupport)
    window.addEventListener("playhub:toggle-support", onToggleSupport)
    return () => {
      window.removeEventListener("playhub:open-support", onOpenSupport)
      window.removeEventListener("playhub:toggle-support", onToggleSupport)
    }
  }, [isPage])

  useEffect(() => {
    if (isPage) return
    window.dispatchEvent(
      new CustomEvent("playhub:support-unread", { detail: { unread } })
    )
  }, [unread, isPage])

  const loadChat = useCallback(async (markRead: boolean) => {
    try {
      const res = await fetch("/api/support/chat", { cache: "no-store" })
      if (!res.ok) return
      const data = await res.json()
      const nextThread = data?.thread || null
      const nextMessages: SupportMessage[] = Array.isArray(data?.messages)
        ? data.messages
        : []
      const lastMsg = nextMessages[nextMessages.length - 1]
      const nextSig = `${nextThread?.id || ""}:${nextThread?.status || ""}:${nextMessages.length}:${lastMsg?.id || ""}:${data?.guestEmail || ""}`
      if (nextSig !== lastChatSigRef.current) {
        lastChatSigRef.current = nextSig
        setChat({
          thread: nextThread,
          messages: nextMessages,
          guestEmail: data?.guestEmail || null,
        })
      }
      if (nextThread) {
        setGuestPollingActive(true)
      }
      const unreadCount = Number(data?.unreadForUser || 0)
      if (markRead) {
        setUnread(0)
        if (unreadCount > 0) {
          void fetch("/api/support/chat/read", { method: "POST" })
        }
      } else {
        setUnread(unreadCount)
      }
    } catch {
      // Polling will retry; keep the current conversation visible.
    } finally {
      setLoading(false)
    }
  }, [])

  const loadUnread = useCallback(async () => {
    try {
      const res = await fetch("/api/support/unread", { cache: "no-store" })
      if (!res.ok) return false
      const data = await res.json()
      setUnread(Number(data?.unread || 0))
      const active = Boolean(data?.active)
      if (active) setGuestPollingActive(true)
      return active
    } catch {
      return false
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated) {
      const kickoff = window.setTimeout(() => void loadUnread(), 0)
      const timer = window.setInterval(() => void loadUnread(), 30_000)
      return () => {
        window.clearTimeout(kickoff)
        window.clearInterval(timer)
      }
    }

    // For guests, probe once on mount; only keep polling if they have a guest ticket cookie.
    let timer: number | undefined
    const kickoff = window.setTimeout(async () => {
      const active = await loadUnread()
      if (active) {
        timer = window.setInterval(() => void loadUnread(), 30_000)
      }
    }, 0)

    return () => {
      window.clearTimeout(kickoff)
      if (timer) window.clearInterval(timer)
    }
  }, [isAuthenticated, guestPollingActive, loadUnread])

  useEffect(() => {
    if (!open) return
    const kickoff = window.setTimeout(() => void loadChat(true), 0)
    if (!isAuthenticated && !guestPollingActive) {
      return () => window.clearTimeout(kickoff)
    }
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void loadChat(true)
    }, 4_000)
    return () => {
      window.clearTimeout(kickoff)
      window.clearInterval(timer)
    }
  }, [isAuthenticated, guestPollingActive, open, loadChat])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [
    chat.messages.length,
    open,
    chat.thread?.status,
    guestStep,
    guestResetRequested,
  ])

  async function handleStartGuestTicket(e: React.FormEvent) {
    e.preventDefault()
    if (sending || !guestTopic) return
    const cleanedEmail = resolvedGuestEmail.trim().toLowerCase()
    if (!cleanedEmail) {
      setError("Please enter your email address.")
      return
    }

    setSending(true)
    setError("")

    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          topic: guestTopic,
          email: cleanedEmail,
          reset: guestResetRequested,
        }),
      })
      const data = await res.json().catch(() => null)

      if (!res.ok) {
        setError(data?.error || "Could not create support ticket.")
        return
      }

      setChat({
        thread: data?.thread || null,
        messages: Array.isArray(data?.messages) ? data.messages : [],
        guestEmail: data?.guestEmail || cleanedEmail,
      })
      setGuestPollingActive(true)
      setGuestResetRequested(false)
      setUnread(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setSending(false)
    }
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    if (!isAuthenticated && !chat.thread) return

    setSending(true)
    setError("")

    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          topic: isAuthenticated ? topic : chat.thread?.topic || "other",
        }),
      })
      const data = await res.json().catch(() => null)

      if (!res.ok) {
        setError(data?.error || "Could not send your message.")
        return
      }

      setChat({
        thread: data?.thread || null,
        messages: Array.isArray(data?.messages) ? data.messages : [],
        guestEmail: data?.guestEmail || chat.guestEmail || null,
      })
      setDraft("")
      setUnread(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setSending(false)
    }
  }

  function handleSelectGuestTopic(chosen: SupportTopic) {
    setGuestTopic(chosen)
    setGuestStep("email")
    setError("")
    window.setTimeout(() => emailInputRef.current?.focus(), 40)
  }

  function handleStartFreshGuestTicket() {
    setGuestResetRequested(true)
    setGuestStep("topic")
    setGuestTopic(null)
    setError("")
  }

  const showGuestIntake =
    !isAuthenticated && (!chat.thread || guestResetRequested)
  const showTopicPicker =
    isAuthenticated && (!chat.thread || chat.thread.status === "resolved")
  const canSend =
    draft.trim().length > 0 &&
    !sending &&
    (isAuthenticated || Boolean(chat.thread && !guestResetRequested))

  const activeTicketEmail = chat.thread?.email || chat.guestEmail || guestEmail

  const panel = (
    <div
      className={`flex flex-col overflow-hidden border border-amber-500/25 casino-card shadow-[0_24px_80px_rgba(2,6,23,0.85)] ${
        isPage
          ? "h-[min(72dvh,720px)] rounded-3xl"
          : "h-[min(72dvh,590px)] rounded-3xl animate-pop"
      }`}
    >
      <div className="h-1 w-full shrink-0 bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400" />

      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/15 bg-[#0d1424] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-400/15 text-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.2)]">
            <LifeBuoy size={17} />
          </div>
          <div>
            <p className="font-space text-sm font-bold text-slate-50">
              playhub4u Support
            </p>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 casino-glow-pulse" />
              <span>
                {isAuthenticated
                  ? "Private chat • typically replies in minutes"
                  : showGuestIntake
                    ? "Quick ticket setup • 2 easy steps"
                    : `Ticket ${chat.thread ? `#${chat.thread.id.slice(0, 8)}` : "active"} • replies appear here`}
              </span>
            </p>
          </div>
        </div>
        {!isPage && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Minimize support chat"
            className="rounded-lg border border-slate-700/80 bg-[#060913]/90 p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-y-auto bg-[#060913]/60 px-3.5 py-4"
      >
        {loading ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            <Loader2 size={16} className="mr-2 animate-spin text-amber-400" />
            Loading conversation...
          </div>
        ) : showGuestIntake ? (
          <div className="space-y-3">
            <div className="space-y-2 rounded-2xl border border-amber-500/20 bg-[#0d1424]/85 p-3.5 text-xs leading-relaxed text-slate-300">
              <p className="flex items-center gap-1.5 font-bold text-amber-300">
                <Sparkles size={13} />
                Need help before signing in?
              </p>
              <p>
                Tell us what your issue is about and your email — we&apos;ll
                create a support ticket and start a live conversation right
                here.
              </p>
            </div>

            {/* Step 1 prompt bubble */}
            <div className="flex items-end gap-2 justify-start">
              <div className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                <ShieldCheck size={13} />
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-slate-700/70 bg-[#131c31] px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-100">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  playhub4u Support
                </p>
                <p>First, what is your issue regarding?</p>
              </div>
            </div>

            {guestStep === "topic" ? (
              <div className="space-y-1.5 pl-9">
                {GUEST_TOPICS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectGuestTopic(item.id)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-[#0d1424] hover:border-amber-400/60 hover:bg-amber-500/10 px-3 py-2.5 text-left transition-colors cursor-pointer group"
                  >
                    <div>
                      <span className="block text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors">
                        {item.label}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        {item.hint}
                      </span>
                    </div>
                    <ArrowRight
                      size={14}
                      className="shrink-0 text-slate-500 group-hover:text-amber-300 transition-colors"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <>
                {/* Selected issue user bubble */}
                {guestTopic && (
                  <div className="flex items-end gap-2 justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-amber-500/30 bg-gradient-to-br from-amber-500/25 to-amber-400/10 px-3.5 py-2 text-[13px] text-amber-50">
                      <p className="font-semibold">
                        {TOPIC_LABELS[guestTopic]}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setGuestStep("topic")
                          setError("")
                        }}
                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300 hover:underline cursor-pointer"
                      >
                        <ArrowLeft size={10} />
                        Change issue
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2 email prompt bubble */}
                <div className="flex items-end gap-2 justify-start">
                  <div className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                    <ShieldCheck size={13} />
                  </div>
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-slate-700/70 bg-[#131c31] px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-100">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      playhub4u Support
                    </p>
                    <p>
                      Got it —{" "}
                      <strong className="text-amber-300">
                        {guestTopic ? TOPIC_LABELS[guestTopic] : "Support"}
                      </strong>
                      . Enter your email address below and we&apos;ll create a
                      ticket to start the conversation.
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {chat.messages.length === 0 && (
              <div className="space-y-2 rounded-2xl border border-amber-500/20 bg-[#0d1424]/80 p-3.5 text-xs leading-relaxed text-slate-300">
                <p className="flex items-center gap-1.5 font-bold text-amber-300">
                  <Sparkles size={13} />
                  Welcome to the support desk
                </p>
                <p>
                  This is a private chat tied to your{" "}
                  <strong className="text-slate-100">@{username}</strong> account.
                  Pick a topic and tell us what happened — never share passwords
                  or OTP codes.
                </p>
              </div>
            )}

            {chat.messages.map((message, index) => {
              const isUser = message.senderType === "user"
              const messageDay = formatDay(message.createdAt)
              const previousDay =
                index > 0 ? formatDay(chat.messages[index - 1].createdAt) : null
              return (
                <div key={message.id} className="space-y-2">
                  {messageDay !== previousDay && (
                    <div className="flex items-center gap-2 py-1">
                      <span className="h-px flex-1 bg-slate-800/80" />
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                        {messageDay}
                      </span>
                      <span className="h-px flex-1 bg-slate-800/80" />
                    </div>
                  )}

                  <div
                    className={`flex items-end gap-2 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <div className="mb-4 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                        <ShieldCheck size={13} />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        isUser
                          ? "rounded-br-sm border-amber-500/30 bg-gradient-to-br from-amber-500/25 to-amber-400/10 text-amber-50"
                          : "rounded-bl-sm border-slate-700/70 bg-[#131c31] text-slate-100"
                      }`}
                    >
                      {!isUser && (
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          {message.senderName || "Support"}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">
                        {message.body}
                      </p>
                      <p
                        className={`mt-1 text-right text-[10px] tabular-nums ${
                          isUser ? "text-amber-200/60" : "text-slate-500"
                        }`}
                      >
                        {formatTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}

            {chat.thread?.status === "resolved" && (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-200">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                  <span>
                    This ticket was marked resolved. Send a new message below to
                    reopen it{!isAuthenticated ? ", or start a new ticket" : ""}.
                  </span>
                </div>
                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={handleStartFreshGuestTicket}
                    className="self-start rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer transition-colors"
                  >
                    Start new ticket
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {showGuestIntake ? (
        guestStep === "topic" ? (
          <div className="shrink-0 border-t border-amber-500/15 bg-[#0d1424] px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Lock size={11} className="text-emerald-400" />
                Select an issue above to continue
              </span>
              {chat.thread && (
                <button
                  type="button"
                  onClick={() => {
                    setGuestResetRequested(false)
                    setError("")
                  }}
                  className="text-[11px] font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  Back to ticket
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleStartGuestTicket}
            className="shrink-0 space-y-2 border-t border-amber-500/15 bg-[#0d1424] px-3 py-3"
          >
            {error && (
              <p className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                <AlertCircle size={12} className="shrink-0" />
                <span>{error}</span>
              </p>
            )}

            <div className="flex items-center gap-2 rounded-2xl border border-slate-700/80 bg-[#060913] px-3 py-2 transition-colors focus-within:border-amber-400/70">
              <Mail size={15} className="shrink-0 text-slate-500" />
              <input
                ref={emailInputRef}
                type="email"
                value={resolvedGuestEmail}
                onChange={(e) => {
                  setGuestEmail(e.target.value)
                  setGuestEmailEdited(true)
                }}
                placeholder="Enter your email (you@gmail.com)"
                required
                autoComplete="email"
                className="min-w-0 flex-1 bg-transparent py-1 text-[13px] text-slate-100 outline-none placeholder:text-slate-600"
              />
              <button
                type="submit"
                disabled={!resolvedGuestEmail.trim() || sending}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-400 px-3 text-[11px] font-bold text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.28)] transition-all hover:from-amber-300 hover:to-yellow-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {sending ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <>
                    <span>Start Chat</span>
                    <ArrowRight size={13} />
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setGuestStep("topic")
                  setError("")
                }}
                className="inline-flex items-center gap-1 font-semibold text-slate-400 hover:text-amber-300 cursor-pointer"
              >
                <ArrowLeft size={10} />
                <span>Back to issues</span>
              </button>
              <span className="inline-flex items-center gap-1">
                <Lock size={10} className="text-emerald-400" />
                Creates ticket for this email
              </span>
            </div>
          </form>
        )
      ) : (
        <form
          onSubmit={handleSend}
          className="shrink-0 space-y-2 border-t border-amber-500/15 bg-[#0d1424] px-3 py-3"
        >
          {showTopicPicker && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                What do you need help with?
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {LOGGED_IN_TOPICS.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTopic(item.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                      index === LOGGED_IN_TOPICS.length - 1 ? "col-span-2" : ""
                    } ${
                      topic === item.id
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-slate-800 bg-[#060913] text-slate-300 hover:border-amber-500/35"
                    }`}
                  >
                    <span className="block text-[11px] font-bold">
                      {item.label}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      {item.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
              <AlertCircle size={12} className="shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="flex items-end gap-2 rounded-2xl border border-slate-700/80 bg-[#060913] p-2 transition-colors focus-within:border-amber-400/70">
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  void handleSend()
                }
              }}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder={
                showTopicPicker
                  ? "Describe your issue..."
                  : "Type your reply..."
              }
              className="max-h-24 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2 text-[13px] text-slate-100 outline-none placeholder:text-slate-600"
            />
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.28)] transition-all hover:from-amber-300 hover:to-yellow-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              {sending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Send size={15} />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1 truncate">
              <Lock size={10} className="shrink-0 text-emerald-400" />
              {isAuthenticated ? (
                "Secure session • account verified"
              ) : (
                <span className="truncate">
                  Ticket: {activeTicketEmail || "Guest"}
                </span>
              )}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={handleStartFreshGuestTicket}
                  className="font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  New ticket
                </button>
              )}
              <span className="tabular-nums">
                {draft.length}/{MAX_MESSAGE_LENGTH}
              </span>
            </div>
          </div>
        </form>
      )}
    </div>
  )

  if (isPage) {
    return panel
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? "Close support chat" : "Open support chat"}
        aria-expanded={open}
        className={`fixed right-4 md:right-5 z-[60] h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_10px_40px_rgba(251,191,36,0.35)] transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
          isAuthenticated ? "bottom-[5.25rem] md:bottom-5" : "bottom-5"
        } ${isGameArena ? "hidden sm:flex" : "flex"}`}
      >
        {open ? <X size={21} /> : <LifeBuoy size={23} />}
        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#060913] bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 bottom-24 z-[60] sm:inset-x-auto sm:right-5 sm:bottom-24 sm:w-[390px]">
          {panel}
        </div>
      )}
    </>
  )
}
