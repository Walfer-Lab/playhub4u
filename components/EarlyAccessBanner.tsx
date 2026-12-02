import Link from "next/link"
import { ArrowRight, CheckCircle2, Flame } from "lucide-react"

interface EarlyAccessBannerProps {
  loggedIn?: boolean
  claimedToday?: boolean
  ctaHref?: string
}

export default function EarlyAccessBanner({
  loggedIn = false,
  claimedToday = false,
  ctaHref,
}: EarlyAccessBannerProps) {
  const href = ctaHref ?? (loggedIn ? "/home#daily-checkin" : "/login")

  return (
    <div className="animate-enter rounded-xl border border-zinc-800 border-l-2 border-l-amber-400 bg-[#111113] px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3.5">
        <div className="flex items-start sm:items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-400 mt-0.5 sm:mt-0">
            <Flame size={17} />
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Verified Rollout
              </span>
              <p className="text-xs sm:text-sm font-semibold text-zinc-100">
                Partner App &amp; Sign-up Tasks are live — earn rewards &amp;
                claim your{" "}
                <span className="text-amber-300 font-bold">
                  daily check-in bonuses
                </span>{" "}
                every day.
              </p>
            </div>
            <p className="text-[11px] sm:text-xs text-zinc-400">
              Complete partner tasks or build your 7-day check-in streak (up to{" "}
              <span className="text-emerald-400 font-semibold tabular-nums">
                ₹3.00
              </span>{" "}
              on Day 7) while Surveys &amp; Videos roll out.
            </p>
          </div>
        </div>

        <Link
          href={href}
          className={`inline-flex items-center justify-center gap-1.5 shrink-0 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
            loggedIn && claimedToday
              ? "border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-300"
              : "bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-zinc-950"
          }`}
        >
          {loggedIn && claimedToday ? (
            <>
              <CheckCircle2 size={14} />
              <span>Today&apos;s Bonus Claimed</span>
            </>
          ) : (
            <>
              <Flame size={14} />
              <span>
                {loggedIn ? "Claim Daily Bonus" : "Start Claiming Free"}
              </span>
              <ArrowRight size={13} />
            </>
          )}
        </Link>
      </div>
    </div>
  )
}
