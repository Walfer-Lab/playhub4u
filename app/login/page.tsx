"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  ArrowLeft,
  Gift,
  KeyRound,
  Mail,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { collectDeviceFingerprint } from "@/lib/fingerprint"

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const refCode = (searchParams.get("ref") || "").trim().toLowerCase()

  const [checkingAuth, setCheckingAuth] = useState(true)
  const [step, setStep] = useState<"email" | "otp">("email")
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")
  const [loading, setLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    let active = true
    fetch("/api/me")
      .then((res) => {
        if (!active) return
        if (res.ok) {
          router.replace("/home")
        } else {
          setCheckingAuth(false)
        }
      })
      .catch(() => {
        if (active) setCheckingAuth(false)
      })
    return () => {
      active = false
    }
  }, [router])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm">
            <Play size={16} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            playhub<span className="text-indigo-400">4u</span>
          </span>
        </div>
      </div>
    )
  }

  async function handleSendOtp(e?: React.FormEvent) {
    if (e) e.preventDefault()
    setError("")
    setInfo("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, ref: refCode || undefined }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Could not send OTP.")
        setLoading(false)
        return
      }

      setStep("otp")
      setResendCooldown(45)
      setInfo(`We sent a 6-digit code to ${email}.`)
      setLoading(false)
    } catch {
      setError("Network error. Please try again.")
      setLoading(false)
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const fp = await collectDeviceFingerprint()
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          otp,
          ref: refCode || undefined,
          fp,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Invalid OTP.")
        setLoading(false)
        return
      }

      router.push("/home")
      router.refresh()
    } catch {
      setError("Network error. Please try again.")
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B0F17] via-[#0F1624] to-[#0B0F17] text-slate-100 font-sans flex flex-col items-center justify-center px-4 py-10">
      <div className="animate-enter w-full max-w-md rounded-3xl border border-slate-800 bg-[#111827] p-8 shadow-[0_20px_50px_rgba(0,0,0,0.45)] space-y-6">
        <Link href="/home" className="inline-flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm transition-transform group-hover:scale-105">
            <Play size={13} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-xl tracking-tight text-slate-50">
            playhub<span className="text-indigo-400">4u</span>
          </span>
        </Link>

        <div className="space-y-1.5">
          <h1 className="font-space text-2xl font-bold text-slate-50">
            {step === "email" ? "Sign in with Email OTP" : "Enter 6-Digit Code"}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            {step === "email"
              ? "No password needed — we will send a 6-digit OTP directly to your email."
              : `Enter the 6-digit OTP sent to ${email}. Valid for 10 minutes.`}
          </p>
        </div>

        {refCode && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
            <Gift size={15} className="shrink-0 text-emerald-400" />
            <span>
              Invited by <strong>@{refCode}</strong> — verify your email to link
              your invite.
            </span>
          </div>
        )}

        {step === "email" ? (
          <form onSubmit={handleSendOtp} className="space-y-4 animate-pop">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Email Address
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-3 focus-within:border-indigo-500 transition-colors">
                <Mail size={16} className="text-slate-500 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  required
                  autoComplete="email"
                  className="w-full bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-600"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] disabled:opacity-50 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm cursor-pointer transition-all"
            >
              {loading ? "Sending OTP..." : "Send OTP Code"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4 animate-pop">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  One-Time Passcode
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setStep("email")
                    setOtp("")
                    setError("")
                    setInfo("")
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-400 hover:underline cursor-pointer"
                >
                  <ArrowLeft size={11} />
                  <span>Change email</span>
                </button>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0B0F17] px-3.5 py-3 focus-within:border-indigo-500 transition-colors">
                <KeyRound size={16} className="text-slate-500 shrink-0" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="123456"
                  required
                  minLength={6}
                  maxLength={6}
                  className="w-full bg-transparent font-space text-lg font-bold tracking-[0.35em] text-slate-100 outline-none placeholder:text-slate-700"
                />
              </div>
            </div>

            {info && (
              <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300">
                {info}
              </p>
            )}

            {error && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] disabled:opacity-50 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm cursor-pointer transition-all"
            >
              {loading ? "Verifying..." : "Verify & Continue"}
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={() => handleSendOtp()}
                className="text-xs font-medium text-slate-400 hover:text-indigo-400 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                {resendCooldown > 0
                  ? `Resend OTP in ${resendCooldown}s`
                  : "Didn't get the email? Resend OTP"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-1.5 rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 text-xs text-slate-400">
          <div className="flex items-center gap-2 text-slate-200 font-semibold">
            <ShieldCheck size={14} className="text-indigo-400" />
            <span>Zero Setup, Verified Accounts</span>
          </div>
          <p className="leading-relaxed">
            One verified email per account prevents multi-account farming and
            protects your UPI payouts.
          </p>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 font-medium">
            <Sparkles size={12} className="text-indigo-400" />
            Instant Email OTP
          </span>
          <div className="flex items-center gap-3 font-medium">
            <Link href="/privacy" className="hover:text-slate-200">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-slate-200">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B0F17] text-slate-400 font-sans flex items-center justify-center">
          <p className="text-sm">Loading...</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
