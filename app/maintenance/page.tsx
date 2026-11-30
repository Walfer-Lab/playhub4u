import { Play, ShieldCheck, Wrench } from "lucide-react"

export default function MaintenancePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B0F17] via-[#0F1624] to-[#0B0F17] text-slate-100 font-sans flex flex-col items-center justify-center px-4 py-12">
      <div className="animate-enter w-full max-w-lg rounded-3xl border border-slate-800 bg-[#111827] p-8 sm:p-10 shadow-[0_24px_60px_rgba(0,0,0,0.5)] text-center space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm">
            <Play size={15} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            playhub<span className="text-indigo-400">4u</span>
          </span>
        </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-bold text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          <span>Scheduled Maintenance</span>
        </div>

        {/* Icon + Message */}
        <div className="space-y-3">
          <div className="animate-float mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
            <Wrench size={28} />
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
          <div className="rounded-2xl border border-slate-800 bg-[#0B0F17] p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              System Status
            </span>
            <p className="font-space text-sm font-bold text-amber-300">
              Database Migration
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#0B0F17] p-4 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Security &amp; Wallets
            </span>
            <p className="font-space text-sm font-bold text-emerald-400 inline-flex items-center gap-1.5">
              <ShieldCheck size={14} />
              Protected
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500 pt-2 border-t border-slate-800">
          All logins, surveys, and withdrawals are paused until maintenance
          completes.
        </p>
      </div>
    </div>
  )
}
