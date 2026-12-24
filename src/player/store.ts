// What's playing: the queue, the position in it, and the player's settings.
// engine.ts watches this store and does the actual audio work.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Track } from "../yt/types";
import { shuffleTracks } from "./shuffle";
import { useSettings } from "../theme/settings";
import type { Trouble } from "../lib/trouble";
import { calmStorage } from "./keep";

export type Repeat = "off" | "all" | "one";

type Player = {
  queue: Track[];
  original: Track[] | null; // queue order before shuffle, to restore it
  index: number;
  seq: number; // goes up each time a track should (re)start; engine.ts reacts to it
  radio: boolean; // keep adding YouTube Music's "Up next" songs at the end
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  error: string | null; // the technical message, for Details
  trouble: Trouble | null; // what went wrong with this song, if anything
  finding: boolean; // looking for similar songs, as the queue ran out
  ended: boolean; // the last song has played to its end
  volume: number; // 0..1
  muted: boolean;
  shuffle: boolean;
  repeat: Repeat;
  nowOpen: boolean; // full-screen Now Playing view
  panel: "lyrics" | "queue";

  current: () => Track | undefined;
  playList: (tracks: Track[], start?: number, opts?: { radio?: boolean; shuffle?: boolean }) => void;
  playTrack: (t: Track) => void;
  playAt: (i: number) => void;
  next: (auto?: boolean) => boolean;
  prev: () => void;
  playNext: (t: Track) => void;
  addToQueue: (t: Track) => void;
  removeAt: (i: number) => void;
  moveInQueue: (from: number, to: number) => void;
  setUpcoming: (tracks: Track[]) => void; // replaces everything after the playing song
  extend: (tracks: Track[]) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  patch: (p: Partial<Player>) => void;
};

// Smart shuffle (Settings) spreads artists and albums out; plain shuffle is fully random.
const shuffled = (list: Track[]) => shuffleTracks(list, useSettings.getState().smartShuffle);

export const usePlayer = create<Player>()(
  persist(
    (set, get) => ({
      queue: [],
      original: null,
      index: 0,
      seq: 0,
      radio: false,
      playing: false,
      buffering: false,
      position: 0,
      duration: 0,
      error: null,
      trouble: null,
      finding: false,
      ended: false,
      volume: 0.8,
      muted: false,
      shuffle: false,
      repeat: "off",
      nowOpen: false,
      panel: "lyrics",

      current: () => get().queue[get().index],

      playList: (tracks, start = 0, opts = {}) => {
        if (!tracks.length) return;
        const shuffle = opts.shuffle ?? false;
        let queue = tracks;
        let index = Math.min(Math.max(start, 0), tracks.length - 1);
        if (shuffle) {
          const first = tracks[index];
          queue = [first, ...shuffled(tracks.filter((_, i) => i !== index))];
          index = 0;
        }
        set((s) => ({
          queue,
          original: shuffle ? tracks : null,
          index,
          shuffle,
          radio: opts.radio ?? false,
          seq: s.seq + 1,
          position: 0,
          error: null,
        }));
      },

      playTrack: (t) => get().playList([t], 0, { radio: true }),

      playAt: (i) => {
        if (i < 0 || i >= get().queue.length) return;
        set((s) => ({ index: i, seq: s.seq + 1, position: 0, error: null }));
      },

      next: (auto = false) => {
        const { index, queue, repeat } = get();
        if (auto && repeat === "one") {
          set((s) => ({ seq: s.seq + 1, position: 0 }));
          return true;
        }
        if (index < queue.length - 1) {
          get().playAt(index + 1);
          return true;
        }
        if (repeat === "all" && queue.length) {
          get().playAt(0);
          return true;
        }
        return false; // end of the queue
      },

      prev: () => {
        const { index, position } = get();
        // Like most players: past 3 seconds, "previous" restarts the song.
        if (position > 3 || index === 0) set((s) => ({ seq: s.seq + 1, position: 0 }));
        else get().playAt(index - 1);
      },

      playNext: (t) =>
        set((s) => {
          if (!s.queue.length) return { queue: [t], index: 0, seq: s.seq + 1, position: 0, error: null };
          const queue = [...s.queue];
          queue.splice(s.index + 1, 0, t);
          return { queue };
        }),

      addToQueue: (t) =>
        set((s) => (s.queue.length ? { queue: [...s.queue, t] } : { queue: [t], index: 0, seq: s.seq + 1, position: 0, error: null })),

      removeAt: (i) =>
        set((s) => {
          if (i === s.index || i < 0 || i >= s.queue.length) return s;
          const queue = s.queue.filter((_, j) => j !== i);
          return { queue, index: i < s.index ? s.index - 1 : s.index };
        }),

      moveInQueue: (from, to) =>
        set((s) => {
          if (from === to || !s.queue[from] || !s.queue[to]) return s;
          const queue = [...s.queue];
          queue.splice(to, 0, ...queue.splice(from, 1));
          // The playing song keeps playing, wherever it ends up.
          const index = s.index === from ? to : from < s.index && to >= s.index ? s.index - 1 : from > s.index && to <= s.index ? s.index + 1 : s.index;
          return { queue, index };
        }),

      setUpcoming: (tracks) => set((s) => ({ queue: [...s.queue.slice(0, s.index + 1), ...tracks] })),

      extend: (tracks) =>
        set((s) => {
          const have = new Set(s.queue.map((t) => t.id));
          const fresh = tracks.filter((t) => !have.has(t.id));
          return fresh.length ? { queue: [...s.queue, ...fresh] } : s;
        }),

      toggleShuffle: () =>
        set((s) => {
          const cur = s.queue[s.index];
          if (!cur) return { shuffle: !s.shuffle };
          if (!s.shuffle) {
            const rest = s.queue.filter((_, i) => i !== s.index);
            return { shuffle: true, original: s.queue, queue: [cur, ...shuffled(rest)], index: 0 };
          }
          const back = s.original ?? s.queue;
          const at = back.findIndex((t) => t.id === cur.id);
          return { shuffle: false, original: null, queue: back, index: Math.max(at, 0) };
        }),

      cycleRepeat: () =>
        set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })),

      setVolume: (v) => set({ volume: Math.min(1, Math.max(0, v)), muted: false }),
      toggleMute: () => set((s) => ({ muted: !s.muted })),
      patch: (p) => set(p),
    }),
    {
      name: "kairos.player",
      storage: calmStorage(),
      // The queue survives a restart (paused); live state like "playing" does not.
      partialize: (s) => ({
        queue: s.queue.slice(0, 500),
        index: s.index,
        position: s.position,
        radio: s.radio,
        volume: s.volume,
        muted: s.muted,
        shuffle: s.shuffle,
        repeat: s.repeat,
        panel: s.panel,
      }),
    },
  ),
);
