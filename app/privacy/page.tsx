import Link from "next/link"
import { ArrowLeft, Play } from "lucide-react"
import SiteFooter from "@/components/SiteFooter"

export default function PrivacyPage() {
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
            Privacy Policy
          </h1>
          <p className="text-xs text-slate-500">
            Last updated: December 3, 2026
          </p>
        </div>

        <section className="rounded-2xl border border-amber-500/15 casino-card p-7 space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            playhub4u.win operates an online gaming platform featuring provably
            fair instant casino games, a ledger transaction history, and UPI
            wallet payouts.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            1. Information We Collect
          </h2>
          <p>
            We collect your verified email address, generated username, HTTP-only
            session cookies, game round fairness/audit records, and any UPI ID
            you voluntarily submit when requesting a withdrawal.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            2. Fraud Prevention &amp; Account Integrity
          </h2>
          <p>
            We record pseudonymous IP hashes and device fingerprint hashes to
            enforce the one-account-per-user rule and protect wallet balances
            and UPI withdrawals from abuse.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            3. Data Retention &amp; Security
          </h2>
          <p>
            One-time passcodes are HMAC-hashed before storage and expire after
            10 minutes. Authentication cookies are HTTP-only and
            cryptographically signed. Submitted UPI IDs are encrypted at rest.
            We never sell personal identifiers to third parties.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
