// One download from start to finish: YouTube's streams into temporary files, then one normal file with
// its details inside. Rust does the fetching and the disk (src-tauri/src/files.rs).

import { picture } from "../lib/picture";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CustomSource, StreamTarget, type StreamTargetChunk } from "mediabunny";
import { pictureFor, soundFor, videoFor } from "../player/engine";
import { httpFetch } from "../lib/http";
import { lyricsPlan } from "../lib/lyricsLoad";
import type { Lyrics } from "../lib/lyrics";
import { useSettings } from "../theme/settings";
import type { Track } from "../yt/types";
import { jobKey, NO_VIDEO, type Job } from "./offline";
import { fileName, kindOfFile, writeFile, type Tags } from "./mux";

const within = <T,>(ms: number, p: Promise<T>): Promise<T | null> => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

const stamp = (s: number) => `[${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(2).padStart(5, "0")}]`;
/** Lyrics as players read them from a file: with times when there are some. */
export const lyricsText = (l: Lyrics | null): string | undefined => (l?.synced ? l.synced.map((x) => stamp(x.time) + x.text).join("\n") : l?.plain) || undefined;

async function coverOf(t: Track): Promise<Tags["cover"]> {
  // Players want a JPEG; "-rj" asks Google for one.
  const url = t.thumb?.replace(/=w\d+-h\d+.*$/, "=w1200-h1200-l90-rj");
  if (!url) return undefined;
  const big = await httpFetch(picture(url, 1200, undefined, 1)!);
  const r = big.ok ? big : await httpFetch(url);
  const mimeType = (r.headers.get("content-type") ?? "").split(";")[0];
  if (!r.ok || !/^image\/(jpeg|png)$/.test(mimeType)) return undefined;
  return { data: new Uint8Array(await r.arrayBuffer()), mimeType };
}

export async function fetchToFile(job: Job, cancelled: () => boolean, progress: (p: number) => void): Promise<{ path: string; size: number; vid?: string }> {
  const { track, want } = job;
  const { id } = track;
  const video = want.video;
  const me = { id, video };
  const check = () => {
    if (cancelled()) throw new Error("cancelled");
  };
  // The picture is most of a video, so it gets most of the bar.
  const share = { video: [0, 0.8], audio: video ? [0.8, 0.95] : [0, 0.92] } as const;
  const stop = await listen<{ id: string; video: boolean; part: "audio" | "video"; done: number; total: number }>("dl-progress", ({ payload: p }) => {
    if (p.id !== id || p.video !== video || !p.total) return;
    const [a, b] = share[p.part];
    progress(a + (b - a) * (p.done / p.total));
  });
  // A link can be cut off partway; the next app client's link usually isn't.
  const fetchPart = async <T,>(part: "audio" | "video", register: (skip: number) => Promise<T>): Promise<T> => {
    for (let k = 0; ; k++) {
      const got = await register(k);
      check();
      try {
        await invoke("dl_fetch", { ...me, part });
        return got;
      } catch (e) {
        check();
        if (k >= 2 || !/expired|refused|nothing/.test(String(e))) throw e;
      }
    }
  };
  const open = async (part: "audio" | "video") => {
    const size = await invoke<number>("dl_size", { ...me, part });
    return new CustomSource({
      getSize: () => size,
      read: async (start, end) => new Uint8Array(await invoke<ArrayBuffer>("dl_read", { ...me, part, start, end })),
      prefetchProfile: "fileSystem",
    });
  };
  try {
    await invoke("dl_abort", { ...me, stop: false }); // whatever an earlier try left behind
    const vid = video ? await videoFor(track) : undefined;
    if (video && !vid) throw new Error(NO_VIDEO);
    check();
    // Asked for now, so they're here when the sound is.
    const extras = Promise.all([
      want.cover ? within(15_000, coverOf(track)).catch(() => null) : null,
      want.lyrics ? within(10_000, lyricsPlan(track).load()).catch(() => null) : null,
    ]);
    if (vid) await fetchPart("video", (skip) => pictureFor(track, vid, want.height, skip));
    // The copy kept from playing the song will do, when it's the quality asked for.
    const kept = !video && want.sound === useSettings.getState().quality ? await invoke<string | null>("dl_from_cache", { id }) : null;
    // An .mp4 with AAC sound plays on every phone and TV; Opus in one often doesn't.
    const mime = kept ?? (await fetchPart("audio", (skip) => soundFor(track, vid ?? id, video ? "normal" : want.sound, skip)));
    check();
    const [cover, lyrics] = await extras;
    const kind = kindOfFile(mime, video);
    const artist = track.artists.map((a) => a.name).join(", ");
    await invoke("dl_create", { ...me, folder: useSettings.getState().dlFolder || null, name: fileName(artist, track.title), kind });
    const key = jobKey(id, video);
    const disk = new WritableStream<StreamTargetChunk>({
      write: (c) => {
        check();
        return invoke("dl_write", c.data, { headers: { "x-key": key, "x-at": String(c.position) } });
      },
    });
    await writeFile(kind, await open("audio"), video ? await open("video") : null, new StreamTarget(disk, { chunked: true, chunkSize: 4 * 1024 * 1024 }), {
      title: track.title,
      artist,
      album: track.album?.name,
      albumArtist: track.artists[0]?.name,
      lyrics: lyricsText(lyrics),
      cover: cover ?? undefined,
    });
    check();
    progress(1);
    return { ...(await invoke<{ path: string; size: number }>("dl_finish", me)), vid };
  } catch (e) {
    await invoke("dl_abort", { ...me, stop: false }).catch(() => undefined);
    throw e;
  } finally {
    stop();
  }
}
