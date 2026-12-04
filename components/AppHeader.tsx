"use client"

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

  return (
    <>
      <header className="sticky top-0 z-50 w-full bg-[#060913]/85 backdrop-blur-xl border-b border-amber-500/15 shadow-[0_4px_24px_rgba(2,6,23,0.45)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link
            href="/home"
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.38)] transition-transform duration-200 group-hover:scale-105">
              <Play size={14} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-xl tracking-tight text-slate-50">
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

        <div className="flex items-center gap-2.5">
          {username ? (
            <>
              <Link
                href="/support"
                title="Support"
                aria-label="Open support chat"
                className="hidden sm:inline-flex items-center justify-center p-2 rounded-lg border border-slate-800 bg-[#0d1424] text-slate-400 hover:text-amber-300 hover:border-amber-500/35 hover:bg-amber-500/10 transition-colors"
              >
                <SupportLogo size={16} />
              </Link>
              <Link
                href="/withdraw"
                className="flex items-center gap-1.5 text-sm font-space font-bold text-amber-300 border border-amber-500/30 bg-[#0d1424] px-3.5 py-1.5 rounded-lg hover:border-amber-400/55 hover:bg-amber-500/10 transition-all tabular-nums shadow-[0_0_18px_rgba(251,191,36,0.12)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 casino-glow-pulse" />
                <IndianRupee
                  size={13}
                  strokeWidth={2.5}
                  className="text-amber-400"
                />
                <span>{Number(balance || 0).toFixed(2)}</span>
              </Link>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  aria-label="Logout"
                  className="p-2 rounded-lg border border-slate-800 bg-[#0d1424] text-slate-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 cursor-pointer transition-colors"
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

      {username && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center justify-around border-t border-amber-500/15 bg-[#060913]/95 px-2 py-2 text-[11px] font-semibold text-slate-400"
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors ${
                  active
                    ? "bg-[#131c31] text-amber-200 border border-amber-500/30"
                    : "hover:text-slate-100"
                }`}
              >
                <Icon size={14} className={active ? "text-amber-400" : ""} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
      )}
      </header>
      {showSupportWidget && username && <SupportChat username={username} />}
      <BetaWelcomeModal username={username} />
    </>
  )
}
