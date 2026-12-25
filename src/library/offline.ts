// Songs and videos kept on this PC. Downloads are normal music files in a folder of yours (Music\Kairos
// unless you pick another) with their title, cover and lyrics inside; they stay until you remove them.
// The cache keeps songs you played, up to the size set in Settings (oldest dropped first).
// Rust keeps the files (src-tauri/src/files.rs and offline.rs); this store remembers which songs they
// are, so they can be listed and played without the internet.

import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "../yt/types";
import { inTauri } from "../lib/http";
import { clock, isBlock, onAwake, resting, useRest } from "../lib/rest";
import { useSettings, type Quality } from "../theme/settings";
import { toast } from "../ui/toast";
import { isLocalId } from "./localFiles";

export type Saved = { track: Track; kind: "download" | "cache"; size: number; at: number; path?: string };
export type SavedVideo = { track: Track; vid: string; size: number; at: number; path: string };

/** What to make of a download, as picked in the sheet or in Settings. */
export type Want = { video: boolean; sound: Quality; height: number; cover: boolean; lyrics: boolean };
/** One download. A song and its video can both be downloaded, so the key says which. */
export type Job = { key: string; track: Track; want: Want };
export const jobKey = (id: string, video: boolean) => (video ? `${id}.v` : id);
export const wantNow = (): Want => {
  const s = useSettings.getState();
  return { video: s.dlVideo, sound: s.dlSound, height: s.dlHeight, cover: s.dlCover, lyrics: s.dlLyrics };
};

type Offline = {
  saved: Record<string, Saved>;
  videos: Record<string, SavedVideo>; // downloaded videos, by the song's id
  progress: Record<string, number>; // 0..1 while a download runs, by job key
  queue: Job[]; // running and waiting downloads
  failed: { job: Job; why: string }[];
  paused: boolean;
};

export const useOffline = create<Offline>()(
  persist(() => ({ saved: {}, videos: {}, progress: {}, queue: [], failed: [], paused: false }) as Offline, {
    name: "kairos.offline.v1",
    version: 1,
    partialize: ({ saved, videos, queue, failed, paused }) => ({ saved, videos, queue, failed, paused }), // the queue goes on after a restart
    // Before 0.5 the queue held plain songs.
    migrate: (old) => {
      const s = old as Omit<Offline, "queue" | "failed"> & { queue: (Job | Track)[]; failed: { job?: Job; track?: Track; why: string }[] };
      const job = (x: Job | Track): Job => ("want" in x ? x : { key: x.id, track: x, want: { ...wantNow(), video: false } });
      return { ...s, videos: s.videos ?? {}, queue: (s.queue ?? []).map(job), failed: (s.failed ?? []).map((f) => ({ job: job(f.job ?? f.track!), why: f.why })) };
    },
  }),
);

export const isSaved = (id: string) => !!useOffline.getState().saved[id];
export const isDownloaded = (id: string) => useOffline.getState().saved[id]?.kind === "download";

export function forgetSaved(id: string) {
  useOffline.setState((s) => {
    const saved = { ...s.saved };
    delete saved[id];
    return { saved };
  });
}

function record(track: Track, kind: Saved["kind"], size: number) {
  useOffline.setState((s) => ({ saved: { ...s.saved, [track.id]: { track, kind, size, at: Date.now() } } }));
}

const isWaiting = (key: string) => useOffline.getState().queue.some((j) => j.key === key);
export const savedVideo = (id: string): string | undefined => useOffline.getState().videos[id]?.vid;
const hasFile = (id: string, video: boolean) => (video ? !!savedVideo(id) : isDownloaded(id));

/** Songs from the list that this download would really fetch. */
export const missing = (tracks: Track[], video: boolean) =>
  tracks.filter((t, i) => !isLocalId(t.id) && !hasFile(t.id, video) && !isWaiting(jobKey(t.id, video)) && tracks.findIndex((x) => x.id === t.id) === i);

/** Adds songs to the download queue. */
export function download(tracks: Track[], want = wantNow()) {
  if (!inTauri) return;
  const fresh = missing(tracks, want.video);
  if (!fresh.length) return toast(tracks.some((t) => isWaiting(jobKey(t.id, want.video))) ? "Already in the download list" : "Already downloaded");
  const jobs = fresh.map((track): Job => ({ key: jobKey(track.id, want.video), track, want }));
  const keys = new Set(jobs.map((j) => j.key));
  useOffline.setState((s) => ({ queue: [...s.queue, ...jobs], failed: s.failed.filter((f) => !keys.has(f.job.key)) }));
  if (useOffline.getState().paused) return toast("Added. Downloads are paused.", { label: "Resume", run: () => pauseDownloads(false) });
  if (resting()) return toast(`Added. Downloads go on at ${clock(useRest.getState().until)}, as YouTube needs a break.`);
  toast(fresh.length === 1 ? `Downloading “${fresh[0].title}”` : `Downloading ${fresh.length} ${want.video ? "videos" : "songs"}`);
  pump();
}

export const NO_VIDEO = "This song has no video";
const running = new Set<string>();
let tally = { saved: 0, failed: 0, skipped: 0 };

/** Starts waiting downloads, up to the number that may run at once. */
function pump() {
  const { queue, paused } = useOffline.getState();
  for (const job of queue) {
    if (paused || resting() || running.size >= useSettings.getState().dlAtOnce) break;
    if (!running.has(job.key)) void work(job);
  }
}

async function work(job: Job) {
  const { key, track } = job;
  running.add(key);
  let held = false;
  const progress = (p: number) => isWaiting(key) && useOffline.setState((s) => ({ progress: { ...s.progress, [key]: p } }));
  progress(0);
  try {
    // Loaded here, not at the top: it needs the engine, which imports this file.
    const { fetchToFile } = await import("./fetchFile");
    const file = await fetchToFile(job, () => !isWaiting(key), progress);
    if (!isWaiting(key)) await invoke("offline_remove", { id: track.id, video: job.want.video }); // cancelled in the last moment
    else if (job.want.video) useOffline.setState((s) => ({ videos: { ...s.videos, [track.id]: { track, vid: file.vid!, size: file.size, at: Date.now(), path: file.path } } }));
    else useOffline.setState((s) => ({ saved: { ...s.saved, [track.id]: { track, kind: "download", size: file.size, at: Date.now(), path: file.path } } }));
    tally.saved++;
  } catch (e) {
    console.warn("[kairos] download failed", key, e);
    const said = e instanceof Error ? e.message : String(e);
    held = resting() && isBlock(said); // not this song's fault: it stays in the list
    if (!held && isWaiting(key) && said === NO_VIDEO) tally.skipped++;
    else if (!held && isWaiting(key)) {
      tally.failed++;
      const why = !navigator.onLine ? "No internet" : /not a bot|sign in|(403|429)|expired|refused/i.test(said) ? "YouTube wouldn't give this one" : said.slice(0, 160);
      useOffline.setState((s) => ({ failed: [...s.failed, { job, why }] }));
    }
  }
  running.delete(key);
  useOffline.setState((s) => {
    const progress = { ...s.progress };
    delete progress[key];
    return { progress, queue: held ? s.queue : s.queue.filter((x) => x.key !== key) };
  });
  if (!running.size && !useOffline.getState().queue.length) {
    const none = tally.skipped ? `${tally.skipped === 1 ? "1 song has" : `${tally.skipped} songs have`} no video` : "";
    if (none) toast(tally.saved ? `${tally.saved} downloaded. ${none}, so it was skipped.` : `${none}, so there was nothing to download.`);
    if (tally.failed) toast(tally.failed === 1 ? "One download didn't work" : `${tally.failed} downloads didn't work`);
    else if (tally.saved > 1 && !none) toast(`${tally.saved} downloads finished`);
    tally = { saved: 0, failed: 0, skipped: 0 };
  }
  pump();
}

onAwake(() => setTimeout(pump, 10_000)); // the song that plays and the open page go first

/** Pausing lets the ones that are running finish. */
export function pauseDownloads(paused: boolean) {
  useOffline.setState({ paused });
  if (!paused) pump();
}

export function cancelDownloads(keys: string[]) {
  const jobs = useOffline.getState().queue.filter((j) => keys.includes(j.key));
  useOffline.setState((s) => ({ queue: s.queue.filter((j) => !keys.includes(j.key)) }));
  for (const j of jobs) if (running.has(j.key)) void invoke("dl_abort", { id: j.track.id, video: j.want.video, stop: true }).catch(() => undefined);
}

export function retryDownloads(jobs: Job[]) {
  const keys = jobs.map((j) => j.key);
  useOffline.setState((s) => ({ failed: s.failed.filter((f) => !keys.includes(f.job.key)), queue: [...s.queue, ...jobs.filter((j) => !s.queue.some((x) => x.key === j.key))] }));
  pump();
}

/** Deletes songs from this PC. Gives the ones whose file couldn't be deleted. */
export async function removeSaved(ids: string[]): Promise<string[]> {
  cancelDownloads(ids);
  const stuck: string[] = [];
  for (const id of ids) {
    await invoke("offline_remove", { id }).then(() => forgetSaved(id), () => stuck.push(id));
  }
  if (stuck.length) toast(stuck.length === 1 ? "A file is in use, so it couldn't be deleted" : `${stuck.length} files are in use, so they couldn't be deleted`);
  return stuck;
}

export async function removeVideos(ids: string[]) {
  cancelDownloads(ids.map((id) => jobKey(id, true)));
  for (const id of ids) {
    try {
      await invoke("offline_remove", { id, video: true });
      useOffline.setState((s) => {
        const videos = { ...s.videos };
        delete videos[id];
        return { videos };
      });
    } catch {
      toast("That video is in use, so it couldn't be deleted");
    }
  }
}

export const showFile = (id: string, video: boolean) => invoke("dl_show", { id, video }).catch((e) => toast(String(e)));

/** After a song starts online, keep a copy in the cache (if the cache is on). */
export function keepForOffline(track: Track) {
  const mb = useSettings.getState().cacheMb;
  if (!inTauri || mb <= 0 || isSaved(track.id) || isWaiting(track.id)) return;
  invoke<number>("offline_save", { id: track.id, kind: "cache", cacheLimitMb: mb })
    .then((size) => {
      if (size > 0) record(track, "cache", size);
      void sync(); // the cache may have dropped older songs
    })
    .catch(() => undefined); // a cache miss is never worth a message
}

export async function clearCache() {
  await invoke("offline_clear_cache");
  await sync();
}

/** Makes the list match the files really on disk. */
export async function sync() {
  if (!inTauri) return;
  const from = Date.now(); // what is saved while Rust looks isn't in its list yet
  const files = await invoke<{ id: string; kind: "download" | "cache" | "video"; size: number }[]>("offline_list").catch(() => null);
  if (!files) return;
  const songs = new Map(files.filter((f) => f.kind !== "video").map((f) => [f.id, f]));
  const films = new Map(files.filter((f) => f.kind === "video").map((f) => [f.id, f]));
  useOffline.setState((s) => {
    const saved: Record<string, Saved> = {};
    for (const [id, v] of Object.entries(s.saved)) {
      const f = songs.get(id);
      if (v.at >= from) saved[id] = v;
      else if (f) saved[id] = { ...v, kind: f.kind === "cache" ? "cache" : "download", size: f.size || v.size };
    }
    const videos: Record<string, SavedVideo> = {};
    for (const [id, v] of Object.entries(s.videos)) {
      const f = films.get(id);
      if (v.at >= from) videos[id] = v;
      else if (f) videos[id] = { ...v, size: f.size || v.size };
    }
    return { saved, videos };
  });
}

if (inTauri) {
  void sync();
  if (useOffline.getState().queue.length) setTimeout(pump, 3000); // the app opens first
  useSettings.subscribe((s, old) => {
    if (s.dlAtOnce > old.dlAtOnce) pump();
  });
}

export function sizeText(bytes: number): string {
  if (bytes <= 0) return "0 MB";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}
