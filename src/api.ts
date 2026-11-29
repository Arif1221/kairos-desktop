// Typed client for the Vercel deployment.
//
// Catalogue, lyrics and the audio proxy are plain REST endpoints under
// /api (Vercel Serverless Functions, see api/). The library (likes,
// playlists, history, saved) lives in this browser's localStorage —
// there is no database in the Vercel build. Method names and response
// shapes match the old Spaces actions so App.tsx / player.tsx are
// unchanged apart from this file.

import type { CardItem, Library, LibraryTrack, Shelf, Track } from "./model";

export type SearchFilter = "all" | "songs" | "videos" | "albums" | "artists" | "playlists";

export interface TrackInput {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  thumb: string;
  durationSec: number | null;
}

export type { CardItem, Library, LibraryTrack, Shelf, Track };

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" && data.error ? data.error : `Request failed (${res.status})`,
    );
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Local library (localStorage)
// ---------------------------------------------------------------------------

const LIB_KEY = "ytm-kairos-library-v1";

interface PlaylistRow extends TrackInput {
  playlistId: number;
}

interface SavedRow {
  browseId: string;
  kind: "album" | "artist" | "playlist";
  title: string;
  subtitle: string;
  thumb: string;
}

interface LibraryStore {
  likes: TrackInput[];
  playlists: { id: number; name: string }[];
  playlistItems: PlaylistRow[];
  history: TrackInput[];
  saved: SavedRow[];
  nextPlaylistId: number;
}

function loadLibrary(): LibraryStore {
  try {
    const raw = localStorage.getItem(LIB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LibraryStore>;
      return {
        likes: Array.isArray(parsed.likes) ? parsed.likes : [],
        playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
        playlistItems: Array.isArray(parsed.playlistItems) ? parsed.playlistItems : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        saved: Array.isArray(parsed.saved) ? parsed.saved : [],
        nextPlaylistId:
          typeof parsed.nextPlaylistId === "number" ? parsed.nextPlaylistId : 1,
      };
    }
  } catch {
    // Corrupt store: start fresh.
  }
  return { likes: [], playlists: [], playlistItems: [], history: [], saved: [], nextPlaylistId: 1 };
}

function saveLibrary(store: LibraryStore): void {
  try {
    localStorage.setItem(LIB_KEY, JSON.stringify(store));
  } catch {
    // Storage full / unavailable: library just doesn't persist.
  }
}

function toLibrary(store: LibraryStore): Library {
  return {
    likes: store.likes,
    playlists: store.playlists.map((p) => ({
      id: p.id,
      name: p.name,
      count: store.playlistItems.filter((i) => i.playlistId === p.id).length,
    })),
    history: store.history,
    saved: store.saved,
  };
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export const api = {
  getHome: (args: { refresh?: boolean } = {}) =>
    fetchJson<{ shelves: Shelf[] }>(`/api/home${args.refresh ? "?refresh=1" : ""}`),

  getExplore: (args: { refresh?: boolean } = {}) =>
    fetchJson<{ shelves: Shelf[] }>(`/api/explore${args.refresh ? "?refresh=1" : ""}`),

  searchMusic: (args: { query: string; filter?: SearchFilter }) =>
    fetchJson<{ shelves: Shelf[] }>("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    }),

  getBrowse: (args: { browseId: string }) =>
    fetchJson<{
      header: { title: string; subtitle: string; description: string; thumb: string };
      shelves: Shelf[];
    }>(`/api/browse?browseId=${encodeURIComponent(args.browseId)}`),

  getUpNext: (args: { videoId: string }) =>
    fetchJson<{ tracks: Track[] }>(`/api/upnext?videoId=${encodeURIComponent(args.videoId)}`),

  getLyrics: (args: { title: string; artist?: string; durationSec?: number | null }) =>
    fetchJson<{ found: boolean; lines: { timeSec: number; text: string }[]; plain: string }>(
      "/api/lyrics",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      },
    ),

  /** The audio proxy: the browser plays this same-origin URL; the
   *  function resolves and streams the track's audio on demand. The
   *  duration is learned from the audio element itself. */
  getStream: async (args: { videoId: string }) => ({
    url: `/api/stream?videoId=${encodeURIComponent(args.videoId)}`,
    mimeType: "audio/mp4",
    durationSec: null as number | null,
  }),

  // -- Library (local) -------------------------------------------------------

  getLibrary: async (_args: Record<string, never> = {}) => toLibrary(loadLibrary()),

  toggleLike: async (args: { track: TrackInput }) => {
    const store = loadLibrary();
    const i = store.likes.findIndex((t) => t.videoId === args.track.videoId);
    if (i >= 0) {
      store.likes.splice(i, 1);
      saveLibrary(store);
      return { liked: false };
    }
    store.likes.unshift(args.track);
    saveLibrary(store);
    return { liked: true };
  },

  createPlaylist: async (args: { name: string }) => {
    const store = loadLibrary();
    const id = store.nextPlaylistId++;
    store.playlists.unshift({ id, name: args.name });
    saveLibrary(store);
    return { id };
  },

  deletePlaylist: async (args: { id: number }) => {
    const store = loadLibrary();
    store.playlists = store.playlists.filter((p) => p.id !== args.id);
    store.playlistItems = store.playlistItems.filter((i) => i.playlistId !== args.id);
    saveLibrary(store);
    return { ok: true as const };
  },

  getPlaylistItems: async (args: { id: number }) => ({
    items: loadLibrary().playlistItems.filter((i) => i.playlistId === args.id),
  }),

  addToPlaylist: async (args: { playlistId: number; track: TrackInput }) => {
    const store = loadLibrary();
    if (store.playlistItems.some((i) => i.playlistId === args.playlistId && i.videoId === args.track.videoId)) {
      return { added: false };
    }
    store.playlistItems.push({ ...args.track, playlistId: args.playlistId });
    saveLibrary(store);
    return { added: true };
  },

  removeFromPlaylist: async (args: { playlistId: number; videoId: string }) => {
    const store = loadLibrary();
    store.playlistItems = store.playlistItems.filter(
      (i) => !(i.playlistId === args.playlistId && i.videoId === args.videoId),
    );
    saveLibrary(store);
    return { ok: true as const };
  },

  toggleSave: async (args: SavedRow) => {
    const store = loadLibrary();
    const i = store.saved.findIndex((s) => s.browseId === args.browseId);
    if (i >= 0) {
      store.saved.splice(i, 1);
      saveLibrary(store);
      return { saved: false };
    }
    store.saved.unshift(args);
    saveLibrary(store);
    return { saved: true };
  },

  recordPlay: async (args: { track: TrackInput }) => {
    const store = loadLibrary();
    store.history = [
      args.track,
      ...store.history.filter((t) => t.videoId !== args.track.videoId),
    ].slice(0, 200);
    saveLibrary(store);
    return { ok: true as const };
  },

  clearHistory: async (_args: Record<string, never> = {}) => {
    const store = loadLibrary();
    store.history = [];
    saveLibrary(store);
    return { ok: true as const };
  },
};
