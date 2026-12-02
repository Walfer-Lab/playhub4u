import Link from "next/link"

export default function SiteFooter() {
  return (
    <footer className="border-t border-zinc-800 bg-[#09090b] mt-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
        <p className="font-medium text-zinc-400">
          © 2026 playhub4u.win — Daily Rewards &amp; UPI Payouts.
        </p>
        <div className="flex flex-wrap items-center gap-6 font-medium text-zinc-400">
          <Link href="/surveys" className="hover:text-zinc-100 transition-colors">
            Surveys (Soon)
          </Link>
          <Link href="/history" className="hover:text-zinc-100 transition-colors">
            History
          </Link>
          <Link href="/withdraw" className="hover:text-zinc-100 transition-colors">
            UPI Payouts
          </Link>
          <Link href="/privacy" className="hover:text-zinc-100 transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-zinc-100 transition-colors">
            Terms of Service
          </Link>
        </div>
      </div>
    </footer>
  )
}
