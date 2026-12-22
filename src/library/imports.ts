// One playlist import at a time. It lives outside the page, so it goes on while you use the rest of the app.

import { create } from "zustand";
import { httpFetch } from "../lib/http";
import { appleSongs, deezerSongs, likeness, linkFrom, MAYBE, searchText, songsFrom, spotifySong, spotifySongs, SURE, type Link, type Listing, type Wanted } from "../lib/importText";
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

async function get(url: string, service: string): Promise<Response> {
  const res = await httpFetch(url);
  if (res.ok) return res;
  throw new Error(res.status === 404 ? "That playlist is private or doesn't exist." : `${service} answered ${res.status}. Try again in a minute.`);
}

async function readLink({ service, url }: Link): Promise<Listing> {
  if (service === "deezer") {
    // The playlist itself has only its first 400 songs, and Deezer often fails on long ones, so it's asked just for the name.
    const named = get(url, "Deezer").then(async (r) => String((await r.json()).title ?? "")).catch(() => "");
    const tracks = await (await get(`${url}/tracks?limit=5000`, "Deezer")).json();
    const { songs } = deezerSongs({ tracks });
    return { songs, name: await Promise.race([named, new Promise<string>((done) => setTimeout(done, 3000, ""))]) };
  }
  return (service === "spotify" ? spotifySongs : appleSongs)(await (await get(url, SERVICE[service])).text());
}

/** Starts from a link, a pasted list or a file's text. When it can't be read, `error` says why and your text stays. */
export async function startImport(text: string, fileName?: string) {
  const link = fileName ? null : linkFrom(text);
  const list = link ? [] : songsFrom(text);
  if (!link && !fileName && !list[0]?.spotify && /^\s*(https?:\/\/|spotify:)\S+\s*$/i.test(text)) {
    return set({ error: "That link isn't a playlist or album Kairos can read. Copy the full link from Spotify, Apple Music, Deezer or YouTube." });
  }
  clearImport();
  const mine = run;
  set({ reading: true, from: link ? SERVICE[link.service] : (fileName ?? "Your list") });
  try {
    if (link?.service === "youtube") {
      const pl = await music.playlist(await yt(), link.id, 5000);
      if (mine !== run) return;
      if (!pl.tracks.length) throw new Error("That playlist is empty or private.");
      set({ reading: false, name: pl.title, rows: pl.tracks.map((t) => ({ want: { title: t.title, artist: t.artists.map((a) => a.name).join(", ") }, state: "found", track: t, options: [], use: true })) });
      return;
    }
    const got = link ? await readLink(link) : { name: fileName?.replace(/\.\w+$/, "") ?? "", songs: list };
    if (mine !== run) return;
    if (!got.songs.length) throw new Error("No songs found there.");
    set({
      reading: false,
      name: got.name || "Imported playlist",
      note: link?.service === "spotify" && got.songs.length === 100 ? "Spotify shows other apps only the first 100 songs. To bring in all of a longer playlist: open it in the Spotify desktop app, click a song, press Ctrl+A then Ctrl+C, and paste here." : "",
      rows: got.songs.map((want) => ({ want, state: "waiting", options: [], use: false })),
    });
    void searchWaiting();
  } catch (e) {
    if (mine !== run) return;
    clearImport();
    set({ text: fileName ? "" : text, error: e instanceof Error ? e.message : String(e) });
  }
}

/** The best matches for a song, best first. */
export async function findSong(want: Wanted): Promise<{ options: Track[]; best: number }> {
  const got = await music.searchSongs(await yt(), searchText(want));
  const ranked = got.map((t) => ({ t, n: likeness(want, t) })).sort((a, b) => b.n - a.n);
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
        const { options, best } = await findSong(want);
        misses = 0;
        row = best >= MAYBE ? { options, track: options[0], use: true, state: best >= SURE ? "found" : "check" } : { options, state: "missing" };
      } catch {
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
