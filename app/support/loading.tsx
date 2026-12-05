export default function SupportLoading() {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      <div className="h-16 border-b border-amber-500/15 bg-[#060913]/85">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-amber-400/20" />
            <div className="h-5 w-28 rounded bg-slate-800" />
          </div>
          <div className="h-8 w-28 rounded-lg bg-slate-800/80" />
        </div>
      </div>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5 animate-pulse">
        <div className="space-y-3">
          <div className="h-6 w-36 rounded-full bg-amber-500/15" />
          <div className="h-8 w-64 rounded bg-slate-800" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-800/70" />
        </div>
        <div className="h-[min(72dvh,720px)] rounded-3xl border border-amber-500/20 bg-[#0d1424]/70" />
      </main>
    </div>
  )
}
