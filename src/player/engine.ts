// The audio engine: one <audio> element, driven by the player store.
//
// Flow for each song:
//   1. resolveAudio() asks YouTube for an audio link, as one of AUDIO_CLIENTS.
//   2. stream_register hands that link to Rust (src-tauri/src/stream.rs), which
//      first checks YouTube will serve the whole file.
//   3. <audio> plays stream://localhost/<id>; Rust fetches the bytes in 1 MB ranges.
// If a client is refused (before or during playback), we move to the next
// client and continue from the same second. The client that last worked is
// remembered and tried first next time.

import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { usePlayer } from "./store";
import { yt } from "../yt/client";
import { AUDIO_CLIENTS, resolveAudio, upNext } from "../yt/music";
import type { AudioSource, Track } from "../yt/types";
import { inTauri } from "../lib/http";
import { useLibrary } from "../library/store";
import { toast } from "../ui/toast";
import { create } from "zustand";
import { useSettings } from "../theme/settings";
import { isSaved, keepForOffline } from "../library/offline";
import { isLocalId, localUrl } from "../library/localFiles";

export const audio = new Audio();
audio.preload = "auto";
audio.crossOrigin = "anonymous"; // lets Web Audio read samples from stream.localhost

const LINK_TTL = 5 * 3600 * 1000; // reuse a link for 5 h (YouTube's last ~6 h)
const links = new Map<string, { src: AudioSource; at: number; quality: string }>(); // key: client:id
let loadedId: string | null = null;
let loadedClient = 0; // index into AUDIO_CLIENTS of the link now playing
let loadToken = 0;
let failures = 0;
let countedSeq = -1;
let switches = 0; // client changes for the current song
let playingLocal = false; // playing a file saved on this PC
let playingFile = false; // playing a song from the user's music folders
const skipLocal = new Set<string>(); // saved files that failed to play this session

const store = usePlayer;

const PREF_KEY = "kairos.audioClient";
let preferred = Math.max(0, AUDIO_CLIENTS.indexOf(localStorage.getItem(PREF_KEY) as never));

async function link(id: string, client: number): Promise<AudioSource> {
  const quality = useSettings.getState().quality;
  const key = `${AUDIO_CLIENTS[client]}:${id}`;
  const hit = links.get(key);
  if (hit && Date.now() - hit.at < LINK_TTL && hit.quality === quality) return hit.src;
  const src = await resolveAudio(await yt(), id, AUDIO_CLIENTS[client], quality);
  links.set(key, { src, at: Date.now(), quality });
  return src;
}

/** Gets a working link for a song into Rust, for a download. Returns false if none works. */
export async function ensureRegistered(track: Track): Promise<void> {
  await registerWorking(track, preferred, null);
}

/** Tries each client, starting at `first`, until YouTube serves the song. */
async function registerWorking(track: Track, first: number, token: number | null): Promise<number | null> {
  const errors: string[] = [];
  for (let k = 0; k < AUDIO_CLIENTS.length; k++) {
    const client = (first + k) % AUDIO_CLIENTS.length;
    try {
      const src = await link(track.id, client);
      if (token !== null && token !== loadToken) return null;
      await invoke("stream_register", {
        id: track.id,
        url: src.url,
        mime: src.mime,
        length: src.length,
        userAgent: src.userAgent,
      });
      return client;
    } catch (e) {
      links.delete(`${AUDIO_CLIENTS[client]}:${track.id}`);
      errors.push(`${AUDIO_CLIENTS[client]}: ${e instanceof Error ? e.message : String(e)}`);
      console.warn("[kairos] audio client failed", errors[errors.length - 1]);
    }
  }
  throw new Error(errors[0]?.split(": ").slice(1).join(": ") || "No audio link worked.");
}

async function load(track: Track, startAt = 0, autoplay = true, firstClient = preferred) {
  const token = ++loadToken;
  store.getState().patch({ buffering: true, error: null, duration: track.duration ?? 0 });
  try {
    if (!inTauri) throw new Error("Playback needs the Kairos app (run it with `npm run tauri dev`).");
    if (isLocalId(track.id)) {
      // A music file from the user's own folders.
      loadedId = track.id;
      playingLocal = true;
      playingFile = true;
      audio.src = localUrl("local", track.id);
      audio.playbackRate = useSpeed.getState().rate;
      if (startAt > 0) audio.currentTime = startAt;
      if (autoplay) await audio.play();
      failures = 0;
      return;
    }
    playingFile = false;
    if (isSaved(track.id) && !skipLocal.has(track.id)) {
      // Saved on this PC: Rust plays the file, no link needed.
      loadedId = track.id;
      playingLocal = true;
      audio.src = `${convertFileSrc(track.id, "stream")}?local=1`;
      audio.playbackRate = useSpeed.getState().rate;
      if (startAt > 0) audio.currentTime = startAt;
      if (autoplay) await audio.play();
      failures = 0;
      return;
    }
    playingLocal = false;
    const client = await registerWorking(track, firstClient, token);
    if (client === null || token !== loadToken) return; // the user already picked another song
    loadedId = track.id;
    loadedClient = client;
    if (client !== preferred) {
      preferred = client;
      localStorage.setItem(PREF_KEY, AUDIO_CLIENTS[client]);
    }
    // A new query string makes <audio> drop its old buffer when we switch client.
    audio.src = `${convertFileSrc(track.id, "stream")}?c=${client}`;
    audio.playbackRate = useSpeed.getState().rate;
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
  // Reload if nothing is loaded yet, or the last attempt ended in an error
  // (an <audio> element in an error state ignores play()).
  if (loadedId !== cur.id || audio.error) {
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

// ---- sleep timer and playback speed --------------------------------------

/** The sleep timer: a time to stop at (ms since 1970), or stop when this song ends. */
export const useSleep = create<{ at: number | null; endOfSong: boolean }>(() => ({ at: null, endOfSong: false }));
export const useSpeed = create<{ rate: number }>(() => ({ rate: 1 }));
const FADE_MS = 12000; // the last 12 s fade out instead of a hard stop

export function setSleep(choice: number | "end" | null) {
  useSleep.setState(choice === "end" ? { at: null, endOfSong: true } : { at: choice ? Date.now() + choice * 60_000 : null, endOfSong: false });
  applyVolume();
  toast(choice === null ? "Sleep timer off" : choice === "end" ? "Stopping after this song" : `Stopping in ${choice} minutes`);
}

export function setSpeed(rate: number) {
  audio.playbackRate = rate;
  useSpeed.setState({ rate });
}

/** Called a few times a second: fades out, then pauses, when the sleep timer runs out. */
function checkSleep() {
  const { at } = useSleep.getState();
  if (!at) return;
  const left = at - Date.now();
  if (left <= 0) {
    audio.pause();
    useSleep.setState({ at: null });
    applyVolume();
    toast("Sleep timer: paused");
  } else if (left < FADE_MS) applyVolume(left / FADE_MS);
}

/** The element itself, for the visualiser (Web Audio). */
export const audioElement = () => audio;

// ---- reacting to the store -------------------------------------------------

function applyVolume(fade = 1) {
  const { volume, muted } = store.getState();
  // Ears hear loudness on a curve, so squaring makes the slider feel even.
  audio.volume = muted ? 0 : volume * volume * Math.max(0, Math.min(1, fade));
}

let radioBusy = false;
async function topUpRadio() {
  const s = store.getState();
  if (!s.radio || radioBusy || s.index < s.queue.length - 3) return;
  // Radio needs a YouTube song to start from; files from this PC can't seed it.
  const seed = [...s.queue].reverse().find((t) => !isLocalId(t.id));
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
  if (nxt && !isLocalId(nxt.id) && !isSaved(nxt.id)) void link(nxt.id, preferred).catch(() => undefined);
}

store.subscribe((s, prev) => {
  if (s.seq !== prev.seq) {
    const cur = s.current();
    switches = 0;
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
  checkSleep();
  if (audio.duration && "setPositionState" in navigator.mediaSession) {
    try {
      navigator.mediaSession.setPositionState({ duration: audio.duration, position: t, playbackRate: audio.playbackRate });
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
    if (cur && !playingLocal && !isLocalId(cur.id)) keepForOffline(cur);
    prefetchNext();
  }
});
audio.addEventListener("ended", () => {
  if (useSleep.getState().endOfSong) {
    useSleep.setState({ endOfSong: false });
    store.getState().patch({ playing: false });
    toast("Sleep timer: stopped after the song");
    return;
  }
  if (!store.getState().next(true)) store.getState().patch({ playing: false, position: 0 });
});
audio.addEventListener("error", () => {
  const cur = store.getState().current();
  if (!cur || !loadedId) return;
  if (playingFile) {
    store.getState().patch({ error: "This file couldn't be played. It may have been moved, or its format isn't supported.", playing: false, buffering: false });
    toast(`Couldn't play "${cur.title}" from your music folder`);
    return;
  }
  if (playingLocal) {
    // The saved file didn't play: use the online stream for now. The file
    // stays; the list is checked against the disk on the next start.
    console.warn("[kairos] saved file failed", audio.error?.code, audio.error?.message);
    playingLocal = false;
    skipLocal.add(cur.id);
    void load(cur, audio.currentTime || 0, true, preferred);
    return;
  }
  console.warn("[kairos] playback error", audio.error?.code, audio.error?.message, "client", AUDIO_CLIENTS[loadedClient]);
  // YouTube refused the link partway (Rust answers 410). Move to the next
  // client and continue from the same second, once per client.
  if (switches < AUDIO_CLIENTS.length - 1) {
    switches++;
    links.delete(`${AUDIO_CLIENTS[loadedClient]}:${cur.id}`);
    const at = audio.currentTime || store.getState().position;
    void load(cur, at, true, (loadedClient + 1) % AUDIO_CLIENTS.length);
    return;
  }
  store.getState().patch({ error: "YouTube stopped sending this song. Try another, or try again later.", playing: false, buffering: false });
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
