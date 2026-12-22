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

import { Constants, type Innertube } from "youtubei.js/web";
import { useSettings } from "../theme/settings";
import { pickUpload } from "../lib/uploads";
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
 * - IOS: plain links, but YouTube may ask it for a token.
 * - ANDROID_VR: since about Aug 2026 its links often stop after the first few MB
 *   (yt-dlp issue #17456), so it's the last resort.
 */
export const AUDIO_CLIENTS = ["VISIONOS", "IOS", "ANDROID_VR"] as const;
export type AudioClient = (typeof AUDIO_CLIENTS)[number];

// A link only works with the same User-Agent as the client that asked for it.
const USER_AGENT: Record<AudioClient, string> = {
  VISIONOS: Constants.CLIENTS.VISIONOS.USER_AGENT,
  IOS: Constants.CLIENTS.IOS.USER_AGENT,
  ANDROID_VR: Constants.CLIENTS.ANDROID_VR.USER_AGENT,
};

const text = (v: Node): string => (v == null ? "" : String(v.toString?.() ?? v)).trim();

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

/** One row in a list (search result, album track, playlist entry). */
function trackFromRow(i: Node, fallback: Partial<Track> = {}): Track | null {
  if (!i?.id || (i.item_type && !PLAYABLE.has(i.item_type)) || hidden(i)) return null;
  const artists = artistsOf(i.artists).length
    ? artistsOf(i.artists)
    : artistsOf(i.authors).length
      ? artistsOf(i.authors)
      : (fallback.artists ?? []);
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
  pages.set(`${type}:${q}`, res as Paged);
  const items: Node[] = (res.contents ?? []).flatMap((s: Node) => s?.contents ?? []);
  return items;
}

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

export async function search(yt: Innertube, q: string): Promise<SearchResults> {
  // YouTube's mixed "all" results no longer parse cleanly, so ask for each kind.
  const kinds = ["song", "video", "album", "artist", "playlist"] as const;
  const settled = await Promise.allSettled(kinds.map((t) => searchOne(yt, q, t)));
  // One kind failing still shows the rest; all failing is an error to show,
  // not an empty page.
  const failed = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed && settled.every((r) => r.status === "rejected")) throw failed.reason;
  const [songs, videos, albums, artists, playlists] = settled.map((r) => (r.status === "fulfilled" ? r.value : []));
  return {
    songs: songs.map((i) => trackFromRow(i)).filter((t): t is Track => !!t),
    videos: videos.map((i) => trackFromRow({ ...i, item_type: "song" })).filter((t): t is Track => !!t),
    albums: tilesOf(albums, "album"),
    artists: tilesOf(artists, "artist"),
    playlists: tilesOf(playlists, "playlist"),
  };
}

/** Songs only, for matching a typed list of songs. */
export async function searchSongs(yt: Innertube, q: string): Promise<Track[]> {
  const items = await searchOne(yt, q, "song");
  pages.delete(`song:${q}`); // no next page needed, and a long import would pile them up
  return items.map((i) => trackFromRow(i)).filter((t): t is Track => !!t);
}

/** The next page of one kind of search result, or null when there is no more. */
export async function searchMore(q: string, type: SearchKind): Promise<Track[] | Card[] | null> {
  const key = `${type}:${q}`;
  const at = pages.get(key);
  if (!at?.has_continuation) return null;
  const next = await at.getContinuation();
  pages.set(key, next);
  const c = next.contents as Node | undefined;
  const items: Node[] = c?.contents ?? (Array.isArray(c) ? c.flatMap((s: Node) => s?.contents ?? []) : []);
  if (type === "song" || type === "video") return items.map((i) => trackFromRow(i)).filter((t): t is Track => !!t);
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
    tracks,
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
  const shelves: Shelf[] = [];
  for (const s of a.sections ?? []) {
    if (s?.type === "MusicShelf" && !topSongs.length) {
      topSongs = (s.contents ?? []).map((i: Node) => trackFromRow(i)).filter((t: Track | null): t is Track => !!t);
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

/** Plain (not timed) lyrics from YouTube Music, used when LRCLIB has none. */
export async function plainLyrics(yt: Innertube, id: string): Promise<string | null> {
  try {
    const l: Node = await yt.music.getLyrics(id);
    return text(l?.description) || null;
  } catch {
    return null;
  }
}

/**
 * Finds an audio-only stream for a song from one app client.
 * high: Opus (itag 251, ~160 kbps), then AAC (itag 140, ~128 kbps).
 * normal: AAC 128 kbps first. low: the smallest stream (~50 kbps), to save data.
 */
export async function resolveAudio(yt: Innertube, id: string, client: AudioClient, quality: "high" | "normal" | "low" = "high"): Promise<AudioSource> {
  const info: Node = await yt.getBasicInfo(id, { client });
  const status = info.playability_status;
  if (status?.status !== "OK") {
    throw new Error(status?.reason || "YouTube won't play this song.");
  }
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
export async function resolveVideo(yt: Innertube, id: string, client: AudioClient, maxHeight: number): Promise<AudioSource> {
  const info: Node = await yt.getBasicInfo(id, { client });
  if (info.playability_status?.status !== "OK") throw new Error(info.playability_status?.reason || "YouTube won't play this video.");
  const all: Node[] = (info.streaming_data?.adaptive_formats ?? []).filter(
    (f: Node) => f.has_video && !f.has_audio && f.url && f.content_length && heightOf(f) <= maxHeight,
  );
  const plays = await Promise.all(all.map(playsWell));
  const formats = all.filter((_, k) => plays[k]);
  if (!formats.length) throw new Error(`No video from the ${client} client.`);
  // The tallest picture, then the one with the most detail.
  const detail = (f: Node) => (f.bitrate ?? 0) * (CODEC_WORTH[codecOf(f)] ?? 1);
  const best = formats.sort((a, b) => heightOf(b) - heightOf(a) || (b.fps ?? 30) - (a.fps ?? 30) || detail(b) - detail(a))[0];
  return { url: best.url, mime: String(best.mime_type).split(";")[0], length: Number(best.content_length), userAgent: USER_AGENT[client], client };
}

/** Another upload of this song that isn't one of YouTube Music's own song tracks, or undefined. */
export async function otherUpload(yt: Innertube, track: Track): Promise<string | undefined> {
  const q = `${track.artists[0]?.name ?? ""} ${track.title}`.trim();
  const lists = await Promise.all([`${q} official audio`, q].map((x) => searchOne(yt, x, "video")));
  return pickUpload(track, lists.flat().map((i) => trackFromRow({ ...i, item_type: "song" })).filter((t): t is Track => !!t))?.id;
}

/**
 * The music video that goes with a song, like YouTube Music's Song / Video
 * switch. A plain video is its own answer. An "Art track" (a song with only
 * its cover as picture) uses YouTube's counterpart when it gives one, else the
 * top video result by the same artist with the same title and about the same length.
 */
export async function videoCounterpart(yt: Innertube, track: Track): Promise<string> {
  const r = await yt.actions.execute("/next", { videoId: track.id, client: "YTMUSIC" });
  const raw = JSON.stringify((r as { data?: unknown }).data ?? {});
  const counterpart = raw.match(/"counterpart":\[\{"counterpartRenderer":\{"playlistPanelVideoRenderer":\{[^]*?"videoId":"([\w-]{11})"/)?.[1];
  if (counterpart) return counterpart;
  if (raw.match(/"musicVideoType":"(\w+)"/)?.[1] !== "MUSIC_VIDEO_TYPE_ATV") return track.id;
  const artist = track.artists[0]?.name ?? "";
  const items = await searchOne(yt, `${artist} ${track.title} official music video`, "video");
  const want = track.title.toLowerCase().replace(/\s*[([].*$/, "").trim();
  // Versions that aren't the song's own video, unless the song's title says so.
  const other = /\b(remix|cover|live|lyrics?|karaoke|instrumental|slowed|sped|bass boosted|dance|reaction|zumba|8d)\b/i;
  for (const v of items.map((i) => trackFromRow(i)).filter((t): t is Track => !!t).slice(0, 6)) {
    const title = v.title.toLowerCase();
    const byArtist = v.artists.some((a) => a.name.toLowerCase() === artist.toLowerCase());
    const close = !track.duration || !v.duration || Math.abs(v.duration - track.duration) <= 90;
    if (byArtist && title.includes(want) && (!other.test(title) || other.test(track.title)) && close) return v.id;
  }
  return track.id;
}
