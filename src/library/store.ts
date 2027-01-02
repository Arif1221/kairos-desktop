// Your library: liked songs, your own playlists and recently played.
// Saved in the app's local storage on your PC; nothing is uploaded.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "../yt/types";
import { uid } from "../lib/format";

export type LocalPlaylist = { id: string; name: string; tracks: Track[]; created: number; pinned?: boolean };
/** An album, online playlist or artist you saved from its page. */
export type SavedItem = { kind: "album" | "playlist" | "artist"; id: string; title: string; subtitle?: string; thumb?: string; at: number; list?: string };
/** An album saved here and the same one from your phone have different ids, but one list of songs. */
const sameItem = (a: Omit<SavedItem, "at">, b: Omit<SavedItem, "at">) => a.kind === b.kind && (a.id === b.id || (a.kind === "album" && (a.list ?? a.id) === (b.list ?? b.id)));
/** One listen: which song and when (ms). Kept for stats and auto playlists. */
export type Play = { id: string; at: number };
export type SortBy = "title" | "artist" | "album" | "shuffle" | "reverse";

type Library = {
  liked: Track[];
  playlists: LocalPlaylist[];
  history: Track[];
  saved: SavedItem[];
  plays: Play[];
  known: Record<string, Track>; // the songs that plays point to
  isLiked: (id: string) => boolean;
  toggleLike: (t: Track) => void;
  createPlaylist: (name: string, first?: Track) => string;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  pinPlaylist: (id: string) => void; // or unpin it
  setLiked: (tracks: Track[]) => void;
  addToPlaylist: (id: string, t: Track) => boolean;
  pushHistory: (t: Track) => void;
  clearHistory: () => void;
  forgetPlays: () => void; // also empties Stats and what Home learned
  isSaved: (item: Omit<SavedItem, "at">) => boolean;
  toggleSaved: (item: Omit<SavedItem, "at">) => boolean;
  saveAsPlaylist: (name: string, tracks: Track[]) => string;
  setTracks: (id: string, tracks: Track[]) => void;
  sortPlaylist: (id: string, by: SortBy) => Track[] | null;
  removeDuplicates: (id: string) => number;
  duplicatePlaylist: (id: string) => string | null;
  mergeBackup: (b: Partial<Pick<Library, "liked" | "playlists" | "history" | "saved" | "plays" | "known">>) => { liked: number; playlists: number; saved: number; plays: number };
};

const MAX_PLAYS = 20000;
const MAX_KNOWN = 4000;

function sorted(tracks: Track[], by: SortBy): Track[] {
  const t = [...tracks];
  const key = (x: Track) =>
    (by === "title" ? x.title : by === "artist" ? x.artists.map((a) => a.name).join(", ") : x.album?.name ?? "").toLocaleLowerCase();
  if (by === "reverse") return t.reverse();
  if (by === "shuffle") {
    for (let i = t.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [t[i], t[j]] = [t[j], t[i]];
    }
    return t;
  }
  return t.sort((a, b) => key(a).localeCompare(key(b)));
}

export const useLibrary = create<Library>()(
  persist(
    (set, get) => ({
      liked: [],
      playlists: [],
      history: [],
      saved: [],
      plays: [],
      known: {},
      isLiked: (id) => get().liked.some((t) => t.id === id),
      toggleLike: (t) =>
        set((s) => ({
          liked: s.liked.some((x) => x.id === t.id) ? s.liked.filter((x) => x.id !== t.id) : [t, ...s.liked],
        })),
      createPlaylist: (name, first) => {
        const id = uid();
        set((s) => ({
          playlists: [...s.playlists, { id, name: name.trim() || "New playlist", tracks: first ? [first] : [], created: Date.now() }],
        }));
        return id;
      },
      renamePlaylist: (id, name) =>
        set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)) })),
      deletePlaylist: (id) => set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) })),
      pinPlaylist: (id) => set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, pinned: !p.pinned } : p)) })),
      setLiked: (tracks) => set({ liked: tracks }),
      addToPlaylist: (id, t) => {
        const p = get().playlists.find((x) => x.id === id);
        if (!p || p.tracks.some((x) => x.id === t.id)) return false;
        set((s) => ({ playlists: s.playlists.map((x) => (x.id === id ? { ...x, tracks: [...x.tracks, t] } : x)) }));
        return true;
      },
      pushHistory: (t) =>
        set((s) => {
          const plays = [...s.plays, { id: t.id, at: Date.now() }].slice(-MAX_PLAYS);
          let known = { ...s.known, [t.id]: t };
          const ids = Object.keys(known);
          if (ids.length > MAX_KNOWN) {
            // Forget the songs that no remaining play points to.
            const used = new Set(plays.map((p) => p.id));
            known = Object.fromEntries(ids.filter((id) => used.has(id)).map((id) => [id, known[id]]));
          }
          return { history: [t, ...s.history.filter((x) => x.id !== t.id)].slice(0, 200), plays, known };
        }),
      clearHistory: () => set({ history: [] }),
      forgetPlays: () => set({ history: [], plays: [], known: {} }),
      isSaved: (item) => get().saved.some((x) => sameItem(x, item)),
      toggleSaved: (item) => {
        const had = get().isSaved(item);
        set((s) => ({
          saved: had ? s.saved.filter((x) => !sameItem(x, item)) : [{ ...item, at: Date.now() }, ...s.saved],
        }));
        return !had;
      },
      saveAsPlaylist: (name, tracks) => {
        const id = uid();
        const unique = tracks.filter((t, i) => tracks.findIndex((x) => x.id === t.id) === i);
        set((s) => ({ playlists: [...s.playlists, { id, name: name.trim() || "New playlist", tracks: unique, created: Date.now() }] }));
        return id;
      },
      setTracks: (id, tracks) => set((s) => ({ playlists: s.playlists.map((x) => (x.id === id ? { ...x, tracks } : x)) })),
      sortPlaylist: (id, by) => {
        const p = get().playlists.find((x) => x.id === id);
        if (!p) return null;
        get().setTracks(id, sorted(p.tracks, by));
        return p.tracks; // the old order, for Undo
      },
      removeDuplicates: (id) => {
        const p = get().playlists.find((x) => x.id === id);
        if (!p) return 0;
        const unique = p.tracks.filter((t, i) => p.tracks.findIndex((x) => x.id === t.id) === i);
        get().setTracks(id, unique);
        return p.tracks.length - unique.length;
      },
      duplicatePlaylist: (id) => {
        const p = get().playlists.find((x) => x.id === id);
        return p ? get().saveAsPlaylist(`${p.name} (copy)`, p.tracks) : null;
      },
      mergeBackup: (b) => {
        // Restore only adds: nothing you have now is removed or replaced.
        const s = get();
        const likedIds = new Set(s.liked.map((t) => t.id));
        const liked = (b.liked ?? []).filter((t) => t?.id && !likedIds.has(t.id));
        const plIds = new Set(s.playlists.map((p) => p.id));
        const playlists = (b.playlists ?? []).filter((p) => p?.id && Array.isArray(p.tracks) && !plIds.has(p.id));
        const savedKeys = new Set(s.saved.map((x) => `${x.kind}:${x.id}`));
        const saved = (b.saved ?? []).filter((x) => x?.id && !savedKeys.has(`${x.kind}:${x.id}`));
        const playKeys = new Set(s.plays.map((p) => `${p.id}@${p.at}`));
        const plays = (b.plays ?? []).filter((p) => p?.id && !playKeys.has(`${p.id}@${p.at}`));
        const histIds = new Set(s.history.map((t) => t.id));
        set({
          liked: [...s.liked, ...liked],
          playlists: [...s.playlists, ...playlists],
          saved: [...s.saved, ...saved],
          plays: [...s.plays, ...plays].sort((x, y) => x.at - y.at).slice(-MAX_PLAYS),
          known: { ...(b.known ?? {}), ...s.known },
          history: [...s.history, ...(b.history ?? []).filter((t) => t?.id && !histIds.has(t.id))].slice(0, 200),
        });
        return { liked: liked.length, playlists: playlists.length, saved: saved.length, plays: plays.length };
      },
    }),
    { name: "kairos.library", partialize: ({ liked, playlists, history, saved, plays, known }) => ({ liked, playlists, history, saved, plays, known }) },
  ),
);
