"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Gamepad2,
  History,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Play,
  ShieldCheck,
  Wallet,
} from "lucide-react"
import BetaWelcomeModal from "@/components/BetaWelcomeModal"
import FloatingMobileNav from "@/components/FloatingMobileNav"
import SupportChat from "@/components/SupportChat"
import SupportLogo from "@/components/SupportLogo"

interface AppHeaderProps {
  username?: string | null
  balance?: number | null
  loading?: boolean
  onLogout?: () => void
  showSupportWidget?: boolean
}

const NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard },
  { href: "/games", label: "Games", icon: Gamepad2 },
  { href: "/history", label: "History", icon: History },
  { href: "/withdraw", label: "Withdraw", icon: Wallet },
]

export default function AppHeader({
  username,
  balance,
  loading = false,
  onLogout,
  showSupportWidget = true,
}: AppHeaderProps) {
  const pathname = usePathname()
  const isGameArena = pathname.startsWith("/games/") && pathname !== "/games"
  const [supportUnread, setSupportUnread] = useState(0)

  useEffect(() => {
    function onUnreadChange(e: Event) {
      const next = Number((e as CustomEvent<{ unread?: number }>).detail?.unread || 0)
      setSupportUnread(next)
    }
    window.addEventListener("playhub:support-unread", onUnreadChange)
    return () =>
      window.removeEventListener("playhub:support-unread", onUnreadChange)
  }, [])

  return (
    <>
      <header className="sticky top-0 z-50 w-full bg-[#060913]/88 backdrop-blur-xl border-b border-white/[0.07] shadow-[0_4px_24px_rgba(2,6,23,0.45)]">
      <div
        className={`max-w-6xl mx-auto px-3.5 sm:px-6 flex items-center justify-between gap-2.5 sm:gap-4 ${
          isGameArena ? "h-12 sm:h-16" : "h-14 sm:h-16"
        }`}
      >
        <div className="flex items-center gap-7 sm:gap-8 min-w-0">
          <Link
            href="/home"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 group"
          >
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.34)] transition-transform duration-200 group-hover:scale-105">
              <Play size={13} strokeWidth={2.5} fill="currentColor" className="sm:w-[14px] sm:h-[14px]" />
            </div>
            <span className="font-space font-bold text-lg sm:text-xl tracking-tight text-slate-50 leading-none">
              playhub<span className="text-amber-400">4u</span>
            </span>
          </Link>

          {username && (
            <nav
              aria-label="Main navigation"
              className="hidden md:flex items-center gap-1 text-xs font-semibold text-slate-400"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const active =
                  pathname === item.href ||
                  (item.href === "/home" && pathname === "/") ||
                  (item.href === "/games" && pathname.startsWith("/games"))
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 border transition-all ${
                      active
                        ? "bg-[#131c31] text-amber-200 border-amber-500/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        : "border-transparent hover:bg-[#0d1424] hover:text-slate-100"
                    }`}
                  >
                    <Icon
                      size={15}
                      className={active ? "text-amber-400" : ""}
                    />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {username ? (
            <>
<<<<<<< HEAD
              {showSupportWidget ? (
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("playhub:toggle-support"))
                  }
                  title="Support"
                  aria-label="Open support chat"
                  className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0d1424] text-slate-400 hover:text-amber-300 hover:border-amber-500/35 hover:bg-amber-500/10 cursor-pointer transition-colors"
                >
                  <LifeBuoy size={15} />
                  {supportUnread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-[#060913] bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                      {supportUnread > 9 ? "9+" : supportUnread}
                    </span>
                  )}
                </button>
              ) : (
                <Link
                  href="/support"
                  title="Support"
                  aria-label="Open support chat"
                  className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0d1424] text-slate-400 hover:text-amber-300 hover:border-amber-500/35 hover:bg-amber-500/10 transition-colors"
                >
                  <LifeBuoy size={15} />
                </Link>
              )}
=======
              <Link
                href="/support"
                title="Support"
                aria-label="Open support chat"
                className="hidden sm:inline-flex items-center justify-center p-2 rounded-lg border border-slate-800 bg-[#0d1424] text-slate-400 hover:text-amber-300 hover:border-amber-500/35 hover:bg-amber-500/10 transition-colors"
              >
                <SupportLogo size={16} />
              </Link>
>>>>>>> 4f9b102a7d6d96b6548ae9763adb882d6de7631d
              <Link
                href="/withdraw"
                className="flex h-8 sm:h-9 items-center gap-1.5 text-xs sm:text-sm font-space font-bold text-amber-300 border border-amber-500/30 bg-[#0d1424] px-2.5 sm:px-3.5 rounded-lg hover:border-amber-400/55 hover:bg-amber-500/10 transition-all tabular-nums shadow-[0_0_16px_rgba(251,191,36,0.1)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 casino-glow-pulse" />
                <IndianRupee
                  size={12}
                  strokeWidth={2.5}
                  className="text-amber-400 sm:w-[13px] sm:h-[13px]"
                />
                <span>{Number(balance || 0).toFixed(2)}</span>
              </Link>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  aria-label="Logout"
                  className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0d1424] text-slate-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 cursor-pointer transition-colors"
                >
                  <LogOut size={15} />
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/games/fairness"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1424] hover:border-amber-500/35 px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors"
              >
                <ShieldCheck size={14} className="text-emerald-400" />
                <span>Provably Fair</span>
              </Link>
              {showSupportWidget ? (
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("playhub:open-support"))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1424] hover:border-amber-500/35 hover:text-amber-300 px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
                >
                  <LifeBuoy size={14} className="text-amber-400" />
                  <span>Support</span>
                </button>
              ) : (
                <Link
                  href="/support"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1424] hover:border-amber-500/35 hover:text-amber-300 px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors"
                >
                  <LifeBuoy size={14} className="text-amber-400" />
                  <span>Support</span>
                </Link>
              )}
              <Link
                href="/login"
                className="rounded-lg bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_0_22px_rgba(251,191,36,0.28)] transition-all"
              >
                {loading ? "Loading..." : "Sign In / Play"}
              </Link>
            </div>
          )}
        </div>
      </div>

      </header>
      {username && <FloatingMobileNav />}
      {showSupportWidget && <SupportChat username={username} />}
      <BetaWelcomeModal username={username} />
    </>
  )
}
