// YouTube Music engine: turns youtubei.js results into the plain types in types.ts.
//
// Two kinds of YouTube "client" are used on purpose:
// - YTMUSIC (the music.youtube.com website) for search, home, albums, artists.
//   These need no special token.
// - A list of app clients for the audio link (AUDIO_CLIENTS below). Each gives
//   ready-to-use links (no signature to decode), but YouTube keeps changing
//   which ones it lets download a whole song. So the player tries them in order
//   and moves to the next one when YouTube refuses. If YouTube changes again,
//   this list is the place to update.

import { bestFirst } from "../lib/find";
import { Constants, type Innertube } from "youtubei.js/web";
import { useSettings } from "../theme/settings";
import { pickUpload } from "../lib/uploads";
import { isBlock, takeRest } from "../lib/rest";
import { BLOCKED } from "../lib/trouble";
import { coreTitle, movement, NOT_A_VIDEO, ownVideo, otherVersion, rankVideos, viewCount, wellKnown, type VideoHit } from "../lib/videoMatch";
import { httpFetch } from "../lib/http";
import type { Lyrics } from "../lib/lyrics";
import type {
  ArtistPage,
  ArtistRef,
  AudioSource,
  Card,
  CardKind,
  Collection,
  SearchResults,
  Shelf,
  Track,
} from "./types";

// The parsed nodes are a huge union of classes; reading them loosely keeps this
// file short. Every value is checked before it reaches the UI.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

/**
 * App clients to ask for audio, best first (checked Dec 2026):
 * - VISIONOS: newest; yt-dlp made it a default in Aug 2026.
 * - ANDROID_VR: since about Aug 2026 its links often stop after the first few MB
 *   (yt-dlp issue #17456). stream_register finds that out before the song starts.
 * - IOS: has no Opus, only AAC, so it's the last resort. YouTube may also ask it for a token.
 */
export const AUDIO_CLIENTS = ["VISIONOS", "ANDROID_VR", "IOS"] as const;
export type AudioClient = (typeof AUDIO_CLIENTS)[number];

// A link only works with the same User-Agent as the client that asked for it.
const USER_AGENT: Record<AudioClient, string> = {
  VISIONOS: Constants.CLIENTS.VISIONOS.USER_AGENT,
  IOS: Constants.CLIENTS.IOS.USER_AGENT,
  ANDROID_VR: Constants.CLIENTS.ANDROID_VR.USER_AGENT,
};

// The library still sends a 2022 version of the phone app, which YouTube turns down (400).
(Constants.CLIENTS.YTMUSIC_ANDROID as { VERSION: string }).VERSION = "7.21.50";

/** An empty text comes as "N/A" from the library that reads YouTube. */
const text = (v: Node): string => (v == null ? "" : String(v.toString?.() ?? v)).trim().replace(/^N\/A$/, "");

/** Bigger artwork: YouTube image links carry their size, e.g. "=w120-h120". */
export function upscale(url: string | undefined, size = 544): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("//")) url = "https:" + url;
  return url
    .replace(/=w\d+-h\d+/, `=w${size}-h${size}`)
    .replace(/=s\d+/, `=s${size}`)
    .replace(/\/(?:mq|sd|hq)?default\.jpg/, "/hqdefault.jpg");
}

function pickThumb(t: Node, size?: number): string | undefined {
  const list: Node[] = Array.isArray(t) ? t : (t?.contents ?? []);
  if (!list.length) return undefined;
  const best = [...list].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  return upscale(best?.url, size);
}

function artistsOf(list: Node): ArtistRef[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((a) => a?.name)
    .map((a) => ({ name: String(a.name), id: a.channel_id || undefined }));
}

/** Songs the user chose not to see online (Settings, Online). */
function hidden(i: Node): boolean {
  const { hideExplicit, hideVideos } = useSettings.getState();
  if (hideVideos && i.item_type === "video") return true;
  return hideExplicit && [...(i.badges ?? [])].some((b: Node) => b?.icon_type === "MUSIC_EXPLICIT_BADGE");
}

const PLAYABLE = new Set(["song", "video", "non_music_track"]);

/** Who made it, for uploads youtubei.js reads no artist from: the names with a link, after the title. */
function linkedNames(i: Node): ArtistRef[] {
  const runs: Node[] = [...(i.flex_columns ?? [])].slice(1).flatMap((c: Node) => c?.title?.runs ?? []);
  return runs.filter((r) => /^UC/.test(r?.endpoint?.payload?.browseId ?? "")).map((r) => ({ name: text(r.text), id: r.endpoint.payload.browseId }));
}

/** One row in a list (search result, album track, playlist entry). */
function trackFromRow(i: Node, fallback: Partial<Track> = {}): Track | null {
  if (!i?.id || (i.item_type && !PLAYABLE.has(i.item_type)) || hidden(i)) return null;
  const artists = artistsOf(i.artists).length
    ? artistsOf(i.artists)
    : artistsOf(i.authors).length
      ? artistsOf(i.authors)
      : (fallback.artists ?? linkedNames(i));
  return {
    id: String(i.id),
    title: text(i.title) || "Untitled",
    artists,
    album: i.album?.name ? { id: i.album.id, name: i.album.name } : fallback.album,
    duration: i.duration?.seconds || undefined,
    thumb: pickThumb(i.thumbnail) ?? fallback.thumb,
  };
}

/** One tile in a carousel (album, playlist, artist, or a song/video). */
function cardFromTile(i: Node): Card | null {
  if (!i?.id || hidden(i)) return null;
  const kind = (i.item_type as CardKind) ?? "playlist";
  if (!["album", "playlist", "artist", "song", "video"].includes(kind)) return null;
  const card: Card = {
    kind,
    id: String(i.id),
    title: text(i.title),
    subtitle: text(i.subtitle),
    thumb: pickThumb(i.thumbnail),
  };
  if (kind === "song" || kind === "video") {
    const artists = artistsOf(i.artists).length
      ? artistsOf(i.artists)
      : i.author?.name
        ? [{ name: i.author.name, id: i.author.channel_id }]
        : [];
    card.track = { id: card.id, title: card.title, artists, thumb: card.thumb };
  }
  return card;
}

function shelfFrom(section: Node): Shelf | null {
  const title = text(section?.header?.title ?? section?.title);
  const items: Node[] = section?.contents ?? [];
  const cards: Card[] = [];
  const tracks: Track[] = [];
  for (const i of items) {
    if (i?.type === "MusicResponsiveListItem") {
      const t = trackFromRow(i);
      if (t) tracks.push(t);
      else {
        const c = cardFromTile({ ...i, title: i.title ?? i.name });
        if (c) cards.push(c);
      }
    } else {
      const c = cardFromTile(i);
      if (c) cards.push(c);
    }
  }
  if (!cards.length && !tracks.length) return null;
  return { title, cards, tracks };
}

export async function home(yt: Innertube): Promise<Shelf[]> {
  let feed: Node = await yt.music.getHomeFeed();
  const shelves: Shelf[] = [];
  // The first page has only a few shelves; two more pages fill the screen.
  for (let page = 0; page < 3 && feed; page++) {
    for (const s of feed.sections ?? []) {
      const shelf = shelfFrom(s);
      if (shelf) shelves.push(shelf);
    }
    if (!feed.has_continuation) break;
    feed = await feed.getContinuation().catch(() => null);
  }
  return shelves;
}

type SearchKind = "song" | "video" | "album" | "artist" | "playlist";
type Paged = { has_continuation: boolean; getContinuation(): Promise<Paged>; contents?: Node };

// Where each search kind left off, so the list can grow as the user scrolls.
const pages = new Map<string, Paged>();

async function searchOne(yt: Innertube, q: string, type: SearchKind) {
  const res: Node = await yt.music.search(q, { type });
  if (pages.size > 20) pages.delete(pages.keys().next().value!); // whole answers of YouTube, and only the last searches are scrolled further
  pages.set(`${type}:${q}`, res as Paged);
  const items: Node[] = (res.contents ?? []).flatMap((s: Node) => s?.contents ?? []);
  return items;
}

const songsFrom = (list: Node[]) => list.map((i) => trackFromRow({ ...i, item_type: "song" })).filter((t): t is Track => !!t);

/** What YouTube itself finds. YouTube Music's own video search leaves most uploads out. Live streams have no length and are skipped. */
function youtubeRows(res: Node): Track[] {
  return [...(res.videos ?? [])].flatMap((v: Node): Track[] => {
    const id = v.video_id ?? v.id;
    if (!id || !v.duration?.seconds) return [];
    return [{ id: String(id), title: text(v.title), artists: v.author?.name ? [{ name: text(v.author.name), id: v.author.id }] : [], duration: v.duration.seconds, thumb: pickThumb(v.thumbnails) }];
  });
}

async function searchYoutube(yt: Innertube, q: string): Promise<Track[]> {
  if (useSettings.getState().hideExplicit) return []; // YouTube doesn't say which are explicit
  const res: Node = await yt.search(q, { type: "video" });
  pages.set(`youtube:${q}`, res as Paged);
  return youtubeRows(res);
}

/** Two lists taken in turns, so the best of both come first, each song once. */
export function inTurns(a: Track[], b: Track[]): Track[] {
  const both = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean);
  return [...new Map(both.map((t) => [t.id, t])).values()];
}

/** Asks once more after a hiccup, but not when YouTube is turning us away. */
const twice = <T,>(ask: () => Promise<T>): Promise<T> => ask().catch((e) => (BLOCKED.test(String(e)) || useSettings.getState().offline ? Promise.reject(e) : ask()));

function tilesOf(list: Node[], kind: CardKind): Card[] {
  return list
    .map((i) =>
      cardFromTile({
        ...i,
        item_type: kind,
        title: i.title ?? i.name,
        subtitle:
          i.subtitle ??
          [i.author?.name ?? artistsOf(i.artists ?? i.authors).map((a) => a.name).join(", "), i.year, i.item_count]
            .filter(Boolean)
            .join(" • "),
        thumbnail: i.thumbnail,
      }),
    )
    .filter((c): c is Card => !!c);
}

/** What YouTube Music shows first: a mix of all kinds, and the one it's surest about. Its list of songs alone fills up with others when the song asked for is only a video. */
async function searchMixed(yt: Innertube, q: string) {
  const res: Node = await yt.music.search(q), shelves: Node[] = [...(res.contents ?? [])], card = shelves.find((s) => s?.type === "MusicCardShelf");
  const rows: Node[] = shelves.flatMap((s) => [...(s?.contents ?? [])]).filter((i) => i?.type === "MusicResponsiveListItem");
  return { lead: text(card?.title), songs: rows.map((i) => trackFromRow(i)).filter((t): t is Track => !!t) };
}

export async function search(yt: Innertube, q: string): Promise<SearchResults> {
  const kinds = ["song", "video", "album", "artist", "playlist"] as const;
  const [mixed, youtube, ...settled] = await Promise.allSettled([twice(() => searchMixed(yt, q)), twice(() => searchYoutube(yt, q)), ...kinds.map((t) => twice(() => searchOne(yt, q, t)))] as const);
  // One kind failing still shows the rest; all failing is an error to show,
  // not an empty page.
  const failed = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed && youtube.status === "rejected" && settled.every((r) => r.status === "rejected")) throw failed.reason;
  const [songs, videos, albums, artists, playlists] = settled.map((r) => (r.status === "fulfilled" ? r.value : []));
  const both = { songs: songs.map((i) => trackFromRow(i)).filter((t): t is Track => !!t), videos: inTurns(songsFrom(videos), youtube.status === "fulfilled" ? youtube.value : []) };
  const cards = { albums: tilesOf(albums, "album"), artists: tilesOf(artists, "artist"), playlists: tilesOf(playlists, "playlist") };
  const { lead, songs: first } = mixed.status === "fulfilled" ? mixed.value : { lead: "", songs: [] };
  return {
    ...both,
    ...cards,
    top: bestFirst(q, first, both.songs, both.videos).slice(0, 10),
    lead: lead ? [...cards.artists, ...cards.albums, ...cards.playlists].find((c) => c.title === lead) : undefined,
    missing: !!failed || youtube.status === "rejected",
  };
}

/** Videos as songs, for songs YouTube Music has no song upload of. */
export async function searchVideos(yt: Innertube, q: string): Promise<Track[]> {
  const [music, youtube] = await Promise.allSettled([searchOne(yt, q, "video").then(songsFrom), searchYoutube(yt, q)]);
  pages.delete(`video:${q}`); // no next page needed here either
  pages.delete(`youtube:${q}`);
  if (music.status === "rejected" && youtube.status === "rejected") throw music.reason;
  return inTurns(music.status === "fulfilled" ? music.value : [], youtube.status === "fulfilled" ? youtube.value : []);
}

/** Songs only, for matching a typed list of songs. */
export async function searchSongs(yt: Innertube, q: string): Promise<Track[]> {
  const items = await searchOne(yt, q, "song");
  pages.delete(`song:${q}`); // no next page needed, and a long import would pile them up
  return items.map((i) => trackFromRow(i)).filter((t): t is Track => !!t);
}

/** The next page of one kind of search result, or null when there is no more. A page can be empty with more after it. */
export async function searchMore(q: string, type: SearchKind): Promise<Track[] | Card[] | null> {
  if (type !== "video") return moreOf(q, type);
  const key = `youtube:${q}`;
  const at = pages.get(key);
  const [music, youtube] = await Promise.all([moreOf(q, type) as Promise<Track[] | null>, at?.has_continuation ? at.getContinuation() : null]);
  if (youtube) pages.set(key, youtube);
  else pages.delete(key);
  return music || youtube ? inTurns(music ?? [], youtube ? youtubeRows(youtube) : []) : null;
}

async function moreOf(q: string, type: SearchKind): Promise<Track[] | Card[] | null> {
  const key = `${type}:${q}`;
  const at = pages.get(key);
  if (!at?.has_continuation) return null;
  const next = await at.getContinuation();
  pages.set(key, next);
  const c = next.contents as Node | undefined;
  const items: Node[] = c?.contents ?? (Array.isArray(c) ? c.flatMap((s: Node) => s?.contents ?? []) : []);
  if (type === "video") return songsFrom(items);
  if (type === "song") return items.map((i) => trackFromRow(i)).filter((t): t is Track => !!t);
  return tilesOf(items, type);
}

function headerArtists(h: Node): ArtistRef[] {
  const runs: Node[] = h?.strapline_text_one?.runs ?? [];
  const found = runs
    .filter((r) => r?.text && r.text.trim() && r.text.trim() !== "&" && r.text.trim() !== ",")
    .map((r) => ({ name: r.text.trim(), id: r.endpoint?.payload?.browseId }));
  return found.length ? found : text(h?.strapline_text_one) ? [{ name: text(h.strapline_text_one) }] : [];
}

export async function album(yt: Innertube, id: string): Promise<Collection> {
  if (id.startsWith("OLAK5uy_")) return { ...(await playlist(yt, id)), kind: "album", list: id }; // it came from your phone, which knows albums by their songs
  const a: Node = await yt.music.getAlbum(id);
  const h = a.header;
  const thumb = pickThumb(h?.thumbnail) ?? pickThumb(a.background);
  const artists = headerArtists(h);
  const title = text(h?.title);
  const tracks = (a.contents ?? [])
    .map((i: Node) => trackFromRow(i, { artists, album: { id, name: title }, thumb }))
    .filter((t: Track | null): t is Track => !!t);
  return {
    kind: "album",
    id,
    title,
    subtitle: text(h?.subtitle),
    artists,
    thumb,
    description: text(h?.description?.description) || undefined,
    list: [a.url, ...(h?.buttons ?? []).map((b: Node) => b?.endpoint?.payload?.playlistId)].map((x) => `${x ?? ""}`.match(/OLAK5uy_[\w-]+/)?.[0]).find(Boolean),
    tracks,
    shelves: (a.sections ?? []).map(shelfFrom).filter((s: Shelf | null): s is Shelf => !!s),
  };
}

export async function playlist(yt: Innertube, id: string, max = 300): Promise<Collection> {
  let p: Node = await yt.music.getPlaylist(id);
  const h = p.header;
  const rows: Node[] = [...(p.items ?? [])];
  // Long playlists come in pages of about 100; load up to `max` songs.
  while (p?.has_continuation && rows.length < max) {
    p = await p.getContinuation().catch(() => null);
    rows.push(...(p?.items ?? []));
  }
  return {
    kind: "playlist",
    id,
    title: text(h?.title),
    subtitle: [text(h?.subtitle), text(h?.second_subtitle)].filter(Boolean).join(" • "),
    artists: headerArtists(h),
    thumb: pickThumb(h?.thumbnail),
    description: text(h?.description?.description) || undefined,
    tracks: rows.map((i) => trackFromRow(i)).filter((t): t is Track => !!t),
  };
}

export async function artist(yt: Innertube, id: string): Promise<ArtistPage> {
  const a: Node = await yt.music.getArtist(id);
  const h = a.header;
  let topSongs: Track[] = [];
  let songsId: string | undefined;
  const counts: Record<string, string> = {};
  const shelves: Shelf[] = [];
  for (const s of a.sections ?? []) {
    if (s?.type === "MusicShelf" && !topSongs.length) {
      topSongs = (s.contents ?? []).map((i: Node) => trackFromRow(i)).filter((t: Track | null): t is Track => !!t);
      songsId = s.endpoint?.payload?.browseId?.replace(/^VL/, "");
      for (const i of s.contents ?? []) {
        const n = (i.flex_columns ?? []).map((c: Node) => text(c?.title)).find((x: string) => /^[\d.,]+[KMB]? plays$/.test(x));
        if (n) counts[i.id] = n;
      }
      continue;
    }
    const shelf = shelfFrom(s);
    if (shelf) shelves.push(shelf);
  }
  return {
    id,
    name: text(h?.title),
    thumb: pickThumb(h?.thumbnail, 1200),
    description: text(h?.description) || undefined,
    topSongs,
    songsId,
    counts,
    shelves,
  };
}

/** The "radio" after a song: YouTube Music's own Up Next list. */
export async function upNext(yt: Innertube, id: string): Promise<Track[]> {
  const panel: Node = await yt.music.getUpNext(id, true);
  return (panel.contents ?? [])
    // A song with a music video comes wrapped as { primary, counterpart }.
    .map((v: Node) => v?.primary ?? v)
    .filter((v: Node) => v?.video_id && !hidden(v))
    .map(
      (v: Node): Track => ({
        id: String(v.video_id),
        title: text(v.title),
        artists: artistsOf(v.artists).length ? artistsOf(v.artists) : v.author ? [{ name: String(v.author) }] : [],
        album: v.album?.name ? { id: v.album.id, name: v.album.name } : undefined,
        duration: v.duration?.seconds || undefined,
        thumb: pickThumb(v.thumbnail),
      }),
    );
}

type TimedLine = { lyricLine?: string; cueRange?: { startTimeMilliseconds?: string } };

/**
 * YouTube Music's own lyrics for an upload, timed line by line when it has that: only its phone app
 * is given the timing, so that is the client asked. Null when the song has no lyrics.
 */
export async function songLyrics(yt: Innertube, id: string): Promise<Lyrics | null> {
  const page = (await kindOf(yt, id)).lyrics;
  if (!page) return null;
  const res = await yt.actions.execute("/browse", { browseId: page, client: "YTMUSIC_ANDROID" });
  const timed: TimedLine[] = [];
  let plain = "";
  let from = "";
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    if (Array.isArray(o.timedLyricsData)) timed.push(...(o.timedLyricsData as TimedLine[]));
    if (typeof o.sourceMessage === "string") from = o.sourceMessage;
    const words = (o.musicDescriptionShelfRenderer as { description?: { runs?: { text: string }[] } } | undefined)?.description?.runs;
    if (words) plain = words.map((r) => r.text).join("");
    for (const v of Object.values(o)) walk(v);
  };
  walk((res as { data?: unknown }).data);
  const by = from.replace(/^Source:\s*/i, "");
  const source = by ? `YouTube Music (${by})` : "YouTube Music";
  const lines = timed.map((l) => ({ time: Number(l.cueRange?.startTimeMilliseconds) / 1000, text: (l.lyricLine ?? "").replace(/^\s*♪\s*$/, "").trim() }));
  if (lines.length && lines.every((l) => Number.isFinite(l.time))) return { synced: lines, plain: null, source };
  plain ||= timed.map((l) => l.lyricLine ?? "").join("\n");
  return plain.trim() ? { synced: null, plain, source } : null;
}

// One answer from YouTube holds a video's sound, picture and preview frames, so it's asked for once
// and shared. Fewer requests also means YouTube is less likely to turn this connection away.
const INFO_TTL = 5 * 3600 * 1000;
const infos = new Map<string, { at: number; info: Promise<Node> }>();

function infoOf(yt: Innertube, id: string, client: AudioClient): Promise<Node> {
  const key = `${client}:${id}`;
  const hit = infos.get(key);
  if (hit && Date.now() - hit.at < INFO_TTL) return hit.info;
  const info = yt.getBasicInfo(id, { client }).then((i: Node) => {
    const { status, reason } = i.playability_status ?? {};
    if (isBlock(reason)) takeRest(); // its "not a bot" question is about this whole connection
    if (status !== "OK") throw new Error(reason || "YouTube won't play this.");
    return i;
  });
  infos.delete(key);
  infos.set(key, { at: Date.now(), info });
  if (infos.size > 30) infos.delete(infos.keys().next().value!); // the oldest
  info.catch(() => infos.get(key)?.info === info && infos.delete(key));
  return info;
}

/** YouTube refused this answer's links, so the next try asks again. */
export const forgetInfo = (id: string, client: AudioClient) => void infos.delete(`${client}:${id}`);

/**
 * Finds an audio-only stream for a song from one app client.
 * high: Opus (itag 251, ~160 kbps), then AAC (itag 140, ~128 kbps).
 * normal: AAC 128 kbps first. low: the smallest stream (~50 kbps), to save data.
 */
export async function resolveAudio(yt: Innertube, id: string, client: AudioClient, quality: "high" | "normal" | "low" = "high"): Promise<AudioSource> {
  const info = await infoOf(yt, id, client);
  const formats: Node[] = (info.streaming_data?.adaptive_formats ?? []).filter(
    (f: Node) => f.has_audio && !f.has_video && f.url && f.content_length,
  );
  if (!formats.length) throw new Error(`No audio link from the ${client} client.`);
  const prefer = quality === "normal" ? [140, 251] : [251, 140];
  const rank = (f: Node) =>
    quality === "low"
      ? -(f.bitrate ?? 1e9)
      : (prefer.indexOf(f.itag) >= 0 ? 3 - prefer.indexOf(f.itag) : 1) * 1e7 + (f.bitrate ?? 0);
  const best = formats.sort((a, b) => rank(b) - rank(a))[0];
  return {
    url: best.url,
    mime: String(best.mime_type).split(";")[0],
    length: Number(best.content_length),
    userAgent: USER_AGENT[client],
    client,
  };
}

/**
 * What YouTube Music suggests for a half-typed search (plain words only, up to 8).
 * Reads the raw answer: youtubei.js 18's parser throws these away (it expects a
 * different item type in this section).
 */
export async function suggestions(yt: Innertube, q: string): Promise<string[]> {
  const res = await yt.actions.execute("/music/get_search_suggestions", { input: q, client: "YTMUSIC" });
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object" || out.length >= 8) return;
    const r = (node as { searchSuggestionRenderer?: { suggestion?: { runs?: { text: string }[] } } }).searchSuggestionRenderer;
    if (r?.suggestion?.runs) {
      const text = r.suggestion.runs.map((x) => x.text).join("").trim();
      if (text && !out.includes(text)) out.push(text);
      return;
    }
    for (const v of Object.values(node)) walk(v);
  };
  walk((res as { data?: unknown }).data);
  return out;
}

// "1080p" is what people pick; a wide film at 1080p is only about 800 lines tall, and a phone video 1920.
const heightOf = (f: Node): number => parseInt(f.quality_label, 10) || Math.min(f.width ?? 0, f.height ?? 0);
const codecOf = (f: Node): string => /avc1|vp0?9|av01/.exec(String(f.mime_type))?.[0].replace("vp09", "vp9") ?? "";
// How much picture a bit buys: the newer formats need fewer bits for the same detail.
const CODEC_WORTH: Record<string, number> = { avc1: 1, vp9: 1.3, av01: 1.5 };

/** True when this PC can show the format without dropping frames. Everything plays plain H.264. */
async function playsWell(f: Node): Promise<boolean> {
  const codec = codecOf(f);
  if (codec === "avc1") return true;
  if (!codec) return false;
  try {
    const video = { contentType: String(f.mime_type), width: f.width, height: f.height, bitrate: f.bitrate, framerate: f.fps ?? 30 };
    const can = await navigator.mediaCapabilities.decodingInfo({ type: "file", video });
    return can.supported && can.smooth && (can.powerEfficient || heightOf(f) <= 1080);
  } catch {
    return false;
  }
}

/**
 * The picture of a music video: YouTube sends it as a stream of its own, with
 * no sound. Prefers H.264 (every Windows PC decodes it in hardware), then VP9,
 * at or below `maxHeight`.
 */
export async function resolveVideo(yt: Innertube, id: string, client: AudioClient, maxHeight: number, plain = false): Promise<AudioSource> {
  const info = await infoOf(yt, id, client);
  const any: Node[] = (info.streaming_data?.adaptive_formats ?? []).filter((f: Node) => f.has_video && !f.has_audio && f.url && f.content_length);
  const fits = any.filter((f) => heightOf(f) <= maxHeight);
  const least = Math.min(...any.map(heightOf)); // nothing that small: the smallest there is
  const all = fits.length ? fits : any.filter((f) => heightOf(f) === least);
  const plays = await Promise.all(all.map(playsWell));
  const formats = all.filter((_, k) => plays[k]);
  if (!formats.length) throw new Error(`No video from the ${client} client.`);
  // The tallest picture, then the one with the most detail.
  const detail = (f: Node) => (f.bitrate ?? 0) * (CODEC_WORTH[codecOf(f)] ?? 1);
  // `plain`: H.264 when it comes in the same size, as every player and TV can show it.
  const h264 = (f: Node) => Number(plain && /avc1/.test(String(f.mime_type)));
  const best = formats.sort((a, b) => heightOf(b) - heightOf(a) || h264(b) - h264(a) || (b.fps ?? 30) - (a.fps ?? 30) || detail(b) - detail(a))[0];
  return { url: best.url, mime: String(best.mime_type).split(";")[0], length: Number(best.content_length), userAgent: USER_AGENT[client], client };
}

/** Another upload of this song that isn't one of YouTube Music's own song tracks, or undefined. */
export async function otherUpload(yt: Innertube, track: Track): Promise<string | undefined> {
  const q = `${track.artists[0]?.name ?? ""} ${track.title}`.trim();
  const lists = await Promise.all([`${q} official audio`, q].map((x) => searchOne(yt, x, "video")));
  return pickUpload(track, lists.flat().map((i) => trackFromRow({ ...i, item_type: "song" })).filter((t): t is Track => !!t))?.id;
}

// ---- the music video that goes with a song -----------------------------------
// The same steps as the Android app (YouTubeMusic.kt, videoFor).

type Kind = { type?: string; counterpart?: string; lyrics?: string };
const kinds = new Map<string, Promise<Kind>>();

/** What YouTube Music calls an upload (OMV official video, UGC anyone's, ATV a song over its cover), and the video it pairs with it. */
function kindOf(yt: Innertube, id: string): Promise<Kind> {
  let p = kinds.get(id);
  if (!p) {
    p = yt.actions.execute("/next", { videoId: id, client: "YTMUSIC" }).then((r) => {
      const raw = JSON.stringify((r as { data?: unknown }).data ?? {});
      return {
        lyrics: raw.match(/"browseId":"(MPLY[^"]+)"/)?.[1],
        type: raw.match(/"musicVideoType":"MUSIC_VIDEO_TYPE_(\w+)"/)?.[1],
        counterpart: raw.match(/"counterpart":\[\{"counterpartRenderer":\{"playlistPanelVideoRenderer":\{[^]*?"videoId":"([\w-]{11})"/)?.[1],
      };
    });
    p.catch(() => kinds.delete(id));
    if (kinds.size > 300) kinds.clear();
    kinds.set(id, p);
  }
  return p;
}

const STILL = 0.06; // see movement()

/** True when an upload is a lyric video or only a picture over the sound. YouTube Music shortens titles, so the full one is read (with `song`, other versions of it don't pass either); a picture is told by the small frames YouTube keeps for the seek bar; unsure counts as a video. */
async function isStill(yt: Innertube, id: string, client: AudioClient, song?: string): Promise<boolean> {
  try {
    const info = await infoOf(yt, id, client);
    const title = text(info.basic_info?.title);
    if (NOT_A_VIDEO.test(title) || (song && otherVersion(song, title))) return true;
    const boards: Node[] = info.storyboards?.boards ?? [];
    const b = boards.filter((x) => x.thumbnail_count > 4 && x.thumbnail_width > 0).sort((x, y) => x.thumbnail_width - y.thumbnail_width)[0];
    if (!b) return false;
    const [w, h] = [b.thumbnail_width, b.thumbnail_height];
    const frames: Uint8Array[] = [];
    for (let sheet = 0; sheet < Math.min(4, b.storyboard_count); sheet++) {
      const img = await createImageBitmap(await (await httpFetch(b.template_url.replace("$M", String(sheet)))).blob());
      const g = new OffscreenCanvas(img.width, img.height).getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      for (let k = 0; k < b.columns * b.rows && frames.length < b.thumbnail_count; k++) {
        const [x, y] = [(k % b.columns) * w, Math.floor(k / b.columns) * h];
        if (x + w > img.width || y + h > img.height) continue;
        const px = g.getImageData(x, y, w, h).data;
        frames.push(Uint8Array.from({ length: w * h }, (_, i) => (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10));
      }
      img.close();
    }
    return (movement(frames) ?? 1) < STILL;
  } catch {
    return false;
  }
}

/** Uploads that could be this song's video: YouTube Music's video search and YouTube's own, together. `sure` is false when one of them failed. */
export async function videoHits(yt: Innertube, track: Track): Promise<{ hits: VideoHit[]; sure: boolean }> {
  const q = `${coreTitle(track.title)} ${track.artists[0]?.name ?? ""}`.trim();
  const [music, plain] = await Promise.allSettled([
    searchOne(yt, q, "video").then((list) =>
      list.map((i): VideoHit | null => {
        const t = trackFromRow({ ...i, item_type: "song" }); // "Hide video songs" is about lists, not about this
        return t && { id: t.id, title: t.title, by: t.artists.map((a) => a.name).join(", "), duration: t.duration, views: viewCount(text(i.views)), thumb: t.thumb };
      }),
    ),
    yt.search(q, { type: "video" }).then((r: Node) =>
      [...(r.videos ?? [])].map((v: Node): VideoHit | null => {
        const id = v.video_id ?? v.id;
        return id ? { id, title: text(v.title), by: text(v.author?.name), duration: v.duration?.seconds || undefined, views: viewCount(text(v.view_count ?? v.short_view_count)), thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` } : null;
      }),
    ),
  ]);
  if (music.status === "rejected" && plain.status === "rejected") throw music.reason;
  const seen = new Set([track.id]); // the song's own upload is its sound
  const hits = [music, plain].flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((h): h is VideoHit => !!h && !seen.has(h.id) && !!seen.add(h.id));
  return { hits, sure: music.status === "fulfilled" && plain.status === "fulfilled" };
}

/** The hits with the likely ones first, for picking a video by hand. */
export function likelyVideos(track: Track, hits: VideoHit[]): VideoHit[] {
  const song = { title: track.title, artist: track.artists[0]?.name ?? "", duration: track.duration };
  const strict = rankVideos(song, hits);
  return strict.length ? strict : rankVideos(song, hits, true);
}

/**
 * The id of a song's music video, or null when it has none. Throws when it couldn't be worked out,
 * which isn't the same as "none" and must not be remembered.
 */
export async function findVideo(yt: Innertube, track: Track, client: AudioClient): Promise<string | null> {
  const moves = async (id: string, song?: string) => !(await isStill(yt, id, client, song));
  let unsure = false;
  const ask = (id: string) => kindOf(yt, id).catch((): Kind => ((unsure = true), {}));
  const own = await ask(track.id);
  // YouTube Music's own Song / Video switch knows it.
  if (own.counterpart && (await moves(own.counterpart))) return own.counterpart;
  // A song picked from the Videos results is its own video, unless it's a lyric video or a still picture.
  if (own.type && own.type !== "ATV" && !NOT_A_VIDEO.test(track.title) && (await moves(track.id))) return track.id;
  const { hits, sure } = await videoHits(yt, track);
  // A matching title alone proves little: only what YouTube Music marks as an official video counts.
  // Lyric videos go out first, or they'd use up the few checks.
  const likely = likelyVideos(track, hits.filter((x) => !NOT_A_VIDEO.test(x.title)));
  for (const h of likely.slice(0, 5)) if ((await ask(h.id)).type === "OMV" && (await moves(h.id, track.title))) return h.id;
  for (const h of likely.filter(wellKnown).slice(0, 2)) if ((await ask(h.id)).type !== "ATV" && (await moves(h.id, track.title))) return h.id;
  // Smaller artists get no "official" mark, but their own channel's "… (Official Video)" is it.
  for (const h of likely.filter((x) => ownVideo(track.artists[0]?.name ?? "", x)).slice(0, 2)) if ((await ask(h.id)).type !== "ATV" && (await moves(h.id, track.title))) return h.id;
  if (unsure || !sure) throw new Error("Couldn't find out if this song has a video.");
  return null;
}
