// Lyrics: time-synced from LRCLIB and NetEase (both free, no key), plain from
// YouTube Music as a fallback, and the user's own edited copy above all.

import { httpFetch } from "./http";
import type { Track } from "../yt/types";
import { best, freeText, readings, type Candidate } from "./lyricsMatch";

/** One sung word, for word-by-word highlighting. Times in seconds. */
export type Word = { time: number; end: number; text: string };
export type LyricLine = { time: number; text: string; words?: Word[]; tr?: string };
export type Lyrics = { synced: LyricLine[] | null; plain: string | null; source: string };
export type SourceId = "auto" | "lrclib" | "kugou" | "netease" | "youtube" | "custom";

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

type LrcLibHit = {
  trackName?: string;
  artistName?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
  duration?: number;
};

const LRCLIB = "https://lrclib.net/api";
const HEADERS = { "User-Agent": "Kairos Music (https://github.com/Arif1221/kairos-desktop)" };

/** Null when the service has nothing (404); throws when it couldn't be asked, which must not pass for "no lyrics". */
async function getJson<T>(url: string, headers: Record<string, string> = HEADERS, signal?: AbortSignal): Promise<T | null> {
  const r = await httpFetch(url, { headers, signal });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  return (await r.json()) as T;
}

const artistsOf = (t: Track) => t.artists.map((a) => a.name).join(", ");

export async function lrclib(track: Track, signal?: AbortSignal): Promise<Lyrics | null> {
  const asked = readings(track.title, artistsOf(track));
  const read = (h: LrcLibHit): Lyrics | null => {
    const synced = h.syncedLyrics ? parseLrc(h.syncedLyrics) : [];
    return synced.length || h.plainLyrics ? { synced: synced.length ? synced : null, plain: h.plainLyrics ?? null, source: "LRCLIB" } : null;
  };
  const search = (q: Record<string, string>) => getJson<LrcLibHit[]>(`${LRCLIB}/search?${new URLSearchParams(q)}`, HEADERS, signal);
  const first = track.artists[0]?.name ?? "";
  // By field, and as free text, which also finds uploads filed as "Artist - Song".
  const got = await Promise.allSettled([search({ track_name: asked[0].title, artist_name: first }), search({ q: freeText(asked, first) })]);
  if (got.every((r) => r.status === "rejected")) throw (got[0] as PromiseRejectedResult).reason;
  const as = (list: LrcLibHit[]) => list.map((h): Candidate<LrcLibHit> => ({ title: h.trackName ?? "", artist: h.artistName ?? "", duration: h.duration, ref: h }));
  const pick = (hits: LrcLibHit[]): Lyrics | null => {
    const timed = best(asked, track.duration, as(hits.filter((h) => h.syncedLyrics)));
    if (timed) return read(timed);
    // The words are right for any version of the song, so the length doesn't matter; another version's timing isn't.
    const untimed = best(asked, undefined, as(hits.filter((h) => h.plainLyrics)));
    if (untimed) return read({ ...untimed, syncedLyrics: null });
    return best(asked, track.duration, as(hits.filter((h) => h.instrumental))) ? { synced: null, plain: "Instrumental", source: "LRCLIB" } : null;
  };
  // The title alone finds a song filed under its band when the first name here is the singer.
  return pick(got.flatMap((r) => (r.status === "fulfilled" ? (r.value ?? []) : []))) ?? pick((await search({ q: (asked[1] ?? asked[0]).title })) ?? []);
}

// ---- KuGou --------------------------------------------------------------------
// Word-by-word timing, as in the Android app (WordLyricFormats.kt).

const KUGOU = "https://lyrics.kugou.com";
const KRC_KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
const CREDIT = /^[^:：]{0,24}(?:\bby|作词|作詞|作曲|编曲|編曲|制作人|词|詞|曲|唱)\s*[:：]/i;
type KuSong = { id: string; accesskey: string; song: string; singer: string; duration?: number };

/** The text in a downloaded krc file: "krc1", then zlib data mixed with a fixed key. */
export async function readKrc(base64: string): Promise<string> {
  const packed = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).slice(4).map((b, i) => b ^ KRC_KEY[i % KRC_KEY.length]);
  return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"))).text();
}

/** "[3500,2200]<0,300,0>Hel<300,200,0>lo", in milliseconds; a word's start counts from the start of its line. */
export function parseKrc(krc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of krc.split(/\r?\n/)) {
    const head = raw.match(/^\[(\d+),\d+\]/);
    if (!head) continue;
    const start = Number(head[1]) / 1000;
    const words = [...raw.matchAll(/<(\d+),(\d+),-?\d+>([^<]*)/g)].filter((m) => m[3]).map((m): Word => ({ time: start + Number(m[1]) / 1000, end: start + (Number(m[1]) + Number(m[2])) / 1000, text: m[3] }));
    const text = words.map((w) => w.text).join("").replace(/\s+/g, " ").trim();
    if (text) out.push({ time: start, text, words });
  }
  return out.sort((a, b) => a.time - b.time);
}

export async function kugou(track: Track, signal?: AbortSignal): Promise<Lyrics | null> {
  const { title } = track;
  const artist = track.artists[0]?.name ?? "";
  const asked = readings(track.title, artistsOf(track));
  // It only understands "Artist - Song". A "Song | Actor | Singer" title doesn't say who sings, so the uploader is tried.
  const guess = title.includes("|") || !asked[1] ? { title: (asked[1] ?? asked[0]).title, artist } : asked[1];
  const q = new URLSearchParams({ ver: "1", man: "yes", client: "pc", keyword: `${guess.artist} - ${guess.title}`, duration: String(Math.round((track.duration ?? 0) * 1000)) });
  const res = await getJson<{ candidates?: KuSong[] }>(`${KUGOU}/search?${q}`, HEADERS, signal);
  const song = best(asked, track.duration, (res?.candidates ?? []).map((s) => ({ title: s.song, artist: s.singer, duration: s.duration && s.duration / 1000, ref: s })));
  if (!song) return null;
  const file = await getJson<{ content?: string }>(`${KUGOU}/download?${new URLSearchParams({ ver: "1", client: "pc", id: song.id, accesskey: song.accesskey, fmt: "krc", charset: "utf8" })}`, HEADERS, signal);
  if (!file?.content) return null;
  // It opens with "Artist - Song" and who wrote it.
  const lines = parseKrc(await readKrc(file.content)).filter((l, i) => !CREDIT.test(l.text) && !(i === 0 && l.text.includes(" - ")));
  return lines.length ? { synced: lines, plain: null, source: "KuGou" } : null;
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

export async function netease(track: Track, signal?: AbortSignal): Promise<Lyrics | null> {
  const asked = readings(track.title, artistsOf(track));
  const q = new URLSearchParams({ s: freeText(asked, track.artists[0]?.name ?? ""), type: "1", limit: "10" });
  const res = await getJson<{ result?: { songs?: NeSong[] } }>(`${NETEASE}/search/get?${q}`, NE_HEADERS, signal);
  const song = best(asked, track.duration, (res?.result?.songs ?? []).map((s) => ({ title: s.name, artist: (s.artists ?? []).map((a) => a.name).join(", "), duration: s.duration && s.duration / 1000, ref: s })));
  if (!song) return null;
  const ly =
    (await getJson<NeLyric>(`${NETEASE}/song/lyric/v1?id=${song.id}&lv=-1&tv=-1&yv=-1&rv=-1&kv=-1`, NE_HEADERS, signal)) ??
    (await getJson<NeLyric>(`${NETEASE}/song/lyric?id=${song.id}&lv=1&tv=-1`, NE_HEADERS, signal));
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
