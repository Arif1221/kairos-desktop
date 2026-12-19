// Lyrics: time-synced from LRCLIB (free, no key), plain from YouTube Music as a fallback.

import { httpFetch } from "./http";
import type { Track } from "../yt/types";

export type LyricLine = { time: number; text: string };
export type Lyrics = { synced: LyricLine[] | null; plain: string | null; source: string };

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
    // Enhanced LRC word stamps like <00:12.30> are removed for now.
    const text = raw.replace(stamp, "").replace(/<\d+:\d+(?:\.\d+)?>/g, "").trim();
    for (const t of times) out.push({ time: Math.max(0, t - offset), text });
  }
  return out.sort((a, b) => a.time - b.time);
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

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await httpFetch(url, { headers: HEADERS });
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
