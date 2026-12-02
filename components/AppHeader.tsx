"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ClipboardList,
  History,
  IndianRupee,
  LayoutDashboard,
  Lock,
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
  { href: "/home", label: "Dashboard", icon: LayoutDashboard, locked: false },
  {
    href: "/surveys",
    label: "Surveys & Offers",
    icon: ClipboardList,
    badge: "Soon",
    locked: true,
  },
  { href: "/watch", label: "Watch", icon: Tv, badge: "Soon", locked: true },
  { href: "/history", label: "History", icon: History, locked: false },
  { href: "/withdraw", label: "Wallet", icon: Wallet, locked: false },
]

export default function AppHeader({
  username,
  balance,
  loading = false,
  onLogout,
}: AppHeaderProps) {
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-50 w-full bg-[#09090b]/95 border-b border-zinc-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link
            href="/home"
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950 transition-transform duration-200 group-hover:scale-105">
              <Play size={14} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-xl tracking-tight text-zinc-50">
              playhub<span className="text-emerald-400">4u</span>
            </span>
          </Link>

          {username && (
            <nav
              aria-label="Main navigation"
              className="hidden md:flex items-center gap-1 text-xs font-semibold text-zinc-400"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const active = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 border transition-colors ${
                      active
                        ? "bg-zinc-900 text-zinc-50 border-zinc-700"
                        : "border-transparent hover:bg-zinc-900/70 hover:text-zinc-100"
                    }`}
                  >
                    <Icon size={15} />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                          item.locked
                            ? "bg-amber-500/10 border-amber-500/25 text-amber-300"
                            : "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                        }`}
                      >
                        {item.locked && <Lock size={9} />}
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
                className="flex items-center gap-1.5 text-sm font-space font-bold text-emerald-400 border border-zinc-800 bg-[#111113] px-3.5 py-1.5 rounded-lg hover:border-emerald-500/40 transition-colors tabular-nums"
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
                  className="p-2 rounded-lg border border-zinc-800 bg-[#111113] text-zinc-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 cursor-pointer transition-colors"
                >
                  <LogOut size={15} />
                </button>
              )}
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-zinc-100 hover:bg-white active:scale-[0.98] px-4 py-2 text-xs font-bold text-zinc-950 transition-all"
            >
              {loading ? "Loading..." : "Sign In"}
            </Link>
          )}
        </div>
      </div>

      {username && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center justify-around border-t border-zinc-800 bg-[#09090b] px-2 py-2 text-[11px] font-semibold text-zinc-400"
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
                    ? "bg-zinc-900 text-zinc-50 border border-zinc-800"
                    : "hover:text-zinc-100"
                }`}
              >
                <Icon size={14} />
                <span>{item.label.split(" ")[0]}</span>
                {item.locked && <Lock size={10} className="text-amber-400" />}
              </Link>
            )
          })}
        </nav>
      )}
    </header>
  )
}
