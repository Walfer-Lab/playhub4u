"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Gamepad2, Gift, Sparkles, X } from "lucide-react"

interface BetaWelcomeModalProps {
  username?: string | null
}

const STORAGE_PREFIX = "playhub4u_beta_popup_seen_v1_"

export default function BetaWelcomeModal({ username }: BetaWelcomeModalProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!username) return
    const key = `${STORAGE_PREFIX}${username}`
    try {
      if (window.localStorage.getItem(key) === "1") return
    } catch {
      return
    }

    const timer = window.setTimeout(() => {
      setOpen(true)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [username])

  function handleDismiss() {
    if (username) {
      try {
        window.localStorage.setItem(`${STORAGE_PREFIX}${username}`, "1")
      } catch {
        // ignore storage restrictions
      }
    }
    setOpen(false)
  }

  if (!open || !username) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="beta-welcome-title"
      className="fixed inset-0 z-[45] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-amber-400/35 casino-card overflow-hidden shadow-[0_24px_80px_rgba(251,191,36,0.2)] casino-spring-pop">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400" />

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close welcome popup"
          className="absolute top-4 right-4 rounded-lg border border-slate-700/80 bg-[#060913]/90 p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer transition-colors"
        >
          <X size={15} />
        </button>

        <div className="p-7 space-y-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-400/25 to-emerald-500/15 text-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.25)]">
            <Gift size={26} />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles size={11} />
              Beta Phase Early Access
            </span>

            <h2
              id="beta-welcome-title"
              className="font-space text-2xl font-bold text-slate-50"
            >
              ₹500.00 Beta Credit Unlocked!
            </h2>

            <p className="text-sm text-slate-300 leading-relaxed">
              Welcome to the <strong className="text-amber-300">playhub4u Beta</strong>! We
              are currently in our beta testing phase and crediting{" "}
              <strong className="text-emerald-400">₹500.00</strong> to beta
              player accounts. Play your favorite games, grow and collect your
              winnings — your eligible balance will be ready to withdraw when we
              officially launch.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/25 bg-[#060913]/90 px-4 py-3 text-xs text-slate-400 flex items-center justify-between">
            <span>Beta Wallet Gift</span>
            <span className="font-space text-base font-bold text-emerald-400 tabular-nums">
              +₹500.00 Credited
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Link
              href="/games"
              onClick={handleDismiss}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 py-3 text-xs font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.28)] transition-all"
            >
              <Gamepad2 size={15} />
              <span>Play &amp; Collect Now</span>
            </Link>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-xl border border-slate-700/80 bg-[#060913] hover:bg-[#131c31] px-4 py-3 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
