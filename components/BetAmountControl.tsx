"use client"

interface BetAmountControlProps {
  inputId?: string
  value: string
  onChange: (nextValue: string) => void
  balance: number
  minBet: number
  maxBet: number
  disabled?: boolean
  presets?: number[]
  presetsClassName?: string
}

export default function BetAmountControl({
  inputId = "bet-amount-input",
  value,
  onChange,
  balance,
  minBet,
  maxBet,
  disabled = false,
  presets = [5, 10, 25, 50],
  presetsClassName = "grid",
}: BetAmountControlProps) {
  const numericValue = Number(value)

  function handleHalf() {
    const current = Number(value || 1)
    const next = Math.max(minBet, Math.round((current / 2) * 100) / 100)
    onChange(String(next))
  }

  function handleDouble() {
    const current = Number(value || 1)
    const cap = balance > 0 ? Math.min(maxBet, balance) : maxBet
    const clampedCap = Math.max(minBet, cap)
    const next = Math.min(clampedCap, Math.round(current * 2 * 100) / 100)
    onChange(String(next))
  }

  return (
    <div className="space-y-1.5 sm:space-y-2">
      {/* A. Section Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <label
          htmlFor={inputId}
          className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400"
        >
          BET AMOUNT
        </label>
        <span className="text-[11px] font-medium text-slate-400 tabular-nums">
          Balance:{" "}
          <span className="font-mono font-semibold text-slate-200">
            ₹{balance.toFixed(2)}
          </span>
        </span>
      </div>

      {/* B. Elevated Custom Currency Input + ½ / 2× Modifiers */}
      <div
        className={`flex items-center gap-2 rounded-xl border bg-[#070b14] pl-2.5 sm:pl-3 pr-1.5 py-1 sm:py-1.5 transition-all duration-150 ${
          disabled
            ? "border-white/[0.05] opacity-55"
            : "border-white/[0.09] hover:border-amber-400/35 focus-within:border-amber-400/80 focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.12)]"
        }`}
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/12 border border-amber-400/25 font-space text-xs sm:text-sm font-bold text-amber-300 select-none"
        >
          ₹
        </span>

        <input
          id={inputId}
          type="number"
          inputMode="decimal"
          step="0.5"
          min={minBet}
          max={maxBet}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0.00"
          className="no-spinner w-full min-w-0 bg-transparent py-0.5 sm:py-1 font-space text-base sm:text-lg font-bold tracking-tight text-slate-50 tabular-nums outline-none placeholder:text-slate-600"
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={handleHalf}
            aria-label="Halve bet amount"
            className="h-7 sm:h-8 w-8 sm:w-9 rounded-lg border border-white/[0.07] bg-[#11192b] hover:bg-[#19243d] hover:border-amber-400/35 text-xs font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed transition-all active:scale-95"
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleDouble}
            aria-label="Double bet amount"
            className="h-7 sm:h-8 w-8 sm:w-9 rounded-lg border border-white/[0.07] bg-[#11192b] hover:bg-[#19243d] hover:border-amber-400/35 text-xs font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed transition-all active:scale-95"
          >
            2×
          </button>
        </div>
      </div>

      {/* C. Quick Amount Preset Chips */}
      <div className={`${presetsClassName} grid-cols-4 gap-1.5 sm:gap-2`}>
        {presets.map((amt) => {
          const clampedAmt = Math.min(maxBet, Math.max(minBet, amt))
          const isSelected = Number.isFinite(numericValue) && numericValue === clampedAmt
          return (
            <button
              key={amt}
              type="button"
              disabled={disabled}
              onClick={() => onChange(String(clampedAmt))}
              className={`h-7 sm:h-9 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-bold tabular-nums cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 transition-all duration-150 active:scale-95 ${
                isSelected
                  ? "border-amber-400/80 bg-amber-400/15 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.16)]"
                  : "border-white/[0.07] bg-[#0a101d] text-slate-300 hover:border-amber-400/35 hover:text-amber-200"
              }`}
            >
              ₹{clampedAmt}
            </button>
          )
        })}
      </div>
    </div>
  )
}
