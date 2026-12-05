"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import SupportLogo from "@/components/SupportLogo"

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

<<<<<<< HEAD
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

=======
const QUICK_PROMPTS: {
  topic: SupportTopic
  label: string
  prompt: string
}[] = [
  {
    topic: "withdrawal",
    label: "Withdrawal pending",
    prompt:
      "Hi, my withdrawal is still pending. Amount: ₹___ and UTR: ___.",
  },
  {
    topic: "account",
    label: "OTP not received",
    prompt:
      "Hi, I'm not receiving my login OTP email. My registered email is ___ and I last tried at ___.",
  },
  {
    topic: "game",
    label: "Round result issue",
    prompt:
      "Hi, my last game round looks wrong. Game: ___ · Round ID: ___ · What happened: ___",
  },
  {
    topic: "fairness",
    label: "Verify fairness",
    prompt:
      "Hi, I'd like help verifying the fairness of my last round. Game: ___ and server seed hash: ___.",
  },
  {
    topic: "withdrawal",
    label: "Change UPI ID",
    prompt:
      "Hi, I need help updating or verifying the UPI ID linked to my withdrawals.",
  },
  {
    topic: "other",
    label: "Beta bonus / balance",
    prompt: "Hi, I have a question about my beta bonus or wallet balance: ___.",
  },
]

>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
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
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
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
<<<<<<< HEAD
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
=======
  const panelRef = useRef<HTMLDivElement | null>(null)
  const toggleRef = useRef<HTMLButtonElement | null>(null)
  const threadKeyRef = useRef("")
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d

  const loadChat = useCallback(async (markRead: boolean) => {
    try {
      const res = await fetch("/api/support/chat", { cache: "no-store" })
      if (!res.ok) return
      const data = await res.json()
      const nextThread = data?.thread || null
<<<<<<< HEAD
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
=======
      const threadKey = `${nextThread?.id || ""}:${nextThread?.status || ""}`
      if (threadKey !== threadKeyRef.current) {
        threadKeyRef.current = threadKey
        setConfirmDelete(false)
      }
      setChat({
        thread: nextThread,
        messages: Array.isArray(data?.messages) ? data.messages : [],
      })
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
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

<<<<<<< HEAD
  async function handleStartGuestTicket(e: React.FormEvent) {
    e.preventDefault()
    if (sending || !guestTopic) return
    const cleanedEmail = resolvedGuestEmail.trim().toLowerCase()
    if (!cleanedEmail) {
      setError("Please enter your email address.")
      return
    }
=======
  useEffect(() => {
    if (isPage) return
    if (open) {
      const timer = window.setTimeout(() => panelRef.current?.focus(), 30)
      return () => window.clearTimeout(timer)
    }
  }, [open, isPage])

  function closePanel() {
    setOpen(false)
    setConfirmDelete(false)
    window.setTimeout(() => toggleRef.current?.focus(), 0)
  }

  function handlePanelKeyDown(event: React.KeyboardEvent) {
    if (isPage) return
    if (event.key === "Escape") {
      event.preventDefault()
      closePanel()
      return
    }
    if (event.key !== "Tab") return

    const root = panelRef.current
    if (!root) return
    const focusable = root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const body = draft.trim()
    if (!body || sending || !username) return
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d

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
      setConfirmDelete(false)
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setSending(false)
    }
  }

<<<<<<< HEAD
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
=======
  async function handleDelete() {
    if (!chat.thread || deleting) return

    setDeleting(true)
    setError("")

    try {
      const res = await fetch("/api/support/chat", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: chat.thread.id }),
      })
      const data = await res.json().catch(() => null)

      if (!res.ok) {
        setError(data?.error || "Could not delete this conversation.")
        return
      }

      setChat({ thread: null, messages: [] })
      setUnread(0)
      setConfirmDelete(false)
      setTopic("other")
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setDeleting(false)
    }
  }

  if (!isPage && !username) return null

  const showTopicPicker = !chat.thread || chat.thread.status === "resolved"
  const canSend = draft.trim().length > 0 && !sending && Boolean(username)
  const resolved = chat.thread?.status === "resolved"
  const resolvedAt = chat.thread?.resolvedAt
    ? formatTime(chat.thread.resolvedAt)
    : ""
  const panelId = isPage ? "support-chat-panel" : "support-chat-dialog"
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d

  const panel = (
    <div
      ref={panelRef}
      id={panelId}
      role={isPage ? undefined : "dialog"}
      aria-modal={isPage ? undefined : true}
      aria-label={isPage ? undefined : "Support chat"}
      tabIndex={isPage ? undefined : -1}
      onKeyDown={handlePanelKeyDown}
      className={`relative flex min-h-0 flex-col overflow-hidden border border-white/[0.08] bg-gradient-to-b from-[#0e1728] via-[#0a1120] to-[#080d18] shadow-[0_30px_90px_-24px_rgba(0,0,0,0.9)] outline-none ${
        isPage
<<<<<<< HEAD
          ? "h-[min(72dvh,720px)] rounded-3xl"
          : "h-[min(72dvh,590px)] rounded-3xl animate-pop"
=======
          ? "h-full rounded-2xl sm:rounded-3xl"
          : "h-[min(88dvh,720px)] rounded-t-3xl sm:h-[min(78dvh,680px)] sm:rounded-3xl"
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
      }`}
    >
      {!isPage && (
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/15 sm:hidden" />
      )}

<<<<<<< HEAD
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
=======
      <div className="h-px shrink-0 bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />

      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/[0.12] text-amber-300">
            <SupportLogo size={22} title="playhub4u support" />
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0e1728] ${
                resolved ? "bg-slate-500" : "bg-emerald-400"
              }`}
            />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-space text-sm font-semibold tracking-tight text-white">
                playhub4u Support
              </h2>
              <span
                className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                  resolved
                    ? "border-slate-600/60 bg-slate-500/10 text-slate-400"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {resolved ? "Resolved" : "Open"}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              {resolved
                ? "This conversation is closed"
                : "Typically replies in minutes"}
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {resolved && (
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(true)
                requestAnimationFrame(() => {
                  const el = scrollRef.current
                  if (el) el.scrollTop = el.scrollHeight
                })
              }}
              aria-label="Delete resolved conversation"
              title="Delete resolved conversation"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 transition-colors hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50"
            >
              <Trash2 size={15} />
            </button>
          )}
          {!isPage && (
            <button
              type="button"
              onClick={closePanel}
              aria-label="Close support chat"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-400 transition-colors hover:border-white/15 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </header>

      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-busy={loading}
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain bg-[#060b14]/40 px-4 py-4"
      >
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 size={16} className="animate-spin text-amber-400" />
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
              <div className="space-y-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-300">
                  <Sparkles size={13} />
                  Private support line
                </p>
                <p className="text-[13px] leading-relaxed text-slate-400">
                  Hi{" "}
                  <strong className="font-semibold text-slate-200">
                    @{username}
                  </strong>
                  . Pick a topic and tell us what happened. Our team never asks
                  for your password, OTP, or UPI PIN.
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
                      <span className="h-px flex-1 bg-white/[0.06]" />
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">
                        {messageDay}
                      </span>
                      <span className="h-px flex-1 bg-white/[0.06]" />
                    </div>
                  )}

                  <div
                    className={`flex items-start gap-2 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <span className="mt-4 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
                        <SupportLogo size={15} />
                      </span>
                    )}
                    <div
                      className={`flex max-w-[82%] flex-col ${
                        isUser ? "items-end" : "items-start"
                      }`}
                    >
                      <span
                        className={`mb-1 px-1 text-[10px] font-semibold ${
                          isUser
                            ? "text-amber-200/70"
                            : "text-emerald-300/90"
                        }`}
                      >
                        {isUser
                          ? "You"
                          : message.senderName || "playhub4u Support"}
                      </span>
                      <div
                        className={`w-full rounded-2xl border px-3.5 py-2.5 text-[13px] leading-relaxed ${
                          isUser
                            ? "rounded-tr-md border-amber-500/25 bg-amber-500/[0.14] text-amber-50"
                            : "rounded-tl-md border-white/[0.07] bg-[#121b2e] text-slate-100"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {message.body}
                        </p>
                        <p
                          className={`mt-1 text-right text-[10px] tabular-nums ${
                            isUser ? "text-amber-200/50" : "text-slate-500"
                          }`}
                        >
                          {formatTime(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}

<<<<<<< HEAD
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
=======
            {resolved && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <span className="h-px flex-1 bg-white/[0.06]" />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.07] px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                    <CheckCircle2 size={11} />
                    Resolved by playhub4u Support
                    {resolvedAt ? ` • ${resolvedAt}` : ""}
                  </span>
                  <span className="h-px flex-1 bg-white/[0.06]" />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      disabled={deleting}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                      Delete conversation
                    </button>
                  ) : (
                    <>
                      <span className="text-[11px] text-slate-400">
                        Delete permanently?
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        disabled={deleting}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-60"
                      >
                        {deleting ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Trash2 size={12} />
                        )}
                        {deleting ? "Deleting..." : "Yes, delete"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        disabled={deleting}
                        className="cursor-pointer rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>

                <p className="text-center text-[10px] text-slate-500">
                  Send a message below to start a new conversation.
                </p>
              </div>
            )}

            {showTopicPicker && (
              <div className="space-y-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
                <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  {resolved
                    ? "Start a new conversation"
                    : "What do you need help with?"}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {TOPICS.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTopic(item.id)}
                      aria-pressed={topic === item.id}
                      className={`min-h-11 rounded-xl border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 ${
                        index === TOPICS.length - 1 ? "col-span-2" : ""
                      } ${
                        topic === item.id
                          ? "border-amber-400/50 bg-amber-400/[0.12] text-amber-200"
                          : "border-white/[0.07] bg-white/[0.02] text-slate-300 hover:border-white/15 hover:bg-white/[0.04]"
                      }`}
                    >
                      <span className="block text-[11px] font-semibold">
                        {item.label}
                      </span>
                      <span className="block text-[10px] text-slate-500">
                        {item.hint}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 border-t border-white/[0.06] pt-2.5">
                  <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Common issues
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        title={item.prompt}
                        onClick={() => {
                          setTopic(item.topic)
                          setDraft(item.prompt)
                          setError("")
                          requestAnimationFrame(() =>
                            inputRef.current?.focus()
                          )
                        }}
                        className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-slate-300 transition-colors hover:border-amber-400/40 hover:bg-amber-400/[0.08] hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
              </div>
            )}
          </>
        )}
      </div>

<<<<<<< HEAD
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
=======
      <form
        onSubmit={handleSend}
        className="shrink-0 space-y-2 border-t border-white/[0.06] bg-[#0a101d]/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {error && (
          <p
            role="alert"
            className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300"
          >
            <AlertCircle size={12} className="shrink-0" />
            <span>{error}</span>
          </p>
        )}

        <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#060b14] p-1.5 transition-colors focus-within:border-amber-400/50 focus-within:ring-2 focus-within:ring-amber-400/10">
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
            enterKeyHint="send"
            aria-label="Message support"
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
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 transition-all hover:from-amber-200 hover:to-yellow-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
          >
            {error && (
              <p className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                <AlertCircle size={12} className="shrink-0" />
                <span>{error}</span>
              </p>
            )}

<<<<<<< HEAD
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
=======
        <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Lock size={10} className="text-emerald-400/80" />
            Secure session • never share OTPs
          </span>
          <span className="tabular-nums">
            {draft.length}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>
      </form>
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
    </div>
  )

  if (isPage) {
    return panel
  }

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        onClick={() => (open ? closePanel() : setOpen(true))}
        aria-label={open ? "Close support chat" : "Open support chat"}
        aria-expanded={open}
<<<<<<< HEAD
        className={`fixed right-4 md:right-5 z-[60] h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_10px_40px_rgba(251,191,36,0.35)] transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
          isAuthenticated ? "bottom-[5.25rem] md:bottom-5" : "bottom-5"
        } ${isGameArena ? "hidden sm:flex" : "flex"}`}
=======
        aria-controls={panelId}
        className="fixed bottom-5 right-5 z-[60] flex h-14 w-14 cursor-pointer items-center justify-center rounded-2xl border border-amber-300/40 bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_12px_40px_-8px_rgba(251,191,36,0.55)] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#060913] active:scale-95"
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
      >
        {open ? <X size={21} /> : <SupportLogo size={26} />}
        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#060913] bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-0 bottom-0 z-[60] sm:inset-x-auto sm:bottom-24 sm:right-5 sm:w-[400px]">
          {panel}
        </div>
      )}
    </>
  )
}