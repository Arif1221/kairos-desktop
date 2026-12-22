// The audio engine: two <audio> elements taking turns, driven by the player store.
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
import { AUDIO_CLIENTS, otherUpload, resolveAudio, resolveVideo, upNext, videoCounterpart } from "../yt/music";
import type { AudioSource, Track } from "../yt/types";
import { inTauri, OFFLINE } from "../lib/http";
import { useLibrary } from "../library/store";
import { toast } from "../ui/toast";
import { create } from "zustand";
import { useSettings } from "../theme/settings";
import { isSaved, keepForOffline } from "../library/offline";
import { isLocalId, localUrl } from "../library/localFiles";

// Two elements take turns: while one plays, the other loads the next song,
// so it can start the moment this one ends (gapless). `audio` is the one playing.
function makeAudio() {
  const a = new Audio();
  a.preload = "auto";
  a.crossOrigin = "anonymous"; // lets Web Audio read samples from stream.localhost
  return a;
}
export const players = [makeAudio(), makeAudio()] as const;
let audio: HTMLAudioElement = players[0];

/** Listens on both elements, but only acts for the one that is playing. */
function on<K extends keyof HTMLMediaElementEventMap>(type: K, fn: (e: HTMLMediaElementEventMap[K]) => void) {
  for (const el of players) el.addEventListener(type, (e) => {
    if (el === audio) fn(e);
  });
}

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
let loadedPlayId: string | null = null; // the YouTube id whose sound is playing (a song's video in Video mode)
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

// Seen on 23 Dec 2026: YouTube cut its own song tracks off after about a minute, for every client
// here, while other uploads of the same song played in full. So a refused song plays from one of those.
const REFUSED = /refused the link/;
// YouTube is turning this whole connection away (a "Sorry" page, or its bot question). Asking again,
// or for another song, only makes that last longer.
export const BLOCKED = /not a bot|sign in to confirm|status code (403|429)/i;
let toldOther = false;
const others = new Map<string, Promise<string | undefined>>();
let cutUntil = 0; // songs were just being cut: until then, look for the other upload right away

function other(track: Track): Promise<string | undefined> {
  let p = others.get(track.id);
  if (!p) {
    p = yt().then((y) => otherUpload(y, track));
    p.catch(() => others.delete(track.id));
    others.set(track.id, p);
  }
  return p;
}

/** Finds a link YouTube serves in full, trying each client from `first`, and hands it to Rust. */
async function registerWorking(track: Track, first: number, token: number | null): Promise<number | null> {
  if (useSettings.getState().offline) throw new Error(OFFLINE);
  const errors: string[] = [];
  const attempt = async (id: string, clients: number) => {
    for (let k = 0; k < clients; k++) {
      const client = (first + k) % AUDIO_CLIENTS.length;
      try {
        const src = await link(id, client);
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
        links.delete(`${AUDIO_CLIENTS[client]}:${id}`);
        if (BLOCKED.test(String(e))) throw e;
        errors.push(e instanceof Error ? e.message : String(e));
        console.warn("[kairos] audio client failed", AUDIO_CLIENTS[client], errors[errors.length - 1]);
      }
    }
    return undefined;
  };
  const cut = Date.now() < cutUntil;
  if (cut) void other(track).catch(() => undefined);
  const own = await attempt(track.id, cut ? 1 : AUDIO_CLIENTS.length);
  if (own !== undefined) return own;
  if (!errors.some((e) => REFUSED.test(e))) throw new Error(errors[0] || "No audio link worked.");
  const id = await other(track);
  const got = id ? await attempt(id, AUDIO_CLIENTS.length) : undefined;
  if (got === undefined) throw new Error("YouTube is cutting this song short right now, and no other full upload of it was found.");
  if (got !== null) {
    cutUntil = Date.now() + 30 * 60_000;
    if (!toldOther) toast("YouTube is cutting some songs short, so Kairos plays another upload of them for now.");
    toldOther = true;
  }
  return got;
}

// ---- Video mode: the Song / Video switch in Now Playing ----------------------
// The picture plays in a muted <video> (ui/video.tsx) that follows this audio
// element. For a song with an official music video, the sound comes from that
// video too, so the two stay in step.

export const useVideo = create<{ on: boolean; map: Record<string, string>; error: string | null }>(() => ({ on: false, map: {}, error: null }));

function playIdOf(t: Track): string {
  const v = useVideo.getState();
  return (v.on && v.map[t.id]) || t.id;
}

/** The YouTube id whose picture to show for this song in Video mode. */
export const videoIdOf = (t: Track) => useVideo.getState().map[t.id];

function reloadAtPosition(t: Track) {
  void load(t, audio.currentTime || store.getState().position, !audio.paused);
}

async function ensureVideo(t: Track) {
  if (isLocalId(t.id)) {
    useVideo.setState({ error: "Files from your PC have no video." });
    return;
  }
  useVideo.setState({ error: null });
  let vid = useVideo.getState().map[t.id];
  if (!vid) {
    vid = await videoCounterpart(await yt(), t).catch(() => t.id);
    useVideo.setState((s) => ({ map: { ...s.map, [t.id]: vid! } }));
  }
  const s = useVideo.getState();
  if (s.on && store.getState().current()?.id === t.id && loadedPlayId !== vid && vid !== t.id) reloadAtPosition(t);
}

export async function setVideoMode(on: boolean) {
  useVideo.setState({ on, error: null });
  const cur = store.getState().current();
  if (!cur) return;
  if (on) await ensureVideo(cur);
  else if (loadedPlayId && loadedPlayId !== cur.id && loadedId === cur.id) reloadAtPosition(cur);
}

/** Registers the video stream (no sound) with Rust and returns its address. */
export async function videoUrlFor(videoId: string): Promise<string> {
  const max = useSettings.getState().videoHeight;
  const errors: string[] = [];
  for (let k = 0; k < AUDIO_CLIENTS.length; k++) {
    const client = (preferred + k) % AUDIO_CLIENTS.length;
    try {
      const src = await resolveVideo(await yt(), videoId, AUDIO_CLIENTS[client], max);
      await invoke("stream_register", { id: videoId, url: src.url, mime: src.mime, length: src.length, userAgent: src.userAgent, video: true });
      return `${convertFileSrc("", "stream")}video/${videoId}?c=${client}&n=${src.length}`;
    } catch (e) {
      if (BLOCKED.test(String(e))) throw e;
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  throw new Error(errors[0] || "No video for this song.");
}

// ---- gapless: the next song waits ready in the other element -----------------

type Prepared = { id: string; el: HTMLAudioElement; client: number; kind: "file" | "saved" | "stream" };
let prepared: Prepared | null = null;
let preparing = false;

/** The song that plays after this one ends on its own, if any. */
function upcoming(): Track | undefined {
  const s = store.getState();
  if (s.repeat === "one") return undefined; // same song again: a seek, not a new load
  return s.queue[s.index + 1] ?? (s.repeat === "all" ? s.queue[0] : undefined);
}

async function prepareNext() {
  if (preparing || !inTauri || !useSettings.getState().gapless || useVideo.getState().on) return;
  const nxt = upcoming();
  const cur = store.getState().current();
  if (!nxt || !cur || nxt.id === cur.id || prepared?.id === nxt.id) return;
  preparing = true;
  try {
    const el = players[0] === audio ? players[1] : players[0];
    let src: string;
    let kind: Prepared["kind"];
    let client = loadedClient;
    if (isLocalId(nxt.id)) {
      src = localUrl("local", nxt.id);
      kind = "file";
    } else if (isSaved(nxt.id) && !skipLocal.has(nxt.id)) {
      src = `${convertFileSrc(nxt.id, "stream")}?local=1`;
      kind = "saved";
    } else {
      const c = await registerWorking(nxt, preferred, null);
      if (c === null) return;
      client = c;
      src = `${convertFileSrc(nxt.id, "stream")}?c=${client}&next=1`;
      kind = "stream";
    }
    if (upcoming()?.id !== nxt.id || el === audio) return; // the queue moved on meanwhile
    el.src = src;
    el.playbackRate = useSpeed.getState().rate;
    el.load(); // starts buffering the first bytes
    prepared = { id: nxt.id, el, client, kind };
  } catch {
    // Not ready in time just means a normal load, with its short pause.
  } finally {
    preparing = false;
  }
}

function dropPrepared() {
  if (!prepared) return;
  prepared.el.removeAttribute("src");
  prepared.el.load(); // stops its download
  prepared = null;
}

/** Starts the prepared element if it holds this song; true when it did. */
async function swapToPrepared(track: Track, startAt: number, autoplay: boolean, token: number): Promise<boolean> {
  const p = prepared;
  if (!p || p.id !== track.id || p.el.error || startAt > 0) return false;
  prepared = null;
  const old = audio;
  audio = p.el;
  old.pause();
  old.removeAttribute("src");
  old.load();
  loadedId = track.id;
  loadedPlayId = track.id;
  loadedClient = p.client;
  playingFile = p.kind === "file";
  playingLocal = p.kind !== "stream";
  applyVolume();
  if (autoplay) {
    try {
      await audio.play();
    } catch {
      if (token !== loadToken) return true;
      return false; // fall back to a normal load
    }
  }
  failures = 0;
  store.getState().patch({ buffering: false, ...(isFinite(audio.duration) ? { duration: audio.duration } : {}) });
  return true;
}

async function load(track: Track, startAt = 0, autoplay = true, firstClient = preferred) {
  const token = ++loadToken;
  store.getState().patch({ buffering: true, error: null, duration: track.duration ?? 0 });
  try {
    if (!inTauri) throw new Error("Playback needs the Kairos app (run it with `npm run tauri dev`).");
    const playId = playIdOf(track);
    if (playId === track.id && (await swapToPrepared(track, startAt, autoplay, token))) return;
    dropPrepared();
    if (isLocalId(track.id)) {
      // A music file from the user's own folders.
      loadedId = track.id;
      playingLocal = true;
      playingFile = true;
      loadedPlayId = track.id;
      audio.src = localUrl("local", track.id);
      audio.playbackRate = useSpeed.getState().rate;
      if (startAt > 0) audio.currentTime = startAt;
      if (autoplay) await audio.play();
      failures = 0;
      return;
    }
    playingFile = false;
    if (playId === track.id && isSaved(track.id) && !skipLocal.has(track.id)) {
      // Saved on this PC: Rust plays the file, no link needed.
      loadedId = track.id;
      playingLocal = true;
      audio.src = `${convertFileSrc(track.id, "stream")}?local=1`;
      loadedPlayId = track.id;
      audio.playbackRate = useSpeed.getState().rate;
      if (startAt > 0) audio.currentTime = startAt;
      if (autoplay) await audio.play();
      failures = 0;
      return;
    }
    playingLocal = false;
    // In Video mode a song may play from its music video instead (see useVideo).
    const client = await registerWorking(playId === track.id ? track : { ...track, id: playId }, firstClient, token);
    if (client === null || token !== loadToken) return; // the user already picked another song
    loadedId = track.id;
    loadedClient = client;
    if (client !== preferred) {
      preferred = client;
      localStorage.setItem(PREF_KEY, AUDIO_CLIENTS[client]);
    }
    // A new query string makes <audio> drop its old buffer when we switch client.
    audio.src = `${convertFileSrc(playId, "stream")}?c=${client}`;
    loadedPlayId = playId;
    audio.playbackRate = useSpeed.getState().rate;
    if (startAt > 0) audio.currentTime = startAt;
    if (autoplay) await audio.play();
    failures = 0;
  } catch (e) {
    if (token !== loadToken) return;
    let msg = e instanceof Error ? e.message : String(e);
    // This is about the internet connection, not this song, so skipping ahead would only fail again.
    const botCheck = BLOCKED.test(msg);
    if (botCheck) msg = "YouTube is turning this internet connection away for now, because it saw too many requests. Songs on this PC still play. Try again in an hour or so.";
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
  for (const el of players) el.playbackRate = rate;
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
  } else if (left < FADE_MS) applyVolume();
}

/** The element playing now, for the visualiser (Web Audio). */
export const audioElement = () => audio;

// ---- reacting to the store -------------------------------------------------

const sameAlbum = (a?: Track, b?: Track) => !!a && !!b && (a.id === b.id || (!!a.album?.name && a.album.name === b.album?.name));
let autoNext = false; // the next start is the queue moving on by itself
let fadeIn = false;

/** Fade between songs: how loud this moment is. A dip, not an overlap; songs of one album run on. */
function songFade(): number {
  const secs = useSettings.getState().fade;
  if (!secs || useVideo.getState().on || !isFinite(audio.duration) || audio.duration < secs * 4) return 1;
  const up = fadeIn ? audio.currentTime / secs : 1;
  const nxt = upcoming();
  const down = nxt && !sameAlbum(store.getState().current(), nxt) ? (audio.duration - audio.currentTime) / secs : 1;
  return Math.min(1, up, down);
}

function sleepFade(): number {
  const { at } = useSleep.getState();
  return at ? Math.min(1, (at - Date.now()) / FADE_MS) : 1;
}

// timeupdate comes about 4 times a second, which you would hear as steps.
setInterval(() => {
  if (useSettings.getState().fade && !audio.paused) applyVolume();
}, 40);

function applyVolume() {
  const { volume, muted } = store.getState();
  const fade = sleepFade() * songFade();
  // Ears hear loudness on a curve, so squaring makes the slider feel even.
  const v = muted ? 0 : volume * volume * Math.max(0, Math.min(1, fade));
  for (const el of players) el.volume = v;
}

let radioBusy = false;
async function topUpRadio() {
  const s = store.getState();
  const more = s.radio || (useSettings.getState().autoplay && s.repeat === "off");
  if (!more || radioBusy || !s.queue.length || s.index < s.queue.length - 3) return;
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

let mutePaused = false; // paused by the mute, so turning the sound up plays again
function pauseWhenMuted(silent: boolean) {
  if (silent && !audio.paused && useSettings.getState().pauseMuted) {
    audio.pause();
    mutePaused = true;
  } else if (!silent && mutePaused) {
    mutePaused = false;
    void audio.play().catch(() => undefined);
  }
}

store.subscribe((s, prev) => {
  if (s.seq !== prev.seq) {
    const cur = s.current();
    switches = 0;
    fadeIn = autoNext && !sameAlbum(prev.queue[prev.index], cur);
    autoNext = false;
    mutePaused = false;
    if (cur) {
      void load(cur, 0);
      if (useVideo.getState().on) void ensureVideo(cur);
    }
    else audio.pause();
  }
  if (s.volume !== prev.volume || s.muted !== prev.muted) {
    applyVolume();
    pauseWhenMuted(s.muted || s.volume === 0);
  }
  if (s.queue !== prev.queue || s.index !== prev.index) void topUpRadio();
  const cur = s.current();
  if (cur && cur.id !== prev.queue[prev.index]?.id) updateMediaSession(cur);
});

// ---- audio element events --------------------------------------------------

let lastPos = 0;
on("timeupdate", () => {
  const t = audio.currentTime;
  // 20 s before the end, get the next song ready in the other element.
  if (audio.duration - t < 20 && audio.duration > 25 && prepared?.id !== upcoming()?.id) void prepareNext();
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
on("durationchange", () => {
  if (isFinite(audio.duration)) store.getState().patch({ duration: audio.duration });
});
on("play", () => {
  mutePaused = false;
  store.getState().patch({ playing: true });
});
on("pause", () => store.getState().patch({ playing: false }));
on("waiting", () => store.getState().patch({ buffering: true }));
on("playing", () => {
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
on("ended", () => {
  if (useSleep.getState().endOfSong) {
    useSleep.setState({ endOfSong: false });
    store.getState().patch({ playing: false });
    toast("Sleep timer: stopped after the song");
    return;
  }
  autoNext = true;
  if (!store.getState().next(true)) store.getState().patch({ playing: false, position: 0 });
  autoNext = false;
});
on("error", () => {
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

if (!useSettings.getState().resume) store.setState({ queue: [], original: null, index: 0, position: 0, radio: false, shuffle: false });
applyVolume();
const start = store.getState().current();
if (start) updateMediaSession(start);
