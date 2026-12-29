// One-file backup of your library and settings, like the Android app's.
// Restore only adds: nothing you have now is removed or replaced.

import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useLibrary } from "./store";
import { clean, useSettings, values } from "../theme/settings";
import { useLyricsPrefs } from "../lib/lyricsPrefs";
import { inTauri } from "../lib/http";
import { useSound } from "../player/sound";
import { cleanMood, isCurve } from "../player/sounds";
import { mergeVideos, useVideo } from "../player/engine";

const FORMAT = "kairos-desktop-backup";
const FILES = [{ name: "Kairos backup", extensions: ["json"] }];

export type Backup = {
  created: string;
  library: Record<string, unknown>;
  lyrics?: { custom?: unknown };
  videos?: Record<string, unknown>;
  sound?: Record<string, unknown>;
  settings?: Record<string, unknown>;
};

const today = () => new Date().toLocaleDateString("en-CA"); // 2026-12-23, in local time

function contents(): string {
  const { liked, playlists, history, saved, plays, known } = useLibrary.getState();
  const { songs, custom } = useLyricsPrefs.getState();
  const { set: _, ...sound } = useSound.getState();
  const videos = Object.fromEntries(Object.entries(useVideo.getState().map).filter(([, v]) => v));
  return JSON.stringify({
    format: FORMAT, version: 2, created: new Date().toISOString(),
    library: { liked, playlists, history, saved, plays, known }, lyrics: { songs, custom }, videos, sound, settings: values(),
  });
}

export async function backUp(): Promise<string | null> {
  const path = await save({ defaultPath: `Kairos backup ${today()}.json`, filters: FILES });
  if (!path) return null;
  await invoke("backup_write", { path, contents: contents() });
  return path;
}

// ---- automatic backups: Documents\Kairos backups, the last 10 ----------------------

const LAST = "kairos.autoBackup";
export const lastAuto = () => Number(localStorage.getItem(LAST)) || 0;
export type Found = { path: string; name: string; size: number; at: number };
export const autoBackups = () => (inTauri ? invoke<Found[]>("backup_list") : Promise.resolve([]));

const isEmpty = () => {
  const l = useLibrary.getState();
  return !l.liked.length && !l.playlists.length && !l.saved.length && !l.plays.length;
};

export async function autoBackup(force = false) {
  const every = { off: Infinity, daily: 1, weekly: 7 }[useSettings.getState().autoBackup] * 86_400_000;
  // An empty library would only push the good backups out.
  if (!inTauri || (!force && (Date.now() - lastAuto() < every || !isFinite(every))) || isEmpty()) return;
  await invoke("backup_auto", { day: today(), contents: contents() });
  localStorage.setItem(LAST, String(Date.now()));
}

if (inTauri) {
  const check = () => void autoBackup().catch((e) => console.warn("[kairos] automatic backup failed", e));
  setTimeout(check, 60_000); // not while the app is opening
  setInterval(check, 3_600_000);
}

// ---- restoring --------------------------------------------------------------------

/** Reads a backup file, or asks for one. Null when nothing was picked. */
export async function readBackup(path?: string): Promise<Backup | null> {
  path ??= (await open({ multiple: false, directory: false, filters: FILES })) ?? undefined;
  if (!path) return null;
  const text = await invoke<string>("backup_read", { path });
  let data: (Backup & { format?: string }) | null = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* said below */
  }
  if (data?.format !== FORMAT || !data.library || typeof data.library !== "object") throw new Error("That file isn't a Kairos backup.");
  return data;
}

/** What a backup holds, to look at before restoring. */
export function describe(b: Backup): [number, string][] {
  const n = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return [[n(b.library.liked), "liked songs"], [n(b.library.playlists), "playlists"], [n(b.library.saved), "saved albums and artists"], [n(b.library.plays), "plays"]];
}

export type RestoreResult = { liked: number; playlists: number; saved: number; plays: number };

export function restoreFrom(data: Backup, withSettings: boolean): RestoreResult {
  const added = useLibrary.getState().mergeBackup(data.library as never);
  // Lyrics you wrote: add the ones you don't have here yet.
  const theirs = data.lyrics?.custom;
  if (theirs && typeof theirs === "object") {
    const ly = useLyricsPrefs.getState();
    for (const [id, text] of Object.entries(theirs as Record<string, unknown>)) {
      if (typeof text === "string" && text.length < 50_000 && !ly.custom[id]) ly.setCustom(id, text);
    }
  }
  if (data.videos && typeof data.videos === "object") mergeVideos(data.videos);
  if (withSettings && data.settings && typeof data.settings === "object") {
    const s = clean(data.settings);
    delete s.dlFolder; // a folder of the PC the backup came from
    useSettings.getState().set(s);
    const { on, preset, gains, bass, level } = (data.sound ?? {}) as Partial<ReturnType<typeof useSound.getState>>;
    if (isCurve(gains)) {
      useSound.getState().set({ on: !!on, preset: String(preset), gains, bass: Number.isFinite(bass) ? Math.max(0, Math.min(12, bass!)) : 0, level: !!level });
    }
    if (data.sound) {
      const theirs = cleanMood(data.sound), { mine, mixes, set } = useSound.getState();
      set({ own: null, ...theirs, mine: { ...theirs.mine, ...mine }, mixes: { ...theirs.mixes, ...mixes } }); // what you saved here stays
    }
  }
  return added;
}
