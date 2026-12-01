import Link from "next/link"

export default function SiteFooter() {
  return (
    <footer className="border-t border-slate-800/80 bg-[#0B0F17] mt-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <p className="font-medium text-slate-400">
          © 2026 playhub4u.win — Paid Surveys, App Offers &amp; UPI Rewards.
        </p>
        <div className="flex flex-wrap items-center gap-6 font-medium text-slate-400">
          <Link
            href="/surveys"
            className="hover:text-indigo-400 transition-colors"
          >
            Surveys
          </Link>
          <Link
            href="/history"
            className="hover:text-indigo-400 transition-colors"
          >
            History
          </Link>
          <Link
            href="/withdraw"
            className="hover:text-indigo-400 transition-colors"
          >
            UPI Payouts
          </Link>
          <Link
            href="/privacy"
            className="hover:text-indigo-400 transition-colors"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className="hover:text-indigo-400 transition-colors"
          >
            Terms of Service
          </Link>
        </div>
      </div>
    </footer>
  )
}
