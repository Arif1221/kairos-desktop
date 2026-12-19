// Lyrics: time-synced from LRCLIB and NetEase (both free, no key), plain from
// YouTube Music as a fallback, and the user's own edited copy above all.

import { httpFetch } from "./http";
import type { Track } from "../yt/types";

/** One sung word, for word-by-word highlighting. Times in seconds. */
export type Word = { time: number; end: number; text: string };
export type LyricLine = { time: number; text: string; words?: Word[]; tr?: string };
export type Lyrics = { synced: LyricLine[] | null; plain: string | null; source: string };
export type SourceId = "auto" | "lrclib" | "netease" | "youtube" | "custom";

/**
 * Parses LRC text: "[01:02.50]words". A line may carry several stamps
 * ("[00:10][00:50]chorus"), and "[offset:+200]" shifts everything (ms).
 */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  let offset = 0;
  const stamp = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
  for (const raw of lrc.split(/\r?\n/)) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i);
    if (off) {
      offset = Number(off[1]) / 1000;
      continue;
    }
    const times: number[] = [];
    let m: RegExpExecArray | null;
    stamp.lastIndex = 0;
    while ((m = stamp.exec(raw))) times.push(Number(m[1]) * 60 + Number(m[2].replace(":", ".")));
    if (!times.length) continue;
    const body = raw.replace(stamp, "");
    const text = body.replace(WORD_STAMP, "").replace(/\s+/g, " ").trim();
    const words = wordStamps(body, offset);
    for (const t of times) out.push({ time: Math.max(0, t - offset), text, ...(words && times.length === 1 ? { words } : {}) });
  }
  out.sort((a, b) => a.time - b.time);
  closeWords(out);
  return out;
}

const WORD_STAMP = /<(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)>/g;

/** Enhanced LRC: "<00:12.30>Hello <00:12.80>world <00:13.40>". Each stamp starts the word after it. */
function wordStamps(body: string, offset: number): Word[] | undefined {
  const parts: { t: number; at: number; len: number }[] = [];
  let m: RegExpExecArray | null;
  WORD_STAMP.lastIndex = 0;
  while ((m = WORD_STAMP.exec(body))) parts.push({ t: Number(m[1]) * 60 + Number(m[2]) - offset, at: m.index, len: m[0].length });
  if (parts.length < 2) return undefined;
  const words: Word[] = [];
  for (let i = 0; i < parts.length; i++) {
    const text = body.slice(parts[i].at + parts[i].len, parts[i + 1]?.at ?? body.length);
    if (!text.trim()) continue; // a closing stamp with no word after it
    words.push({ time: Math.max(0, parts[i].t), end: parts[i + 1]?.t ?? NaN, text });
  }
  return words.length ? words : undefined;
}

/** A last word with no closing stamp ends when the next line starts. */
function closeWords(lines: LyricLine[]) {
  lines.forEach((l, i) => {
    const w = l.words?.[l.words.length - 1];
    if (w && Number.isNaN(w.end)) w.end = Math.max(w.time + 0.3, lines[i + 1]?.time ?? w.time + 1);
  });
}

/**
 * NetEase "yrc" word-timed lyrics, in milliseconds:
 * "[12340,3200](12340,500,0)Hel(12840,300,0)lo". Lines starting with "{" are credits.
 */
export function parseYrc(yrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of yrc.split(/\r?\n/)) {
    const head = raw.match(/^\[(\d+),(\d+)\]/);
    if (!head) continue;
    const words: Word[] = [];
    const re = /\((\d+),(\d+),\d+\)([^(]*)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw.slice(head[0].length)))) {
      if (!m[3]) continue;
      words.push({ time: Number(m[1]) / 1000, end: (Number(m[1]) + Number(m[2])) / 1000, text: m[3] });
    }
    const text = words.map((w) => w.text).join("").replace(/\s+/g, " ").trim();
    if (!text) continue;
    out.push({ time: Number(head[1]) / 1000, text, words });
  }
  return out.sort((a, b) => a.time - b.time);
}

/** Back to LRC text, for the lyrics editor. */
export function toLrc(lines: LyricLine[]): string {
  const ts = (t: number) => {
    const m = Math.floor(t / 60);
    return `${String(m).padStart(2, "0")}:${(t - m * 60).toFixed(2).padStart(5, "0")}`;
  };
  return lines.map((l) => `[${ts(l.time)}]${l.text}`).join("\n");
}

/** Puts translated lines (another LRC, same timings) under the original ones. */
export function mergeTranslation(lines: LyricLine[], tr: LyricLine[]): LyricLine[] {
  if (!tr.length) return lines;
  return lines.map((l) => {
    const hit = tr.find((t) => Math.abs(t.time - l.time) < 0.6 && t.text);
    return hit && hit.text !== l.text ? { ...l, tr: hit.text } : l;
  });
}

/** Index of the line being sung at `t` seconds, or -1 before the first line. */
export function activeLine(lines: LyricLine[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    // Binary search: lines are sorted by time.
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** "Kesariya (From "Brahmastra")" -> "Kesariya": search engines match the bare title better. */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([](?:from|feat\.?|ft\.?|with|official|lyric|audio|video|prod\.?)[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(?:official|lyric|audio).*$/i, "")
    .trim();
}

type LrcLibHit = {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
  duration?: number;
};

const LRCLIB = "https://lrclib.net/api";
const HEADERS = { "User-Agent": "Kairos Music 0.1 (desktop)" };

async function getJson<T>(url: string, headers: Record<string, string> = HEADERS): Promise<T | null> {
  try {
    const r = await httpFetch(url, { headers });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function lrclib(track: Track): Promise<Lyrics | null> {
  const title = cleanTitle(track.title);
  const artist = track.artists[0]?.name ?? "";
  const q = new URLSearchParams({ track_name: title, artist_name: artist });
  if (track.album?.name) q.set("album_name", track.album.name);
  if (track.duration) q.set("duration", String(Math.round(track.duration)));

  let hit = await getJson<LrcLibHit>(`${LRCLIB}/get?${q}`);
  if (!hit?.syncedLyrics) {
    // No exact match: search, and take the synced result closest in length.
    const list = await getJson<LrcLibHit[]>(
      `${LRCLIB}/search?${new URLSearchParams({ track_name: title, artist_name: artist })}`,
    );
    const withSync = (list ?? []).filter((h) => h.syncedLyrics);
    if (withSync.length) {
      const d = track.duration ?? 0;
      withSync.sort((a, b) => Math.abs((a.duration ?? 0) - d) - Math.abs((b.duration ?? 0) - d));
      // More than 8 s apart is probably another version of the song.
      if (!d || Math.abs((withSync[0].duration ?? 0) - d) <= 8) hit = withSync[0];
    }
  }
  if (!hit) return null;
  if (hit.instrumental) return { synced: null, plain: "Instrumental", source: "LRCLIB" };
  const synced = hit.syncedLyrics ? parseLrc(hit.syncedLyrics) : null;
  if (!synced?.length && !hit.plainLyrics) return null;
  return { synced: synced?.length ? synced : null, plain: hit.plainLyrics ?? null, source: "LRCLIB" };
}

// ---- NetEase Cloud Music ----------------------------------------------------
// Has word-by-word timing (yrc) for many songs, and translations for Asian ones.

const NETEASE = "https://music.163.com/api";
const NE_HEADERS = {
  Referer: "https://music.163.com/",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
};
type NeSong = { id: number; name: string; duration?: number; artists?: { name: string }[] };
type NeLyric = { lrc?: { lyric?: string }; tlyric?: { lyric?: string }; yrc?: { lyric?: string }; nolyric?: boolean; pureMusic?: boolean };

const loose = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export async function netease(track: Track): Promise<Lyrics | null> {
  const title = cleanTitle(track.title);
  const artist = track.artists[0]?.name ?? "";
  const q = new URLSearchParams({ s: `${title} ${artist}`, type: "1", limit: "10" });
  const res = await getJson<{ result?: { songs?: NeSong[] } }>(`${NETEASE}/search/get?${q}`, NE_HEADERS);
  const songs = res?.result?.songs ?? [];
  const d = (track.duration ?? 0) * 1000;
  const a = loose(artist);
  const song = songs
    .filter((s) => !d || !s.duration || Math.abs(s.duration - d) <= 8000)
    .sort((x, y) => {
      // Prefer the right artist, then the closest length.
      const ax = x.artists?.some((n) => loose(n.name).includes(a) || a.includes(loose(n.name))) ? 0 : 1;
      const ay = y.artists?.some((n) => loose(n.name).includes(a) || a.includes(loose(n.name))) ? 0 : 1;
      return ax - ay || Math.abs((x.duration ?? 0) - d) - Math.abs((y.duration ?? 0) - d);
    })[0];
  if (!song) return null;
  const ly =
    (await getJson<NeLyric>(`${NETEASE}/song/lyric/v1?id=${song.id}&lv=-1&tv=-1&yv=-1&rv=-1&kv=-1`, NE_HEADERS)) ??
    (await getJson<NeLyric>(`${NETEASE}/song/lyric?id=${song.id}&lv=1&tv=-1`, NE_HEADERS));
  if (!ly || ly.nolyric) return null;
  if (ly.pureMusic) return { synced: null, plain: "Instrumental", source: "NetEase" };
  const yrc = ly.yrc?.lyric ? parseYrc(ly.yrc.lyric) : [];
  const lrc = ly.lrc?.lyric ? parseLrc(ly.lrc.lyric).filter((l) => !/^(作词|作曲|编曲|制作人|词|曲)\s*[:：]/.test(l.text)) : [];
  let lines = yrc.length >= lrc.length * 0.6 && yrc.length ? yrc : lrc;
  if (ly.tlyric?.lyric) lines = mergeTranslation(lines, parseLrc(ly.tlyric.lyric));
  return lines.length ? { synced: lines, plain: null, source: "NetEase" } : null;
}

// ---- Translation and romanization ------------------------------------------
// Google Translate's free web endpoint. Lines go in joined by newlines and
// come back in the same order.

export type Translated = { tr: string[]; rm: string[]; from: string };

export async function translateLines(lines: string[], to: string): Promise<Translated | null> {
  const q = lines.map((l) => l.replace(/\n/g, " ")).join("\n");
  if (!q.trim()) return null;
  try {
    const r = await httpFetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(to)}&dt=t&dt=rm`,
      { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body: new URLSearchParams({ q }).toString() },
    );
    if (!r.ok) return null;
    const data = (await r.json()) as [Array<(string | null)[]>, unknown, string];
    let tr = "";
    let rm = "";
    for (const seg of data[0] ?? []) {
      if (seg[0] != null) tr += seg[0];
      else if (typeof seg[3] === "string") rm += seg[3];
    }
    return { tr: tr.split("\n").map((s) => s.trim()), rm: rm ? rm.split("\n").map((s) => s.trim()) : [], from: data[2] ?? "" };
  } catch {
    return null;
  }
}
