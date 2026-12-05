export default function RootLoading() {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      <div className="h-16 border-b border-amber-500/15 bg-[#060913]/85">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between">
          <div className="flex items-center gap-2.5 animate-pulse">
            <div className="h-8 w-8 rounded-lg bg-amber-400/20 border border-amber-400/30" />
            <div className="h-5 w-28 rounded bg-slate-800" />
          </div>
          <div className="flex items-center gap-2 animate-pulse">
            <div className="h-8 w-24 rounded-lg bg-slate-800/80" />
            <div className="h-8 w-28 rounded-lg bg-amber-400/20" />
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6 animate-pulse">
        <div className="h-44 rounded-3xl border border-amber-500/15 bg-[#0d1424]/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="h-52 rounded-2xl border border-slate-800/80 bg-[#0d1424]/60" />
          <div className="h-52 rounded-2xl border border-slate-800/80 bg-[#0d1424]/60" />
          <div className="h-52 rounded-2xl border border-slate-800/80 bg-[#0d1424]/60 hidden lg:block" />
        </div>
      </main>
    </div>
  )
}
