import Link from "next/link"
import { ArrowLeft, Play } from "lucide-react"
import SiteFooter from "@/components/SiteFooter"

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <header className="border-b border-amber-500/15 bg-[#060913]/90 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/home" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.3)]">
              <Play size={12} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-lg tracking-tight text-slate-50">
              playhub<span className="text-amber-400">4u</span>
            </span>
          </Link>
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-space text-3xl font-bold text-slate-50">
            Terms of Service
          </h1>
          <p className="text-xs text-slate-500">
            Last updated: December 3, 2026
          </p>
        </div>

        <section className="rounded-2xl border border-amber-500/15 casino-card p-7 space-y-4 text-sm text-slate-300 leading-relaxed">
          <h2 className="font-space text-base font-bold text-slate-50">
            1. Eligibility (18+) &amp; One Account Rule
          </h2>
          <p>
            You must be at least 18 years old to play casino originals on
            playhub4u. Users may maintain only one account per person and
            device. Creating multiple accounts to abuse bonuses or circumvent
            account rules is prohibited and results in permanent suspension.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            2. Server-Authoritative Games &amp; Provably Fair Outcomes
          </h2>
          <p>
            All game bets, outcomes, multipliers, and settlements are calculated
            and verified exclusively on the server using HMAC-SHA256 provably
            fair cryptography. Automated bots or attempts to exploit APIs may
            result in account suspension.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            3. Withdrawals
          </h2>
          <p>
            The minimum UPI withdrawal threshold is ₹50.00. Each account is
            bound to a single unique UPI ID, and withdrawal requests are subject
            to anti-fraud verification before settlement.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
