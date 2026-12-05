export default function GamesLoading() {
  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      <div className="h-12 sm:h-16 border-b border-amber-500/15 bg-[#060913]/85">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-full flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-amber-400/20" />
            <div className="h-5 w-24 rounded bg-slate-800" />
          </div>
          <div className="h-7 w-24 rounded-lg bg-amber-400/15" />
        </div>
      </div>

      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-5 animate-pulse">
        <div className="h-11 sm:h-20 rounded-xl sm:rounded-2xl border border-amber-500/15 bg-[#0d1424]/70" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5">
          <div className="lg:col-start-5 lg:col-span-8 h-64 sm:h-96 rounded-2xl border border-amber-500/15 bg-[#0d1424]/70" />
          <div className="lg:col-start-1 lg:row-start-1 lg:col-span-4 h-52 sm:h-80 rounded-2xl border border-amber-500/15 bg-[#0d1424]/70" />
        </div>
      </main>
    </div>
  )
}
