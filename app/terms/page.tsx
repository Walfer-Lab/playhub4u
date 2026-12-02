import Link from "next/link"
import { ArrowLeft, Play } from "lucide-react"
import SiteFooter from "@/components/SiteFooter"

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 font-sans flex flex-col">
      <header className="border-b border-zinc-800 bg-[#09090b]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/home" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
              <Play size={12} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-lg tracking-tight text-zinc-50">
              playhub<span className="text-emerald-400">4u</span>
            </span>
          </Link>
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-zinc-100"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-space text-3xl font-bold text-zinc-50">
            Terms of Service
          </h1>
          <p className="text-xs text-zinc-500">
            Last updated: November 30, 2026
          </p>
        </div>

        <section className="rounded-xl border border-zinc-800 bg-[#111113] p-7 space-y-4 text-sm text-zinc-300 leading-relaxed">
          <h2 className="font-space text-base font-bold text-slate-50">
            1. Eligibility &amp; One Account Rule
          </h2>
          <p>
            Users may maintain only one account per person and device. Creating
            multiple accounts to farm bonuses or referrals is strictly
            prohibited and results in permanent suspension.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            2. Survey Quality &amp; Chargebacks
          </h2>
          <p>
            Rewards are credited only after verified confirmation from our
            survey and offerwall partners. Using VPNs, proxies, automated bots,
            or submitting falsified responses may cause the advertiser to
            reverse the transaction, which will deduct the reversed reward from
            your wallet balance.
          </p>
          <h2 className="font-space text-base font-bold text-slate-50 pt-2">
            3. Withdrawals
          </h2>
          <p>
            The minimum UPI withdrawal threshold is ₹50.00. Withdrawal requests
            are subject to anti-fraud verification before settlement.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
