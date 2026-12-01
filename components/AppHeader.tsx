"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ClipboardList,
  History,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Play,
  Tv,
  Wallet,
} from "lucide-react"

interface AppHeaderProps {
  username?: string | null
  balance?: number | null
  loading?: boolean
  onLogout?: () => void
}

const NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard },
  {
    href: "/surveys",
    label: "Surveys & Offers",
    icon: ClipboardList,
    badge: "Popular",
  },
  { href: "/watch", label: "Watch", icon: Tv },
  { href: "/history", label: "History", icon: History },
  { href: "/withdraw", label: "Wallet", icon: Wallet },
]

export default function AppHeader({
  username,
  balance,
  loading = false,
  onLogout,
}: AppHeaderProps) {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-50 w-full bg-[#0B0F17]/85 backdrop-blur-md border-b border-slate-800/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link
            href="/home"
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm transition-transform duration-200 group-hover:scale-105">
              <Play size={14} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-xl tracking-tight text-slate-50">
              playhub<span className="text-indigo-400">4u</span>
            </span>
          </Link>

          {username && (
            <nav
              aria-label="Main navigation"
              className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-slate-400"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const active = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 transition-all duration-200 ${
                      active
                        ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/20"
                        : "hover:bg-slate-800/70 hover:text-slate-100"
                    }`}
                  >
                    <Icon size={15} />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                )
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {username ? (
            <>
              <Link
                href="/withdraw"
                className="flex items-center gap-1.5 text-sm font-space font-bold text-emerald-300 border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1.5 rounded-xl hover:bg-emerald-500/20 transition-all duration-200 tabular-nums"
              >
                <IndianRupee
                  size={13}
                  strokeWidth={2.5}
                  className="text-emerald-400"
                />
                <span>{Number(balance || 0).toFixed(2)}</span>
              </Link>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  aria-label="Logout"
                  className="p-2 rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 cursor-pointer transition-all duration-200"
                >
                  <LogOut size={15} />
                </button>
              )}
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] px-4 py-2 text-xs font-bold text-white shadow-sm transition-all duration-200"
            >
              {loading ? "Loading..." : "Sign In"}
            </Link>
          )}
        </div>
      </div>

      {username && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center justify-around border-t border-slate-800/80 bg-[#0B0F17] px-2 py-2 text-[11px] font-semibold text-slate-400"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors ${
                  active
                    ? "bg-indigo-500/15 text-indigo-300"
                    : "hover:text-slate-100"
                }`}
              >
                <Icon size={14} />
                <span>{item.label.split(" ")[0]}</span>
              </Link>
            )
          })}
        </nav>
      )}
    </header>
  )
}
