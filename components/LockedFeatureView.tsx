"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ClipboardList,
  Clock,
  Lock,
  ShieldCheck,
  Tv,
  Wallet,
} from "lucide-react"
import AppHeader from "@/components/AppHeader"
import EarlyAccessBanner from "@/components/EarlyAccessBanner"
import SiteFooter from "@/components/SiteFooter"

interface LockedFeatureViewProps {
  section: "surveys" | "videos"
  badge: string
  title: string
  description: string
}

interface MeUser {
  username: string
  balance: number
}

export default function LockedFeatureView({
  section,
  badge,
  title,
  description,
}: LockedFeatureViewProps) {
  const router = useRouter()
  const [user, setUser] = useState<MeUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        if (data?.user) {
          setUser({
            username: String(data.user.username || ""),
            balance: Number(data.user.balance || 0),
          })
        }
      })
      .catch(() => {
        // Render locked state gracefully even if session check fails
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth", { method: "DELETE" })
    } catch {
      // Redirect even if network call fails
    }
    setUser(null)
    router.push("/")
  }, [router])

  const SectionIcon = section === "surveys" ? ClipboardList : Tv

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-50 flex flex-col">
      <AppHeader
        username={user?.username}
        balance={user?.balance}
        loading={loading}
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center gap-6">
        <EarlyAccessBanner loggedIn={Boolean(user)} />

        <section className="w-full rounded-xl border border-zinc-800 bg-[#111113] p-6 sm:p-8 animate-enter space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-200">
                <SectionIcon size={20} />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-zinc-800 bg-[#111113] text-amber-400">
                  <Lock size={10} />
                </span>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  {badge}
                </p>
                <h1 className="font-space text-xl sm:text-2xl font-bold text-zinc-50">
                  {title}
                </h1>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
              <Lock size={12} />
              <span>Locked • Coming Soon</span>
            </span>
          </div>

          <p className="text-sm text-zinc-400 leading-relaxed">{description}</p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                <Clock size={12} />
                <span>Availability</span>
              </div>
              <p className="text-sm font-semibold text-zinc-100">Coming Soon</p>
              <p className="text-xs text-zinc-500">
                Currently locked while updates roll out.
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                <ShieldCheck size={12} />
                <span>Your Balance</span>
              </div>
              <p className="text-sm font-semibold text-zinc-100">Safe &amp; Intact</p>
              <p className="text-xs text-zinc-500">
                Existing wallet credits remain untouched.
              </p>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                <Wallet size={12} />
                <span>Wallet &amp; History</span>
              </div>
              <p className="text-sm font-semibold text-zinc-100">Still Open</p>
              <p className="text-xs text-zinc-500">
                Check transactions or request UPI payouts.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Link
              href="/home"
              className="inline-flex items-center justify-center gap-2 flex-1 h-11 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs sm:text-sm font-bold transition-colors"
            >
              <ArrowLeft size={15} />
              <span>Back to Dashboard</span>
            </Link>
            <Link
              href="/withdraw"
              className="inline-flex items-center justify-center gap-2 sm:w-48 h-11 rounded-lg border border-zinc-800 bg-[#09090b] hover:bg-zinc-900 text-zinc-200 text-xs sm:text-sm font-semibold transition-colors"
            >
              <Wallet size={15} className="text-emerald-400" />
              <span>Open Wallet</span>
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
