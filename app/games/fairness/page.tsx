"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, CheckCircle2, Play, ShieldCheck } from "lucide-react"
import type { FairnessGameSlug } from "@/components/FairnessModal"
import SiteFooter from "@/components/SiteFooter"

const PUBLIC_GAMES: { id: FairnessGameSlug; label: string; rtp: string }[] = [
  { id: "mines", label: "Mines", rtp: "96" },
  { id: "aviator", label: "Aviator", rtp: "95" },
  { id: "dice", label: "Dice", rtp: "96" },
  { id: "coinflip", label: "Head or Tail", rtp: "96" },
  { id: "rps", label: "Stone Paper Scissors", rtp: "96" },
  { id: "limbo", label: "Limbo", rtp: "96" },
  { id: "balloon", label: "Balloon", rtp: "96" },
  { id: "plinko", label: "Plinko", rtp: "96" },
  { id: "tower", label: "Dragon Tower", rtp: "96" },
]

export default function PublicFairnessPage() {
  const [game, setGame] = useState<FairnessGameSlug>("mines")
  const [serverSeed, setServerSeed] = useState("")
  const [clientSeed, setClientSeed] = useState("")
  const [nonce, setNonce] = useState("1")
  const [throwStep, setThrowStep] = useState("1")
  const [gridSize, setGridSize] = useState("5")
  const [mineCount, setMineCount] = useState("3")
  const [difficulty, setDifficulty] = useState("medium")
  const [plinkoRisk, setPlinkoRisk] = useState("medium")
  const [plinkoRows, setPlinkoRows] = useState("12")
  const [rtpPercent, setRtpPercent] = useState("96")
  const [result, setResult] = useState<{
    serverSeedHash: string
    minePositions?: number[]
    crashPoint?: number
    diceRoll?: number
    coinResult?: string
    rpsHouseMove?: string
    limboCrashPoint?: number
    balloonPopAt?: number
    plinkoBucket?: number
    plinkoMultiplier?: number
    towerBoard?: number[][]
  } | null>(null)
  const [error, setError] = useState("")

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setResult(null)
    const res = await fetch("/api/games/fairness/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        game,
        serverSeed,
        clientSeed,
        nonce: Number(nonce || 1),
        throwStep: Number(throwStep || 1),
        gridSize: Number(gridSize || 5),
        mineCount: Number(mineCount || 3),
        difficulty,
        risk: plinkoRisk,
        rows: Number(plinkoRows || 12),
        rtpPercent: Number(rtpPercent || 96),
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || "Invalid inputs.")
      return
    }
    setResult(data)
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans flex flex-col">
      <header className="border-b border-amber-500/15 bg-[#060913]/90 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/games" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.3)]">
              <Play size={12} strokeWidth={2.5} fill="currentColor" />
            </div>
            <span className="font-space font-bold text-lg tracking-tight text-slate-50">
              playhub<span className="text-amber-400">4u</span>
            </span>
          </Link>
          <Link
            href="/games"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft size={14} />
            <span>Back to Games</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-space text-3xl font-bold text-slate-50 flex items-center gap-2.5">
            <ShieldCheck size={26} className="text-emerald-400" />
            <span>Public Provably Fair Verifier</span>
          </h1>
          <p className="text-sm text-slate-400">
            Verify any revealed user seed round (Mines, Dice, Head or Tail,
            Stone Paper Scissors, Limbo) or crashed Aviator flight using
            deterministic HMAC-SHA256 derivation.
          </p>
        </div>

        <form
          onSubmit={handleVerify}
          className="rounded-2xl border border-amber-500/20 casino-card p-6 space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PUBLIC_GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setGame(g.id)
                  setRtpPercent(g.rtp)
                  setResult(null)
                }}
                className={`rounded-lg py-2 px-2 text-xs font-bold border cursor-pointer truncate ${
                  game === g.id
                    ? "bg-amber-400 text-slate-950 border-amber-400"
                    : "bg-[#060913] text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                Revealed Server Seed
              </label>
              <input
                type="text"
                required
                value={serverSeed}
                onChange={(e) => setServerSeed(e.target.value)}
                placeholder="64-char hex seed"
                className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                {game === "aviator" ? "Client Salt" : "Client Seed"}
              </label>
              <input
                type="text"
                required
                value={clientSeed}
                onChange={(e) => setClientSeed(e.target.value)}
                className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {game !== "aviator" && (
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                  Nonce
                </label>
                <input
                  type="number"
                  min="1"
                  value={nonce}
                  onChange={(e) => setNonce(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                />
              </div>
            )}

            {game === "rps" && (
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                  Round Throw #
                </label>
                <input
                  type="number"
                  min="1"
                  value={throwStep}
                  onChange={(e) => setThrowStep(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                />
              </div>
            )}

            {game === "mines" && (
              <>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Grid Size
                  </label>
                  <input
                    type="number"
                    min="4"
                    max="6"
                    value={gridSize}
                    onChange={(e) => setGridSize(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Mines
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="35"
                    value={mineCount}
                    onChange={(e) => setMineCount(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
              </>
            )}

            {(game === "balloon" || game === "tower") && (
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                  <option value="expert">Expert</option>
                  {game === "tower" && <option value="master">Master</option>}
                </select>
              </div>
            )}

            {game === "plinko" && (
              <>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Risk
                  </label>
                  <select
                    value={plinkoRisk}
                    onChange={(e) => setPlinkoRisk(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Rows
                  </label>
                  <select
                    value={plinkoRows}
                    onChange={(e) => setPlinkoRows(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  >
                    <option value="8">8</option>
                    <option value="10">10</option>
                    <option value="12">12</option>
                    <option value="14">14</option>
                    <option value="16">16</option>
                  </select>
                </div>
              </>
            )}

            {(game === "aviator" || game === "limbo") && (
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                  Curve Factor (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={rtpPercent}
                  onChange={(e) => setRtpPercent(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                />
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 py-2.5 text-xs font-bold text-slate-950 cursor-pointer"
          >
            Verify Outcome
          </button>

          {result && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                <CheckCircle2 size={14} />
                <span>Verified</span>
              </div>
              <p className="font-mono text-slate-300 break-all">
                SHA-256(serverSeed): {result.serverSeedHash}
              </p>
              {result.minePositions && (
                <p className="font-mono font-bold text-emerald-300">
                  Mine Tiles (0-indexed): [{result.minePositions.join(", ")}]
                </p>
              )}
              {result.crashPoint !== undefined && (
                <p className="font-mono font-bold text-emerald-300">
                  Crash Point: {result.crashPoint.toFixed(2)}x
                </p>
              )}
              {result.diceRoll !== undefined && (
                <p className="font-mono font-bold text-emerald-300">
                  Dice Roll: {result.diceRoll.toFixed(2)}
                </p>
              )}
              {result.coinResult && (
                <p className="font-mono font-bold text-emerald-300 uppercase">
                  Coin Flip Result: {result.coinResult}
                </p>
              )}
              {result.rpsHouseMove && (
                <p className="font-mono font-bold text-emerald-300 uppercase">
                  House Move: {result.rpsHouseMove}
                </p>
              )}
              {result.limboCrashPoint !== undefined && (
                <p className="font-mono font-bold text-emerald-300">
                  Limbo Rolled Multiplier:{" "}
                  {result.limboCrashPoint.toFixed(2)}x
                </p>
              )}
              {result.balloonPopAt !== undefined && (
                <p className="font-mono font-bold text-emerald-300">
                  Balloon Bursts On Pump #{result.balloonPopAt}
                </p>
              )}
              {result.plinkoBucket !== undefined && (
                <p className="font-mono font-bold text-emerald-300">
                  Plinko Bucket #{result.plinkoBucket + 1} (
                  {result.plinkoMultiplier?.toFixed(2)}x)
                </p>
              )}
              {result.towerBoard && (
                <p className="font-mono font-bold text-emerald-300 break-all">
                  Dragon Tower Safe Columns:{" "}
                  {result.towerBoard
                    .map((cols, idx) => `F${idx + 1}:[${cols.join(",")}]`)
                    .join(" ")}
                </p>
              )}
            </div>
          )}
        </form>
      </main>

      <SiteFooter />
    </div>
  )
}
