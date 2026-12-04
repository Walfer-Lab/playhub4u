"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react"

type SupportSenderType = "user" | "admin" | "system"
type SupportThreadStatus = "open" | "resolved"
type SupportTopic = "withdrawal" | "game" | "account" | "fairness" | "other"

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
}

interface SupportChatPayload {
  thread: SupportThread | null
  messages: SupportMessage[]
}

const MAX_MESSAGE_LENGTH = 2000

const TOPICS: { id: SupportTopic; label: string; hint: string }[] = [
  { id: "withdrawal", label: "Withdrawals", hint: "UPI payout help" },
  { id: "game", label: "Game issue", hint: "Rounds & results" },
  { id: "account", label: "Account", hint: "Login & security" },
  { id: "fairness", label: "Fairness", hint: "Seeds & proofs" },
  { id: "other", label: "Something else", hint: "We're listening" },
]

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
}

export default function SupportChat({
  mode = "floating",
  username,
}: SupportChatProps) {
  const isPage = mode === "page"
  const [open, setOpen] = useState(isPage)
  const [chat, setChat] = useState<SupportChatPayload>({
    thread: null,
    messages: [],
  })
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState("")
  const [topic, setTopic] = useState<SupportTopic>("other")
  const [error, setError] = useState("")

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  const loadChat = useCallback(async (markRead: boolean) => {
    try {
      const res = await fetch("/api/support/chat", { cache: "no-store" })
      if (!res.ok) return
      const data = await res.json()
      setChat({
        thread: data?.thread || null,
        messages: Array.isArray(data?.messages) ? data.messages : [],
      })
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
      if (!res.ok) return
      const data = await res.json()
      setUnread(Number(data?.unread || 0))
    } catch {
      // Ignore transient polling errors.
    }
  }, [])

  useEffect(() => {
    if (!username) return
    const kickoff = window.setTimeout(() => void loadUnread(), 0)
    const timer = window.setInterval(() => void loadUnread(), 30_000)
    return () => {
      window.clearTimeout(kickoff)
      window.clearInterval(timer)
    }
  }, [username, loadUnread])

  useEffect(() => {
    if (!username || !open) return
    const kickoff = window.setTimeout(() => void loadChat(true), 0)
    const timer = window.setInterval(() => void loadChat(true), 4_000)
    return () => {
      window.clearTimeout(kickoff)
      window.clearInterval(timer)
    }
  }, [username, open, loadChat])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat.messages.length, open, chat.thread?.status])

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const body = draft.trim()
    if (!body || sending || !username) return

    setSending(true)
    setError("")

    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, topic }),
      })
      const data = await res.json().catch(() => null)

      if (!res.ok) {
        setError(data?.error || "Could not send your message.")
        return
      }

      setChat({
        thread: data?.thread || null,
        messages: Array.isArray(data?.messages) ? data.messages : [],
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

  if (!isPage && !username) return null

  const showTopicPicker = !chat.thread || chat.thread.status === "resolved"
  const canSend = draft.trim().length > 0 && !sending && Boolean(username)

  const panel = (
    <div
      className={`flex flex-col overflow-hidden border border-amber-500/25 casino-card shadow-[0_24px_80px_rgba(2,6,23,0.85)] ${
        isPage
          ? "h-[min(72dvh,720px)] rounded-3xl"
          : "h-[min(70dvh,580px)] rounded-3xl animate-pop"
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
              <span>Private chat • typically replies in minutes</span>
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
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-200">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                <span>
                  This ticket was marked resolved. Send a new message below to
                  open a fresh conversation.
                </span>
              </div>
            )}
          </>
        )}
      </div>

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
              {TOPICS.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTopic(item.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                    index === TOPICS.length - 1 ? "col-span-2" : ""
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
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.28)] transition-all hover:from-amber-300 hover:to-yellow-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Send size={15} />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Lock size={10} className="text-emerald-400" />
            Secure session • account verified
          </span>
          <span className="tabular-nums">
            {draft.length}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>
      </form>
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
        className="fixed bottom-5 right-5 z-[60] flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_10px_40px_rgba(251,191,36,0.35)] transition-transform hover:scale-105 active:scale-95 cursor-pointer"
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
