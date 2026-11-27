"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
} from "lucide-react"

function buildEmbedUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl)
    if (url.hostname.includes("youtube.com") || url.hostname.includes("youtu.be")) {
      url.hostname = "www.youtube-nocookie.com"
      url.searchParams.set("controls", "0")
      url.searchParams.set("disablekb", "1")
      url.searchParams.set("rel", "0")
      url.searchParams.set("modestbranding", "1")
      url.searchParams.set("iv_load_policy", "3")
      url.searchParams.set("fs", "0")
      url.searchParams.set("playsinline", "1")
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

function WatchContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedVideoId = searchParams.get("v")
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const playerContainerRef = useRef<HTMLDivElement | null>(null)
  const [videos, setVideos] = useState<VideoItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [watchedSeconds, setWatchedSeconds] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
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
        const allVideos: VideoItem[] = vidData.videos || []
        setBalance(meData.user?.balance ?? 0)
        setVideos(allVideos)
        if (selectedVideoId) {
          const idx = allVideos.findIndex((v) => v.id === selectedVideoId)
          if (idx >= 0) setCurrentIndex(idx)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [router, selectedVideoId])

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [])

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

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      playerContainerRef.current?.requestFullscreen?.()
    } else {
      document.exitFullscreen?.()
    }
  }

  const nextUnwatchedIndex = videos.findIndex(
    (v, idx) => idx !== currentIndex && !v.completed
  )

  function handlePlayNext() {
    if (nextUnwatchedIndex >= 0) {
      setCurrentIndex(nextUnwatchedIndex)
    }
  }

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
      <div className="min-h-screen bg-[#0D0F0E] text-white font-sans flex items-center justify-center">
        <p className="text-sm text-white/60">Loading video...</p>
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
    <div className="min-h-screen bg-[#0D0F0E] text-white font-sans pb-24">
      {/* Mobile-first Top Bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#0D0F0E] border-b border-[#1E2320]">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/75 hover:text-white"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </Link>

        <div className="flex items-center gap-1 text-sm font-space font-bold border border-[#262D28] bg-[#141715] px-3 py-1 rounded-lg">
          <IndianRupee size={13} className="text-[#74CC1D]" />
          <span>{balance !== null ? balance.toFixed(2) : "0.00"}</span>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-5 space-y-4">
        {!currentVideo ? (
          <div className="rounded-xl border border-[#1E2320] bg-[#141715] p-6 text-center space-y-2">
            <p className="font-space text-base font-bold text-white">
              No videos available right now
            </p>
            <p className="text-xs text-white/55">
              Check back soon for new video tasks.
            </p>
          </div>
        ) : (
          <>
            {/* Embedded Video Player + Custom Controls (works in Fullscreen too) */}
            <div
              ref={playerContainerRef}
              className={`space-y-3 ${
                isFullscreen ? "bg-[#0D0F0E] p-4 flex flex-col justify-center" : ""
              }`}
            >
              <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-[#1E2320] bg-black select-none">
                <iframe
                  ref={iframeRef}
                  src={buildEmbedUrl(currentVideo.embed_url)}
                  className="w-full h-full pointer-events-none"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                />
                {/* Mask YouTube's top title/share bar */}
                <div className="absolute inset-x-0 top-0 h-14 bg-black pointer-events-none" />
                {!isPlaying && !currentVideo.completed && (
                  <div className="absolute inset-0 bg-black/75 flex items-center justify-center pointer-events-none">
                    <span className="text-xs font-space font-semibold uppercase tracking-wider text-white/75">
                      Press {watchedSeconds > 0 ? "Resume Video" : "Play Video"} below
                    </span>
                  </div>
                )}
              </div>

              {/* Earning & Watch Progress Card */}
              <div className="rounded-xl border border-[#1E2320] bg-[#141715] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-space text-white/70">
                    <Clock size={14} className="text-[#74CC1D]" />
                    <span>
                      {watchedSeconds}s / {currentVideo.duration_seconds}s
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-space text-sm font-bold text-[#74CC1D]">
                      +₹{currentVideo.reward.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                      className="p-1.5 rounded-lg border border-[#262D28] bg-[#0D0F0E] text-white/70 hover:text-white hover:border-[#74CC1D] cursor-pointer transition-colors"
                    >
                      {isFullscreen ? (
                        <Minimize2 size={14} />
                      ) : (
                        <Maximize2 size={14} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-[#0D0F0E] overflow-hidden">
                  <div
                    className="h-full bg-[#74CC1D] transition-all duration-300"
                    style={{
                      width: `${currentVideo.completed ? 100 : progressPct}%`,
                    }}
                  />
                </div>

                {currentVideo.completed ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-center gap-2 rounded-lg border border-[#74CC1D]/40 bg-[#0D0F0E] py-2.5 text-xs font-semibold text-[#74CC1D]">
                      <CheckCircle2 size={15} />
                      <span>
                        Completed • Earned ₹{currentVideo.reward.toFixed(2)}
                      </span>
                    </div>

                    {nextUnwatchedIndex >= 0 ? (
                      <button
                        type="button"
                        onClick={handlePlayNext}
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#74CC1D] hover:bg-[#82df24] py-3 text-xs font-bold uppercase tracking-wider text-black cursor-pointer transition-colors"
                      >
                        <span>Play Next Video</span>
                        <ArrowRight size={14} />
                      </button>
                    ) : (
                      <Link
                        href="/home"
                        className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#262D28] bg-[#0D0F0E] hover:border-[#74CC1D] py-3 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                      >
                        <span>All Done • Back to Dashboard</span>
                      </Link>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={togglePlayPause}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#74CC1D] hover:bg-[#82df24] py-3 text-xs font-bold uppercase tracking-wider text-black cursor-pointer transition-colors"
                  >
                    {isPlaying ? (
                      <>
                        <Pause size={14} fill="currentColor" />
                        <span>Pause Video</span>
                      </>
                    ) : (
                      <>
                        <Play size={14} fill="currentColor" />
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
            </div>

            {/* Full-video completion warning */}
            <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
              <span>
                You must watch the <strong>full video</strong> to earn the
                reward. Leaving or stopping early will not credit your wallet.
              </span>
            </div>

            {/* Video Queue (only shown when not viewing a single selected task) */}
            {!selectedVideoId && (
              <div className="rounded-xl border border-[#1E2320] bg-[#141715] p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-white/50">
                  Up Next ({videos.length})
                </p>
                <div className="divide-y divide-[#1E2320]">
                  {videos.map((v, idx) => (
                    <button
                      key={v.id}
                      onClick={() => setCurrentIndex(idx)}
                      className={`w-full flex items-center justify-between py-2.5 text-left cursor-pointer ${
                        idx === currentIndex ? "text-[#74CC1D]" : "text-white"
                      }`}
                    >
                      <span className="text-xs font-space font-semibold">
                        Video #{idx + 1} • {v.duration_seconds}s
                      </span>
                      <span className="text-xs font-space font-bold text-[#74CC1D]">
                        {v.completed ? "Done" : `+₹${v.reward.toFixed(2)}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0c0c0c] text-white font-fredoka flex items-center justify-center">
          <p className="text-white/60">Loading video...</p>
        </div>
      }
    >
      <WatchContent />
    </Suspense>
  )
}
