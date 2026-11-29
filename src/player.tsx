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
// Playback: audio proxy only.
//
// Songs play through the app's own server-side audio proxy: the server
// resolves the track via the anonymous InnerTube player endpoint,
// downloads the media itself, and hands the client a same-origin blob
// URL to play in a plain <audio> element. The proxy exists because the
// signed googlevideo URLs are bound to the resolving IP: handed to the
// browser directly, every one of them 403'd. First play of a track
// takes a few seconds while the server fetches it; after that the
// cached copy is instant.
//
// There is deliberately no YouTube embed fallback here. YouTube
// bot-gates the /player endpoint from Vercel's datacentre IPs, so for
// major-label songs the proxy 502s with "Sign in to confirm you're
// not a bot" — and those songs simply do not play on this deployment.
// That is the honest limitation of proxy-only playback; the player
// says so instead of silently switching to an embed.
// ---------------------------------------------------------------------------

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
  radioLoading: boolean;
  /** True while the server fetches the current track's audio (first play). */
  loading: boolean;
  /** Why playback is not happening, in words the user can act on. */
  playerError: string | null;
  /** Re-runs whatever failed: re-resolves the stream. */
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
  playAt: (i: number) => void;
  removeAt: (i: number) => void;
}

const PlayerContext = createContext<PlayerState | null>(null);

export function usePlayer(): PlayerState {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer outside PlayerProvider");
  return ctx;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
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
  const [radioLoading, setRadioLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [tint, setTint] = useState("189,54,87");

  const stateRef = useRef({
    queue,
    index,
    shuffle,
    repeat,
    volume,
    muted,
    playing,
  });
  stateRef.current = {
    queue,
    index,
    shuffle,
    repeat,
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
  // failed, however long it has been loaded.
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
        const a = audioRef.current;
        if (!a) return;
        // Paused by the user or ended: not a stall.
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

  // -- Audio engine (the only engine) ----------------------------------------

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
          // There is no fallback engine: a proxy failure fails the
          // track, honestly.
          failTrackRef.current(
            track,
            "error",
            err instanceof Error ? err.message : undefined,
          );
        }
      })();
    },
    [armWatchdog],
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

  // -- Transport -------------------------------------------------------------

  const playEngine = useCallback(() => {
    void audioRef.current?.play().catch(() => undefined);
  }, []);

  const pauseEngine = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const seekEngine = useCallback((sec: number) => {
    if (audioRef.current) audioRef.current.currentTime = sec;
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
      setPlaying(false);
    };
    const onTime = () => {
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
      advanceRef.current(true);
    };
    const onError = () => {
      // The loadAt play() promise reports most failures itself; this is
      // the backstop for mid-load network errors. Debounced by gen so a
      // stale error from a replaced track can't fail the new one.
      const gen = loadGenRef.current;
      window.setTimeout(() => {
        if (loadGenRef.current !== gen) return;
        if (audioEl.readyState >= 3) return;
        const { queue: q, index: i } = stateRef.current;
        const track = pendingRecordRef.current ?? q[i];
        if (track) {
          failTrackRef.current(
            track,
            "error",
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
    setPlayerError(null);
    const { queue: q, index: i } = stateRef.current;
    const track = q[i];
    if (!track) return;
    pendingRecordRef.current = track;
    startAudio(track, 0);
  }, [startAudio]);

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
    if (audio && !audio.src) {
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
      radioLoading,
      loading,
      playerError,
      retryPlayback,
      dismissPlayerError,
      tint,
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
      radioLoading,
      loading,
      playerError,
      retryPlayback,
      dismissPlayerError,
      tint,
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

  return (
    <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
  );
}
