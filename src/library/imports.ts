// One playlist import at a time. It lives outside the page, so it goes on while you use the rest of the app.

import { create } from "zustand";
import { httpFetch } from "../lib/http";
import { resting } from "../lib/rest";
import { appleSongs, deezerSongs, likeness, linkFrom, MAYBE, searchText, shortLink, songsFrom, spotifyPage, spotifySong, spotifySongs, spotifyToken, SURE, type Link, type Listing, type Wanted } from "../lib/importText";
import { yt } from "../yt/client";
import * as music from "../yt/music";
import type { Track } from "../yt/types";

/** check: a likely match that needs a look. failed: the search itself didn't work. */
export type RowState = "waiting" | "found" | "check" | "missing" | "failed";
export type Row = { want: Wanted; state: RowState; track?: Track; options: Track[]; use: boolean };
type Job = { name: string; from: string; rows: Row[]; reading: boolean; busy: boolean; note: string; text: string; error: string };

const EMPTY: Job = { name: "", from: "", rows: [], reading: false, busy: false, note: "", text: "", error: "" };
export const useImport = create<Job>(() => EMPTY);
const set = useImport.setState;
export const setRow = (i: number, r: Partial<Row>) => set((s) => ({ rows: s.rows.map((x, k) => (k === i ? { ...x, ...r } : x)) }));

let run = 0; // a new import, or Stop, makes older work give up

export function clearImport() {
  run++;
  set(EMPTY);
}
export function stopImport() {
  run++;
  set({ busy: false });
}

const SERVICE = { spotify: "Spotify", apple: "Apple Music", deezer: "Deezer", youtube: "YouTube" };

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Asks up to three times: a busy service often answers a moment later. */
async function get(url: string, service: string, init: RequestInit = {}): Promise<Response> {
  for (let n = 1; ; n++) {
    let why = `Couldn't reach ${service}. Check your internet and try again.`;
    try {
      const res = await httpFetch(url, { ...init, headers: { "Accept-Language": "en", ...init.headers }, signal: AbortSignal.timeout(20_000) });
      if (res.ok) return res;
      if (res.status === 404) throw new Error("That playlist is private or doesn't exist.");
      if (res.status !== 429 && res.status < 500) throw new Error(`${service} answered ${res.status}. Try again in a minute.`);
      why = `${service} is busy (${res.status}). Try again in a minute.`;
    } catch (e) {
      if (e instanceof Error && /private|answered|Offline/.test(e.message)) throw e;
    }
    if (n === 3) throw new Error(why);
    await wait(n * 900);
  }
}

/** Where a link from a phone's Share button leads. */
async function follow(url: string): Promise<Link | null> {
  const res = await get(url, "That link");
  // spotify.link answers with a page that goes on by script; the address is in it.
  return linkFrom(res.url) ?? linkFrom((await res.text()).match(/https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?(?:playlist|album)\/\w+/)?.[0] ?? "");
}

// The web player's own name for "the songs of a playlist".
// shortcut: Spotify can retire it, and then long playlists bring 100 songs again; copy the new one from the web player's requests.
const PLAYLIST_QUERY = "19ff1327c29e99c208c86d7a9d8f1929cfdf3d3202a0ff4253c821f1901aa94d";

/** The songs after the first 100, as a guest of Spotify's web player. When that stops working, what is there already counts. */
async function restOfSpotify(id: string, page: string, list: Listing, seen: (n: number, total?: number) => void): Promise<Listing> {
  const token = spotifyToken(page);
  let { songs, total } = list;
  try {
    for (let at = 100; token && at < (total ?? 101) && at < 5000; at += 100) {
      const res = await get("https://api-partner.spotify.com/pathfinder/v2/query", "Spotify", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "App-Platform": "WebPlayer" },
        body: JSON.stringify({ operationName: "fetchPlaylist", variables: { uri: `spotify:playlist:${id}`, offset: at, limit: 100, enableWatchFeedEntrypoint: false }, extensions: { persistedQuery: { version: 1, sha256Hash: PLAYLIST_QUERY } } }),
      });
      const got = spotifyPage(await res.json());
      songs = [...songs, ...got.songs];
      total = got.total;
      seen(songs.length, total);
    }
  } catch (e) {
    console.warn("[kairos] the rest of the Spotify playlist", e);
  }
  return { ...list, songs, total };
}

async function readLink({ service, url, id }: Link, seen: (n: number, total?: number) => void): Promise<Listing> {
  if (service === "spotify") {
    const page = await (await get(url, "Spotify")).text(), list = spotifySongs(page);
    return list.songs.length === 100 && url.includes("/playlist/") ? restOfSpotify(id, page, list, seen) : list;
  }
  if (service !== "deezer") return appleSongs(await (await get(url, SERVICE[service])).text());
  // Deezer often fails on a long list asked for in one go, so it's read page by page; the list itself is only asked for the name.
  const named = get(url, "Deezer").then(async (r) => String((await r.json()).title ?? "")).catch(() => "");
  const songs: Wanted[] = [];
  let total: number | undefined;
  for (let at = 0, more = true; more && at < 5000; at += 100) {
    const page = deezerSongs(await (await get(`${url}/tracks?index=${at}&limit=100`, "Deezer")).json());
    songs.push(...page.songs);
    total ??= page.total;
    more = page.more;
    seen(songs.length, total);
  }
  return { songs, total, name: await Promise.race([named, wait(3000).then(() => "")]) };
}

const HOW_TO_GET_ALL = "To bring in all of it: open the playlist in the Spotify app on this PC, click a song, press Ctrl+A then Ctrl+C, and paste here.";

/** Starts from a link, a pasted list or a file's text. When it can't be read, `error` says why and your text stays. */
export async function startImport(text: string, fileName?: string) {
  const short = fileName ? null : shortLink(text);
  let link = fileName || short ? null : linkFrom(text);
  const list = link || short ? [] : songsFrom(text);
  if (!link && !short && !fileName && !list[0]?.spotify && /^\s*(https?:\/\/|spotify:)\S+\s*$/i.test(text)) {
    return set({ error: "That link isn't a playlist or album Kairos can read. Copy the full link from Spotify, Apple Music, Deezer or YouTube." });
  }
  clearImport();
  const mine = run;
  set({ reading: true, from: link ? SERVICE[link.service] : short ? "that link" : (fileName ?? "Your list") });
  try {
    if (short) {
      link = await follow(short);
      if (mine !== run) return;
      if (!link) throw new Error("That link doesn't lead to a playlist or album.");
      set({ from: SERVICE[link.service] });
    }
    if (link?.service === "youtube") {
      const id = link.id;
      const pl = await (id.startsWith("MPRE") ? music.album(await yt(), id) : music.playlist(await yt(), id, 5000));
      if (mine !== run) return;
      if (!pl.tracks.length) throw new Error("That playlist is empty or private.");
      set({ reading: false, name: pl.title, rows: pl.tracks.map((t) => ({ want: { title: t.title, artist: t.artists.map((a) => a.name).join(", ") }, state: "found", track: t, options: [], use: true })) });
      return;
    }
    const got: Listing = link ? await readLink(link, (n, total) => mine === run && set({ from: `${SERVICE[link!.service]}: ${n}${total ? ` of ${total}` : ""} songs` })) : { name: fileName?.replace(/\.\w+$/, "") ?? "", songs: list };
    if (mine !== run) return;
    if (!got.songs.length) throw new Error("No songs found there.");
    set({
      reading: false,
      name: got.name || "Imported playlist",
      from: link ? SERVICE[link.service] : (fileName ?? "Your list"),
      note:
        link?.service === "spotify" && got.songs.length === 100 && !got.total ? `Spotify gave only the first 100 songs. ${HOW_TO_GET_ALL}`
        : got.total && got.songs.length < got.total * 0.98 ? `${link ? SERVICE[link.service] : "It"} shows other apps only ${got.songs.length} of its ${got.total} songs.`
        : "",
      rows: got.songs.map((want) => ({ want, state: "waiting", options: [], use: false })),
    });
    void searchWaiting();
  } catch (e) {
    if (mine !== run) return;
    clearImport();
    set({ text: fileName ? "" : text, error: e instanceof Error ? e.message : String(e) });
  }
}

/** The best matches for a song, best first. Songs YouTube Music only has as a video count too, a little behind. */
export async function findSong(want: Wanted): Promise<{ options: Track[]; best: number }> {
  const client = await yt();
  const rank = (list: Track[], less = 0) => list.map((t) => ({ t, n: Math.max(0, likeness(want, t) - less) }));
  let ranked = rank(await music.searchSongs(client, searchText(want)));
  if (Math.max(0, ...ranked.map((r) => r.n)) < SURE) {
    const known = new Set(ranked.map((r) => r.t.id));
    ranked = [...ranked, ...rank((await music.searchVideos(client, searchText(want))).filter((t) => !known.has(t.id)), 0.05)];
  }
  ranked.sort((a, b) => b.n - a.n);
  return { options: ranked.slice(0, 6).map((r) => r.t), best: ranked[0]?.n ?? 0 };
}

/** Looks for every song still waiting, four at a time. */
export async function searchWaiting() {
  const mine = ++run;
  set({ busy: true });
  const todo = useImport.getState().rows.flatMap((r, i) => (r.state === "waiting" ? [i] : []));
  let misses = 0;
  const worker = async () => {
    for (let i = todo.shift(); i !== undefined && mine === run; i = todo.shift()) {
      let { want } = useImport.getState().rows[i];
      let row: Partial<Row>;
      try {
        if (want.spotify) {
          const page = await httpFetch(`https://open.spotify.com/embed/track/${want.spotify}`);
          want = spotifySong(await page.text());
          if (mine !== run) return;
          setRow(i, { want });
        }
        // One failed search is usually a hiccup, so it gets a second go.
        const { options, best } = await findSong(want).catch(() => wait(1200).then(() => findSong(want)));
        misses = 0;
        row = best >= MAYBE ? { options, track: options[0], use: true, state: best >= SURE ? "found" : "check" } : { options, state: "missing" };
      } catch {
        if (mine === run && resting()) return stopImport(); // it stays waiting, to go on with later
        misses++;
        row = { state: "failed" };
      }
      if (mine !== run) return;
      setRow(i, row);
      if (misses >= 8) return stopImport(); // offline, or YouTube is refusing: don't fail the whole list
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (mine === run) set({ busy: false });
}

export function retryFailed() {
  set((s) => ({ rows: s.rows.map((r) => (r.state === "failed" ? { ...r, state: "waiting" } : r)) }));
  void searchWaiting();
}
