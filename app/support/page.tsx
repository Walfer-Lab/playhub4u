"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LifeBuoy, Lock, ShieldCheck, Zap } from "lucide-react"
import AppHeader from "@/components/AppHeader"
import SiteFooter from "@/components/SiteFooter"
import SupportChat from "@/components/SupportChat"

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
        if (res.status === 401) {
          router.replace("/login")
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950">
            <LifeBuoy size={16} strokeWidth={2.5} />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            Support <span className="text-amber-400">Desk</span>
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
        showSupportWidget={false}
      />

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
                Chat securely with the playhub4u team about withdrawals, game
                rounds, account access, or fairness proofs. Every conversation
                is tied to your verified session.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                <ShieldCheck size={12} className="text-emerald-400" />
                Session secured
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
          <SupportChat mode="page" username={user?.username} />
        </div>

        <p className="text-center text-[11px] text-slate-500">
          For urgent payment disputes, include your withdrawal UTR and the amount
          in your first message. Our team never asks for your OTP, password, or
          UPI PIN.
        </p>
      </main>

      <SiteFooter />
    </div>
  )
}
