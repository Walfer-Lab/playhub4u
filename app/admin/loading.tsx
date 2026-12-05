export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100">
      <header className="border-b border-amber-500/15 bg-[#060913]/90 h-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between animate-pulse">
          <div className="h-5 w-36 rounded bg-slate-800" />
          <div className="flex items-center gap-2">
            <div className="h-8 w-20 rounded-lg bg-slate-800/80" />
            <div className="h-8 w-16 rounded-lg bg-slate-800/80" />
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6 animate-pulse">
        <div className="flex gap-2">
          <div className="h-9 w-36 rounded-lg bg-slate-800/80" />
          <div className="h-9 w-28 rounded-lg bg-slate-800/80" />
          <div className="h-9 w-28 rounded-lg bg-amber-400/20" />
          <div className="h-9 w-28 rounded-lg bg-slate-800/80" />
        </div>
        <div className="h-[68vh] rounded-2xl border border-amber-500/15 bg-[#0d1424]/60" />
      </main>
    </div>
  )
}
