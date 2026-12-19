// Your library: liked songs, your own playlists and recently played.
// Saved in the app's local storage on your PC; nothing is uploaded.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "../yt/types";
import { uid } from "../lib/format";

export type LocalPlaylist = { id: string; name: string; tracks: Track[]; created: number };

type Library = {
  liked: Track[];
  playlists: LocalPlaylist[];
  history: Track[];
  isLiked: (id: string) => boolean;
  toggleLike: (t: Track) => void;
  createPlaylist: (name: string, first?: Track) => string;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (id: string, t: Track) => boolean;
  removeFromPlaylist: (id: string, index: number) => void;
  pushHistory: (t: Track) => void;
  clearHistory: () => void;
};

export const useLibrary = create<Library>()(
  persist(
    (set, get) => ({
      liked: [],
      playlists: [],
      history: [],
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
      addToPlaylist: (id, t) => {
        const p = get().playlists.find((x) => x.id === id);
        if (!p || p.tracks.some((x) => x.id === t.id)) return false;
        set((s) => ({ playlists: s.playlists.map((x) => (x.id === id ? { ...x, tracks: [...x.tracks, t] } : x)) }));
        return true;
      },
      removeFromPlaylist: (id, index) =>
        set((s) => ({
          playlists: s.playlists.map((x) => (x.id === id ? { ...x, tracks: x.tracks.filter((_, i) => i !== index) } : x)),
        })),
      pushHistory: (t) => set((s) => ({ history: [t, ...s.history.filter((x) => x.id !== t.id)].slice(0, 200) })),
      clearHistory: () => set({ history: [] }),
    }),
    { name: "kairos.library", partialize: ({ liked, playlists, history }) => ({ liked, playlists, history }) },
  ),
);
