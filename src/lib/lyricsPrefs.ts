// What the user chose about lyrics: per song (source, timing, their own copy)
// and for all songs (translation, word-by-word).

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SourceId } from "./lyrics";

export type Extra = "off" | "translate" | "romanize";
/** A scrolling list, or one of the styles that show a line or two at a time. */
const STYLES = ["list", "kinetic", "karaoke", "stack", "punch", "blurrise", "drop"] as const;
export type LyricsStyle = (typeof STYLES)[number];
/** A saved style that no longer exists becomes the scrolling list. */
export const knownStyle = (s: unknown): LyricsStyle => STYLES.find((x) => x === s) ?? "list";
type SongPref = { source?: SourceId; offset?: number };

type LyricsPrefs = {
  songs: Record<string, SongPref>;
  custom: Record<string, string>; // the user's edited lyrics, as LRC or plain text
  extra: Extra;
  to: string; // translate into this language code
  words: boolean; // highlight word by word when the source has word timing
  style: LyricsStyle;
  setSong: (id: string, p: SongPref) => void;
  setCustom: (id: string, text: string | null) => void;
  set: (p: Partial<Pick<LyricsPrefs, "extra" | "to" | "words" | "style">>) => void;
};

const MAX_SONGS = 3000;

export const useLyricsPrefs = create<LyricsPrefs>()(
  persist(
    (set) => ({
      songs: {},
      custom: {},
      extra: "off",
      to: "en",
      words: true,
      style: "list",
      setSong: (id, p) =>
        set((s) => {
          const next = { ...s.songs, [id]: { ...s.songs[id], ...p } };
          const keys = Object.keys(next);
          if (keys.length > MAX_SONGS) delete next[keys[0]]; // oldest first
          return { songs: next };
        }),
      setCustom: (id, text) =>
        set((s) => {
          const custom = { ...s.custom };
          if (text && text.trim()) custom[id] = text;
          else delete custom[id];
          return { custom };
        }),
      set: (p) => set(p),
    }),
    {
      name: "kairos.lyrics.v1",
      version: 1,
      migrate: (old) => ({ ...(old as LyricsPrefs), style: knownStyle((old as LyricsPrefs).style) }),
    },
  ),
);

export const LANGUAGES: [string, string][] = [
  ["en", "English"], ["hi", "Hindi"], ["bn", "Bengali"], ["ur", "Urdu"], ["ta", "Tamil"], ["te", "Telugu"],
  ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["ar", "Arabic"],
  ["ja", "Japanese"], ["ko", "Korean"], ["zh-CN", "Chinese"], ["ru", "Russian"], ["id", "Indonesian"], ["tr", "Turkish"],
];

/** Small stable hash, so an edit makes a new cache key. */
export function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
