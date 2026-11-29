import type { CSSProperties } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import { extractTint, type Track } from "./model";

// ---------------------------------------------------------------------------
// Playback engines
//
// Songs play through the app's own server-side audio proxy first: the
// server resolves the track via the anonymous InnerTube player endpoint
// (the ANDROID / IOS clients — the WEB player endpoint is bot-gated and
// the nocookie embed refuses much of the catalogue), downloads the media
// itself, and hands the client a same-origin blob URL to play in a
// plain <audio> element. The proxy exists because the signed
// googlevideo URLs are bound to the resolving IP: handed to the
// browser directly, every one of them 403'd. First play of a track
// takes a few seconds while the server fetches it; after that the
// cached copy is instant.
//
// Embed fallback: YouTube bot-gates the /player endpoint from Vercel's
// datacentre IPs, so for major-label songs the proxy 502s with "Sign
// in to confirm you're not a bot". When the proxy fails for a track,
// the player falls back to the youtube-nocookie.com embed via the
// YouTube IFrame API, loaded in the user's own browser — YouTube then
// sees the user's IP, not Vercel's, so the gated song plays. The embed
// drives the same Kairos UI (transport, seekbar, volume, queue
// auto-advance) and a small "via YouTube embed" chip says so. If the
// embed also refuses the track (embedding disabled, 101/150), the
// track is skipped like any other unplayable one. Embedding
// music.youtube.com itself, ytmdesktop2-style, is not possible in a
// browser: the site sends X-Frame-Options: SAMEORIGIN, which Electron
// can strip and a web page cannot.
//
// The IFrame embed also survives as the Video view in the full player.
// It boots lazily, only when the user asks for video, and any failure
// there falls back to the audio stream — never to silence.
// ---------------------------------------------------------------------------

interface YTPlayer {
  loadVideoById(id: string): void;
  cueVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(sec: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(v: number): void;
  getVolume(): number;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement,
        opts: Record<string, unknown>,
      ) => YTPlayer;
      PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<void>((resolve, reject) => {
    // A blocked or stalled script must surface as an error, never as a
    // player that silently never appears. On failure the cached promise
    // is dropped so a retry can try again.
    const fail = (err: Error) => {
      apiPromise = null;
      reject(err);
    };
    const timer = window.setTimeout(
      () => fail(new Error("Timed out loading the YouTube player")),
      15000,
    );
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      prev?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      fail(new Error("The YouTube player script failed to load"));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

export type RepeatMode = "off" | "all" | "one";

interface PlayerState {
  queue: Track[];
  index: number;
  current: Track | null;
  playing: boolean;
  ready: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  expanded: boolean;
  videoMode: boolean;
  radioLoading: boolean;
  /** True while the server fetches the current track's audio (first play). */
  loading: boolean;
  /** True when the current track is playing through the YouTube embed
   *  because the audio proxy was bot-gated for it. */
  viaEmbed: boolean;
  /** Why playback is not happening, in words the user can act on. */
  playerError: string | null;
  /** Re-runs whatever failed: re-resolves the stream, or reloads video. */
  retryPlayback: () => void;
  dismissPlayerError: () => void;
  tint: string;
  playTracks: (tracks: Track[], start: number, radioSeed?: boolean) => void;
  playTrack: (track: Track) => void;
  togglePlay: () => void;
  next: (auto?: boolean) => void;
  prev: () => void;
  seek: (sec: number) => void;
  setVolumeLevel: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setExpanded: (v: boolean) => void;
  setVideoMode: (v: boolean) => void;
  playAt: (i: number) => void;
  removeAt: (i: number) => void;
}

const PlayerContext = createContext<PlayerState | null>(null);

export function usePlayer(): PlayerState {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer outside PlayerProvider");
  return ctx;
}

type Engine = "audio" | "video";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<YTPlayer | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(80);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [expanded, setExpanded] = useState(false);
  const [videoMode, setVideoMode] = useState(true);
  const [engine, setEngine] = useState<Engine>("audio");
  const [viaEmbed, setViaEmbed] = useState(false);
  const viaEmbedRef = useRef(false);
  const [radioLoading, setRadioLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [tint, setTint] = useState("189,54,87");

  const stateRef = useRef({
    queue,
    index,
    shuffle,
    repeat,
    engine,
    videoMode,
    expanded,
    volume,
    muted,
    playing,
  });
  stateRef.current = {
    queue,
    index,
    shuffle,
    repeat,
    engine,
    videoMode,
    expanded,
    volume,
    muted,
    playing,
  };
  const timeRef = useRef(0);
  const radioSeedRef = useRef<string | null>(null);
  // A track only enters history once it actually starts playing.
  const pendingRecordRef = useRef<Track | null>(null);
  // Consecutive playback failures, so a dead queue can't skip forever.
  const errorStreakRef = useRef(0);
  // Tracks that already failed this session; auto-skip never loops back.
  const failedRef = useRef<Set<string>>(new Set());
  // Generation counter: stale async stream loads are ignored.
  const loadGenRef = useRef(0);
  // Ref to the lazily-booted video player (defined below); the embed
  // fallback needs it before its declaration in source order.
  const bootVideoRef = useRef<() => Promise<boolean>>(() =>
    Promise.resolve(false),
  );
  // Load generation for which the embed fallback was already tried —
  // one fallback attempt per track, never a proxy/embed ping-pong.
  const embedFallbackGenRef = useRef(-1);
  // Stall timer for the embed fallback (cleared when PLAYING arrives).
  const embedStallRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const watchdogStateRef = useRef<{
    gen: number;
    track: Track;
    lastTime: number;
    stalls: number;
  } | null>(null);
  const current = queue[index] ?? null;

  const fetchRadio = useCallback(async (seed: Track, baseQueue: Track[]) => {
    setRadioLoading(true);
    try {
      const res = await api.getUpNext({ videoId: seed.videoId });
      const fresh = res.tracks.filter(
        (t) =>
          t.videoId !== seed.videoId &&
          !baseQueue.some((q) => q.videoId === t.videoId),
      );
      if (fresh.length > 0) {
        setQueue((q) => {
          const tail = q[q.length - 1];
          if (!tail || tail.videoId !== seed.videoId) return q;
          const extra = fresh.filter(
            (t) => !q.some((x) => x.videoId === t.videoId),
          );
          return [...q, ...extra];
        });
      }
    } catch {
      // Radio is best-effort; the queue just ends.
    } finally {
      setRadioLoading(false);
    }
  }, []);

  // -- Failure handling ------------------------------------------------------

  // Assigned every render (it closes over `advance`); a ref breaks the
  // loadAt -> fail -> advance -> loadAt cycle.
  const failTrackRef = useRef<
    (track: Track, why: "error" | "stalled", detail?: string) => void
  >(() => undefined);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current != null) {
      window.clearInterval(watchdogRef.current);
      watchdogRef.current = null;
    }
    watchdogStateRef.current = null;
  }, []);

  // Progress watchdog: while a track is supposed to be playing, check
  // every 5s that the playhead is actually advancing. Three checks in a
  // row with no progress (15s) means the track has stalled — fail it
  // instead of spinning forever. A track that IS advancing is never
  // failed, however long it has been loaded: the old one-shot timer
  // could fire after `playing` had already cleared it in a race and
  // kill a healthy track.
  const armWatchdog = useCallback(
    (gen: number, track: Track) => {
      clearWatchdog();
      watchdogStateRef.current = {
        gen,
        track,
        lastTime: audioRef.current?.currentTime ?? 0,
        stalls: 0,
      };
      watchdogRef.current = window.setInterval(() => {
        const st = watchdogStateRef.current;
        if (!st || st.gen !== gen || loadGenRef.current !== gen) {
          clearWatchdog();
          return;
        }
        if (stateRef.current.engine !== "audio") return;
        const a = audioRef.current;
        if (!a) return;
        // Paused by the user or ended: not a stall. (The watchdog is
        // armed only after play() resolves, so a track sitting at
        // readyState 0 with an unmoving playhead here is genuinely
        // stuck, not still loading.)
        if (a.paused || a.ended) {
          st.lastTime = a.currentTime;
          st.stalls = 0;
          return;
        }
        if (a.currentTime > st.lastTime + 0.3) {
          st.lastTime = a.currentTime;
          st.stalls = 0;
          return;
        }
        st.stalls += 1;
        if (st.stalls >= 3) {
          clearWatchdog();
          failTrackRef.current(st.track, "stalled");
        }
      }, 5000);
    },
    [clearWatchdog],
  );

  const clearEmbedStall = useCallback(() => {
    if (embedStallRef.current != null) {
      window.clearTimeout(embedStallRef.current);
      embedStallRef.current = null;
    }
  }, []);

  // -- Embed fallback --------------------------------------------------------
  //
  // When the audio proxy fails for a track (YouTube bot-gates the
  // /player endpoint from Vercel's IPs), play it through the
  // youtube-nocookie embed in this browser instead. YouTube sees the
  // user's IP, not the datacentre's, so gated songs play. The embed
  // becomes the engine: transport, seek, volume, queue advance and
  // time polling all already key off engine === "video".
  const startEmbedFallback = useCallback(
    (track: Track, fromSec = 0) => {
      const gen = loadGenRef.current;
      clearWatchdog();
      clearEmbedStall();
      setLoading(true);
      setPlayerError(null);
      viaEmbedRef.current = true;
      setViaEmbed(true);
      setEngine("video");
      void bootVideoRef.current().then((ok) => {
        if (loadGenRef.current !== gen) return;
        if (!ok || !videoRef.current) {
          clearEmbedStall();
          failTrackRef.current(
            track,
            "error",
            "The audio proxy and the YouTube embed both refused this track.",
          );
          return;
        }
        videoRef.current.loadVideoById(track.videoId);
        if (fromSec > 2) {
          window.setTimeout(() => {
            if (
              loadGenRef.current === gen &&
              stateRef.current.engine === "video"
            ) {
              videoRef.current?.seekTo(fromSec, true);
            }
          }, 900);
        }
        // If PLAYING never arrives, the embed is stalled, not loading:
        // fail the track so the queue can move on. Cleared by the
        // embed's onStateChange PLAYING handler.
        embedStallRef.current = window.setTimeout(() => {
          if (loadGenRef.current !== gen) return;
          if (stateRef.current.engine !== "video") return;
          if (stateRef.current.playing) return;
          clearEmbedStall();
          failTrackRef.current(track, "stalled");
        }, 15000);
        setLoading(false);
      });
    },
    [clearEmbedStall, clearWatchdog],
  );

  // Try the embed fallback once for this load generation; if it was
  // already tried (or the embed itself failed), fail the track.
  const maybeEmbedFallback = useCallback(
    (track: Track, fromSec = 0, detail?: string) => {
      const gen = loadGenRef.current;
      if (embedFallbackGenRef.current === gen) {
        failTrackRef.current(track, "error", detail);
        return;
      }
      embedFallbackGenRef.current = gen;
      startEmbedFallback(track, fromSec);
    },
    [startEmbedFallback],
  );

  // -- Audio engine ----------------------------------------------------------

  const startAudio = useCallback(
    (track: Track, fromSec = 0, autoplay = true) => {
      const gen = ++loadGenRef.current;
      const audio = audioRef.current;
      if (!audio) return;
      audio.pause();
      // The server fetches the track's audio on first play; that takes
      // a few seconds, and the UI says so instead of sitting silent.
      setLoading(true);
      void (async () => {
        try {
          const stream = await api.getStream({ videoId: track.videoId });
          if (loadGenRef.current !== gen) return;
          const el = audioRef.current;
          if (!el) return;
          if (stream.durationSec) setDuration(stream.durationSec);
          el.src = stream.url;
          el.volume = stateRef.current.volume / 100;
          el.muted = stateRef.current.muted;
          if (fromSec > 0) {
            const seekOnce = () => {
              el.currentTime = fromSec;
              timeRef.current = fromSec;
              setCurrentTime(fromSec);
            };
            el.addEventListener("loadedmetadata", seekOnce, { once: true });
          }
          if (!autoplay) {
            setLoading(false);
            setPlaying(false);
            return;
          }
          await el.play();
          if (loadGenRef.current !== gen) return;
          setLoading(false);
          setPlaying(true);
          armWatchdog(gen, track);
        } catch (err) {
          if (loadGenRef.current !== gen) return;
          setLoading(false);
          // Autoplay policy or an interrupted play(): the stream itself
          // is fine — leave it loaded so the next Play tap starts it,
          // instead of failing a good track.
          if (
            err instanceof DOMException &&
            (err.name === "NotAllowedError" || err.name === "AbortError")
          ) {
            setPlaying(false);
            return;
          }
          // Surface the server's actual reason (it names the failing
          // stage: resolve vs download) instead of a generic message.
          // A proxy failure is not the end of the track: the embed
          // fallback plays it from this browser instead.
          maybeEmbedFallback(
            track,
            fromSec,
            err instanceof Error ? err.message : undefined,
          );
        }
      })();
    },
    [armWatchdog, maybeEmbedFallback],
  );

  const loadAt = useCallback(
    (tracks: Track[], i: number) => {
      const track = tracks[i];
      if (!track) return;
      setQueue(tracks);
      setIndex(i);
      timeRef.current = 0;
      setCurrentTime(0);
      setDuration(track.durationSec ?? 0);
      setPlaying(false);
      // Recorded in history only when playback actually starts.
      pendingRecordRef.current = track;
      // Fresh track: audio proxy is primary again, embed fallback unused.
      viaEmbedRef.current = false;
      setViaEmbed(false);
      embedFallbackGenRef.current = -1;
      clearEmbedStall();
      // A new track always starts on the audio stream; if the full
      // player is open in Video view, the video effect re-attaches.
      setEngine("audio");
      videoRef.current?.pauseVideo();
      startAudio(track);
      if (radioSeedRef.current === track.videoId && i >= tracks.length - 1) {
        void fetchRadio(track, tracks);
      }
    },
    [fetchRadio, startAudio],
  );

  const playTracks = useCallback(
    (tracks: Track[], start: number, radioSeed = false) => {
      if (tracks.length === 0) return;
      radioSeedRef.current = radioSeed
        ? (tracks[start]?.videoId ?? null)
        : null;
      loadAt(tracks, Math.min(start, tracks.length - 1));
    },
    [loadAt],
  );

  const playTrack = useCallback(
    (track: Track) => {
      radioSeedRef.current = track.videoId;
      loadAt([track], 0);
    },
    [loadAt],
  );

  // -- Engine transport helpers ----------------------------------------------

  const playEngine = useCallback(() => {
    if (stateRef.current.engine === "video") videoRef.current?.playVideo();
    else void audioRef.current?.play().catch(() => undefined);
  }, []);

  const pauseEngine = useCallback(() => {
    if (stateRef.current.engine === "video") videoRef.current?.pauseVideo();
    else audioRef.current?.pause();
  }, []);

  const seekEngine = useCallback((sec: number) => {
    if (stateRef.current.engine === "video") {
      videoRef.current?.seekTo(sec, true);
    } else if (audioRef.current) {
      audioRef.current.currentTime = sec;
    }
  }, []);

  const advance = useCallback(
    (auto: boolean) => {
      const { queue: q, index: i, shuffle: sh, repeat: rp } = stateRef.current;
      if (q.length === 0) return;
      if (auto && rp === "one") {
        seekEngine(0);
        timeRef.current = 0;
        setCurrentTime(0);
        playEngine();
        setPlaying(true);
        return;
      }
      let nextIndex: number;
      if (sh && q.length > 1) {
        do {
          nextIndex = Math.floor(Math.random() * q.length);
        } while (nextIndex === i);
      } else {
        nextIndex = i + 1;
      }
      if (nextIndex >= q.length) {
        if (auto && rp === "off") {
          const seed = q[q.length - 1];
          if (seed && radioSeedRef.current === seed.videoId) {
            void fetchRadio(seed, q).then(() => {
              const q2 = stateRef.current.queue;
              if (q2.length > q.length) loadAt(q2, q.length);
              else setPlaying(false);
            });
            return;
          }
          setPlaying(false);
          return;
        }
        nextIndex = 0;
      }
      loadAt(q, nextIndex);
    },
    [fetchRadio, loadAt, playEngine, seekEngine],
  );

  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  const next = useCallback((auto = false) => advance(auto), [advance]);

  const prev = useCallback(() => {
    const { queue: q, index: i } = stateRef.current;
    if (q.length === 0) return;
    if (timeRef.current > 4) {
      seekEngine(0);
      timeRef.current = 0;
      setCurrentTime(0);
      return;
    }
    loadAt(q, (i - 1 + q.length) % q.length);
  }, [loadAt, seekEngine]);

  // Failure policy: name the track, skip to the next un-failed one when
  // there is one, and stop after a short streak rather than churning
  // through the whole queue.
  useEffect(() => {
    failTrackRef.current = (track, why, detail) => {
      failedRef.current.add(track.videoId);
      errorStreakRef.current += 1;
      setPlaying(false);
      setLoading(false);
      const { queue: q, index: i } = stateRef.current;
      const hasNext = q
        .slice(i + 1)
        .some((t) => !failedRef.current.has(t.videoId));
      if (q.length > 1 && hasNext && errorStreakRef.current < 8) {
        setPlayerError(
          why === "stalled"
            ? `“${track.title}” stalled before it could play — skipping to the next track.`
            : `“${track.title}” couldn't play — skipping to the next track.`,
        );
        window.setTimeout(() => advanceRef.current(false), 600);
      } else if (detail) {
        // The server's own words name the actual failure (unplayable,
        // download stalled at a byte offset, too large to proxy…).
        setPlayerError(detail);
      } else {
        setPlayerError(
          why === "stalled"
            ? `“${track.title}” stalled before it could play. Check your connection, then retry.`
            : `“${track.title}” couldn't be played. Retry, or pick another track.`,
        );
      }
    };
  });

  // -- Audio element lifecycle ------------------------------------------------

  useEffect(() => {
    const el = new Audio();
    el.preload = "auto";
    el.volume = 0.8;
    audioRef.current = el;
    setAudioEl(el);
    return () => {
      clearWatchdog();
      el.pause();
      el.removeAttribute("src");
      audioRef.current = null;
    };
    // clearWatchdog is stable (useCallback with no deps).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!audioEl) return;
    const onPlaying = () => {
      // Playback is really moving: reset the watchdog's stall counter
      // (it keeps watching — a mid-track stall is still a failure).
      const ws = watchdogStateRef.current;
      if (ws) {
        ws.lastTime = audioEl.currentTime || 0;
        ws.stalls = 0;
      }
      errorStreakRef.current = 0;
      setPlayerError(null);
      setPlaying(true);
      // The track counts as played only now that it is playing.
      const pending = pendingRecordRef.current;
      const { queue: q, index: i } = stateRef.current;
      if (pending && q[i]?.videoId === pending.videoId) {
        pendingRecordRef.current = null;
        void api.recordPlay({ track: pending }).catch(() => undefined);
      }
    };
    const onPause = () => {
      if (stateRef.current.engine === "audio") setPlaying(false);
    };
    const onTime = () => {
      if (stateRef.current.engine !== "audio") return;
      timeRef.current = audioEl.currentTime || 0;
      setCurrentTime(timeRef.current);
      if (audioEl.duration) setDuration(audioEl.duration);
      // Real progress is the watchdog's reset signal.
      const ws = watchdogStateRef.current;
      if (ws) {
        ws.lastTime = timeRef.current;
        ws.stalls = 0;
      }
    };
    const onEnded = () => {
      clearWatchdog();
      if (stateRef.current.engine === "audio") advanceRef.current(true);
    };
    const onError = () => {
      if (stateRef.current.engine !== "audio") return;
      // The loadAt play() promise reports most failures itself; this is
      // the backstop for mid-load network errors. Debounced by gen so a
      // stale error from a replaced track can't fail the new one.
      const gen = loadGenRef.current;
      window.setTimeout(() => {
        if (loadGenRef.current !== gen) return;
        if (stateRef.current.engine !== "audio") return;
        if (audioEl.readyState >= 3) return;
        const { queue: q, index: i } = stateRef.current;
        const track = pendingRecordRef.current ?? q[i];
        if (track) {
          // A failed audio load (e.g. the proxy 502'd) tries the embed
          // fallback before the track is failed.
          maybeEmbedFallback(
            track,
            timeRef.current,
            audioEl.error?.message || undefined,
          );
        }
      }, 60);
    };
    audioEl.addEventListener("playing", onPlaying);
    audioEl.addEventListener("pause", onPause);
    audioEl.addEventListener("timeupdate", onTime);
    audioEl.addEventListener("ended", onEnded);
    audioEl.addEventListener("error", onError);
    return () => {
      audioEl.removeEventListener("playing", onPlaying);
      audioEl.removeEventListener("pause", onPause);
      audioEl.removeEventListener("timeupdate", onTime);
      audioEl.removeEventListener("ended", onEnded);
      audioEl.removeEventListener("error", onError);
    };
  }, [audioEl, clearWatchdog]);

  // -- Video engine (full-player Video view only) ------------------------------

  const bootVideo = useCallback((): Promise<boolean> => {
    if (videoRef.current) return Promise.resolve(true);
    if (!mountRef.current) return Promise.resolve(false);
    return loadYouTubeApi()
      .then(() => {
        const YT = window.YT;
        if (!YT || !mountRef.current) return false;
        if (videoRef.current) return true;
        const mount = mountRef.current;
        mount.innerHTML = "";
        const holder = document.createElement("div");
        holder.style.width = "100%";
        holder.style.height = "100%";
        mount.appendChild(holder);
        return new Promise<boolean>((resolve) => {
          const timer = window.setTimeout(() => resolve(false), 12000);
          try {
            videoRef.current = new YT.Player(holder, {
              host: "https://www.youtube-nocookie.com",
              width: "100%",
              height: "100%",
              playerVars: {
                autoplay: 0,
                rel: 0,
                playsinline: 1,
                modestbranding: 1,
              },
              events: {
                onReady: (e: { target: YTPlayer }) => {
                  window.clearTimeout(timer);
                  e.target.setVolume(stateRef.current.volume);
                  if (stateRef.current.muted) e.target.mute();
                  resolve(true);
                },
                onStateChange: (e: { data: number; target: YTPlayer }) => {
                  if (stateRef.current.engine !== "video") return;
                  const YTS = window.YT;
                  if (!YTS) return;
                  if (e.data === YTS.PlayerState.PLAYING) {
                    clearEmbedStall();
                    errorStreakRef.current = 0;
                    setPlayerError(null);
                    setPlaying(true);
                    const d = e.target.getDuration();
                    if (d) setDuration(d);
                    const pending = pendingRecordRef.current;
                    const { queue: q, index: i } = stateRef.current;
                    if (pending && q[i]?.videoId === pending.videoId) {
                      pendingRecordRef.current = null;
                      void api
                        .recordPlay({ track: pending })
                        .catch(() => undefined);
                    }
                  } else if (e.data === YTS.PlayerState.PAUSED) {
                    setPlaying(false);
                  } else if (e.data === YTS.PlayerState.ENDED) {
                    advanceRef.current(true);
                  }
                },
                onError: () => {
                  if (stateRef.current.engine !== "video") return;
                  const { queue: q, index: i } = stateRef.current;
                  const track = q[i];
                  if (viaEmbedRef.current) {
                    // The embed was the fallback and it refused the
                    // track too (embedding disabled, removed, or
                    // blocked): no engine left to try — skip it.
                    clearEmbedStall();
                    if (track) {
                      failTrackRef.current(
                        track,
                        "error",
                        "That video can't be played in the app — embedding is disabled for it.",
                      );
                    }
                    return;
                  }
                  // The embed can't play this one (embedding disabled,
                  // removed, or blocked). Fall back to the audio stream
                  // for the same track — playback continues.
                  setVideoMode(false);
                  setPlayerError(
                    "That video can't be shown in the app — playing the audio instead.",
                  );
                  setEngine("audio");
                  if (track) startAudio(track, timeRef.current);
                },
              },
            });
          } catch {
            window.clearTimeout(timer);
            resolve(false);
          }
        });
      })
      .catch(() => false);
  }, [startAudio, clearEmbedStall]);

  bootVideoRef.current = bootVideo;

  const activateVideo = useCallback(async () => {
    const st0 = stateRef.current;
    const track = st0.queue[st0.index];
    if (!track) return;
    const at = timeRef.current;
    const wasPlaying = st0.playing;
    audioRef.current?.pause();
    const ok = await bootVideo();
    const st = stateRef.current;
    if (
      !ok ||
      !videoRef.current ||
      !st.expanded ||
      !st.videoMode ||
      st.queue[st.index]?.videoId !== track.videoId
    ) {
      if (!ok) {
        setVideoMode(false);
        setPlayerError(
          "Video couldn't load here — the audio keeps playing instead.",
        );
      }
      // We paused the audio to make room for video; hand it back.
      if (wasPlaying && stateRef.current.engine === "audio") {
        void audioRef.current?.play().catch(() => undefined);
      }
      return;
    }
    setEngine("video");
    if (wasPlaying) {
      videoRef.current.loadVideoById(track.videoId);
      if (at > 2) {
        // The embed starts at 0; jump to the audio position once it can.
        window.setTimeout(() => {
          if (stateRef.current.engine === "video") {
            videoRef.current?.seekTo(at, true);
          }
        }, 900);
      }
    } else {
      videoRef.current.cueVideoById(track.videoId);
      if (at > 2) videoRef.current.seekTo(at, true);
    }
  }, [bootVideo]);

  const showStageVideo = expanded && videoMode && current != null;

  useEffect(() => {
    if (showStageVideo) {
      void activateVideo();
    } else if (engine === "video" && !viaEmbedRef.current) {
      // Leaving the Video view: the audio stream takes over, keeping the
      // place and the play/pause state. But when the embed is the
      // fallback engine (proxy bot-gated), it keeps playing hidden —
      // switching back to audio would just re-hit the failing proxy.
      const wasPlaying = stateRef.current.playing;
      const at = timeRef.current;
      videoRef.current?.pauseVideo();
      setEngine("audio");
      if (current) startAudio(current, at, wasPlaying);
    }
    // Only on stage-view / track changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showStageVideo, current?.videoId]);

  // Progress polling for the video engine (the audio engine reports via
  // timeupdate).
  useEffect(() => {
    const t = window.setInterval(() => {
      if (stateRef.current.engine !== "video") return;
      const p = videoRef.current;
      if (!p) return;
      try {
        const ct = p.getCurrentTime() || 0;
        timeRef.current = ct;
        setCurrentTime(ct);
        const d = p.getDuration();
        if (d) setDuration(d);
      } catch {
        // Player mid-swap; ignore.
      }
    }, 250);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!current) return;
    let live = true;
    void extractTint(current.thumb).then((c) => {
      if (live && c) {
        const dim = (v: number) => Math.round(v * 0.85);
        setTint(`${dim(c.r)},${dim(c.g)},${dim(c.b)}`);
      }
    });
    return () => {
      live = false;
    };
  }, [current]);

  // -- Controls ----------------------------------------------------------------

  const retryPlayback = useCallback(() => {
    errorStreakRef.current = 0;
    failedRef.current.clear();
    embedFallbackGenRef.current = -1;
    clearEmbedStall();
    setPlayerError(null);
    const { queue: q, index: i } = stateRef.current;
    const track = q[i];
    if (!track) return;
    pendingRecordRef.current = track;
    // A retry always tries the audio proxy again first; the embed
    // fallback re-engages only if the proxy fails again.
    const wasEmbedFallback = viaEmbedRef.current;
    if (wasEmbedFallback) {
      viaEmbedRef.current = false;
      setViaEmbed(false);
      videoRef.current?.pauseVideo();
      setEngine("audio");
      startAudio(track, 0);
      return;
    }
    if (stateRef.current.engine === "video" && videoRef.current) {
      videoRef.current.loadVideoById(track.videoId);
      setPlaying(true);
      return;
    }
    setEngine("audio");
    startAudio(track, 0);
  }, [startAudio, clearEmbedStall]);

  const dismissPlayerError = useCallback(() => setPlayerError(null), []);

  const togglePlay = useCallback(() => {
    if (!stateRef.current.queue.length) return;
    if (playing) {
      pauseEngine();
      setPlaying(false);
      return;
    }
    // Nothing loaded into the engine (e.g. after a failed load): Play
    // re-resolves the current track's stream.
    const audio = audioRef.current;
    if (stateRef.current.engine === "audio" && audio && !audio.src) {
      const { queue: q, index: i } = stateRef.current;
      const track = q[i];
      if (track) {
        pendingRecordRef.current = track;
        startAudio(track, timeRef.current);
      }
      return;
    }
    playEngine();
    setPlaying(true);
  }, [playing, pauseEngine, playEngine, startAudio]);

  const toggleMute = useCallback(() => {
    const nextMuted = !muted;
    if (audioRef.current) audioRef.current.muted = nextMuted;
    if (videoRef.current) {
      if (nextMuted) videoRef.current.mute();
      else videoRef.current.unMute();
    }
    setMuted(nextMuted);
  }, [muted]);

  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;
  const toggleMuteRef = useRef(toggleMute);
  toggleMuteRef.current = toggleMute;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlayRef.current();
      } else if (e.key === "m" || e.key === "M") {
        toggleMuteRef.current();
      } else if (e.key === "Escape") {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const seek = useCallback(
    (sec: number) => {
      seekEngine(sec);
      timeRef.current = sec;
      setCurrentTime(sec);
    },
    [seekEngine],
  );

  const setVolumeLevel = useCallback((v: number) => {
    if (audioRef.current) {
      audioRef.current.volume = v / 100;
      if (v > 0) audioRef.current.muted = false;
    }
    if (videoRef.current) {
      videoRef.current.setVolume(v);
      if (v > 0) videoRef.current.unMute();
    }
    setVolumeState(v);
    setMuted(v === 0);
  }, []);

  const playAt = useCallback(
    (i: number) => {
      loadAt(stateRef.current.queue, i);
    },
    [loadAt],
  );

  const removeAt = useCallback((i: number) => {
    setQueue((q) => q.filter((_, j) => j !== i));
    setIndex((cur) => (i < cur ? cur - 1 : cur));
  }, []);

  const value = useMemo<PlayerState>(
    () => ({
      queue,
      index,
      current,
      playing,
      ready: audioEl != null,
      currentTime,
      duration,
      volume,
      muted,
      shuffle,
      repeat,
      expanded,
      videoMode,
      radioLoading,
      loading,
      playerError,
      retryPlayback,
      dismissPlayerError,
      tint,
      viaEmbed,
      playTracks,
      playTrack,
      togglePlay,
      next,
      prev,
      seek,
      setVolumeLevel,
      toggleMute,
      toggleShuffle: () => setShuffle((s) => !s),
      cycleRepeat: () =>
        setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off")),
      setExpanded,
      setVideoMode,
      playAt,
      removeAt,
    }),
    [
      queue,
      index,
      current,
      playing,
      audioEl,
      currentTime,
      duration,
      volume,
      muted,
      shuffle,
      repeat,
      expanded,
      videoMode,
      radioLoading,
      loading,
      playerError,
      retryPlayback,
      dismissPlayerError,
      tint,
      viaEmbed,
      playTracks,
      playTrack,
      togglePlay,
      next,
      prev,
      seek,
      setVolumeLevel,
      toggleMute,
      playAt,
      removeAt,
    ],
  );

  const stageStyle: CSSProperties = showStageVideo
    ? {
        position: "fixed",
        left: "var(--stage-video-left, 3.5rem)",
        top: "var(--stage-video-top, 6.5rem)",
        width: "var(--stage-video-width, min(54vw, 880px))",
        aspectRatio: "16 / 9",
        zIndex: 60,
        borderRadius: 12,
        overflow: "hidden",
        background: "#000",
        boxShadow: "0 24px 80px rgba(0,0,0,0.6)",
      }
    : {
        position: "fixed",
        right: 12,
        bottom: 96,
        width: 200,
        height: 112,
        zIndex: 5,
        opacity: 0,
        pointerEvents: "none",
        overflow: "hidden",
      };

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <div aria-hidden={!showStageVideo} style={stageStyle}>
        <div ref={mountRef} style={{ width: "100%", height: "100%" }} />
      </div>
    </PlayerContext.Provider>
  );
}
