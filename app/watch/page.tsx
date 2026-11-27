"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  IndianRupee,
  Pause,
  Play,
} from "lucide-react"

function buildEmbedUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl)
    if (url.hostname.includes("youtube.com") || url.hostname.includes("youtu.be")) {
      url.searchParams.set("controls", "0")
      url.searchParams.set("disablekb", "1")
      url.searchParams.set("rel", "0")
      url.searchParams.set("modestbranding", "1")
      url.searchParams.set("enablejsapi", "1")
    }
    return url.toString()
  } catch {
    return rawUrl
  }
}

interface VideoItem {
  id: string
  embed_url: string
  duration_seconds: number
  reward: number
  completed: boolean
}

export default function WatchPage() {
  const router = useRouter()
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [videos, setVideos] = useState<VideoItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [watchedSeconds, setWatchedSeconds] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [statusMsg, setStatusMsg] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([fetch("/api/me"), fetch("/api/videos")])
      .then(async ([meRes, vidRes]) => {
        if (!meRes.ok) {
          router.push("/login")
          return
        }
        const meData = await meRes.json()
        const vidData = await vidRes.json()
        setBalance(meData.user?.balance ?? 0)
        setVideos(vidData.videos || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [router])

  const currentVideo = videos[currentIndex]

  // Reset timer when switching videos
  useEffect(() => {
    setWatchedSeconds(0)
    setIsPlaying(false)
    setStatusMsg("")
  }, [currentIndex])

  // Track active watch seconds ONLY while video is playing, capped at duration_seconds
  useEffect(() => {
    if (!isPlaying || !currentVideo || currentVideo.completed) return

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setWatchedSeconds((prev) => {
          if (prev >= currentVideo.duration_seconds) {
            clearInterval(timer)
            return currentVideo.duration_seconds
          }
          const next = prev + 1
          if (next >= currentVideo.duration_seconds) {
            clearInterval(timer)
            claimReward(currentVideo.id, currentVideo.duration_seconds)
          }
          return next
        })
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [isPlaying, currentVideo])

  function pauseVideoPlayer() {
    setIsPlaying(false)
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({
        event: "command",
        func: "pauseVideo",
        args: [],
      }),
      "*"
    )
  }

  // Pause video and stop timer when user leaves tab, minimizes, or navigates away
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        pauseVideoPlayer()
      }
    }
    const handlePageHide = () => pauseVideoPlayer()

    document.addEventListener("visibilitychange", handleVisibility)
    window.addEventListener("pagehide", handlePageHide)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility)
      window.removeEventListener("pagehide", handlePageHide)
      pauseVideoPlayer()
    }
  }, [])

  function togglePlayPause() {
    const nextPlaying = !isPlaying
    setIsPlaying(nextPlaying)
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({
        event: "command",
        func: nextPlaying ? "playVideo" : "pauseVideo",
        args: [],
      }),
      "*"
    )
  }

  async function claimReward(videoId: string, seconds: number) {
    setIsPlaying(false)
    const cappedSeconds = currentVideo
      ? Math.min(seconds, currentVideo.duration_seconds)
      : seconds
    const res = await fetch("/api/watch/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoId, watchedSeconds: cappedSeconds }),
    })
    const data = await res.json()
    if (data.completed) {
      setBalance(data.newBalance)
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, completed: true } : v))
      )
      setStatusMsg(`+₹${data.earned.toFixed(2)} added to your balance!`)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka flex items-center justify-center">
        <p className="text-white/60">Loading videos...</p>
      </div>
    )
  }

  const progressPct = currentVideo
    ? Math.min(
        100,
        Math.round((watchedSeconds / currentVideo.duration_seconds) * 100)
      )
    : 0

  return (
    <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka pb-24">
      {/* Mobile-first Top Bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#0c0c0c] border-b border-[#2C3640]">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-sm text-white/80 hover:text-white"
        >
          <ArrowLeft size={18} />
          <span>Home</span>
        </Link>

        <div className="flex items-center gap-1 text-base font-medium border-2 border-[#74CC1D] bg-[#121212] px-3 py-0.5 rounded-full">
          <IndianRupee size={14} className="text-[#74CC1D]" />
          <span>{balance !== null ? balance.toFixed(2) : "0.00"}</span>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {!currentVideo ? (
          <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-6 text-center space-y-2">
            <p className="font-actor text-lg text-white">
              No videos available yet
            </p>
            <p className="text-sm text-white/60">
              Add embed video links in your Supabase &ldquo;videos&rdquo; table.
            </p>
          </div>
        ) : (
          <>
            {/* Embedded Video Player (controls hidden, no seeking) */}
            <div className="w-full aspect-video rounded-xl overflow-hidden border border-[#2C3640] bg-black">
              <iframe
                ref={iframeRef}
                src={buildEmbedUrl(currentVideo.embed_url)}
                className="w-full h-full pointer-events-none"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              />
            </div>

            {/* Full-video completion warning */}
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-[#16140c] px-3.5 py-2.5 text-xs text-amber-300">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-400" />
              <span>
                You must watch the <strong>full video</strong> to earn the
                reward. Leaving or stopping early will not credit your wallet.
              </span>
            </div>

            {/* Earning & Watch Progress Card */}
            <div className="rounded-2xl border border-[#2C3640] bg-[#121212] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm text-white/70">
                  <Clock size={15} className="text-[#74CC1D]" />
                  <span>
                    {watchedSeconds}s / {currentVideo.duration_seconds}s
                  </span>
                </div>

                <div className="inline-flex items-center gap-1 rounded-full bg-[#74CC1D] px-3 py-0.5 text-xs font-semibold text-black">
                  <span>Earn ₹{currentVideo.reward.toFixed(2)}</span>
                </div>
              </div>

              <div className="h-2.5 w-full rounded-full bg-[#1e242b] overflow-hidden">
                <div
                  className="h-full bg-[#74CC1D] transition-all duration-300"
                  style={{
                    width: `${currentVideo.completed ? 100 : progressPct}%`,
                  }}
                />
              </div>

              {currentVideo.completed ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-[#74CC1D] bg-[#0c0c0c] py-2.5 text-sm text-[#74CC1D]">
                  <CheckCircle2 size={16} />
                  <span>Completed • Earned ₹{currentVideo.reward.toFixed(2)}</span>
                </div>
              ) : (
                <button
                  onClick={togglePlayPause}
                  className="w-full flex items-center justify-center gap-2 rounded-full bg-[#74CC1D] hover:bg-[#65b517] py-3 text-sm font-semibold text-black cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause size={16} fill="currentColor" />
                      <span>Pause Video</span>
                    </>
                  ) : (
                    <>
                      <Play size={16} fill="currentColor" />
                      <span>
                        {watchedSeconds > 0 ? "Resume Video" : "Play Video"}
                      </span>
                    </>
                  )}
                </button>
              )}

              {statusMsg && (
                <p className="text-center text-xs text-[#74CC1D]">
                  {statusMsg}
                </p>
              )}
            </div>

            {/* Video Queue */}
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wider text-white/50">
                Up Next ({videos.length})
              </p>
              <div className="space-y-2">
                {videos.map((v, idx) => (
                  <button
                    key={v.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`w-full flex items-center justify-between rounded-xl border px-4 py-3 text-left cursor-pointer ${
                      idx === currentIndex
                        ? "border-[#74CC1D] bg-[#161616]"
                        : "border-[#2C3640] bg-[#121212]"
                    }`}
                  >
                    <span className="text-sm text-white">
                      Video #{idx + 1} • {v.duration_seconds}s
                    </span>
                    <span className="text-xs font-semibold text-[#74CC1D]">
                      {v.completed ? "Done" : `+₹${v.reward.toFixed(2)}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
