"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ShieldAlert, X } from "lucide-react"

interface ResponsibleGamingModalProps {
  open: boolean
  required?: boolean
  onClose: () => void
  onSaved: () => void
}

export default function ResponsibleGamingModal({
  open,
  required = false,
  onClose,
  onSaved,
}: ResponsibleGamingModalProps) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  if (!open) return null

  async function handleConfirm18Plus() {
    setError("")
    setSaving(true)
    try {
      const res = await fetch("/api/games/responsible", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ageVerified: true }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Could not confirm age.")
        return
      }
      onSaved()
      onClose()
    } catch {
      setError("Network error while confirming age.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/80 backdrop-blur-md p-4">
      <div className="relative my-auto w-full max-w-md rounded-2xl border border-amber-500/25 casino-card p-6 shadow-2xl space-y-5 animate-pop">
        {!required && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close age verification dialog"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <X size={16} />
          </button>
        )}

        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
            <ShieldAlert size={20} />
          </div>
          <div className="space-y-1">
            <h2 className="font-space text-lg font-bold text-slate-50">
              Are you 18+ years old?
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              You must be at least 18 years old to enter the playhub4u Casino
              floor.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm18Plus}
            className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.28)] transition-all cursor-pointer"
          >
            {saving ? "Confirming..." : "Yes, I am 18+"}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => router.push("/home")}
            className="flex-1 rounded-xl border border-slate-700 bg-[#060913] hover:bg-slate-900 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
          >
            No, I&apos;m under 18
          </button>
        </div>
      </div>
    </div>
  )
}
