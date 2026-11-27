"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Lock, Play, User } from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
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
    <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#2C3640] bg-[#121212] p-7 space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#74CC1D] text-black">
            <Play size={14} strokeWidth={3} fill="currentColor" />
          </div>
          <span className="font-space font-bold text-xl text-[#74CC1D]">
            playhub4u
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-space text-2xl sm:text-3xl font-bold text-white">
            Sign in or Create Account
          </h1>
          <p className="text-base text-white/65">
            Enter your username and password to start earning.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80">
              Username
            </label>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#2C3640] bg-[#0c0c0c] px-4 py-3 focus-within:border-[#74CC1D]">
              <User size={18} className="text-white/50 shrink-0" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="your_username"
                required
                minLength={3}
                maxLength={24}
                autoComplete="username"
                className="w-full bg-transparent text-base text-white outline-none placeholder:text-white/30"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80">
              Password
            </label>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#2C3640] bg-[#0c0c0c] px-4 py-3 focus-within:border-[#74CC1D]">
              <Lock size={18} className="text-white/50 shrink-0" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                autoComplete="current-password"
                className="w-full bg-transparent text-base text-white outline-none placeholder:text-white/30"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="text-white/50 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#74CC1D] hover:bg-[#65b517] disabled:opacity-50 py-3.5 text-base font-semibold text-black cursor-pointer transition-colors"
          >
            {loading ? "Please wait..." : "Continue"}
          </button>
        </form>
      </div>
    </div>
  )
}
