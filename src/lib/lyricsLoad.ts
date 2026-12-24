// Finds a song's lyrics: what was kept from last time, then the services, the best answer first.

import { isLocalId } from "../library/localFiles";
import { useSettings } from "../theme/settings";
import { yt } from "../yt/client";
import { songLyrics } from "../yt/music";
import type { Track } from "../yt/types";
import { lrclib, netease, parseLrc, type Lyrics, type SourceId } from "./lyrics";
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
    if (name === "NetEase") resting.set(name, Date.now() + REST);
    throw e;
  } finally {
    clearTimeout(t);
  }
}

const LRCLIB = (t: Track) => ask("LRCLIB", 9000, (s) => lrclib(t, s));
const NETEASE = (t: Track) => ask("NetEase", 4000, (s) => netease(t, s));
const YOUTUBE = (t: Track) => (isLocalId(t.id) ? Promise.resolve(null) : ask("YouTube Music", 9000, async () => songLyrics(await yt(), t.id)));

/** The best of every service. Throws when none of them could be asked, which must not pass for "no lyrics". */
async function bestOf(t: Track, words: boolean): Promise<Lyrics | null> {
  const { fromLrclib, fromNetease, fromYoutube } = useSettings.getState();
  const failed: unknown[] = [];
  let answered = 0;
  const safe = (on: boolean, find: () => Promise<Lyrics | null>) => (on ? find().then((l) => (answered++, l)) : Promise.resolve(null)).catch((e: unknown) => (failed.push(e), null));
  // All at once, so a slow one costs nothing when another already has the answer.
  const own = safe(fromYoutube && !isLocalId(t.id), () => YOUTUBE(t));
  const lib = safe(fromLrclib, () => LRCLIB(t));
  const ne = fromNetease && (words || !(fromYoutube || fromLrclib)) ? safe(Date.now() >= (resting.get("NetEase") ?? 0), () => NETEASE(t)) : Promise.resolve(null);
  // YouTube's lyrics are timed to the very recording that plays, so they win over LRCLIB's for a song of that name.
  const [a, b] = await Promise.all([own, lib]);
  const timed = a?.synced ? a : b?.synced ? b : null;
  const byWord = await (timed ? Promise.race([ne, new Promise<null>((done) => setTimeout(done, 1200, null))]) : ne);
  if (words && byWord?.synced?.some((l) => l.words)) return byWord;
  const got = timed ?? (byWord?.synced ? byWord : (a ?? b ?? byWord));
  if (!got && failed.length && !answered) throw failed[0];
  return got;
}

const running = new Map<string, Promise<Lyrics | null>>();

/** Lyrics for a song from one service, or the best of all ("auto"). An answer is kept on this PC. */
export function loadLyrics(t: Track, source: SourceId, custom: string | undefined, words: boolean): Promise<Lyrics | null> {
  if (custom && (source === "custom" || source === "auto")) return Promise.resolve(fromText(custom, "your edit"));
  if (source === "custom") return Promise.resolve(null);
  const s = useSettings.getState();
  const from = source === "auto" ? [s.fromLrclib, s.fromNetease, s.fromYoutube].map(Number).join("") : "";
  const key = `${t.id}:${Math.round(t.duration ?? 0)}:${source}${from}${words ? "w" : ""}`;
  let p = running.get(key);
  if (!p) {
    p = (async () => {
      const kept = await keptLyrics(key);
      if (kept) return kept;
      const got = await (source === "auto" ? bestOf(t, words) : source === "lrclib" ? LRCLIB(t) : source === "netease" ? (resting.delete("NetEase"), NETEASE(t)) : YOUTUBE(t));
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
  const { fromLrclib, fromNetease, fromYoutube } = useSettings.getState();
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}${[fromLrclib, fromNetease, fromYoutube].map(Number).join("")}`;
  return { source, custom, key, load: () => loadLyrics(track, source, custom, prefs.words) };
}
