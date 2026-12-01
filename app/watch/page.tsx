"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import SiteFooter from "@/components/SiteFooter";
import VastPlayer from "@/components/VastPlayer";

interface VideoItem {
  id: string;
  embed_url: string;
  duration_seconds: number;
  reward: number;
  completed: boolean;
}

function buildEmbedUrl(rawUrl: string, origin?: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.hostname.includes("youtube.com") ||
      parsed.hostname.includes("youtu.be")
    ) {
      let videoId = "";
      if (parsed.hostname.includes("youtu.be")) {
        videoId = parsed.pathname.slice(1).split("/")[0];
      } else if (parsed.pathname.includes("/embed/")) {
        videoId = parsed.pathname.split("/embed/")[1]?.split("/")[0] || "";
      } else {
        videoId = parsed.searchParams.get("v") || "";
      }

      if (videoId) {
        const params = new URLSearchParams({
          controls: "0",
          disablekb: "1",
          rel: "0",
          modestbranding: "1",
          iv_load_policy: "3",
          fs: "0",
          playsinline: "1",
          enablejsapi: "1",
        });
        if (origin) {
          params.set("origin", origin);
        }
        return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
      }
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function WatchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedIdParam = searchParams.get("v");

  const [username, setUsername] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [dailyUsed, setDailyUsed] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(5);

  const [watchedSeconds, setWatchedSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);

  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [dailyCapReached, setDailyCapReached] = useState(false);

  // Non-incentivized VAST pre-roll state
  const [activeVastUrl, setActiveVastUrl] = useState<string | null>(null);
  const [loadingVast, setLoadingVast] = useState(false);
  const [clientOrigin, setClientOrigin] = useState("");
  const [isVideoMuted, setIsVideoMuted] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const sessionStartedForRef = useRef<string | null>(null);
  const claimTriggeredForRef = useRef<string | null>(null);
  const isPlayingRef = useRef(false);
  const ytPlayingRef = useRef(false);
  const autoplayFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentVideo = videos[currentIdx] ?? null;

  const sendPlayerCommand = useCallback((func: string) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func, args: [] }),
        "*"
      );
    } catch {
      // Ignore cross-origin frame postMessage failures
    }
  }, []);

  const clearAutoplayFallback = useCallback(() => {
    if (autoplayFallbackRef.current) {
      clearTimeout(autoplayFallbackRef.current);
      autoplayFallbackRef.current = null;
    }
  }, []);

  const pauseVideoPlayer = useCallback(() => {
    clearAutoplayFallback();
    isPlayingRef.current = false;
    ytPlayingRef.current = false;
    setIsPlaying(false);
    sendPlayerCommand("pauseVideo");
  }, [clearAutoplayFallback, sendPlayerCommand]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth", { method: "DELETE" });
    } catch {
      // Redirect even if network call fails
    }
    router.push("/");
  }, [router]);

  // Initial load: auth check + videos + daily quota
  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const meRes = await fetch("/api/me");
        if (!active) return;

        if (meRes.status === 401) {
          router.push("/");
          return;
        }

        if (meRes.ok) {
          setClientOrigin(window.location.origin);
          const meData = await meRes.json();
          if (meData?.user) {
            setUsername(meData.user.username ?? null);
            setBalance(
              typeof meData.user.balance === "number" ? meData.user.balance : 0
            );
          }
        }

        const vidRes = await fetch("/api/videos");
        if (!active) return;

        if (vidRes.ok) {
          const data = await vidRes.json();
          const list: VideoItem[] = Array.isArray(data.videos) ? data.videos : [];
          setVideos(list);

          const used = typeof data.dailyUsed === "number" ? data.dailyUsed : 0;
          const limit = typeof data.dailyLimit === "number" ? data.dailyLimit : 5;
          setDailyUsed(used);
          setDailyLimit(limit);
          setDailyCapReached(limit > 0 && used >= limit);

          if (selectedIdParam && list.length > 0) {
            const foundIdx = list.findIndex((v) => v.id === selectedIdParam);
            if (foundIdx >= 0) {
              setCurrentIdx(foundIdx);
            }
          }
        }
      } catch {
        if (active) {
          setErrorMsg("Unable to load videos right now. Please refresh.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [router, selectedIdParam]);

  // Tab visibility / page hide anti-cheat pause
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseVideoPlayer();
      }
    };
    const onPageHide = () => {
      pauseVideoPlayer();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [pauseVideoPlayer]);

  // Track YouTube player state events + cleanup fallback timer
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        !event.origin.includes("youtube-nocookie.com") &&
        !event.origin.includes("youtube.com")
      ) {
        return;
      }
      if (typeof event.data !== "string") return;
      try {
        const parsed = JSON.parse(event.data);
        const state =
          parsed?.event === "onStateChange"
            ? parsed.info
            : parsed?.info?.playerState;
        if (state === 1) {
          ytPlayingRef.current = true;
          clearAutoplayFallback();
        } else if (state === 2 || state === 0) {
          ytPlayingRef.current = false;
        }
      } catch {
        // Ignore non-JSON postMessage frames
      }
    };

    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearAutoplayFallback();
    };
  }, [clearAutoplayFallback]);

  // Track fullscreen changes
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!playerContainerRef.current) return;
    if (!document.fullscreenElement) {
      playerContainerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const selectVideo = useCallback(
    (idx: number) => {
      clearAutoplayFallback();
      isPlayingRef.current = false;
      ytPlayingRef.current = false;
      setCurrentIdx(idx);
      setWatchedSeconds(0);
      setIsPlaying(false);
      setIsVideoMuted(false);
      setStatusMsg("");
      setErrorMsg("");
      setActiveVastUrl(null);
      setLoadingVast(false);
      sessionStartedForRef.current = null;
      claimTriggeredForRef.current = null;
    },
    [clearAutoplayFallback]
  );

  const pingWatchSessionStart = useCallback(async (videoId: string) => {
    if (sessionStartedForRef.current === videoId) return;
    sessionStartedForRef.current = videoId;

    try {
      const res = await fetch("/api/watch/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, watchedSeconds: 0 }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        if (res.status === 429 || errData?.dailyCapReached) {
          setDailyCapReached(true);
        }
        if (errData?.error) {
          setErrorMsg(errData.error);
        }
      }
    } catch {
      // Non-fatal; completion endpoint will still be invoked at the end
    }
  }, []);

  const claimReward = useCallback(
    async (videoId: string, seconds: number) => {
      if (claimTriggeredForRef.current === videoId) return;
      claimTriggeredForRef.current = videoId;
      setClaiming(true);
      setErrorMsg("");

      try {
        const res = await fetch("/api/watch/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId, watchedSeconds: seconds }),
        });

        const data = await res.json().catch(() => null);

        if (!res.ok) {
          if (res.status === 429 || data?.dailyCapReached) {
            setDailyCapReached(true);
            setDailyUsed(dailyLimit);
          }
          setErrorMsg(data?.error || "Could not credit this watch session.");
          return;
        }

        if (typeof data?.dailyUsed === "number") {
          setDailyUsed(data.dailyUsed);
        }
        if (typeof data?.dailyLimit === "number") {
          setDailyLimit(data.dailyLimit);
        }
        if (
          typeof data?.dailyUsed === "number" &&
          typeof data?.dailyLimit === "number" &&
          data.dailyUsed >= data.dailyLimit
        ) {
          setDailyCapReached(true);
        }

        if (data?.completed) {
          const earned = typeof data.earned === "number" ? data.earned : 0;
          if (typeof data.newBalance === "number") {
            setBalance(data.newBalance);
          }
          setStatusMsg(
            earned > 0
              ? `Video verified! +₹${earned.toFixed(2)} credited to your wallet.`
              : "Video marked as watched."
          );
          setVideos((prev) =>
            prev.map((v) => (v.id === videoId ? { ...v, completed: true } : v))
          );
        } else {
          setStatusMsg(
            data?.error || "Keep watching until the timer finishes to claim."
          );
        }
      } catch {
        setErrorMsg("Network error while verifying watch completion.");
      } finally {
        setClaiming(false);
      }
    },
    [dailyLimit]
  );

  const handleIframeLoad = useCallback(() => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*");
      win.postMessage(
        JSON.stringify({
          event: "command",
          func: "addEventListener",
          args: ["onStateChange"],
        }),
        "*"
      );
    } catch {
      // Ignore cross-origin frame errors
    }
  }, []);

  const handleUnmuteVideo = useCallback(() => {
    sendPlayerCommand("unMute");
    sendPlayerCommand("playVideo");
    setIsVideoMuted(false);
  }, [sendPlayerCommand]);

  const startMainContentPlayback = useCallback(() => {
    clearAutoplayFallback();
    isPlayingRef.current = true;
    ytPlayingRef.current = false;
    setIsPlaying(true);
    sendPlayerCommand("playVideo");

    // If async pre-roll delay caused browser autoplay policy to block unmuted play,
    // automatically retry muted playback so the video never stays trapped on a black frame.
    autoplayFallbackRef.current = setTimeout(() => {
      if (isPlayingRef.current && !ytPlayingRef.current) {
        sendPlayerCommand("mute");
        sendPlayerCommand("playVideo");
        setIsVideoMuted(true);
      }
    }, 700);

    if (currentVideo && !currentVideo.completed && !dailyCapReached) {
      void pingWatchSessionStart(currentVideo.id);
    }
  }, [
    clearAutoplayFallback,
    sendPlayerCommand,
    currentVideo,
    dailyCapReached,
    pingWatchSessionStart,
  ]);

  const togglePlayPause = useCallback(async () => {
    if (isPlaying) {
      pauseVideoPlayer();
      return;
    }

    if (!currentVideo) return;
    setErrorMsg("");

    if (watchedSeconds === 0 && !activeVastUrl && !loadingVast) {
      setLoadingVast(true);
      try {
        const res = await fetch("/api/watch/vast", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.enabled && data.vastUrl) {
            setActiveVastUrl(data.vastUrl);
            setLoadingVast(false);
            return;
          }
        }
      } catch {
        // Proceed straight to content if VAST config request fails
      }
      setLoadingVast(false);
    }

    startMainContentPlayback();
  }, [
    isPlaying,
    currentVideo,
    watchedSeconds,
    activeVastUrl,
    loadingVast,
    pauseVideoPlayer,
    startMainContentPlayback,
  ]);

  // 1-second active watch timer
  useEffect(() => {
    if (!isPlaying || !currentVideo || currentVideo.completed || activeVastUrl) {
      return;
    }

    const targetSeconds = currentVideo.duration_seconds;
    const timer = window.setInterval(() => {
      setWatchedSeconds((prev) => {
        const next = prev + 1;
        if (next >= targetSeconds) {
          window.clearInterval(timer);
          pauseVideoPlayer();
          if (!dailyCapReached) {
            void claimReward(currentVideo.id, targetSeconds);
          } else {
            setVideos((list) =>
              list.map((v) =>
                v.id === currentVideo.id ? { ...v, completed: true } : v
              )
            );
            setErrorMsg(
              `Daily paid video limit (${dailyLimit}/${dailyLimit}) reached. Try Paid Surveys for higher earnings!`
            );
          }
          return targetSeconds;
        }
        return next;
      });
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    isPlaying,
    currentVideo,
    activeVastUrl,
    dailyCapReached,
    dailyLimit,
    pauseVideoPlayer,
    claimReward,
  ]);

  const quotaPct =
    dailyLimit > 0 ? Math.min(100, Math.round((dailyUsed / dailyLimit) * 100)) : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-[#F8FAFC] flex flex-col">
        <AppHeader loading />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
            <div className="lg:col-span-8 space-y-4">
              <div className="aspect-video rounded-2xl bg-[#111827] border border-slate-800" />
              <div className="h-28 rounded-2xl bg-[#111827] border border-slate-800" />
            </div>
            <div className="lg:col-span-4 space-y-4">
              <div className="h-36 rounded-2xl bg-[#111827] border border-slate-800" />
              <div className="h-64 rounded-2xl bg-[#111827] border border-slate-800" />
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (videos.length === 0 || !currentVideo) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-[#F8FAFC] flex flex-col">
        <AppHeader username={username} balance={balance} onLogout={handleLogout} />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md bg-[#111827] border border-slate-800 rounded-2xl p-8 text-center animate-enter">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto mb-4 text-indigo-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <h1 className="text-lg font-semibold text-white mb-2">
              No bonus videos available right now
            </h1>
            <p className="text-sm text-slate-400 mb-6">
              Check back soon for new curated videos, or complete paid surveys and app offers for much higher payouts.
            </p>
            <Link
              href="/surveys"
              className="inline-flex items-center justify-center w-full h-11 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium transition-colors"
            >
              Open Surveys &amp; Offers
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const progress = Math.min(
    100,
    Math.round((watchedSeconds / Math.max(1, currentVideo.duration_seconds)) * 100)
  );
  const completedCount = videos.filter((v) => v.completed).length;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F8FAFC] flex flex-col">
      <AppHeader username={username} balance={balance} onLogout={handleLogout} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Top Hub Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 animate-enter">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Video Hub
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                Bonus Activity
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Watch curated partner videos to completion to unlock daily bonus credits.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                dailyCapReached
                  ? "bg-amber-500/10 border-amber-500/25 text-amber-300"
                  : "bg-[#111827] border-slate-800 text-slate-300"
              }`}
            >
              <span className="text-slate-400">Daily Quota:</span>
              <span className="font-mono font-semibold text-white">
                {dailyUsed}/{dailyLimit}
              </span>
            </div>
            <Link
              href="/surveys"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/25 text-indigo-300 text-xs font-semibold transition-colors"
            >
              Earn More via Surveys
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns: Player + Controls */}
          <div className="lg:col-span-8 space-y-4 animate-enter-delay-1">
            {/* 16:9 Player Frame */}
            <div
              ref={playerContainerRef}
              className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl shadow-black/40"
            >
              <iframe
                ref={iframeRef}
                key={currentVideo.id}
                src={buildEmbedUrl(currentVideo.embed_url, clientOrigin)}
                onLoad={handleIframeLoad}
                title={`Featured Video #${currentIdx + 1}`}
                allow="autoplay; encrypted-media; picture-in-picture"
                className="absolute inset-0 w-full h-full pointer-events-none select-none"
              />

              {/* VAST Pre-roll Overlay */}
              {activeVastUrl && (
                <div className="absolute inset-0 z-20">
                  <VastPlayer
                    vastUrl={activeVastUrl}
                    onFinish={() => {
                      setActiveVastUrl(null);
                      startMainContentPlayback();
                    }}
                  />
                </div>
              )}

              {/* Paused / Ready Overlay */}
              {!isPlaying &&
                !activeVastUrl &&
                !currentVideo.completed &&
                !statusMsg && (
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    disabled={loadingVast}
                    className="absolute inset-0 z-10 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 group transition-colors hover:bg-slate-950/55 cursor-pointer"
                  >
                    <div className="w-16 h-16 rounded-full bg-indigo-500 group-hover:bg-indigo-400 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30 transition-transform group-hover:scale-105">
                      {loadingVast ? (
                        <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                        </svg>
                      ) : (
                        <svg className="w-7 h-7 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      )}
                    </div>
                    <div className="text-center px-4">
                      <p className="text-sm font-semibold text-white">
                        {loadingVast
                          ? "Preparing player..."
                          : watchedSeconds > 0
                            ? "Video Paused — Click to Resume"
                            : `Start Video #${currentIdx + 1}`}
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {formatSeconds(currentVideo.duration_seconds)} watch time
                        {!dailyCapReached
                          ? ` • +₹${currentVideo.reward.toFixed(2)} bonus on completion`
                          : " • Daily paid limit reached"}
                      </p>
                    </div>
                  </button>
                )}

            </div>

            {/* Playback Progress & Controls Card */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-300 font-mono text-xs font-semibold">
                    #{currentIdx + 1}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">
                        Featured Video #{currentIdx + 1}
                      </span>
                      {isPlaying && !activeVastUrl && (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Timer Active
                        </span>
                      )}
                      {currentVideo.completed && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                          Completed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {formatSeconds(watchedSeconds)} / {formatSeconds(currentVideo.duration_seconds)} ({progress}%)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {isPlaying && isVideoMuted && !activeVastUrl && (
                    <button
                      type="button"
                      onClick={handleUnmuteVideo}
                      className="px-3 py-1 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Unmute
                    </button>
                  )}

                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-semibold border ${
                      dailyCapReached
                        ? "bg-slate-800 text-slate-400 border-slate-700"
                        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                    }`}
                  >
                    {dailyCapReached
                      ? "Quota Full"
                      : `+₹${currentVideo.reward.toFixed(2)}`}
                  </span>

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                    aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                    className="w-9 h-9 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700/80 flex items-center justify-center text-slate-300 transition-colors cursor-pointer"
                  >
                    {isFullscreen ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-2.5 bg-[#0B0F17] rounded-full overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    currentVideo.completed
                      ? "bg-emerald-500"
                      : "bg-indigo-500"
                  }`}
                  style={{
                    width: `${currentVideo.completed ? 100 : progress}%`,
                  }}
                />
              </div>

              {/* Action Button Row */}
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={
                    Boolean(activeVastUrl) ||
                    loadingVast ||
                    claiming ||
                    currentVideo.completed
                  }
                  className={`flex-1 h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isPlaying
                      ? "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
                      : "bg-indigo-500 hover:bg-indigo-600 text-white"
                  }`}
                >
                  {loadingVast ? (
                    "Loading player..."
                  ) : activeVastUrl ? (
                    "Sponsor Pre-roll Playing..."
                  ) : claiming ? (
                    "Verifying Watch Time..."
                  ) : currentVideo.completed ? (
                    "Video Already Watched"
                  ) : isPlaying ? (
                    <>
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                      </svg>
                      Pause Video
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                      {watchedSeconds > 0 ? "Resume Video" : "Play Video"}
                    </>
                  )}
                </button>

                {currentIdx < videos.length - 1 && (
                  <button
                    type="button"
                    onClick={() => selectVideo(currentIdx + 1)}
                    className="sm:w-44 h-11 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Next Video
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {/* Completion Banner */}
            {statusMsg && (
              <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pop">
                <div className="flex items-center gap-2.5 text-emerald-300 text-sm font-medium">
                  <svg className="w-5 h-5 shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{statusMsg}</span>
                </div>
                {currentIdx < videos.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => selectVideo(currentIdx + 1)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    Play Next Video
                  </button>
                ) : (
                  <Link
                    href="/surveys"
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-semibold text-center transition-colors shrink-0"
                  >
                    Open Surveys
                  </Link>
                )}
              </div>
            )}

            {/* Error / Daily Cap Banner */}
            {errorMsg && (
              <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pop">
                <div className="flex items-start gap-2.5 text-amber-300 text-sm">
                  <svg className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                  <span>{errorMsg}</span>
                </div>
                <Link
                  href="/surveys"
                  className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-200 text-xs font-semibold text-center transition-colors shrink-0"
                >
                  Try Surveys
                </Link>
              </div>
            )}

            {/* Verification / Focus Notice */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-3 text-xs text-slate-400">
              <svg className="w-4 h-4 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                Keep this tab active while watching. Switching tabs or minimizing pauses your timer, and all credits are verified against server elapsed time.
              </span>
            </div>
          </div>

          {/* Right 4 Columns: Daily Quota, Playlist Queue, Higher Payouts */}
          <aside className="lg:col-span-4 space-y-4 animate-enter-delay-2">
            {/* Daily Video Quota Card */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Daily Video Quota
                </h2>
                <span
                  className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-full border ${
                    dailyCapReached
                      ? "bg-amber-500/10 text-amber-300 border-amber-500/25"
                      : "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                  }`}
                >
                  {dailyUsed} / {dailyLimit}
                </span>
              </div>

              <div className="w-full h-2 bg-[#0B0F17] rounded-full overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    dailyCapReached ? "bg-amber-400" : "bg-emerald-500"
                  }`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {dailyCapReached
                  ? "You have claimed all paid bonus videos for today (UTC). Quota resets at midnight UTC."
                  : `You can earn bonus rewards on ${Math.max(0, dailyLimit - dailyUsed)} more video${dailyLimit - dailyUsed === 1 ? "" : "s"} today (UTC).`}
              </p>
            </div>

            {/* Video Playlist Queue */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Playlist Queue ({videos.length})
                </h2>
                <span className="text-xs text-slate-500 font-mono">
                  {completedCount}/{videos.length} done
                </span>
              </div>

              <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                {videos.map((v, idx) => {
                  const isActive = idx === currentIdx;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => selectVideo(idx)}
                      className={`w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isActive
                          ? "bg-indigo-500/10 border-l-2 border-l-indigo-500"
                          : "hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-mono font-semibold border ${
                            v.completed
                              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                              : isActive
                                ? "bg-indigo-500/20 border-indigo-500/35 text-indigo-300"
                                : "bg-[#0B0F17] border-slate-800 text-slate-400"
                          }`}
                        >
                          {v.completed ? (
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            idx + 1
                          )}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium truncate ${
                              isActive ? "text-white" : "text-slate-300"
                            }`}
                          >
                            Video #{idx + 1}
                          </p>
                          <p className="text-xs text-slate-500 font-mono">
                            {formatSeconds(v.duration_seconds)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-mono font-semibold shrink-0 ${
                          v.completed
                            ? "text-emerald-400"
                            : dailyCapReached
                              ? "text-slate-500"
                              : "text-emerald-400"
                        }`}
                      >
                        {v.completed
                          ? "Watched"
                          : dailyCapReached
                            ? "Cap full"
                            : `+₹${v.reward.toFixed(2)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Higher Payouts Tip Card */}
            <div className="bg-[#111827] border border-indigo-500/25 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold uppercase tracking-wider">
                <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                Higher Payouts Tip
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Paid surveys and app offers pay <span className="text-emerald-400 font-semibold">₹10 – ₹150+</span> per verified completion — the fastest way to reach the ₹50 UPI minimum.
              </p>
              <Link
                href="/surveys"
                className="inline-flex items-center justify-center w-full h-10 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition-colors"
              >
                Browse Surveys &amp; Offers
              </Link>
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

export default function WatchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center text-slate-400 text-sm">
          Loading Video Hub...
        </div>
      }
    >
      <WatchContent />
    </Suspense>
  );
}
