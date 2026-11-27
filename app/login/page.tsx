"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Eye, EyeOff, Gift, Lock, Play, User } from "lucide-react"

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const refCode = (searchParams.get("ref") || "").trim().toLowerCase()

  const [checkingAuth, setCheckingAuth] = useState(true)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch("/api/me")
      .then((res) => {
        if (res.ok) {
          router.replace("/home")
        } else {
          setCheckingAuth(false)
        }
      })
      .catch(() => setCheckingAuth(false))
  }, [router])

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#0D0F0E] flex items-center justify-center">
        <div className="flex items-center gap-2.5 animate-pulse">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#74CC1D] text-black">
            <Play size={16} strokeWidth={3} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-2xl tracking-tight text-white">
            playhub<span className="text-[#74CC1D]">4u</span>
          </span>
        </div>
      </div>
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          ref: refCode || undefined,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Login failed")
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
    <div className="min-h-screen bg-[#0D0F0E] text-white font-sans flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md rounded-xl border border-[#1E2320] bg-[#141715] p-7 space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-[#74CC1D] text-black">
            <Play size={12} strokeWidth={3} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-lg tracking-tight text-white">
            playhub<span className="text-[#74CC1D]">4u</span>
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="font-space text-2xl font-bold text-white">
            Sign in or Create Account
          </h1>
          <p className="text-sm text-white/60">
            Enter your username and password to continue.
          </p>
        </div>

        {refCode && (
          <div className="flex items-center gap-2 rounded-lg border border-[#74CC1D]/40 bg-[#74CC1D]/10 px-3.5 py-2.5 text-xs text-[#74CC1D]">
            <Gift size={15} className="shrink-0" />
            <span>
              Invited by <strong>@{refCode}</strong> — create a new account to
              complete the referral.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-white/70">
              Username
            </label>
            <div className="flex items-center gap-2.5 rounded-lg border border-[#262D28] bg-[#0D0F0E] px-3.5 py-2.5 focus-within:border-[#74CC1D]">
              <User size={16} className="text-white/50 shrink-0" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="your_username"
                required
                minLength={3}
                maxLength={24}
                autoComplete="username"
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-white/70">
              Password
            </label>
            <div className="flex items-center gap-2.5 rounded-lg border border-[#262D28] bg-[#0D0F0E] px-3.5 py-2.5 focus-within:border-[#74CC1D]">
              <Lock size={16} className="text-white/50 shrink-0" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                autoComplete="current-password"
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="text-white/50 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#74CC1D] hover:bg-[#82df24] disabled:opacity-50 py-3 text-xs font-bold uppercase tracking-wider text-black cursor-pointer transition-colors"
          >
            {loading ? "Please wait..." : "Continue"}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0c0c0c] text-white font-sans flex items-center justify-center">
          <p className="text-white/60">Loading...</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
