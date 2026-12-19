// One-file backup of your library and settings, like the Android app's.
// Restore only adds: nothing you have now is removed or replaced.

import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useLibrary } from "./store";
import { useSettings } from "../theme/settings";

const FORMAT = "kairos-desktop-backup";

export async function backUp(): Promise<string | null> {
  const day = new Date().toISOString().slice(0, 10);
  const path = await save({ defaultPath: `Kairos backup ${day}.json`, filters: [{ name: "Kairos backup", extensions: ["json"] }] });
  if (!path) return null;
  const { liked, playlists, history, saved, plays, known } = useLibrary.getState();
  const { theme, followArt, blur, lyricsSize } = useSettings.getState();
  const data = { format: FORMAT, version: 1, created: new Date().toISOString(), library: { liked, playlists, history, saved, plays, known }, settings: { theme, followArt, blur, lyricsSize } };
  await invoke("backup_write", { path, contents: JSON.stringify(data) });
  return path;
}

export type RestoreResult = { liked: number; playlists: number; saved: number; plays: number; settings: boolean };

export async function restore(withSettings: (has: boolean) => boolean): Promise<RestoreResult | null> {
  const path = await open({ multiple: false, directory: false, filters: [{ name: "Kairos backup", extensions: ["json"] }] });
  if (!path || Array.isArray(path)) return null;
  const text = await invoke<string>("backup_read", { path });
  let data: { format?: string; library?: Record<string, unknown>; settings?: Record<string, unknown> };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Kairos backup.");
  }
  if (data?.format !== FORMAT || typeof data.library !== "object") throw new Error("That file isn't a Kairos backup.");
  const added = useLibrary.getState().mergeBackup(data.library as never);
  let settings = false;
  if (data.settings && withSettings(true)) {
    const s = data.settings;
    const pick = <T,>(v: unknown, ok: readonly T[]) => (ok.includes(v as T) ? (v as T) : undefined);
    useSettings.getState().set({
      ...(pick(s.theme, ["dark", "light", "black"] as const) && { theme: pick(s.theme, ["dark", "light", "black"] as const) }),
      ...(typeof s.followArt === "boolean" && { followArt: s.followArt }),
      ...(pick(s.blur, ["soft", "strong", "off"] as const) && { blur: pick(s.blur, ["soft", "strong", "off"] as const) }),
      ...(pick(s.lyricsSize, ["s", "m", "l"] as const) && { lyricsSize: pick(s.lyricsSize, ["s", "m", "l"] as const) }),
    });
    settings = true;
  }
  return { ...added, settings };
}
