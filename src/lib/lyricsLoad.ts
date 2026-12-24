// Finds a song's lyrics: what was kept from last time, then the services, the best answer first.

import { isLocalId } from "../library/localFiles";
import { useSettings } from "../theme/settings";
import { yt } from "../yt/client";
import { songLyrics } from "../yt/music";
import type { Track } from "../yt/types";
import { kugou, lrclib, netease, parseLrc, type Lyrics, type SourceId } from "./lyrics";
import { keepLyrics, keptLyrics } from "./lyricsCache";
import { hash, useLyricsPrefs } from "./lyricsPrefs";

function fromText(text: string, source: string): Lyrics {
  const synced = parseLrc(text);
  return synced.length ? { synced, plain: null, source } : { synced: null, plain: text, source };
}

// NetEase can't be reached from many networks and only says so after 10 s, which every song used to wait for.
// A service that couldn't be reached is left alone for a while.
const REST = 30 * 60_000;
const resting = new Map<string, number>();

async function ask(name: string, limit: number, find: (signal: AbortSignal) => Promise<Lyrics | null>): Promise<Lyrics | null> {
  if (Date.now() < (resting.get(name) ?? 0)) return null;
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), limit);
  try {
    // Raced too, as not every request can be cut off.
    return await Promise.race([find(stop.signal), new Promise<never>((_, no) => stop.signal.addEventListener("abort", () => no(new Error(`${name} took too long`))))]);
  } catch (e) {
    if (name === "NetEase" || name === "KuGou") resting.set(name, Date.now() + REST);
    throw e;
  } finally {
    clearTimeout(t);
  }
}

// LRCLIB is often too busy for one request and fine for the next.
const LRCLIB = (t: Track) => ask("LRCLIB", 9000, (s) => lrclib(t, s).catch((e) => (s.aborted ? Promise.reject(e) : lrclib(t, s))));
const KUGOU = (t: Track) => ask("KuGou", 6000, (s) => kugou(t, s));
const NETEASE = (t: Track) => ask("NetEase", 4000, (s) => netease(t, s));
const YOUTUBE = (t: Track) => (isLocalId(t.id) ? Promise.resolve(null) : ask("YouTube Music", 9000, async () => songLyrics(await yt(), t.id)));

const within = (p: Promise<Lyrics | null>, ms: number) => Promise.race([p, new Promise<null>((done) => setTimeout(done, ms, null))]);
const byWord = (l: Lyrics | null | undefined) => !!l?.synced?.some((x) => x.words);

/**
 * LRCLIB first. With "Word by word" on, KuGou and NetEase are asked beside it, and win when they have each word's time.
 * YouTube Music is only asked when nobody has timed lyrics.
 * Throws when nothing was found but one couldn't be asked, which must not pass for "no lyrics".
 */
async function bestOf(t: Track, words: boolean): Promise<Lyrics | null> {
  const { fromLrclib, fromKugou, fromNetease, fromYoutube } = useSettings.getState();
  const failed: unknown[] = [];
  const safe = (on: boolean, find: () => Promise<Lyrics | null>) => (on ? find() : Promise.resolve(null)).catch((e: unknown) => (failed.push(e), null));
  // Many networks never reach NetEase, so its silence alone isn't a failure to report.
  const askNetease = () => (fromNetease ? NETEASE(t).catch((e: unknown) => (!fromYoutube && !fromLrclib && !fromKugou && failed.push(e), null)) : Promise.resolve(null));
  const both = () => [safe(fromKugou, () => KUGOU(t)), askNetease()] as const;
  const early = words ? both() : null;
  const lib = await safe(fromLrclib, () => LRCLIB(t));
  if (!early && lib?.synced) return lib;
  const [ku, ne] = early ?? both();
  // Lyrics that are already here don't wait long for better ones.
  const soonNe = lib?.synced ? within(ne, 1200) : ne;
  const k = await (lib?.synced ? within(ku, 2000) : ku);
  if (words && byWord(k)) return k;
  const n = await soonNe;
  if (words && byWord(n)) return n;
  const timed = [lib, k, n].find((l) => l?.synced);
  if (timed) return timed;
  const own = await safe(fromYoutube, () => YOUTUBE(t));
  const got = own?.synced ? own : (lib ?? own ?? k ?? n);
  if (!got && failed.length) throw failed[0];
  return got;
}

const running = new Map<string, Promise<Lyrics | null>>();

/** Lyrics for a song from one service, or the best of all ("auto"). An answer is kept on this PC. */
export function loadLyrics(t: Track, source: SourceId, custom: string | undefined, words: boolean): Promise<Lyrics | null> {
  if (custom && (source === "custom" || source === "auto")) return Promise.resolve(fromText(custom, "your edit"));
  if (source === "custom") return Promise.resolve(null);
  const s = useSettings.getState();
  const from = source === "auto" ? [s.fromLrclib, s.fromKugou, s.fromNetease, s.fromYoutube].map(Number).join("") : "";
  const key = `${t.id}:${Math.round(t.duration ?? 0)}:${source}${from}${words ? "w" : ""}:2`; // 2: LRCLIB goes first, so older answers are looked up again
  let p = running.get(key);
  if (!p) {
    p = (async () => {
      const kept = await keptLyrics(key);
      if (kept) return kept;
      const got = await (source === "auto" ? bestOf(t, words) : source === "kugou" ? (resting.delete("KuGou"), KUGOU(t)) : source === "lrclib" ? LRCLIB(t) : source === "netease" ? (resting.delete("NetEase"), NETEASE(t)) : YOUTUBE(t));
      if (got) void keepLyrics(key, got);
      return got;
    })().finally(() => running.delete(key));
    running.set(key, p);
  }
  return p;
}

/** What to load for a song under the user's choices, and the key that changes with them. */
export function lyricsPlan(track: Track, prefs = useLyricsPrefs.getState()) {
  const source = prefs.songs[track.id]?.source ?? "auto";
  const custom = prefs.custom[track.id];
  const { fromLrclib, fromKugou, fromNetease, fromYoutube } = useSettings.getState();
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}${[fromLrclib, fromKugou, fromNetease, fromYoutube].map(Number).join("")}`;
  return { source, custom, key, load: () => loadLyrics(track, source, custom, prefs.words) };
}
