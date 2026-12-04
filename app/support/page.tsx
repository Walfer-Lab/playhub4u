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

      <main className="mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col px-3 py-3 sm:px-6 sm:py-4">
        <h1 className="sr-only">Support</h1>
        <div className="min-h-0 flex-1">
          <SupportChat mode="page" username={user?.username} />
        </div>
      </main>
    </div>
  )
}