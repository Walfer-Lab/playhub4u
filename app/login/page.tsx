"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  Bomb,
  Castle,
  CheckCircle2,
  Coins,
  Dices,
  Hand,
  KeyRound,
  Layers,
  LifeBuoy,
  Lock,
  Mail,
  Plane,
  Play,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react"
import SupportChat from "@/components/SupportChat"
import { collectDeviceFingerprint } from "@/lib/fingerprint"

const SHOWCASE_PILLS = [
  { label: "Mines", icon: Bomb, color: "text-emerald-400" },
  { label: "Aviator", icon: Plane, color: "text-rose-400" },
  { label: "Dice", icon: Dices, color: "text-emerald-400" },
  { label: "Head or Tail", icon: Coins, color: "text-amber-400" },
  { label: "RPS Streak", icon: Hand, color: "text-emerald-400" },
  { label: "Limbo", icon: Zap, color: "text-amber-400" },
  { label: "Balloon", icon: ArrowUpCircle, color: "text-rose-400" },
  { label: "Plinko", icon: Layers, color: "text-amber-400" },
  { label: "Dragon Tower", icon: Castle, color: "text-emerald-400" },
] as const

export default function LoginPage() {
  const router = useRouter()

  const [checkingAuth, setCheckingAuth] = useState(true)
  const [step, setStep] = useState<"email" | "otp">("email")
  const [email, setEmail] = useState("")
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""])
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")
  const [loading, setLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([])

  const otpCode = otpDigits.join("")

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
      <div className="min-h-screen bg-[#060913] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950">
            <Play size={16} strokeWidth={2.5} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
            playhub<span className="text-amber-400">4u</span>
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
        body: JSON.stringify({ email }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Could not send OTP.")
        setLoading(false)
        return
      }

      const devOtp =
        typeof data.devOtp === "string" && /^\d{6}$/.test(data.devOtp)
          ? data.devOtp
          : null

      setStep("otp")
      setOtpDigits(devOtp ? devOtp.split("") : ["", "", "", "", "", ""])
      setResendCooldown(45)
      setInfo(
        devOtp
          ? `Local development code: ${devOtp} (also printed in the dev server terminal).`
          : `We sent a 6-digit verification code to ${email}.`
      )
      setLoading(false)
      window.setTimeout(() => {
        otpInputRefs.current[devOtp ? 5 : 0]?.focus()
      }, 60)
    } catch {
      setError("Network error. Please try again.")
      setLoading(false)
    }
  }

  function handleOtpChange(index: number, rawValue: string) {
    const cleaned = rawValue.replace(/\D/g, "")
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev]
        next[index] = ""
        return next
      })
      return
    }

    if (cleaned.length > 1) {
      // Handle iOS/Android autofill or multi-character input cleanly
      const chars = cleaned.slice(0, 6).split("")
      const next = ["", "", "", "", "", ""]
      chars.forEach((c, idx) => {
        next[idx] = c
      })
      setOtpDigits(next)
      const focusIdx = Math.min(5, chars.length - 1)
      otpInputRefs.current[focusIdx]?.focus()
      return
    }

    setOtpDigits((prev) => {
      const next = [...prev]
      next[index] = cleaned
      return next
    })
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }
  }

  function handleOtpKeyDown(
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus()
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus()
    } else if (e.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }
  }

  function handleOtpPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault()
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6)
    if (!pasted) return
    const next = ["", "", "", "", "", ""]
    pasted.split("").forEach((ch, idx) => {
      next[idx] = ch
    })
    setOtpDigits(next)
    const focusIdx = Math.min(5, pasted.length - 1)
    otpInputRefs.current[focusIdx]?.focus()
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault()
    if (otpCode.length < 6) return
    setError("")
    setLoading(true)

    try {
      const fp = await collectDeviceFingerprint()
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          otp: otpCode,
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

  function openSupportWidget() {
    window.dispatchEvent(
      new CustomEvent("playhub:open-support", {
        detail: { email: email.trim() },
      })
    )
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans relative overflow-hidden flex items-center justify-center px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/4 h-96 w-96 rounded-full bg-amber-500/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl"
      />

      <div className="relative w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left VIP Brand Showcase Panel (Desktop) */}
        <section className="hidden lg:flex lg:col-span-6 flex-col justify-between rounded-3xl border border-amber-500/20 casino-card casino-stage-surface p-8 animate-enter space-y-5">
          <div className="space-y-5">
            <Link href="/home" className="inline-flex items-center gap-2.5 group">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.35)] transition-transform group-hover:scale-105">
                <Play size={15} strokeWidth={2.5} fill="currentColor" />
              </div>
              <span className="font-space font-bold text-2xl tracking-tight text-slate-50">
                playhub<span className="text-amber-400">4u</span>
              </span>
            </Link>

            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-amber-500/25 shadow-xl">
              <Image
                src="/images/hero-casino.jpg"
                alt="VIP casino table"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 460px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#060913]/85 via-transparent to-black/20" />
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-[#060913]/85 backdrop-blur-md px-3 py-1 text-[11px] font-bold text-amber-300">
                <Sparkles size={12} />
                18+ • Provably Fair Originals
              </span>
            </div>

            <div className="space-y-2">
              <h2 className="font-space text-3xl font-bold text-slate-50 leading-tight">
                Enter the{" "}
                <span className="casino-gold-gradient">VIP casino floor</span>
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Zero passwords to remember. Sign in with an instant 6-digit
                email OTP to play all 7 server-authoritative games and manage
                UPI withdrawals.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {SHOWCASE_PILLS.map((pill) => {
                const Icon = pill.icon
                return (
                  <span
                    key={pill.label}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800/80 bg-[#060913]/90 px-3 py-1.5 text-xs font-semibold text-slate-200"
                  >
                    <Icon size={13} className={pill.color} />
                    <span>{pill.label}</span>
                  </span>
                )
              })}
            </div>
          </div>

          <div className="space-y-3 pt-5 border-t border-slate-800/80">
            {[
              {
                icon: ShieldCheck,
                title: "Cryptographic SHA-256 Verification",
                desc: "Every round outcome derives from pre-committed seeds and nonces.",
              },
              {
                icon: Lock,
                title: "Signed HTTP-Only Sessions & UPI Security",
                desc: "One verified account protects balances and encrypted UPI payouts.",
              },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-400">
                    <Icon size={15} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-200">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Right Authentication Card */}
        <section className="lg:col-span-6 flex items-center justify-center">
          <div className="animate-enter-delay-1 w-full max-w-md rounded-3xl border border-amber-500/20 casino-card overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400" />
            <div className="p-7 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <Link
                  href="/home"
                  className="lg:hidden inline-flex items-center gap-2 group"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950">
                    <Play size={13} strokeWidth={2.5} fill="currentColor" />
                  </div>
                  <span className="font-space font-bold text-xl tracking-tight text-slate-50">
                    playhub<span className="text-amber-400">4u</span>
                  </span>
                </Link>

                {/* Step Progress Indicator */}
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span
                    className={`rounded-full px-2.5 py-0.5 border ${
                      step === "email"
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                    }`}
                  >
                    1. Email
                  </span>
                  <span className="text-slate-600">→</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 border ${
                      step === "otp"
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                        : "border-slate-800 bg-[#060913] text-slate-500"
                    }`}
                  >
                    2. OTP
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <h1 className="font-space text-2xl sm:text-3xl font-bold text-slate-50">
                  {step === "email" ? "Sign In / Register" : "Verify Your Email"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  {step === "email"
                    ? "Enter your email address to receive an instant 6-digit login code."
                    : `Enter the 6-digit passcode sent to ${email}. Expires in 10 minutes.`}
                </p>
              </div>

              {step === "email" ? (
                <form onSubmit={handleSendOtp} className="space-y-4 animate-pop">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-email"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-400 block"
                    >
                      Email Address
                    </label>
                    <div className="flex items-center gap-2.5 rounded-xl border border-slate-700/80 bg-[#060913] px-3.5 py-3.5 focus-within:border-amber-400 transition-colors">
                      <Mail size={16} className="text-slate-500 shrink-0" />
                      <input
                        id="login-email"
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
                    <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 casino-shake space-y-1.5">
                      <p>{error}</p>
                      <button
                        type="button"
                        onClick={openSupportWidget}
                        className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline cursor-pointer"
                      >
                        <LifeBuoy size={12} />
                        <span>Need help with this issue? Contact Support</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
                  >
                    <span>{loading ? "Sending Code..." : "Send 6-Digit OTP"}</span>
                    {!loading && <ArrowRight size={14} />}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4 animate-pop">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <KeyRound size={12} className="text-amber-400" />
                        <span>6-Digit Passcode</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStep("email")
                          setOtpDigits(["", "", "", "", "", ""])
                          setError("")
                          setInfo("")
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:underline cursor-pointer"
                      >
                        <ArrowLeft size={11} />
                        <span>Change email</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-6 gap-2">
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpInputRefs.current[idx] = el
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={idx === 0 ? 6 : 1}
                          autoComplete={idx === 0 ? "one-time-code" : "off"}
                          aria-label={`OTP digit ${idx + 1}`}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          onPaste={handleOtpPaste}
                          className={`aspect-square w-full rounded-xl border text-center font-space text-xl font-bold tabular-nums outline-none transition-all ${
                            digit
                              ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                              : "border-slate-700/80 bg-[#060913] text-slate-100 focus:border-amber-400"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {info && (
                    <p className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                      <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
                      <span>{info}</span>
                    </p>
                  )}

                  {error && (
                    <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 casino-shake space-y-1.5">
                      <p>{error}</p>
                      <button
                        type="button"
                        onClick={openSupportWidget}
                        className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline cursor-pointer"
                      >
                        <LifeBuoy size={12} />
                        <span>Need help with OTP or account access? Contact Support</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || otpCode.length < 6}
                    className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 active:scale-[0.98] disabled:opacity-50 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.28)] cursor-pointer transition-all"
                  >
                    {loading ? "Verifying..." : "Verify & Enter Casino"}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={() => void handleSendOtp()}
                      className="text-xs font-medium text-slate-400 hover:text-amber-300 disabled:text-slate-600 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      {resendCooldown > 0
                        ? `Resend OTP in ${resendCooldown}s`
                        : "Didn't receive the email? Resend OTP"}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-slate-800/80 bg-[#060913]/75 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-400">
                  OTP issue or suspended account?
                </span>
                <button
                  type="button"
                  onClick={openSupportWidget}
                  className="inline-flex items-center gap-1.5 shrink-0 text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer transition-colors"
                >
                  <LifeBuoy size={13} />
                  <span>Contact Support</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 text-[11px] text-slate-500">
                <span className="font-medium inline-flex items-center gap-1.5">
                  <ShieldCheck size={12} className="text-emerald-400" />
                  18+ Account Protection
                </span>
                <div className="flex items-center gap-3 font-medium">
                  <button
                    type="button"
                    onClick={openSupportWidget}
                    className="hover:text-amber-300 cursor-pointer"
                  >
                    Support
                  </button>
                  <Link href="/privacy" className="hover:text-amber-300">
                    Privacy
                  </Link>
                  <Link href="/terms" className="hover:text-amber-300">
                    Terms
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
      <SupportChat defaultEmail={email} />
    </div>
  )
}
