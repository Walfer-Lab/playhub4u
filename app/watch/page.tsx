"use client"

import { Suspense, useCallback, useEffect, useRef, useState } from "react"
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
    if (
      url.hostname.includes("youtube.com") ||
      url.hostname.includes("youtu.be")
    ) {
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

  const selectVideo = useCallback((idx: number) => {
    setCurrentIndex(idx)
    setWatchedSeconds(0)
    setIsPlaying(false)
    setStatusMsg("")
  }, [])

  const claimReward = useCallback(
    async (videoId: string, seconds: number) => {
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
    },
    [currentVideo]
  )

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
  }, [isPlaying, currentVideo, claimReward])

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
      selectVideo(nextUnwatchedIndex)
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-400 font-sans flex items-center justify-center">
        <p className="text-sm font-medium">Loading video...</p>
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
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans pb-24">
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 sm:px-6 py-3.5 bg-[#0B0F17]/85 backdrop-blur-md border-b border-slate-800/80">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-100"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </Link>

        <div className="flex items-center gap-1 text-sm font-space font-bold border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 rounded-xl text-emerald-300 tabular-nums">
          <IndianRupee size={13} className="text-emerald-400" />
          <span>{balance !== null ? balance.toFixed(2) : "0.00"}</span>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        {!currentVideo ? (
          <div className="animate-enter rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center space-y-3">
            <p className="font-space text-base font-bold text-slate-100">
              No bonus videos available right now
            </p>
            <p className="text-xs text-slate-400">
              Complete paid surveys and app offers for higher rewards.
            </p>
            <Link
              href="/surveys"
              className="inline-block rounded-xl bg-indigo-500 hover:bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors"
            >
              Open Surveys &amp; Offers
            </Link>
          </div>
        ) : (
          <>
            <div
              ref={playerContainerRef}
              className={`space-y-3 ${
                isFullscreen
                  ? "bg-[#0B0F17] p-4 flex flex-col justify-center"
                  : ""
              }`}
            >
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-800 bg-black select-none">
                <iframe
                  ref={iframeRef}
                  src={buildEmbedUrl(currentVideo.embed_url)}
                  className="w-full h-full pointer-events-none"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                />
                <div className="absolute inset-x-0 top-0 h-14 bg-black pointer-events-none" />
                {!isPlaying && !currentVideo.completed && (
                  <div className="absolute inset-0 bg-[#0B0F17]/80 flex items-center justify-center pointer-events-none">
                    <span className="rounded-full bg-slate-900/90 border border-slate-700 px-4 py-1.5 text-xs font-space font-semibold text-slate-200">
                      Press {watchedSeconds > 0 ? "Resume Video" : "Play Video"}{" "}
                      below
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-space text-slate-400">
                    <Clock size={14} className="text-indigo-400" />
                    <span>
                      {watchedSeconds}s / {currentVideo.duration_seconds}s
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-space text-sm font-bold text-emerald-400 tabular-nums">
                      +₹{currentVideo.reward.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                      className="p-1.5 rounded-lg border border-slate-800 bg-[#0B0F17] text-slate-400 hover:text-slate-100 cursor-pointer transition-colors"
                    >
                      {isFullscreen ? (
                        <Minimize2 size={14} />
                      ) : (
                        <Maximize2 size={14} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-300"
                    style={{
                      width: `${currentVideo.completed ? 100 : progressPct}%`,
                    }}
                  />
                </div>

                {currentVideo.completed ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 size={15} />
                      <span>
                        Completed • Earned ₹{currentVideo.reward.toFixed(2)}
                      </span>
                    </div>

                    {nextUnwatchedIndex >= 0 ? (
                      <button
                        type="button"
                        onClick={handlePlayNext}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 py-3 text-xs font-bold text-white shadow-sm cursor-pointer transition-colors"
                      >
                        <span>Play Next Video</span>
                        <ArrowRight size={14} />
                      </button>
                    ) : (
                      <Link
                        href="/home"
                        className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 py-3 text-xs font-bold text-slate-200 transition-colors"
                      >
                        <span>All Done • Back to Dashboard</span>
                      </Link>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={togglePlayPause}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-[0.98] py-3 text-xs font-bold text-white shadow-sm cursor-pointer transition-all"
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
                  <p className="text-center text-xs font-semibold text-emerald-400">
                    {statusMsg}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
              <AlertTriangle
                size={15}
                className="shrink-0 mt-0.5 text-amber-400"
              />
              <span>
                Watch the <strong>full video</strong> to earn the reward.
                Leaving the tab pauses the timer.
              </span>
            </div>

            {!selectedVideoId && (
              <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Up Next ({videos.length})
                </p>
                <div className="divide-y divide-slate-800">
                  {videos.map((v, idx) => (
                    <button
                      key={v.id}
                      onClick={() => selectVideo(idx)}
                      className={`w-full flex items-center justify-between py-2.5 text-left cursor-pointer ${
                        idx === currentIndex
                          ? "text-indigo-400"
                          : "text-slate-300"
                      }`}
                    >
                      <span className="text-xs font-space font-semibold">
                        Video #{idx + 1} • {v.duration_seconds}s
                      </span>
                      <span className="text-xs font-space font-bold text-emerald-400">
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
        <div className="min-h-screen bg-[#0B0F17] text-slate-400 font-sans flex items-center justify-center">
          <p className="text-sm">Loading video...</p>
        </div>
      }
    >
      <WatchContent />
    </Suspense>
  )
}
