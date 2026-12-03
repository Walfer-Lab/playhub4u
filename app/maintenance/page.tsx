import { Play, ShieldCheck, Wrench } from "lucide-react"

export default function MaintenancePage() {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col items-center justify-center px-4 py-12">
      <div className="animate-enter w-full max-w-lg rounded-2xl border border-amber-500/20 casino-card p-8 sm:p-10 text-center space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.35)]">
            <Play size={15} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            playhub<span className="text-amber-400">4u</span>
          </span>
        </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-bold text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          <span>Scheduled Maintenance</span>
        </div>

        {/* Icon + Message */}
        <div className="space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-amber-500/20 bg-[#060913] text-amber-300">
            <Wrench size={24} />
          </div>

          <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
            We&apos;re upgrading our servers
          </h1>

          <p className="text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
            playhub4u is temporarily offline while we upgrade our database and
            security systems. Please check back in a little while.
          </p>
        </div>

        {/* Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          <div className="rounded-lg border border-slate-800/80 bg-[#060913] p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              System Status
            </span>
            <p className="font-space text-sm font-bold text-amber-300">
              Database Migration
            </p>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-[#060913] p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Security &amp; Wallets
            </span>
            <p className="font-space text-sm font-bold text-emerald-400 inline-flex items-center gap-1.5">
              <ShieldCheck size={14} />
              Protected
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500 pt-2 border-t border-slate-800/80">
          All logins, bonuses, and withdrawals are paused until maintenance
          completes.
        </p>
      </div>
    </div>
  )
}
