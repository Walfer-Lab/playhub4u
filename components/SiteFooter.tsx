import Link from "next/link"
import { Play, ShieldCheck } from "lucide-react"

export default function SiteFooter() {
  return (
    <footer className="border-t border-amber-500/15 bg-[#060913]/90 backdrop-blur-md mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-5 text-xs text-slate-400">
        <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
          <Link href="/home" className="inline-flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.3)]">
              <Play size={12} strokeWidth={2.5} fill="currentColor" />
            </span>
            <span className="font-space font-bold text-base tracking-tight text-slate-100">
              playhub<span className="text-amber-400">4u</span>
            </span>
          </Link>
          <span className="hidden sm:inline text-slate-700">•</span>
          <p className="inline-flex items-center gap-1.5 font-medium text-slate-400">
            <ShieldCheck size={13} className="text-emerald-400" />
            <span>18+ Provably Fair Casino &amp; Instant UPI Payouts</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 font-medium text-slate-400">
          <Link href="/home" className="hover:text-amber-300 transition-colors">
            Dashboard
          </Link>
          <Link href="/games" className="hover:text-amber-300 transition-colors">
            Casino Games
          </Link>
          <Link
            href="/games/fairness"
            className="hover:text-amber-300 transition-colors"
          >
            Provably Fair
          </Link>
          <Link
            href="/history"
            className="hover:text-amber-300 transition-colors"
          >
            History
          </Link>
          <Link
            href="/withdraw"
            className="hover:text-amber-300 transition-colors"
          >
            Withdrawal
          </Link>
          <Link
            href="/support"
            className="hover:text-amber-300 transition-colors"
          >
            Support
          </Link>
          <Link
            href="/privacy"
            className="hover:text-amber-300 transition-colors"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className="hover:text-amber-300 transition-colors"
          >
            Terms of Service
          </Link>
        </div>
      </div>
    </footer>
  )
}
