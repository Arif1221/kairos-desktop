// Music files on this PC, from folders the user adds. Rust (src-tauri/src/local.rs)
// scans the folders and plays the files; this store keeps the list for the UI.

import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "../yt/types";
import { inTauri } from "../lib/http";

type Scanned = { id: string; title: string; artist: string | null; album: string | null; duration: number; cover: boolean; path: string };

type LocalFiles = {
  folders: string[];
  songs: Track[];
  scanning: boolean;
  scannedAt: number;
};

export const useLocalFiles = create<LocalFiles>()(
  persist(() => ({ folders: [], songs: [], scanning: false, scannedAt: 0 }) as LocalFiles, {
    name: "kairos.localfiles.v1",
    partialize: (s) => ({ folders: s.folders, songs: s.songs, scannedAt: s.scannedAt }),
  }),
);

/** Ids of songs from this PC look like "lf" + 16 hex digits; YouTube ids are 11 characters. */
export const isLocalId = (id: string) => /^lf[0-9a-f]{16}$/.test(id);

/** Address the <audio> element and <img> use for a file on this PC. */
export function localUrl(kind: "local" | "cover", id: string): string {
  return `${convertFileSrc("", "stream")}${kind}/${id}`;
}

function toTrack(s: Scanned): Track {
  return {
    id: s.id,
    title: s.title,
    artists: [{ name: s.artist ?? "Unknown artist" }],
    album: s.album ? { name: s.album } : undefined,
    duration: s.duration || undefined,
    thumb: s.cover ? localUrl("cover", s.id) : undefined,
  };
}

export async function scan(): Promise<number> {
  const { folders } = useLocalFiles.getState();
  if (!inTauri) return 0;
  useLocalFiles.setState({ scanning: true });
  try {
    const found = await invoke<Scanned[]>("local_scan", { folders });
    const songs = found.map(toTrack).sort((a, b) => a.title.localeCompare(b.title));
    useLocalFiles.setState({ songs, scannedAt: Date.now() });
    return songs.length;
  } finally {
    useLocalFiles.setState({ scanning: false });
  }
}

export async function addFolder(): Promise<boolean> {
  const picked = await open({ directory: true, multiple: true, title: "Add a music folder" });
  if (!picked) return false;
  const list = Array.isArray(picked) ? picked : [picked];
  useLocalFiles.setState((s) => ({ folders: [...new Set([...s.folders, ...list])] }));
  await scan();
  return true;
}

export async function removeFolder(folder: string) {
  useLocalFiles.setState((s) => ({ folders: s.folders.filter((f) => f !== folder) }));
  await scan();
}

// Rust forgets the list when the app closes, so scan again on start.
if (inTauri && useLocalFiles.getState().folders.length) void scan().catch(() => undefined);
