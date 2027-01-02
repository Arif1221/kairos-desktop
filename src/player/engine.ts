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

import { playerCover } from "../lib/picture";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { usePlayer } from "./store";
import { room } from "./room";
import { yt } from "../yt/client";
import { AUDIO_CLIENTS, findVideo, forgetInfo, likelyVideos, otherUpload, resolveAudio, resolveVideo, searchVideos, upNext, videoHits } from "../yt/music";
import type { VideoHit } from "../lib/videoMatch";
import { lyricsPlan } from "../lib/lyricsLoad";
import type { AudioSource, Track } from "../yt/types";
import { inTauri, OFFLINE } from "../lib/http";
import { cutOff, useNet } from "../lib/online";
import { clock, endRest, onAwake, useRest } from "../lib/rest";
import { BLOCKED, GONE, nextThat, troubleOf, TROUBLES, type Trouble } from "../lib/trouble";
import { useLibrary } from "../library/store";
import { toast } from "../ui/toast";
import { create } from "zustand";
import { useSettings, type Quality } from "../theme/settings";
import { isSaved, keepForOffline, savedVideo } from "../library/offline";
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
    // While the next song is on its way, this element still holds the last one: what it says is about that song.
    if (el === audio && (!target || target.live)) fn(e);
  });
}

/** The song being loaded, until its sound is in the element. `live`: the same song goes on playing meanwhile, from another source. */
type Target = { id: string; playId: string; at: number; play: boolean; live: boolean };
let target: Target | null = null;
const between = () => !!target && !target.live;

/** True once the element really holds this song, so its time is this song's time. */
export const isSounding = (id: string) => !between() && loadedId === id;

const LINK_TTL = 5 * 3600 * 1000; // reuse a link for 5 h (YouTube's last ~6 h)
const links = new Map<string, { src: AudioSource; at: number }>(); // key: client:id:quality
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
let preferred = Math.max(0, ["VISIONOS", "ANDROID_VR"].indexOf(localStorage.getItem(PREF_KEY)!));

async function link(id: string, client: number, quality: Quality = useSettings.getState().quality): Promise<AudioSource> {
  const key = `${AUDIO_CLIENTS[client]}:${id}:${quality}`;
  const hit = links.get(key);
  if (hit && Date.now() - hit.at < LINK_TTL) return hit.src;
  const src = await resolveAudio(await yt(), id, AUDIO_CLIENTS[client], quality);
  links.set(key, { src, at: Date.now() });
  return src;
}

function forgetLink(id: string, client: number) {
  for (const q of ["high", "normal", "low"]) links.delete(`${AUDIO_CLIENTS[client]}:${id}:${q}`);
  forgetInfo(id, AUDIO_CLIENTS[client]);
}

/** Gets a working link for a download's sound into Rust and says what type it is. `skip` starts at a later client, after one failed. */
export async function soundFor(track: Track, playId: string, quality: Quality, skip = 0): Promise<string> {
  const got = await registerWorking({ ...track, id: playId }, (preferred + skip) % AUDIO_CLIENTS.length, null, { quality, slot: "dl", as: track.id });
  return got!.mime;
}

/** The same for a download's picture. */
export async function pictureFor(track: Track, videoId: string, maxHeight: number, skip = 0): Promise<void> {
  await registerPicture(videoId, maxHeight, skip, "dlv", track.id, true);
}

// Seen on 23 Dec 2026: YouTube cut its own song tracks off after about a minute, for every client
// here, while other uploads of the same song played in full. So a refused song plays from one of those.
const REFUSED = /refused the link/;
// When YouTube turns this whole connection away, asking again, or for another song, only makes that last longer.
export { BLOCKED };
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
type Register = { quality?: Quality; slot?: "dl"; as?: string };
async function registerWorking(track: Track, first: number, token: number | null, opt: Register = {}): Promise<{ client: number; mime: string } | null> {
  if (useSettings.getState().offline) throw new Error(OFFLINE);
  const errors: string[] = [];
  const attempt = async (id: string, clients: number) => {
    for (let k = 0; k < clients; k++) {
      const client = (first + k) % AUDIO_CLIENTS.length;
      try {
        const src = await link(id, client, opt.quality);
        if (token !== null && token !== loadToken) return null;
        await invoke("stream_register", {
          id: opt.as ?? track.id,
          slot: opt.slot,
          url: src.url,
          mime: src.mime,
          length: src.length,
          userAgent: src.userAgent,
        });
        return { client, mime: src.mime };
      } catch (e) {
        forgetLink(id, client);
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
  const refused = errors.some((e) => REFUSED.test(e));
  const gone = !refused && errors.find((e) => GONE.test(e)); // taken down, or not offered here: another upload often is
  if (!refused && !gone) throw new Error(errors[0] || "No audio link worked.");
  const id = await other(track).catch(() => undefined);
  const got = id && id !== track.id ? await attempt(id, AUDIO_CLIENTS.length) : undefined;
  if (got === undefined) throw new Error(gone || "YouTube is cutting this song short right now, and no other full upload of it was found.");
  if (got !== null && !gone) {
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

type VideoMode = {
  on: boolean; // the user's choice; it stays on while a song without a video plays its sound
  map: Record<string, string>; // song id -> its video's id, "" when it has none
  looking: string | null; // the song whose video is being looked for
  failed: Record<string, true>; // songs whose video wouldn't play
  theater: boolean; // the video over the whole player, instead of inside its layout
};

const FOUND_KEY = "kairos.videos.v1"; // found videos are remembered; "none" only until the app closes
const found = (): Record<string, string> => {
  try {
    return (JSON.parse(localStorage.getItem(FOUND_KEY) ?? "{}") as Record<string, string>) ?? {};
  } catch {
    return {};
  }
};
export const useVideo = create<VideoMode>(() => ({ on: false, map: found(), looking: null, failed: {}, theater: false }));

function rememberVideo(song: string, video: string) {
  const map = { ...useVideo.getState().map };
  delete map[song]; // to the end, so the oldest go first
  map[song] = video;
  useVideo.setState({ map });
  const keep = Object.entries(map).filter(([, v]) => v).slice(-600);
  localStorage.setItem(FOUND_KEY, JSON.stringify(Object.fromEntries(keep)));
}

/** Adds the videos a backup knows, where there is none yet. */
export function mergeVideos(more: Record<string, unknown>) {
  const map = { ...useVideo.getState().map };
  for (const [song, v] of Object.entries(more)) if (typeof v === "string" && /^[\w-]{11}$/.test(v) && !map[song]) map[song] = v;
  useVideo.setState({ map });
  localStorage.setItem(FOUND_KEY, JSON.stringify(Object.fromEntries(Object.entries(map).filter(([, v]) => v).slice(-600))));
}

/** The YouTube id whose picture shows for this song now, or null while it plays as sound. */
export const shownVideo = (song: string | undefined) => (v: VideoMode): string | null => (v.on && song && !v.failed[song] && v.map[song]) || null;

const playIdOf = (t: Track): string => shownVideo(t.id)(useVideo.getState()) ?? t.id;

/** What this song plays from, or is about to. */
const sourceOf = (t: Track) => (target?.id === t.id ? target.playId : loadedId === t.id ? loadedPlayId : null);

/** Plays the same song from its other source (its video, or its own sound), from the second it is at. */
function changeSource(t: Track) {
  // Still on its way: start again with the new source. The element's time is still the last song's here.
  if (between()) void load(t, target!.at, target!.play);
  else if (loadedId === t.id) void load(t, audio.currentTime, !audio.paused, preferred, true);
  else void load(t, store.getState().position, store.getState().playing);
}

const finding = new Map<string, Promise<string>>();
/** A song's video id ("" for none), looked up once however many ask. */
export function videoFor(t: Track): Promise<string> {
  const known = useVideo.getState().map[t.id];
  if (known !== undefined) return Promise.resolve(known);
  let p = finding.get(t.id);
  if (!p) {
    p = yt()
      .then((y) => findVideo(y, t, AUDIO_CLIENTS[preferred]))
      .then((id) => (rememberVideo(t.id, id ?? ""), id ?? ""))
      .finally(() => finding.delete(t.id));
    finding.set(t.id, p);
  }
  return p;
}

const isCurrent = (t: Track) => useVideo.getState().on && store.getState().current()?.id === t.id;

async function ensureVideo(t: Track) {
  if (isLocalId(t.id)) return;
  useVideo.setState({ looking: t.id });
  let vid = "";
  try {
    vid = await videoFor(t);
    if (!isCurrent(t)) return;
    // Loaded when asked for: sheets.tsx itself needs this file.
    if (!vid) return toast("Couldn't find this song's video, so just the sound plays.", { label: "Pick one", run: () => void import("../ui/sheets").then((m) => m.pickVideo(t)) });
    if (sourceOf(t) === vid) return;
    // The sound of the video is fetched first, so the song only stops for a moment.
    if (vid !== t.id) await link(vid, preferred).catch(() => undefined);
    if (isCurrent(t) && playIdOf(t) === vid && sourceOf(t) !== vid) changeSource(t);
  } catch (e) {
    console.warn("[kairos] video lookup failed", e);
    if (isCurrent(t))
      toast(BLOCKED.test(String(e)) ? "YouTube is turning this connection away for now, so videos can't be looked up." : "Couldn't look for a video just now.", { label: "Try again", run: () => void ensureVideo(t) });
  } finally {
    if (useVideo.getState().looking === t.id) useVideo.setState({ looking: null });
  }
}

/** The video wouldn't play: the song goes on as sound. */
export function videoFailed(t: Track, why = "The video didn't load, so just the sound plays.") {
  if (useVideo.getState().failed[t.id]) return;
  useVideo.setState((s) => ({ failed: { ...s.failed, [t.id]: true } }));
  toast(why, { label: "Try again", run: () => retryVideo(t) });
}

/** Looks again for a song that has no video, or whose video didn't play. */
export function retryVideo(t: Track) {
  useVideo.setState((s) => {
    const failed = { ...s.failed };
    delete failed[t.id];
    const map = { ...s.map };
    if (!map[t.id]) delete map[t.id];
    return { on: true, failed, map };
  });
  void ensureVideo(t);
}

/** Uploads to pick a song's video from by hand, the likely ones first; or what a search of your own finds. */
export async function videoChoices(t: Track, q = ""): Promise<VideoHit[]> {
  if (q) return (await searchVideos(await yt(), q)).map((v) => ({ id: v.id, title: v.title, by: v.artists.map((a) => a.name).join(", "), duration: v.duration, thumb: v.thumb })).slice(0, 20);
  const { hits } = await videoHits(await yt(), t);
  const likely = likelyVideos(t, hits);
  return [...likely, ...hits.filter((h) => !likely.includes(h))].slice(0, 20);
}

export function chooseVideo(t: Track, id: string) {
  rememberVideo(t.id, id);
  retryVideo(t);
}

export async function setVideoMode(on: boolean) {
  useVideo.setState({ on, failed: {} });
  const cur = store.getState().current();
  if (!cur) return;
  if (on) await ensureVideo(cur);
  else if ((sourceOf(cur) ?? cur.id) !== cur.id) changeSource(cur);
}

/** Hands a video's picture (no sound) to Rust, trying each client. Returns the address part that plays it. */
async function registerPicture(videoId: string, max: number, skip: number, slot: "video" | "pre" | "dlv", as = videoId, plain = false): Promise<string> {
  if (useSettings.getState().offline) throw new Error(OFFLINE);
  const errors: string[] = [];
  for (let k = 0; k < AUDIO_CLIENTS.length; k++) {
    const client = (preferred + skip + k) % AUDIO_CLIENTS.length;
    try {
      const src = await resolveVideo(await yt(), videoId, AUDIO_CLIENTS[client], max, plain);
      await invoke("stream_register", { id: as, url: src.url, mime: src.mime, length: src.length, userAgent: src.userAgent, slot });
      return `${slot}/${as}?c=${client}&n=${src.length}`;
    } catch (e) {
      if (BLOCKED.test(String(e))) throw e;
      if (REFUSED.test(String(e))) forgetLink(videoId, client);
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  throw new Error(errors[0] || "No video for this song.");
}

const streamRoot = () => convertFileSrc("", "stream");
const pictures = new Map<string, { at: number; url: Promise<string> }>(); // the next song's picture, found early

/** The address of a song's picture. `skip` starts at a later client, after one failed. */
export function videoUrlFor(videoId: string, skip = 0, song?: string): Promise<string> {
  if (!skip && song && savedVideo(song) === videoId) return Promise.resolve(`${streamRoot()}file/${song}`);
  const max = useSettings.getState().videoHeight;
  const key = `${videoId}:${max}`;
  const hit = pictures.get(key);
  if (hit && !skip && Date.now() - hit.at < LINK_TTL) return hit.url;
  const url = registerPicture(videoId, max, skip, "video").then((p) => streamRoot() + p);
  if (pictures.size > 20) pictures.clear();
  pictures.set(key, { at: Date.now(), url });
  url.catch(() => pictures.delete(key));
  return url;
}

/** A small picture to look at a video before picking it. */
export const previewUrl = async (videoId: string) => streamRoot() + (await registerPicture(videoId, 480, 0, "pre"));

// ---- gapless: the next song waits ready in the other element -----------------

type Source = { src: string; client: number; kind: "file" | "saved" | "stream" };
type Prepared = Source & { id: string; playId: string; el: HTMLAudioElement };
let prepared: Prepared | null = null;
let preparing = false;

/** The song that plays after this one ends on its own, if any. */
function upcoming(): Track | undefined {
  const s = store.getState();
  if (s.repeat === "one") return undefined; // same song again: a seek, not a new load
  if (cutOff()) return s.queue[nextThat(s.queue, s.index, s.repeat === "all", isHere)];
  return s.queue[s.index + 1] ?? (s.repeat === "all" ? s.queue[0] : undefined);
}

/** Where a song's sound comes from now: a file on this PC when there is one, else YouTube. Null when the user moved on meanwhile. */
async function findSource(track: Track, playId: string, first: number, token: number | null): Promise<Source | null> {
  if (isLocalId(track.id)) return { src: localUrl("local", track.id), client: first, kind: "file" };
  if (!skipLocal.has(track.id)) {
    if (playId === track.id && isSaved(track.id)) return { src: `${convertFileSrc(track.id, "stream")}?local=1`, client: first, kind: "saved" };
    const video = savedVideo(track.id);
    if (video && (playId === video || playId === track.id)) return { src: `${streamRoot()}file/${track.id}`, client: first, kind: "saved" };
  }
  const got = await registerWorking(playId === track.id ? track : { ...track, id: playId }, first, token);
  // A new query string makes <audio> drop its old buffer when we switch client.
  return got && { src: `${convertFileSrc(playId, "stream")}?c=${got.client}${token === null ? "&next=1" : ""}`, client: got.client, kind: "stream" };
}

const isReady = (t: Track | undefined) => !!t && prepared?.id === t.id && prepared.playId === playIdOf(t);
let givenUp = { id: "", until: 0 }; // a next song that couldn't be prepared isn't asked for again and again

async function prepareNext() {
  const { gapless, prefetch, fade } = useSettings.getState();
  if (preparing || leaving || !inTauri || !(gapless || prefetch || fade)) return;
  const nxt = upcoming();
  const cur = store.getState().current();
  if (!nxt || !cur || nxt.id === cur.id || isReady(nxt) || (givenUp.id === nxt.id && Date.now() < givenUp.until)) return;
  preparing = true;
  try {
    const el = players[0] === audio ? players[1] : players[0];
    if (useVideo.getState().on && !isLocalId(nxt.id)) {
      const vid = await videoFor(nxt).catch(() => "");
      if (vid) void videoUrlFor(vid, 0, nxt.id).catch(() => undefined);
    }
    const playId = playIdOf(nxt);
    const source = await findSource(nxt, playId, preferred, null);
    if (!source || upcoming()?.id !== nxt.id || playIdOf(nxt) !== playId || el === audio) return; // the queue moved on meanwhile
    el.src = source.src;
    el.playbackRate = useSpeed.getState().rate;
    el.load(); // starts buffering the first bytes
    prepared = { ...source, id: nxt.id, playId, el };
  } catch {
    // Not ready in time just means a normal load, with its short pause.
    givenUp = { id: nxt.id, until: Date.now() + 60_000 };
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

function took(track: Track, playId: string, s: Source) {
  loadedId = track.id;
  loadedPlayId = playId;
  loadedClient = s.client;
  playingFile = s.kind === "file";
  playingLocal = s.kind !== "stream";
}

function silence(el: HTMLAudioElement) {
  el.pause();
  el.removeAttribute("src");
  el.load();
}

/** Crossfade: the last song, while it still sounds under this one, and how many seconds of it there were. */
let leaving: { el: HTMLAudioElement; secs: number } | null = null;
let crossing = 0; // set while one song hands over to the next: how long both will sound
function endLeaving() {
  if (!leaving) return;
  const { el } = leaving;
  leaving = null;
  silence(el);
  applyVolume();
}

/** Starts the prepared element if it holds this song; true when it did. */
async function swapToPrepared(track: Track, aim: Target, token: number): Promise<boolean> {
  const p = prepared;
  if (!p || p.id !== track.id || p.playId !== aim.playId || p.el.error || aim.at > 0) return false;
  prepared = null;
  const old = audio;
  audio = p.el;
  target = null;
  if (crossing) leaving = { el: old, secs: crossing };
  else silence(old);
  took(track, p.playId, p);
  applyVolume();
  if (aim.play) {
    try {
      await audio.play();
    } catch {
      if (token !== loadToken || audio.paused) return true;
      target = aim;
      loadedId = null;
      return false; // fall back to a normal load
    }
  }
  failures = 0;
  store.getState().patch({ buffering: false, ...(isFinite(audio.duration) ? { duration: audio.duration } : {}) });
  return true;
}

let lastLoad = 0;
async function load(track: Track, startAt = 0, autoplay = true, firstClient = preferred, live = false) {
  const token = ++loadToken;
  if (!crossing) endLeaving();
  const playId = playIdOf(track);
  const aim: Target = { id: track.id, playId, at: startAt, play: autoplay, live };
  target = aim;
  store.getState().patch({ buffering: true, error: null, trouble: null, finding: false, ended: false, position: startAt, playing: autoplay, ...(live ? {} : { duration: track.duration ?? 0 }) });
  try {
    if (!inTauri) throw new Error("Playback needs the Kairos app (run it with `npm run tauri dev`).");
    if (!live) {
      if (await swapToPrepared(track, aim, token)) return;
      audio.pause(); // the last song stops now, not when this one is found
      loadedId = null;
      // Pressing Next several times quickly shouldn't ask YouTube about every song on the way.
      const quick = Date.now() - lastLoad < 700;
      lastLoad = Date.now();
      if (quick) await new Promise((r) => setTimeout(r, 300));
      if (token !== loadToken) return;
    }
    if (prepared && !isReady(upcoming())) dropPrepared();
    let source: Source | null;
    try {
      source = await findSource(track, playId, firstClient, token);
    } catch (e) {
      if (playId === track.id || BLOCKED.test(String(e)) || token !== loadToken) throw e;
      videoFailed(track);
      if (live && !audio.error) {
        // The song itself never stopped, so it just goes on.
        target = null;
        return store.getState().patch({ buffering: false, playing: !audio.paused });
      }
      return void load(track, aim.at, aim.play, firstClient);
    }
    if (!source || token !== loadToken) return; // the user already picked another song
    if (source.kind === "stream" && source.client !== preferred && AUDIO_CLIENTS[source.client] !== "IOS") { // that one has no Opus, so it only fills in
      preferred = source.client;
      localStorage.setItem(PREF_KEY, AUDIO_CLIENTS[source.client]);
    }
    const going = live && !audio.error;
    const at = going ? audio.currentTime : aim.at;
    const play = going ? !audio.paused : aim.play;
    target = null;
    took(track, playId, source);
    audio.src = source.src;
    audio.playbackRate = useSpeed.getState().rate;
    if (at > 0) audio.currentTime = at;
    if (play) await audio.play();
    failures = 0;
  } catch (e) {
    if (token !== loadToken) return;
    if ((e as Error)?.name === "AbortError") return; // paused before the first sound
    target = null;
    const msg = e instanceof Error ? e.message : String(e);
    failed(track, msg, troubleOf(msg, useNet.getState().online, useSettings.getState().offline), aim.play);
  }
}

// ---- when a song won't play --------------------------------------------------

/** Songs that play without the internet: files of yours, downloads, and songs kept from last time. */
export const isHere = (t: Track) => isLocalId(t.id) || isSaved(t.id) || !!savedVideo(t.id);

let waiting: { id: string; play: boolean } | null = null; // starts by itself once the internet is back
let retryTimer = 0;

function failed(track: Track, msg: string, trouble: Trouble, wanted: boolean) {
  store.getState().patch({ error: msg, trouble, buffering: false, playing: false });
  const s = store.getState();
  clearTimeout(retryTimer);
  if (trouble === "offline" || trouble === "mode") {
    // About the connection, not this song: going on would only fail again, unless a later song is on this PC.
    failures = 0;
    waiting = trouble === "offline" ? { id: track.id, play: wanted } : null;
    // Windows doesn't always notice that the internet is back, so look now and then too.
    if (waiting && useNet.getState().online) retryTimer = window.setTimeout(comeBack, 20_000);
    const here = nextThat(s.queue, s.index, false, isHere);
    toast(TROUBLES[trouble].title, here > 0 ? { label: "Play what's on this PC", run: () => store.getState().playAt(here) } : undefined);
    return;
  }
  if (trouble === "blocked") {
    // The music goes on with what is on this PC.
    const here = wanted && s.repeat !== "one" ? nextThat(s.queue, s.index, s.repeat === "all", (t) => isHere(t) && !skipLocal.has(t.id)) : -1; // not a file that just wouldn't open
    const { until } = useRest.getState();
    if (here < 0) return toast(`${TROUBLES.blocked.title}. ${until ? `Kairos tries again by itself at ${clock(until)}.` : "Try again later."}`);
    toast(`${TROUBLES.blocked.title}, so the songs on this PC play for now.`);
    return s.playAt(here);
  }
  // Go on past a broken song, but stop after 3 in a row so we don't race through the queue.
  const more = s.repeat !== "one" && (s.index < s.queue.length - 1 || (s.repeat === "all" && s.queue.length > 1));
  if (wanted && more && ++failures < 3) {
    const token = loadToken;
    toast(`“${track.title}” can't be played. Going on to the next song.`);
    setTimeout(() => token === loadToken && store.getState().next(), 1500);
  } else toast(failures >= 3 ? "Three songs in a row wouldn't play, so Kairos stopped here." : `“${track.title}” can't be played.`);
  if (failures >= 3) failures = 0;
}

/** Tries the song again that was waiting for the internet. */
function comeBack() {
  const cur = store.getState().current();
  if (!waiting || !cur || cur.id !== waiting.id || store.getState().trouble !== "offline") return void (waiting = null);
  const { play } = waiting;
  waiting = null;
  void load(cur, store.getState().position, play);
}
useNet.subscribe((n, was) => {
  if (n.online && !was.online) setTimeout(comeBack, 800); // the connection needs a moment
});
useSettings.subscribe((s, was) => {
  const { trouble, position } = store.getState();
  const cur = store.getState().current();
  if (was.offline && !s.offline && trouble === "mode" && cur) void load(cur, position, true);
});

// The song that YouTube held back is made ready again. It waits for you, as that can be hours later.
onAwake(() => setTimeout(async () => {
  const cur = store.getState().current();
  if (!cur || store.getState().trouble !== "blocked") return;
  await load(cur, store.getState().position, false);
  if (loadedId === cur.id && !store.getState().trouble) toast("YouTube is answering again", { label: "Play", run: tryAgain });
}, 500));

export function tryAgain() {
  endRest();
  const cur = store.getState().current();
  if (cur) void load(cur, store.getState().position, true);
}

// ---- controls the UI calls -------------------------------------------------

export function toggle() {
  const s = store.getState();
  const cur = s.current();
  if (!cur) return startSomething();
  if (room.tap()) return;
  // Still on its way: it starts, or waits, when it's here.
  if (target && !target.live) {
    target.play = !target.play;
    return s.patch({ playing: target.play });
  }
  // Reload if nothing is loaded yet, or the last attempt ended in an error
  // (an <audio> element in an error state ignores play()).
  if (loadedId !== cur.id || audio.error) {
    void load(cur, s.position);
    return;
  }
  if (audio.paused) void audio.play().catch(() => undefined);
  else audio.pause();
}

export function pauseNow() {
  if (target && !target.live) {
    target.play = false;
    store.getState().patch({ playing: false });
  } else audio.pause();
}

export function seek(t: number) {
  if (!isFinite(t) || room.tap()) return;
  const dur = (between() ? 0 : audio.duration) || store.getState().duration;
  const to = Math.max(0, Math.min(t, dur ? dur - 0.25 : t));
  if (target && !target.live) target.at = to;
  else if (loadedId) audio.currentTime = to;
  store.getState().patch({ position: to });
}

export const seekBy = (d: number) => seek((loadedId && !between() ? audio.currentTime : store.getState().position) + d);

/** Play with nothing picked yet: on from what you played last, or your liked songs mixed. */
export function startSomething() {
  const { history, liked } = useLibrary.getState();
  const can = (list: Track[]) => (cutOff() ? list.filter(isHere) : list);
  const [recent, likes] = [can(history), can(liked)];
  if (recent.length) store.getState().playList(recent, 0, { radio: true });
  else if (likes.length) store.getState().playList(likes, Math.floor(Math.random() * likes.length), { shuffle: true });
  else document.getElementById("search")?.focus();
}

/** Whether similar songs may follow the last one. */
const mayGoOn = () => {
  const s = store.getState();
  return !cutOff() && (s.radio || useSettings.getState().autoplay) && s.queue.some((t) => !isLocalId(t.id));
};

let saidHere = false;
/** Goes to the next song: when the queue runs out it waits for similar ones, and without internet it passes over songs that can't play. */
async function moveOn(auto: boolean) {
  const s = store.getState();
  if (s.finding || !s.queue.length) return;
  if (cutOff() && !(auto && s.repeat === "one")) {
    const here = nextThat(s.queue, s.index, s.repeat === "all", isHere);
    if (here >= 0 && here !== s.index) {
      if (!isHere(s.queue[(s.index + 1) % s.queue.length]) && !saidHere) toast("No internet, so Kairos goes on to the songs that are on this PC.");
      saidHere = true;
      return s.playAt(here);
    }
  } else if (s.next(auto)) return;
  if (mayGoOn()) {
    s.patch({ finding: true, ...(auto && { playing: false, buffering: true }) });
    await topUpRadio(true);
    const now = store.getState();
    if (now.seq !== s.seq) return; // you picked something else meanwhile
    now.patch({ finding: false, ...(auto && { buffering: false }) });
    if (now.next(auto)) return;
  }
  // Nothing more to play. The song that is on goes on, or it was the last one.
  if (auto) {
    store.getState().patch({ playing: false, position: 0, ended: true });
    if (!store.getState().nowOpen) toast("That was the last song.", { label: "Play again", run: () => store.getState().playAt(0) });
  } else toast(cutOff() ? "Nothing after this is on this PC." : "This is the last song.", cutOff() ? undefined : { label: "Play similar songs", run: goOnSimilar });
}

/** From the last song on, similar ones. */
export function goOnSimilar() {
  const { ended, patch } = store.getState();
  patch({ radio: true });
  void moveOn(ended);
}

export const next = () => void (room.skip(true) || moveOn(false));

export const prev = () => void (room.skip(false) || store.getState().prev());

// ---- sleep timer and playback speed --------------------------------------

/** The sleep timer: a time to stop at (ms since 1970), or stop when this song ends. */
export const useSleep = create<{ at: number | null; endOfSong: boolean }>(() => ({ at: null, endOfSong: false }));
export const useSpeed = create<{ rate: number; pitch: boolean }>(() => ({ rate: 1, pitch: false })); // pitch: it goes up and down with the speed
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

export function setPitch(pitch: boolean) {
  for (const el of players) el.preservesPitch = !pitch;
  useSpeed.setState({ pitch });
}

/** Called a few times a second: fades out, then pauses, when the sleep timer runs out. */
function checkSleep() {
  const { at } = useSleep.getState();
  if (!at) return;
  const left = at - Date.now();
  if (left <= 0) {
    pauseNow();
    useSleep.setState({ at: null });
    applyVolume();
    toast("Sleep timer: paused");
  } else if (left < FADE_MS) applyVolume();
}

/** The element playing now, for the visualiser (Web Audio). */
export const audioElement = () => audio;

// ---- reacting to the store -------------------------------------------------

const sameAlbum = (a?: Track, b?: Track) => !!a && !!b && (a.id === b.id || (!!a.album?.name && a.album.name === b.album?.name));

/** Crossfade: how many seconds the next song may sound over the end of this one. Songs of one album run on by themselves. */
function seam(): number {
  const secs = useSettings.getState().fade;
  const nxt = upcoming();
  if (!secs || !nxt || room.guest || useVideo.getState().on || useSleep.getState().endOfSong || !isFinite(audio.duration) || sameAlbum(store.getState().current(), nxt)) return 0;
  return Math.min(secs, audio.duration / 3, (nxt.duration || Infinity) / 3); // a short clip isn't mostly fade
}

/** 1, and down to 0 in the last seconds of the sleep timer. */
export function sleepFade(): number {
  const { at } = useSleep.getState();
  return at ? Math.min(1, (at - Date.now()) / FADE_MS) : 1;
}

const leftOf = (el: HTMLAudioElement) => (el.duration - el.currentTime) / (el.playbackRate || 1);
// timeupdate comes about 4 times a second, which you would hear as steps.
setInterval(() => {
  if (leaving) return leaving.el.ended || !(leftOf(leaving.el) > 0.02) ? endLeaving() : applyVolume();
  if (!useSettings.getState().fade || audio.paused || between()) return;
  const left = leftOf(audio), most = seam();
  // A next song that isn't here yet starts later, or right after this one.
  if (!most || !(left <= most) || left < 0.3 || !isReady(upcoming()) || prepared!.el.readyState < 3) return;
  crossing = left;
  void moveOn(true).finally(() => (crossing = 0));
}, 40);

function applyVolume() {
  const { volume, muted } = store.getState();
  const fade = sleepFade();
  // Ears hear loudness on a curve, so squaring makes the slider feel even.
  const v = muted ? 0 : volume * volume * Math.max(0, Math.min(1, fade));
  // While two songs sound, they go along a quarter circle: together they stay as loud as one.
  const gone = leaving ? Math.max(0, Math.min(1, 1 - leftOf(leaving.el) / leaving.secs || 0)) * (Math.PI / 2) : 0;
  for (const el of players) el.volume = !leaving ? v : v * (el === leaving.el ? Math.cos(gone) : Math.sin(gone));
}

let topping: Promise<void> | null = null;
/** Adds similar songs when the queue is nearly through. `now`: also when Autoplay is off, as you asked for more. */
function topUpRadio(now = false): Promise<void> {
  const s = store.getState();
  const more = now || s.radio || (useSettings.getState().autoplay && s.repeat === "off");
  if (topping) return topping;
  if (room.guest) return Promise.resolve();
  if (!more || !s.queue.length || s.index < s.queue.length - 3 || cutOff()) return Promise.resolve();
  // Radio needs a YouTube song to start from; files from this PC can't seed it. When the last song
  // brings nothing new, the ones before it are asked.
  const seeds = [...s.queue].reverse().filter((t) => !isLocalId(t.id)).slice(0, 3);
  topping = (async () => {
    for (const seed of seeds) {
      const had = store.getState().queue;
      try {
        const found = await upNext(await yt(), seed.id);
        if (store.getState().queue !== had && !store.getState().queue.some((t) => t.id === seed.id)) return; // another queue by now
        store.getState().extend(found);
      } catch {
        return; // Radio is a bonus; if it fails the queue simply ends.
      }
      if (store.getState().queue.length > had.length) return;
    }
  })().finally(() => (topping = null));
  return topping;
}

function prefetchNext() {
  const s = store.getState();
  const nxt = s.queue[s.index + 1];
  if (!nxt || isLocalId(nxt.id)) return;
  void lyricsPlan(nxt).load().catch(() => undefined); // so its lyrics are there from the first line
  if (nxt.thumb) new Image().src = playerCover(nxt.thumb)!; // and its cover
  // In Video mode the next song's video is found now, so it starts as a video.
  if (useVideo.getState().on) void videoFor(nxt).then((id) => link(id || nxt.id, preferred)).catch(() => undefined);
  else if (!isSaved(nxt.id)) void link(nxt.id, preferred).catch(() => undefined);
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
    mutePaused = false;
    waiting = null;
    if (cur) {
      void load(cur, 0);
      if (useVideo.getState().on) void ensureVideo(cur);
    }
    else {
      loadToken++;
      target = null;
      audio.pause();
    }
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

/** Seconds of sound already here after `t`; plenty when it reaches the end. */
function loadedAhead(t: number): number {
  const b = audio.buffered;
  for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) >= t) return b.end(i) >= audio.duration - 1 ? Infinity : b.end(i) - t;
  return 0;
}

let lastPos = 0;
on("timeupdate", () => {
  const t = audio.currentTime;
  // Get the next song ready in the other element: as soon as this one has enough loaded, or 20 s before its end.
  if (!isReady(upcoming()) && ((audio.duration - t < 20 && audio.duration > 25) || (useSettings.getState().prefetch && t > 5 && loadedAhead(t) > 25))) void prepareNext();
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
  store.getState().patch({ playing: true, ended: false });
});
on("pause", () => (endLeaving(), store.getState().patch({ playing: false })));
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
  if (room.guest) return store.getState().patch({ playing: false }); // the host's next song is on its way
  void moveOn(true);
});
on("error", () => {
  const cur = store.getState().current();
  if (!cur || !loadedId || target) return;
  if (playingFile) {
    return failed(cur, audio.error?.message || "The file couldn't be read.", "file", true);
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
    forgetLink(loadedPlayId ?? cur.id, loadedClient);
    const at = audio.currentTime || store.getState().position;
    void load(cur, at, true, (loadedClient + 1) % AUDIO_CLIENTS.length);
    return;
  }
  failed(cur, audio.error?.message || "YouTube stopped sending this song.", troubleOf("refused", useNet.getState().online, useSettings.getState().offline), false);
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
  ms.setActionHandler("pause", () => room.tap() || pauseNow());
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
