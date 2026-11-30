import Link from "next/link"
import { ArrowLeft, Play } from "lucide-react"
import SiteFooter from "@/components/SiteFooter"

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans flex flex-col">
      <header className="border-b border-slate-800 bg-[#0B0F17]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/home" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-indigo-500 text-white">
              <Play size={12} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-lg tracking-tight text-slate-50">
              playhub<span className="text-indigo-400">4u</span>
            </span>
          </Link>
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-100"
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
            Last updated: November 30, 2026
          </p>
        </div>

        <section className="rounded-2xl border border-slate-800 bg-[#111827] p-7 space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            playhub4u.win operates an online rewards platform where registered
            users complete paid market-research surveys, app offers, and tasks
            provided by third-party partner networks.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            1. Information We Collect
          </h2>
          <p>
            We collect your verified email address, generated username, HTTP-only
            session cookies, task completion logs, and any UPI ID you
            voluntarily submit when requesting a payout.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            2. Third-Party Survey &amp; Offerwall Partners
          </h2>
          <p>
            When you open a survey or offerwall (such as CPX Research, BitLabs,
            ToroX, or AyeT-Studios), we transmit a pseudonymous user ID and
            standard browser metadata (IP address and user-agent) so the
            partner can match relevant surveys, prevent fraud/VPN abuse, and
            send verified Server-to-Server (S2S) completion callbacks.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            3. Data Retention &amp; Security
          </h2>
          <p>
            One-time passcodes are HMAC-hashed before storage and expire after
            10 minutes. Authentication cookies are HTTP-only and
            cryptographically signed. We never sell personal identifiers to
            unaffiliated third parties.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
