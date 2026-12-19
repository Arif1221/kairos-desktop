// The audio engine: one <audio> element, driven by the player store.
//
// Flow for each song:
//   1. resolveAudio() asks YouTube (as the ANDROID_VR client) for an audio link.
//   2. stream_register hands that link to Rust (src-tauri/src/stream.rs).
//   3. <audio> plays stream://localhost/<id>; Rust fetches the bytes in 1 MB ranges.
// Links expire after about 6 hours; on a playback error we fetch a fresh link
// once and continue from the same second.

import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { usePlayer } from "./store";
import { yt } from "../yt/client";
import { resolveAudio, upNext } from "../yt/music";
import type { AudioSource, Track } from "../yt/types";
import { inTauri } from "../lib/http";
import { useLibrary } from "../library/store";
import { toast } from "../ui/toast";

const audio = new Audio();
audio.preload = "auto";
audio.crossOrigin = "anonymous"; // lets Web Audio read samples from stream.localhost

const LINK_TTL = 5 * 3600 * 1000; // reuse a link for 5 h (YouTube's last ~6 h)
const links = new Map<string, { src: AudioSource; at: number }>();
let loadedId: string | null = null;
let loadToken = 0;
let retried = false;
let failures = 0;
let countedSeq = -1;

const store = usePlayer;

async function link(id: string, fresh = false): Promise<AudioSource> {
  const hit = links.get(id);
  if (!fresh && hit && Date.now() - hit.at < LINK_TTL) return hit.src;
  const src = await resolveAudio(await yt(), id);
  links.set(id, { src, at: Date.now() });
  return src;
}

async function load(track: Track, startAt = 0, autoplay = true, fresh = false) {
  const token = ++loadToken;
  store.getState().patch({ buffering: true, error: null, duration: track.duration ?? 0 });
  try {
    if (!inTauri) throw new Error("Playback needs the Kairos app (run it with `npm run tauri dev`).");
    const src = await link(track.id, fresh);
    if (token !== loadToken) return; // the user already picked another song
    await invoke("stream_register", {
      id: track.id,
      url: src.url,
      mime: src.mime,
      length: src.length,
      userAgent: src.userAgent,
    });
    loadedId = track.id;
    audio.src = convertFileSrc(track.id, "stream");
    if (startAt > 0) audio.currentTime = startAt;
    if (autoplay) await audio.play();
    failures = 0;
  } catch (e) {
    if (token !== loadToken) return;
    let msg = e instanceof Error ? e.message : String(e);
    // "Sign in to confirm you're not a bot" is about this internet connection,
    // not this song, so skipping ahead would only fail again.
    const botCheck = /not a bot|sign in to confirm/i.test(msg);
    if (botCheck) msg = "YouTube is asking this connection to prove it isn't a bot. Try again in a few minutes.";
    store.getState().patch({ error: msg, buffering: false, playing: false });
    toast(botCheck ? msg : `Couldn't play "${track.title}": ${msg}`);
    // Skip a broken song, but stop after 3 in a row so we don't race through the queue.
    if (autoplay && !botCheck && ++failures < 3) setTimeout(() => store.getState().next(true), 1500);
  }
}

// ---- controls the UI calls -------------------------------------------------

export function toggle() {
  const s = store.getState();
  const cur = s.current();
  if (!cur) return;
  if (loadedId !== cur.id) {
    void load(cur, s.position);
    return;
  }
  if (audio.paused) void audio.play().catch(() => undefined);
  else audio.pause();
}

export function seek(t: number) {
  if (!isFinite(t)) return;
  const dur = audio.duration || store.getState().duration;
  const to = Math.max(0, Math.min(t, dur ? dur - 0.25 : t));
  if (loadedId) audio.currentTime = to;
  store.getState().patch({ position: to });
}

export const seekBy = (d: number) => seek((loadedId ? audio.currentTime : store.getState().position) + d);

export function next() {
  if (!store.getState().next()) toast("That's the end of the queue.");
}

export const prev = () => store.getState().prev();

/** The element itself, for the visualiser (Web Audio). */
export const audioElement = () => audio;

// ---- reacting to the store -------------------------------------------------

function applyVolume() {
  const { volume, muted } = store.getState();
  // Ears hear loudness on a curve, so squaring makes the slider feel even.
  audio.volume = muted ? 0 : volume * volume;
}

let radioBusy = false;
async function topUpRadio() {
  const s = store.getState();
  if (!s.radio || radioBusy || s.index < s.queue.length - 3) return;
  const seed = s.queue[s.queue.length - 1];
  if (!seed) return;
  radioBusy = true;
  try {
    s.extend(await upNext(await yt(), seed.id));
  } catch {
    // Radio is a bonus; if it fails the queue simply ends.
  } finally {
    radioBusy = false;
  }
}

function prefetchNext() {
  const s = store.getState();
  const nxt = s.queue[s.index + 1];
  if (nxt) void link(nxt.id).catch(() => undefined);
}

store.subscribe((s, prev) => {
  if (s.seq !== prev.seq) {
    const cur = s.current();
    retried = false;
    if (cur) void load(cur, 0);
    else audio.pause();
  }
  if (s.volume !== prev.volume || s.muted !== prev.muted) applyVolume();
  if (s.queue !== prev.queue || s.index !== prev.index) void topUpRadio();
  const cur = s.current();
  if (cur && cur.id !== prev.queue[prev.index]?.id) updateMediaSession(cur);
});

// ---- audio element events --------------------------------------------------

let lastPos = 0;
audio.addEventListener("timeupdate", () => {
  const t = audio.currentTime;
  if (Math.abs(t - lastPos) < 0.2) return; // ~5 updates a second is plenty for the UI
  lastPos = t;
  store.getState().patch({ position: t });
  if (audio.duration && "setPositionState" in navigator.mediaSession) {
    try {
      navigator.mediaSession.setPositionState({ duration: audio.duration, position: t, playbackRate: 1 });
    } catch {
      /* some positions are rejected briefly while loading */
    }
  }
});
audio.addEventListener("durationchange", () => {
  if (isFinite(audio.duration)) store.getState().patch({ duration: audio.duration });
});
audio.addEventListener("play", () => store.getState().patch({ playing: true }));
audio.addEventListener("pause", () => store.getState().patch({ playing: false }));
audio.addEventListener("waiting", () => store.getState().patch({ buffering: true }));
audio.addEventListener("playing", () => {
  const s = store.getState();
  s.patch({ buffering: false, playing: true });
  // Count a song in history once per start, and warm up the next link.
  if (countedSeq !== s.seq) {
    countedSeq = s.seq;
    const cur = s.current();
    if (cur) useLibrary.getState().pushHistory(cur);
    prefetchNext();
  }
});
audio.addEventListener("ended", () => {
  if (!store.getState().next(true)) store.getState().patch({ playing: false, position: 0 });
});
audio.addEventListener("error", () => {
  const cur = store.getState().current();
  if (!cur || !loadedId) return;
  if (!retried) {
    // Most often the link expired: get a fresh one and carry on.
    retried = true;
    void load(cur, audio.currentTime || store.getState().position, true, true);
    return;
  }
  store.getState().patch({ error: "Playback stopped.", playing: false, buffering: false });
  toast(`"${cur.title}" stopped playing.`);
});

// ---- Windows media keys and the volume flyout ------------------------------

function updateMediaSession(t: Track) {
  document.title = `${t.title} – ${t.artists.map((a) => a.name).join(", ")}`;
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: t.artists.map((a) => a.name).join(", "),
    album: t.album?.name ?? "",
    artwork: t.thumb ? [{ src: t.thumb, sizes: "544x544", type: "image/jpeg" }] : [],
  });
}

if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler("play", () => toggle());
  ms.setActionHandler("pause", () => audio.pause());
  ms.setActionHandler("nexttrack", () => next());
  ms.setActionHandler("previoustrack", () => prev());
  ms.setActionHandler("seekto", (d) => d.seekTime != null && seek(d.seekTime));
  ms.setActionHandler("seekforward", () => seekBy(10));
  ms.setActionHandler("seekbackward", () => seekBy(-10));
}

applyVolume();
const start = store.getState().current();
if (start) updateMediaSession(start);
