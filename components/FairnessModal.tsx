"use client"

import { useCallback, useEffect, useState } from "react"
import { CheckCircle2, Copy, RefreshCw, ShieldCheck, X } from "lucide-react"

export type FairnessGameSlug =
  | "mines"
  | "aviator"
  | "dice"
  | "coinflip"
  | "rps"
  | "limbo"
  | "balloon"
  | "plinko"
  | "tower"

const VERIFY_GAMES: { id: FairnessGameSlug; label: string; defaultRtp: string }[] = [
  { id: "mines", label: "Mines", defaultRtp: "96" },
  { id: "aviator", label: "Aviator", defaultRtp: "95" },
  { id: "dice", label: "Dice", defaultRtp: "96" },
  { id: "coinflip", label: "Head or Tail", defaultRtp: "96" },
  { id: "rps", label: "Stone Paper Scissors", defaultRtp: "96" },
  { id: "limbo", label: "Limbo", defaultRtp: "96" },
  { id: "balloon", label: "Balloon", defaultRtp: "96" },
  { id: "plinko", label: "Plinko", defaultRtp: "96" },
  { id: "tower", label: "Dragon Tower", defaultRtp: "96" },
]

interface FairnessModalProps {
  open: boolean
  onClose: () => void
  defaultGame?: FairnessGameSlug
  prefill?: {
    game?: FairnessGameSlug
    serverSeed?: string
    clientSeed?: string
    nonce?: number
    gridSize?: number
    mineCount?: number
    rtpPercent?: number
  } | null
}

interface RevealedSeed {
  id: string
  serverSeed: string
  serverSeedHash: string
  clientSeed: string
  finalNonce: number
  revealedAt: string | null
}

interface AviatorRoundSeed {
  roundNumber: number
  crashPoint: number
  rtpPercent: number
  serverSeed: string
  serverSeedHash: string
  clientSalt: string
}

async function browserSha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const hash = await crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export default function FairnessModal({
  open,
  onClose,
  defaultGame = "mines",
  prefill,
}: FairnessModalProps) {
  const [tab, setTab] = useState<"seeds" | "verify">("seeds")
  const [serverSeedHash, setServerSeedHash] = useState("")
  const [clientSeed, setClientSeed] = useState("")
  const [newClientSeed, setNewClientSeed] = useState("")
  const [nonce, setNonce] = useState(0)
  const [revealedSeeds, setRevealedSeeds] = useState<RevealedSeed[]>([])
  const [aviatorRounds, setAviatorRounds] = useState<AviatorRoundSeed[]>([])
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)

  // Verifier state
  const [verifyGame, setVerifyGame] = useState<FairnessGameSlug>(defaultGame)
  const [vServerSeed, setVServerSeed] = useState("")
  const [vClientSeed, setVClientSeed] = useState("")
  const [vNonce, setVNonce] = useState("1")
  const [vThrowStep, setVThrowStep] = useState("1")
  const [vGridSize, setVGridSize] = useState("5")
  const [vMineCount, setVMineCount] = useState("3")
  const [vBalloonDiff, setVBalloonDiff] = useState("medium")
  const [vPlinkoRisk, setVPlinkoRisk] = useState("medium")
  const [vPlinkoRows, setVPlinkoRows] = useState("12")
  const [vRtp, setVRtp] = useState(defaultGame === "aviator" ? "95" : "96")
  const [verifyOutput, setVerifyOutput] = useState<{
    game: FairnessGameSlug
    serverSeedHash: string
    browserShaMatch: string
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

  const loadFairness = useCallback(async () => {
    const res = await fetch("/api/games/fairness")
    if (!res.ok) return
    const data = await res.json()
    if (data.activeSeed) {
      setServerSeedHash(data.activeSeed.serverSeedHash)
      setClientSeed(data.activeSeed.clientSeed)
      setNewClientSeed(data.activeSeed.clientSeed)
      setNonce(data.activeSeed.nonce)
    }
    setRevealedSeeds(data.revealedSeeds || [])
    setAviatorRounds(data.recentAviatorRounds || [])
  }, [])

  useEffect(() => {
    if (!open) return
    let active = true
    fetch("/api/games/fairness")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        if (data?.activeSeed) {
          setServerSeedHash(data.activeSeed.serverSeedHash)
          setClientSeed(data.activeSeed.clientSeed)
          setNewClientSeed(data.activeSeed.clientSeed)
          setNonce(data.activeSeed.nonce)
        }
        if (data) {
          setRevealedSeeds(data.revealedSeeds || [])
          setAviatorRounds(data.recentAviatorRounds || [])
        }
        if (prefill) {
          setTab("verify")
          if (prefill.game) setVerifyGame(prefill.game)
          if (prefill.serverSeed) setVServerSeed(prefill.serverSeed)
          if (prefill.clientSeed) setVClientSeed(prefill.clientSeed)
          if (prefill.nonce !== undefined) setVNonce(String(prefill.nonce))
          if (prefill.gridSize) setVGridSize(String(prefill.gridSize))
          if (prefill.mineCount) setVMineCount(String(prefill.mineCount))
          if (prefill.rtpPercent) setVRtp(String(prefill.rtpPercent))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open, prefill])

  if (!open) return null

  async function handleUpdateClientSeed(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/games/fairness", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_client_seed",
          clientSeed: newClientSeed,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || "Could not update client seed.")
        return
      }
      setMsg("Client seed updated for future rounds.")
      await loadFairness()
    } finally {
      setBusy(false)
    }
  }

  async function handleRotateSeed() {
    setBusy(true)
    setMsg("")
    try {
      const res = await fetch("/api/games/fairness", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_seed" }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || "Could not rotate seed.")
        return
      }
      setMsg(
        "New server seed committed! Previous server seed is now revealed below."
      )
      await loadFairness()
    } finally {
      setBusy(false)
    }
  }

  async function handleRunVerify(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg("")
    try {
      const browserHash = await browserSha256(vServerSeed.trim())
      const res = await fetch("/api/games/fairness/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game: verifyGame,
          serverSeed: vServerSeed.trim(),
          clientSeed: vClientSeed.trim(),
          nonce: Number(vNonce || 0),
          throwStep: Number(vThrowStep || 1),
          gridSize: Number(vGridSize || 5),
          mineCount: Number(vMineCount || 3),
          difficulty: vBalloonDiff,
          risk: vPlinkoRisk,
          rows: Number(vPlinkoRows || 12),
          rtpPercent: Number(vRtp || 96),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg(data.error || "Verification failed.")
        return
      }
      setVerifyOutput({
        game: verifyGame,
        serverSeedHash: data.serverSeedHash,
        browserShaMatch: browserHash,
        minePositions: data.minePositions,
        crashPoint: data.crashPoint,
        diceRoll: data.diceRoll,
        coinResult: data.coinResult,
        rpsHouseMove: data.rpsHouseMove,
        limboCrashPoint: data.limboCrashPoint,
        balloonPopAt: data.balloonPopAt,
        plinkoBucket: data.plinkoBucket,
        plinkoMultiplier: data.plinkoMultiplier,
        towerBoard: data.towerBoard,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-amber-500/25 casino-card p-5 sm:p-6 space-y-5 my-auto">
        <div className="flex items-center justify-between border-b border-amber-500/15 pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} className="text-emerald-400" />
            <div>
              <h2 className="font-space text-lg font-bold text-slate-50">
                Provably Fair Verification
              </h2>
              <p className="text-xs text-slate-400">
                Cryptographic HMAC-SHA256 seed commitments &amp; independent
                verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700/80 bg-[#060913] p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("seeds")}
            className={`rounded-lg px-4 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              tab === "seeds"
                ? "bg-amber-400 text-slate-950 border-amber-400"
                : "bg-[#060913] text-slate-400 border-slate-800 hover:text-slate-200"
            }`}
          >
            Active Seeds &amp; History
          </button>
          <button
            type="button"
            onClick={() => setTab("verify")}
            className={`rounded-lg px-4 py-2 text-xs font-bold border cursor-pointer transition-colors ${
              tab === "verify"
                ? "bg-amber-400 text-slate-950 border-amber-400"
                : "bg-[#060913] text-slate-400 border-slate-800 hover:text-slate-200"
            }`}
          >
            Independent Outcome Verifier
          </button>
        </div>

        {msg && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300">
            {msg}
          </p>
        )}

        {tab === "seeds" ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800/80 bg-[#060913] p-4 space-y-3">
              <div>
                <span className="text-[11px] font-semibold uppercase text-slate-500 block">
                  Active Server Seed Hash (SHA-256 Commitment)
                </span>
                <div className="flex items-center gap-2 mt-1">
                  <code className="text-xs font-mono text-emerald-400 break-all">
                    {serverSeedHash || "Loading..."}
                  </code>
                  {serverSeedHash && (
                    <button
                      type="button"
                      onClick={() =>
                        void navigator.clipboard.writeText(serverSeedHash)
                      }
                      className="text-slate-500 hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      <Copy size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <form onSubmit={handleUpdateClientSeed} className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase text-slate-500 block">
                    Your Client Seed
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newClientSeed}
                      onChange={(e) => setNewClientSeed(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-700/80 bg-[#0d1424] px-3 py-1.5 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={busy || newClientSeed === clientSeed}
                      className="rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>

                <div className="flex items-end justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase text-slate-500 block">
                      Current Nonce
                    </span>
                    <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {nonce}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRotateSeed()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    <RefreshCw size={12} />
                    <span>Rotate &amp; Reveal Seed</span>
                  </button>
                </div>
              </div>
            </div>

            {revealedSeeds.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Your Revealed Previous Seeds (Mines, Dice, Coin Flip, RPS,
                  Limbo)
                </h3>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-800/80 bg-[#060913] divide-y divide-slate-800/80">
                  {revealedSeeds.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-mono text-slate-300 truncate">
                          Seed: {s.serverSeed}
                        </p>
                        <p className="font-mono text-slate-500 truncate">
                          Client: {s.clientSeed} • Rounds: {s.finalNonce}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyGame(
                            defaultGame === "aviator" ? "mines" : defaultGame
                          )
                          setVServerSeed(s.serverSeed)
                          setVClientSeed(s.clientSeed)
                          setVNonce(String(Math.max(1, s.finalNonce)))
                          setTab("verify")
                        }}
                        className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300 shrink-0 cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aviatorRounds.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Recent Crashed Aviator Round Seeds
                </h3>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-800/80 bg-[#060913] divide-y divide-slate-800/80">
                  {aviatorRounds.map((r) => (
                    <div
                      key={r.roundNumber}
                      className="p-3 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-200">
                          Flight #{r.roundNumber} • Crashed @{" "}
                          <span className="text-amber-300">
                            {r.crashPoint.toFixed(2)}x
                          </span>
                        </p>
                        <p className="font-mono text-slate-500 truncate">
                          Seed: {r.serverSeed} • Salt: {r.clientSalt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyGame("aviator")
                          setVServerSeed(r.serverSeed)
                          setVClientSeed(r.clientSalt)
                          setVRtp(String(r.rtpPercent))
                          setTab("verify")
                        }}
                        className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300 shrink-0 cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleRunVerify} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {VERIFY_GAMES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setVerifyGame(g.id)
                    setVRtp(g.defaultRtp)
                    setVerifyOutput(null)
                  }}
                  className={`rounded-lg py-2 px-2 text-[11px] font-bold border cursor-pointer truncate ${
                    verifyGame === g.id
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
                  value={vServerSeed}
                  onChange={(e) => setVServerSeed(e.target.value)}
                  placeholder="64-char hex seed"
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                  {verifyGame === "aviator" ? "Round Client Salt" : "Client Seed"}
                </label>
                <input
                  type="text"
                  required
                  value={vClientSeed}
                  onChange={(e) => setVClientSeed(e.target.value)}
                  placeholder="client seed / salt"
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {verifyGame !== "aviator" && (
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Nonce
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={vNonce}
                    onChange={(e) => setVNonce(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {verifyGame === "rps" && (
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Round Throw #
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={vThrowStep}
                    onChange={(e) => setVThrowStep(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {verifyGame === "mines" && (
                <>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                      Grid (4 / 5 / 6)
                    </label>
                    <input
                      type="number"
                      min="4"
                      max="6"
                      value={vGridSize}
                      onChange={(e) => setVGridSize(e.target.value)}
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
                      value={vMineCount}
                      onChange={(e) => setVMineCount(e.target.value)}
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                    />
                  </div>
                </>
              )}

              {(verifyGame === "balloon" || verifyGame === "tower") && (
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Difficulty
                  </label>
                  <select
                    value={vBalloonDiff}
                    onChange={(e) => setVBalloonDiff(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                    <option value="expert">Expert</option>
                    {verifyGame === "tower" && (
                      <option value="master">Master</option>
                    )}
                  </select>
                </div>
              )}

              {verifyGame === "plinko" && (
                <>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                      Risk
                    </label>
                    <select
                      value={vPlinkoRisk}
                      onChange={(e) => setVPlinkoRisk(e.target.value)}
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
                      value={vPlinkoRows}
                      onChange={(e) => setVPlinkoRows(e.target.value)}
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

              {(verifyGame === "aviator" || verifyGame === "limbo") && (
                <div>
                  <label className="text-[11px] font-semibold uppercase text-slate-400 block mb-1">
                    Curve Factor (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={vRtp}
                    onChange={(e) => setVRtp(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 py-2.5 text-xs font-bold text-slate-950 cursor-pointer"
            >
              Compute &amp; Verify Exact Outcome
            </button>

            {verifyOutput && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                  <CheckCircle2 size={14} />
                  <span>Cryptographic Verification Result</span>
                </div>
                <p className="font-mono text-[11px] text-slate-300 break-all">
                  Browser SHA-256(serverSeed): {verifyOutput.browserShaMatch}
                </p>
                {verifyOutput.minePositions && (
                  <p className="font-mono text-emerald-300 font-bold">
                    Mine Tile Indices (0-based): [
                    {verifyOutput.minePositions.join(", ")}]
                  </p>
                )}
                {verifyOutput.crashPoint !== undefined && (
                  <p className="font-mono text-emerald-300 font-bold text-sm">
                    Exact Crash Point: {verifyOutput.crashPoint.toFixed(2)}x
                  </p>
                )}
                {verifyOutput.diceRoll !== undefined && (
                  <p className="font-mono text-emerald-300 font-bold text-sm">
                    Exact Dice Roll: {verifyOutput.diceRoll.toFixed(2)}
                  </p>
                )}
                {verifyOutput.coinResult && (
                  <p className="font-mono text-emerald-300 font-bold text-sm uppercase">
                    Coin Flip Result: {verifyOutput.coinResult}
                  </p>
                )}
                {verifyOutput.rpsHouseMove && (
                  <p className="font-mono text-emerald-300 font-bold text-sm uppercase">
                    House Move: {verifyOutput.rpsHouseMove}
                  </p>
                )}
                {verifyOutput.limboCrashPoint !== undefined && (
                  <p className="font-mono text-emerald-300 font-bold text-sm">
                    Limbo Rolled Multiplier:{" "}
                    {verifyOutput.limboCrashPoint.toFixed(2)}x
                  </p>
                )}
                {verifyOutput.balloonPopAt !== undefined && (
                  <p className="font-mono text-emerald-300 font-bold text-sm">
                    Balloon Bursts On Pump #{verifyOutput.balloonPopAt}
                  </p>
                )}
                {verifyOutput.plinkoBucket !== undefined && (
                  <p className="font-mono text-emerald-300 font-bold text-sm">
                    Plinko Bucket #{verifyOutput.plinkoBucket + 1} (
                    {verifyOutput.plinkoMultiplier?.toFixed(2)}x)
                  </p>
                )}
                {verifyOutput.towerBoard && (
                  <div className="space-y-1 font-mono text-[11px] text-emerald-300">
                    <p className="font-bold">
                      Safe Columns Per Floor (0-indexed, F1 → F9):
                    </p>
                    <p className="break-all">
                      {verifyOutput.towerBoard
                        .map((cols, idx) => `F${idx + 1}:[${cols.join(",")}]`)
                        .join(" ")}
                    </p>
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
