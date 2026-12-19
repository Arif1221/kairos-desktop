// Songs saved on this PC. Downloads stay until you remove them; the cache keeps
// songs you played, up to the size set in Settings (oldest dropped first).
// The files are kept by Rust (src-tauri/src/offline.rs); this store remembers
// which songs they are, so they can be listed and played without the internet.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "../yt/types";
import { inTauri } from "../lib/http";
import { useSettings } from "../theme/settings";
import { toast } from "../ui/toast";
import { isLocalId } from "./localFiles";

export type Saved = { track: Track; kind: "download" | "cache"; size: number; at: number };

type Offline = {
  saved: Record<string, Saved>;
  progress: Record<string, number>; // 0..1 while a download runs
  queue: string[]; // ids waiting to download
};

export const useOffline = create<Offline>()(
  persist(() => ({ saved: {}, progress: {}, queue: [] }) as Offline, {
    name: "kairos.offline.v1",
    partialize: (s) => ({ saved: s.saved }),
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

const waiting = new Map<string, Track>();
let running = false;

/** Adds songs to the download queue; they download one at a time. */
export function download(tracks: Track[]) {
  if (!inTauri) return;
  // Files from this PC's music folders are already here.
  const fresh = tracks.filter((t) => !isLocalId(t.id) && !isDownloaded(t.id) && !waiting.has(t.id));
  if (!fresh.length) {
    toast("Already downloaded");
    return;
  }
  for (const t of fresh) waiting.set(t.id, t);
  useOffline.setState({ queue: [...waiting.keys()] });
  toast(fresh.length === 1 ? `Downloading “${fresh[0].title}”` : `Downloading ${fresh.length} songs`);
  void run();
}

async function run() {
  if (running) return;
  running = true;
  // Loaded here, not at the top: the engine imports this file too.
  const { ensureRegistered } = await import("../player/engine");
  let failed = 0;
  while (waiting.size) {
    const [id, t] = waiting.entries().next().value as [string, Track];
    useOffline.setState((s) => ({ progress: { ...s.progress, [id]: 0 } }));
    try {
      // A cached song is just moved to downloads; anything else needs a link first.
      if (useOffline.getState().saved[id]?.kind !== "cache") await ensureRegistered(t);
      const size = await invoke<number>("offline_save", { id, kind: "download", cacheLimitMb: 0 });
      record(t, "download", size);
    } catch (e) {
      failed++;
      console.warn("[kairos] download failed", id, e);
    }
    waiting.delete(id);
    useOffline.setState((s) => {
      const progress = { ...s.progress };
      delete progress[id];
      return { progress, queue: [...waiting.keys()] };
    });
  }
  running = false;
  if (failed) toast(failed === 1 ? "One song couldn't be downloaded" : `${failed} songs couldn't be downloaded`);
}

export async function removeSaved(ids: string[]) {
  for (const id of ids) {
    waiting.delete(id);
    await invoke("offline_remove", { id }).catch(() => undefined);
    forgetSaved(id);
  }
  useOffline.setState({ queue: [...waiting.keys()] });
}

/** After a song starts online, keep a copy in the cache (if the cache is on). */
export function keepForOffline(track: Track) {
  const mb = useSettings.getState().cacheMb;
  if (!inTauri || mb <= 0 || isSaved(track.id) || waiting.has(track.id)) return;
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
  const files = await invoke<{ id: string; kind: "download" | "cache"; size: number }[]>("offline_list").catch(() => null);
  if (!files) return;
  const onDisk = new Map(files.map((f) => [f.id, f]));
  useOffline.setState((s) => {
    const saved: Record<string, Saved> = {};
    for (const [id, v] of Object.entries(s.saved)) {
      const f = onDisk.get(id);
      if (f) saved[id] = { ...v, kind: f.kind, size: f.size };
    }
    return { saved };
  });
}

if (inTauri) {
  void sync();
  void listen<{ id: string; done: number; total: number }>("offline-progress", (e) => {
    const { id, done, total } = e.payload;
    if (!waiting.has(id)) return; // cache saves run quietly
    useOffline.setState((s) => ({ progress: { ...s.progress, [id]: total ? done / total : 0 } }));
  });
}

export function sizeText(bytes: number): string {
  if (bytes <= 0) return "0 MB";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}
