"use client"

import { useEffect, useRef, useState } from "react"
import { ExternalLink, Volume2, VolumeX } from "lucide-react"

interface ParsedVastAd {
  mediaUrl: string
  clickThroughUrl: string | null
  impressions: string[]
  tracking: Record<string, string[]>
  skipAfterSeconds: number
}

interface VastPlayerProps {
  vastUrl: string
  onFinish: () => void
}

function isSafeHttpUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false
  try {
    const u = new URL(raw.trim())
    return u.protocol === "https:" || u.protocol === "http:"
  } catch {
    return false
  }
}

function parseSkipOffset(offset: string | null, duration: number): number {
  if (!offset) return 5
  const clean = offset.trim()
  if (clean.endsWith("%")) {
    const pct = Number(clean.slice(0, -1))
    if (Number.isFinite(pct) && duration > 0) {
      return Math.max(1, Math.round((pct / 100) * duration))
    }
    return 5
  }
  const parts = clean.split(":").map(Number)
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return Math.max(1, parts[0] * 3600 + parts[1] * 60 + parts[2])
  }
  return 5
}

function fireBeacons(urls: string[] | undefined) {
  if (!urls || urls.length === 0) return
  for (const url of urls) {
    if (!isSafeHttpUrl(url)) continue
    try {
      const img = new Image()
      img.referrerPolicy = "no-referrer-when-downgrade"
      img.src = url
    } catch {
      // Ignore individual pixel failures
    }
  }
}

async function resolveVastXml(
  url: string,
  depth = 0,
  accImpressions: string[] = [],
  accTracking: Record<string, string[]> = {}
): Promise<ParsedVastAd | null> {
  if (depth > 3 || !isSafeHttpUrl(url)) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)

  let xmlText = ""
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
    })
    if (!res.ok) return null
    xmlText = await res.text()
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }

  const doc = new DOMParser().parseFromString(xmlText, "text/xml")
  if (doc.querySelector("parsererror")) return null

  const impressions = [...accImpressions]
  doc.querySelectorAll("Impression").forEach((el) => {
    const txt = el.textContent?.trim()
    if (isSafeHttpUrl(txt)) impressions.push(txt)
  })

  const tracking: Record<string, string[]> = { ...accTracking }
  doc.querySelectorAll("Tracking").forEach((el) => {
    const event = el.getAttribute("event")?.trim()
    const txt = el.textContent?.trim()
    if (event && isSafeHttpUrl(txt)) {
      tracking[event] = [...(tracking[event] || []), txt]
    }
  })

  const wrapperUri = doc
    .querySelector("Wrapper > VASTAdTagURI")
    ?.textContent?.trim()
  if (wrapperUri && isSafeHttpUrl(wrapperUri)) {
    return resolveVastXml(wrapperUri, depth + 1, impressions, tracking)
  }

  const mediaFiles = Array.from(doc.querySelectorAll("MediaFile"))
    .map((el) => ({
      url: el.textContent?.trim() || "",
      type: (el.getAttribute("type") || "").toLowerCase(),
      bitrate: Number(el.getAttribute("bitrate") || 0),
    }))
    .filter(
      (m) =>
        isSafeHttpUrl(m.url) &&
        (m.type.includes("mp4") ||
          m.type.includes("webm") ||
          m.url.toLowerCase().includes(".mp4"))
    )

  if (mediaFiles.length === 0) return null

  mediaFiles.sort((a, b) => {
    const aMp4 = a.type.includes("mp4") ? 1 : 0
    const bMp4 = b.type.includes("mp4") ? 1 : 0
    if (aMp4 !== bMp4) return bMp4 - aMp4
    return b.bitrate - a.bitrate
  })

  const clickThroughRaw = doc
    .querySelector("VideoClicks > ClickThrough")
    ?.textContent?.trim()

  const linearEl = doc.querySelector("Linear")
  const skipOffsetAttr = linearEl?.getAttribute("skipoffset") || null

  return {
    mediaUrl: mediaFiles[0].url,
    clickThroughUrl: isSafeHttpUrl(clickThroughRaw) ? clickThroughRaw : null,
    impressions,
    tracking,
    skipAfterSeconds: parseSkipOffset(skipOffsetAttr, 15),
  }
}

export default function VastPlayer({ vastUrl, onFinish }: VastPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const firedRef = useRef<Set<string>>(new Set())
  const finishRef = useRef(onFinish)

  useEffect(() => {
    finishRef.current = onFinish
  }, [onFinish])

  const [ad, setAd] = useState<ParsedVastAd | null>(null)
  const [muted, setMuted] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    let active = true
    resolveVastXml(vastUrl)
      .then((parsed) => {
        if (!active) return
        if (!parsed) {
          finishRef.current()
          return
        }
        setAd(parsed)
      })
      .catch(() => {
        if (active) finishRef.current()
      })

    return () => {
      active = false
    }
  }, [vastUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!ad || !video) return

    let loadTimeout: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (video.readyState < 2 && video.currentTime === 0) {
        finishRef.current()
      }
    }, 6000)

    const clearLoadTimeout = () => {
      if (loadTimeout) {
        clearTimeout(loadTimeout)
        loadTimeout = null
      }
    }

    video.addEventListener("canplay", clearLoadTimeout, { once: true })
    video.addEventListener("playing", clearLoadTimeout, { once: true })

    video.muted = false
    video
      .play()
      .then(() => setMuted(false))
      .catch(() => {
        video.muted = true
        setMuted(true)
        video.play().catch(() => finishRef.current())
      })

    return () => {
      clearLoadTimeout()
      video.removeEventListener("canplay", clearLoadTimeout)
      video.removeEventListener("playing", clearLoadTimeout)
    }
  }, [ad])

  function triggerEvent(key: string, urls?: string[]) {
    if (firedRef.current.has(key)) return
    firedRef.current.add(key)
    fireBeacons(urls)
  }

  function handlePlay() {
    if (!ad) return
    triggerEvent("impression", ad.impressions)
    triggerEvent("creativeView", ad.tracking.creativeView)
    triggerEvent("start", ad.tracking.start)
  }

  function handleTimeUpdate() {
    const video = videoRef.current
    if (!video || !ad) return
    const dur = Number.isFinite(video.duration) ? video.duration : 0
    const cur = video.currentTime
    setElapsed(Math.floor(cur))
    if (dur > 0) {
      setDuration(Math.ceil(dur))
      const pct = cur / dur
      if (pct >= 0.25) triggerEvent("firstQuartile", ad.tracking.firstQuartile)
      if (pct >= 0.5) triggerEvent("midpoint", ad.tracking.midpoint)
      if (pct >= 0.75) triggerEvent("thirdQuartile", ad.tracking.thirdQuartile)
    }
  }

  function handleEnded() {
    if (ad) {
      triggerEvent("complete", ad.tracking.complete)
    }
    finishRef.current()
  }

  function handleSkip() {
    if (ad) {
      triggerEvent("skip", ad.tracking.skip)
    }
    finishRef.current()
  }

  function toggleMute() {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
    setMuted(video.muted)
  }

  if (!ad) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0B0F17] text-xs font-medium text-slate-400">
        Loading video player...
      </div>
    )
  }

  const remaining = Math.max(0, (duration || 15) - elapsed)
  const canSkip = elapsed >= ad.skipAfterSeconds
  const skipWait = Math.max(0, ad.skipAfterSeconds - elapsed)

  return (
    <div className="relative w-full h-full bg-black">
      <video
        ref={videoRef}
        src={ad.mediaUrl}
        preload="auto"
        playsInline
        onPlay={handlePlay}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={() => finishRef.current()}
        className="w-full h-full object-contain"
      />

      {/* Top Overlay: Ad Badge + Mute */}
      <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
        <span className="rounded-lg bg-slate-950/80 backdrop-blur border border-slate-700/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 tabular-nums">
          Ad • {remaining}s
        </span>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "Unmute ad" : "Mute ad"}
          className="pointer-events-auto rounded-lg bg-slate-950/80 backdrop-blur border border-slate-700/70 p-1.5 text-slate-200 hover:text-white cursor-pointer"
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
      </div>

      {/* Bottom Overlay: Sponsor Link + Skip */}
      <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
        {ad.clickThroughUrl ? (
          <a
            href={ad.clickThroughUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => triggerEvent("click", ad.tracking.clickTracking)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-950/80 backdrop-blur border border-slate-700/70 px-3 py-1.5 text-[11px] font-semibold text-slate-100 hover:border-indigo-400 transition-colors"
          >
            <span>Learn More</span>
            <ExternalLink size={11} />
          </a>
        ) : (
          <span />
        )}

        <button
          type="button"
          disabled={!canSkip}
          onClick={handleSkip}
          className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
            canSkip
              ? "bg-white text-slate-950 hover:bg-slate-200 cursor-pointer"
              : "bg-slate-950/80 border border-slate-700/70 text-slate-300 cursor-not-allowed"
          }`}
        >
          {canSkip ? "Skip Ad →" : `Skip in ${skipWait}s`}
        </button>
      </div>
    </div>
  )
}
