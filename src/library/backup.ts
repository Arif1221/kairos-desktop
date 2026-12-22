// One-file backup of your library and settings, like the Android app's.
// Restore only adds: nothing you have now is removed or replaced.

import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useLibrary } from "./store";
import { clean, useSettings, values } from "../theme/settings";
import { useLyricsPrefs } from "../lib/lyricsPrefs";

const FORMAT = "kairos-desktop-backup";

export async function backUp(): Promise<string | null> {
  const day = new Date().toISOString().slice(0, 10);
  const path = await save({ defaultPath: `Kairos backup ${day}.json`, filters: [{ name: "Kairos backup", extensions: ["json"] }] });
  if (!path) return null;
  const { liked, playlists, history, saved, plays, known } = useLibrary.getState();
  const { songs, custom } = useLyricsPrefs.getState();
  const data = { format: FORMAT, version: 1, created: new Date().toISOString(), library: { liked, playlists, history, saved, plays, known }, lyrics: { songs, custom }, settings: values() };
  await invoke("backup_write", { path, contents: JSON.stringify(data) });
  return path;
}

export type RestoreResult = { liked: number; playlists: number; saved: number; plays: number; settings: boolean };

export async function restore(withSettings: () => Promise<boolean>): Promise<RestoreResult | null> {
  const path = await open({ multiple: false, directory: false, filters: [{ name: "Kairos backup", extensions: ["json"] }] });
  if (!path || Array.isArray(path)) return null;
  const text = await invoke<string>("backup_read", { path });
  let data: { format?: string; library?: Record<string, unknown>; lyrics?: { custom?: unknown }; settings?: Record<string, unknown> };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Kairos backup.");
  }
  if (data?.format !== FORMAT || typeof data.library !== "object") throw new Error("That file isn't a Kairos backup.");
  const added = useLibrary.getState().mergeBackup(data.library as never);
  // Lyrics you wrote: add the ones you don't have here yet.
  const theirs = data.lyrics?.custom;
  if (theirs && typeof theirs === "object") {
    const ly = useLyricsPrefs.getState();
    for (const [id, text] of Object.entries(theirs as Record<string, unknown>)) {
      if (typeof text === "string" && text.length < 50_000 && !ly.custom[id]) ly.setCustom(id, text);
    }
  }
  let settings = false;
  if (data.settings && typeof data.settings === "object" && (await withSettings())) {
    useSettings.getState().set(clean(data.settings));
    settings = true;
  }
  return { ...added, settings };
}
