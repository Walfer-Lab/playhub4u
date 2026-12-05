"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Gamepad2,
  History,
  LayoutDashboard,
  Wallet,
} from "lucide-react"

const NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard },
  { href: "/games", label: "Games", icon: Gamepad2 },
  { href: "/history", label: "History", icon: History },
  { href: "/withdraw", label: "Withdraw", icon: Wallet },
] as const

const TOP_ALWAYS_VISIBLE_PX = 28
const HIDE_AFTER_SCROLL_PX = 56
const SCROLL_DELTA_THRESHOLD_PX = 10

export default function FloatingMobileNav() {
  const pathname = usePathname()
  const [visible, setVisible] = useState(true)

  const lastScrollYRef = useRef(0)
  const tickingRef = useRef(false)
  const visibleRef = useRef(true)

  useEffect(() => {
    lastScrollYRef.current = window.scrollY || 0

    // Ensure dock is revealed smoothly on route change without synchronous setState in effect.
    const revealRaf = window.requestAnimationFrame(() => {
      if (!visibleRef.current) {
        visibleRef.current = true
        setVisible(true)
      }
    })

    function handleScroll() {
      if (tickingRef.current) return
      tickingRef.current = true

      window.requestAnimationFrame(() => {
        tickingRef.current = false
        const currentY = Math.max(0, window.scrollY || 0)

        if (currentY <= TOP_ALWAYS_VISIBLE_PX) {
          if (!visibleRef.current) {
            visibleRef.current = true
            setVisible(true)
          }
          lastScrollYRef.current = currentY
          return
        }

        const delta = currentY - lastScrollYRef.current
        if (Math.abs(delta) < SCROLL_DELTA_THRESHOLD_PX) {
          return
        }

        if (delta > 0 && currentY > HIDE_AFTER_SCROLL_PX) {
          if (visibleRef.current) {
            visibleRef.current = false
            setVisible(false)
          }
        } else if (delta < 0) {
          if (!visibleRef.current) {
            visibleRef.current = true
            setVisible(true)
          }
        }

        lastScrollYRef.current = currentY
      })
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => {
      window.cancelAnimationFrame(revealRaf)
      window.removeEventListener("scroll", handleScroll)
    }
  }, [pathname])

  return (
    <div
      className={`md:hidden fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pointer-events-none pb-[max(0.65rem,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible
          ? "translate-y-0 opacity-100"
          : "translate-y-[calc(100%+1.25rem)] opacity-0"
      }`}
    >
      <nav
        aria-label="Mobile navigation"
        aria-hidden={!visible}
        className={`grid grid-cols-4 gap-1 w-full max-w-[356px] rounded-full border border-white/[0.09] bg-[#0b1120]/88 backdrop-blur-xl p-1.5 shadow-[0_14px_40px_rgba(2,6,23,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] ${
          visible ? "pointer-events-auto" : "pointer-events-none"
        }`}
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
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 px-1 text-[10px] font-semibold tracking-tight transition-all duration-200 active:scale-95 ${
                active
                  ? "bg-amber-400/15 text-amber-300 border border-amber-400/35 shadow-[inset_0_1px_0_rgba(251,191,36,0.16)]"
                  : "border border-transparent text-slate-400 hover:text-slate-100"
              }`}
            >
              <Icon
                size={16}
                strokeWidth={active ? 2.25 : 1.9}
                className={`transition-transform duration-200 ${
                  active ? "text-amber-400 scale-105" : ""
                }`}
              />
              <span className="leading-none">{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
