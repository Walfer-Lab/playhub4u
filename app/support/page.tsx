"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import AppHeader from "@/components/AppHeader"
import SupportChat from "@/components/SupportChat"
import SupportLogo from "@/components/SupportLogo"

interface SupportUser {
  username: string
  balance: number
}

export default function SupportPage() {
  const router = useRouter()
  const [user, setUser] = useState<SupportUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    fetch("/api/me")
      .then(async (res) => {
        if (!active) return
        if (!res.ok) {
          setUser(null)
          return
        }
        const data = await res.json().catch(() => null)
        if (data?.user) {
          setUser({
            username: data.user.username,
            balance: Number(data.user.balance || 0),
          })
        }
      })
      .catch(() => {
        // Keep the page usable; the chat itself will surface auth errors.
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [router])

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" })
    router.replace("/home")
  }

<<<<<<< HEAD
=======
  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#060913]">
        <div className="flex animate-pulse items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-300">
            <SupportLogo size={22} />
          </div>
          <span className="font-space text-2xl font-bold tracking-tight text-slate-50">
            Support <span className="text-amber-400">Desk</span>
          </span>
        </div>
      </div>
    )
  }

>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#060913] font-sans text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.08),transparent_55%)]"
      />

      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
        showSupportWidget={false}
      />

<<<<<<< HEAD
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <section className="animate-enter space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <LifeBuoy size={12} />
            Private Support Desk
          </span>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                We&apos;ve got your back
              </h1>
              <p className="text-sm text-slate-400 max-w-2xl">
                {user
                  ? "Chat securely with the playhub4u team about withdrawals, game rounds, account access, or fairness proofs. Every conversation is tied to your verified session."
                  : "Having an OTP issue, suspended account notice, or login question? Pick your issue and enter your email to start a ticket right away."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                <ShieldCheck size={12} className="text-emerald-400" />
                {user ? "Session secured" : "Email ticket"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1424] px-2.5 py-1.5">
                <Zap size={12} className="text-amber-400" />
                Fast replies
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1424] px-2.5 py-1.5">
                <Lock size={12} className="text-slate-400" />
                No OTP sharing
              </span>
            </div>
          </div>
        </section>

        <div className="animate-enter-delay-1">
=======
      <main className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col px-3 py-3 sm:px-6 sm:py-4">
        <h1 className="sr-only">Support</h1>
        <div className="min-h-0 flex-1">
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
          <SupportChat mode="page" username={user?.username} />
        </div>
      </main>
    </div>
  )
}