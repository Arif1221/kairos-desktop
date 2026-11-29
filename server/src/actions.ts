// Actions for YouTube Music Desktop.
//
// Catalogue data comes from YouTube's anonymous InnerTube API (the same
// WEB_REMIX client music.youtube.com serves to logged-out visitors). No
// cookies, no account, no API credentials beyond the client's public key.
// Playback is proxied: the server downloads each song's media itself
// (the signed googlevideo URLs are IP-bound and refuse the browser) and
// serves it back from blob storage on this app's own origin.
// The only stored library data is the user's own: likes, playlists,
// history and saved albums/artists.

import {
  defineAction,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

// ---------------------------------------------------------------------------
// InnerTube plumbing
// ---------------------------------------------------------------------------

const INNERTUBE_KEY = "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30";
const CLIENT = {
  clientName: "WEB_REMIX",
  clientVersion: "1.20240111.09.00",
  hl: "en",
  gl: "US",
};

async function innertube(
  endpoint: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(
    `https://music.youtube.com/youtubei/v1/${endpoint}?key=${INNERTUBE_KEY}&prettyPrint=false`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Origin: "https://music.youtube.com",
        Referer: "https://music.youtube.com/",
      },
      body: JSON.stringify({ context: { client: CLIENT }, ...body }),
    },
  );
  if (!res.ok) throw new Error(`YouTube request failed (${res.status})`);
  return (await res.json()) as Record<string, unknown>;
}

// Small in-memory cache for the home / explore feeds.
const feedCache = new Map<string, { at: number; data: unknown }>();
const FEED_TTL_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------------------
// Renderer parsing helpers
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

function asObj(v: unknown): Json | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Json)
    : null;
}

function runsText(v: unknown): string {
  const obj = asObj(v);
  if (!obj) return "";
  if (typeof obj.simpleText === "string") return obj.simpleText;
  const runs = obj.runs;
  if (Array.isArray(runs)) {
    return runs
      .map((r) => {
        const ro = asObj(r);
        return ro && typeof ro.text === "string" ? ro.text : "";
      })
      .join("");
  }
  return "";
}

function runsList(v: unknown): { text: string; browseId?: string }[] {
  const obj = asObj(v);
  const runs = obj?.runs;
  if (!Array.isArray(runs)) return [];
  const out: { text: string; browseId?: string }[] = [];
  for (const r of runs) {
    const ro = asObj(r);
    if (!ro || typeof ro.text !== "string") continue;
    const nav = asObj(ro.navigationEndpoint);
    const browse = asObj(nav?.browseEndpoint);
    out.push({
      text: ro.text,
      ...(typeof browse?.browseId === "string"
        ? { browseId: browse.browseId }
        : {}),
    });
  }
  return out;
}

function bestThumb(v: unknown): string {
  const obj = asObj(v);
  const thumbs =
    (Array.isArray(obj?.thumbnails) ? obj.thumbnails : null) ??
    (Array.isArray(asObj(obj?.thumbnail)?.thumbnails)
      ? asObj(obj?.thumbnail)?.thumbnails
      : null);
  if (!Array.isArray(thumbs) || thumbs.length === 0) return "";
  let best = "";
  let bestW = -1;
  for (const t of thumbs) {
    const to = asObj(t);
    if (to && typeof to.url === "string") {
      const w = typeof to.width === "number" ? to.width : 0;
      if (w >= bestW) {
        bestW = w;
        best = to.url;
      }
    }
  }
  return best;
}

function thumbFromRenderer(v: unknown): string {
  const obj = asObj(v);
  if (!obj) return "";
  const direct = bestThumb(obj.thumbnail);
  if (direct) return direct;
  // { musicThumbnailRenderer: { thumbnail: { thumbnails } } }
  const mr = asObj(obj.musicThumbnailRenderer);
  if (mr) {
    const t = bestThumb(mr.thumbnail);
    if (t) return t;
  }
  // { thumbnail: { musicThumbnailRenderer: { thumbnail } } }
  const inner = asObj(asObj(obj.thumbnail)?.musicThumbnailRenderer);
  if (inner) {
    const t = bestThumb(inner.thumbnail);
    if (t) return t;
  }
  const cropped = asObj(obj.croppedSquareThumbnailRenderer);
  if (cropped) return bestThumb(cropped.thumbnail);
  const croppedInner = asObj(asObj(obj.thumbnail)?.croppedSquareThumbnailRenderer);
  if (croppedInner) return bestThumb(croppedInner.thumbnail);
  return "";
}

function parseDuration(text: string): number | null {
  const m = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(text.trim());
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = m[3] ? Number(m[3]) : null;
  return c != null ? a * 3600 + b * 60 + c : a * 60 + b;
}

function navTarget(renderer: Json): {
  videoId?: string;
  browseId?: string;
  pageType?: string;
} {
  const candidates: unknown[] = [
    renderer.navigationEndpoint,
    asObj(renderer.overlay)?.musicItemThumbnailOverlayRenderer
      ? asObj(
          asObj(
            asObj(
              asObj(renderer.overlay)?.musicItemThumbnailOverlayRenderer,
            )?.content,
          )?.musicPlayButtonRenderer,
        )?.playNavigationEndpoint
      : null,
    asObj(renderer.onTap)?.watchEndpoint ? renderer.onTap : null,
  ];
  for (const cand of candidates) {
    const nav = asObj(cand);
    if (!nav) continue;
    const watch = asObj(nav.watchEndpoint);
    if (watch && typeof watch.videoId === "string") {
      return { videoId: watch.videoId };
    }
    const browse = asObj(nav.browseEndpoint);
    if (browse && typeof browse.browseId === "string") {
      const cfg = asObj(
        asObj(browse.browseEndpointContextSupportedConfigs)
          ?.browseEndpointContextMusicConfig,
      );
      return {
        browseId: browse.browseId,
        ...(typeof cfg?.pageType === "string"
          ? { pageType: cfg.pageType }
          : {}),
      };
    }
  }
  return {};
}

export interface CardItem {
  kind: "song" | "video" | "album" | "artist" | "playlist" | "mood";
  videoId: string | null;
  browseId: string | null;
  title: string;
  subtitle: string;
  artist: string;
  album: string;
  thumb: string;
  durationSec: number | null;
  wide: boolean;
}

function kindFromPageType(
  pageType: string | undefined,
  fallback: CardItem["kind"],
): CardItem["kind"] {
  switch (pageType) {
    case "MUSIC_PAGE_TYPE_ARTIST":
      return "artist";
    case "MUSIC_PAGE_TYPE_ALBUM":
      return "album";
    case "MUSIC_PAGE_TYPE_PLAYLIST":
      return "playlist";
    default:
      return fallback;
  }
}

function parseListItem(raw: unknown): CardItem | null {
  const r = asObj(raw);
  if (!r) return null;
  const cols = Array.isArray(r.flexColumns) ? r.flexColumns : [];
  const colText = (i: number) => {
    const col = asObj(cols[i]);
    const inner = asObj(col?.musicResponsiveListItemFlexColumnRenderer);
    return inner?.text;
  };
  const title = runsText(colText(0));
  if (!title) return null;
  const parts = runsList(colText(1))
    .map((p) => p.text)
    .join("")
    .split("•")
    .map((s) => s.trim())
    .filter(Boolean);
  const target = navTarget(r);
  const thumb = thumbFromRenderer(r);
  let durationSec: number | null = null;
  const fixed = Array.isArray(r.fixedColumns) ? r.fixedColumns : [];
  for (const f of fixed) {
    const fo = asObj(asObj(f)?.musicResponsiveListItemFixedColumnRenderer);
    const d = parseDuration(runsText(fo?.text));
    if (d != null) durationSec = d;
  }
  if (durationSec == null && parts.length > 0) {
    const last = parts[parts.length - 1] ?? "";
    const d = parseDuration(last);
    if (d != null) {
      durationSec = d;
      parts.pop();
    }
  }
  if (target.videoId) {
    // Mixed "All" results prefix the byline with a type label
    // ("Song • Artist • Album", "Video • Channel • views").
    let kind: CardItem["kind"] = "song";
    if (
      parts.length > 1 &&
      /^(song|video|episode)$/i.test(parts[0] ?? "")
    ) {
      const label = (parts.shift() ?? "").toLowerCase();
      if (label === "video") kind = "video";
    }
    const artist = parts[0] ?? "";
    const album = parts.length > 1 ? (parts[1] ?? "") : "";
    return {
      kind,
      videoId: target.videoId,
      browseId: null,
      title,
      subtitle: parts.join(" • "),
      artist,
      album,
      thumb:
        thumb ||
        `https://i.ytimg.com/vi/${target.videoId}/hqdefault.jpg`,
      durationSec,
      wide: false,
    };
  }
  if (target.browseId) {
    return {
      kind: kindFromPageType(target.pageType, "album"),
      videoId: null,
      browseId: target.browseId,
      title,
      subtitle: parts.join(" • "),
      artist: parts[0] ?? "",
      album: "",
      thumb,
      durationSec: null,
      wide: false,
    };
  }
  return null;
}

function parseTwoRowItem(raw: unknown): CardItem | null {
  const r = asObj(raw);
  if (!r) return null;
  const title = runsText(r.title);
  if (!title) return null;
  const subtitleParts = runsList(r.subtitle)
    .map((p) => p.text)
    .join("")
    .split("•")
    .map((s) => s.trim())
    .filter(Boolean);
  const target = navTarget(r);
  const thumb = thumbFromRenderer(asObj(r.thumbnailRenderer) ?? r);
  const aspect = typeof r.aspectRatio === "string" ? r.aspectRatio : "";
  const wide = aspect.includes("WIDE");
  let durationSec: number | null = null;
  if (subtitleParts.length > 0) {
    const d = parseDuration(subtitleParts[subtitleParts.length - 1] ?? "");
    if (d != null) {
      durationSec = d;
      subtitleParts.pop();
    }
  }
  if (target.videoId) {
    return {
      kind: wide ? "video" : "song",
      videoId: target.videoId,
      browseId: null,
      title,
      subtitle: subtitleParts.join(" • "),
      artist: subtitleParts[0] ?? "",
      album: subtitleParts[1] ?? "",
      thumb:
        thumb ||
        `https://i.ytimg.com/vi/${target.videoId}/hqdefault.jpg`,
      durationSec,
      wide,
    };
  }
  if (target.browseId) {
    return {
      kind: kindFromPageType(target.pageType, "playlist"),
      videoId: null,
      browseId: target.browseId,
      title,
      subtitle: subtitleParts.join(" • "),
      artist: subtitleParts[0] ?? "",
      album: "",
      thumb,
      durationSec: null,
      wide,
    };
  }
  return null;
}

function parseCardShelf(raw: unknown): CardItem | null {
  const r = asObj(raw);
  if (!r) return null;
  const title = runsText(r.title);
  if (!title) return null;
  const parts = runsText(r.subtitle)
    .split("•")
    .map((s) => s.trim())
    .filter(Boolean);
  const target = navTarget(r);
  const thumb = thumbFromRenderer(r);
  const kindLabel = (parts[0] ?? "").toLowerCase();
  let durationSec: number | null = null;
  if (parts.length > 0) {
    const d = parseDuration(parts[parts.length - 1] ?? "");
    if (d != null) {
      durationSec = d;
      parts.pop();
    }
  }
  if (target.videoId) {
    return {
      kind: kindLabel.includes("video") ? "video" : "song",
      videoId: target.videoId,
      browseId: null,
      title,
      subtitle: parts.join(" • "),
      artist: parts[1] ?? parts[0] ?? "",
      album: "",
      thumb:
        thumb || `https://i.ytimg.com/vi/${target.videoId}/hqdefault.jpg`,
      durationSec,
      wide: kindLabel.includes("video"),
    };
  }
  if (target.browseId) {
    return {
      kind: kindFromPageType(target.pageType, "album"),
      videoId: null,
      browseId: target.browseId,
      title,
      subtitle: parts.join(" • "),
      artist: parts[1] ?? "",
      album: "",
      thumb,
      durationSec: null,
      wide: false,
    };
  }
  return null;
}

/** List items that live outside any shelf (the mixed "All" search layout). */
function collectOrphans(
  node: unknown,
  out: CardItem[],
  inShelf = false,
  depth = 0,
): void {
  if (depth > 16 || node == null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) collectOrphans(child, out, inShelf, depth + 1);
    return;
  }
  const obj = node as Json;
  for (const [key, value] of Object.entries(obj)) {
    if (
      key === "musicShelfRenderer" ||
      key === "musicCarouselShelfRenderer" ||
      key === "musicCardShelfRenderer"
    ) {
      collectOrphans(value, out, true, depth + 1);
      continue;
    }
    if (!inShelf && key === "musicResponsiveListItemRenderer") {
      const item = parseListItem(value);
      if (item) out.push(item);
      continue;
    }
    if (!inShelf && key === "musicTwoRowItemRenderer") {
      const item = parseTwoRowItem(value);
      if (item) out.push(item);
      continue;
    }
    collectOrphans(value, out, inShelf, depth + 1);
  }
}

function parseShelfItems(contents: unknown): CardItem[] {
  if (!Array.isArray(contents)) return [];
  const items: CardItem[] = [];
  for (const c of contents) {
    const co = asObj(c);
    if (!co) continue;
    const item =
      parseListItem(co.musicResponsiveListItemRenderer) ??
      parseTwoRowItem(co.musicTwoRowItemRenderer) ??
      parseTwoRowItem(co.musicMultiRowListItemRenderer);
    if (item) items.push(item);
  }
  return items;
}

export interface Shelf {
  title: string;
  strapline: string;
  items: CardItem[];
}

/** Recursively collect every shelf (list or carousel) in a response tree. */
function collectShelves(node: unknown, out: Shelf[], depth = 0): void {
  if (depth > 14 || node == null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) collectShelves(child, out, depth + 1);
    return;
  }
  const obj = node as Json;
  for (const [key, value] of Object.entries(obj)) {
    const vr = asObj(value);
    if (key === "musicCardShelfRenderer" && vr) {
      const item = parseCardShelf(vr);
      if (item) {
        out.push({ title: "Top result", strapline: "", items: [item] });
      }
      continue;
    }
    if (
      (key === "musicShelfRenderer" ||
        key === "musicCarouselShelfRenderer") &&
      vr
    ) {
      let title = "";
      let strapline = "";
      if (key === "musicShelfRenderer") {
        title = runsText(vr.title);
      } else {
        const header = asObj(
          asObj(vr.header)?.musicCarouselShelfBasicHeaderRenderer,
        );
        title = runsText(header?.title);
        strapline = runsText(header?.strapline);
      }
      const items = parseShelfItems(vr.contents);
      if (items.length > 0) {
        out.push({ title: title || "More", strapline, items });
      }
      continue;
    }
    if (key === "gridRenderer" && vr) {
      const items = parseShelfItems(vr.items);
      if (items.length > 0) {
        out.push({ title: "Moods & genres", strapline: "", items });
      }
      continue;
    }
    collectShelves(value, out, depth + 1);
  }
}

function findRenderer(node: unknown, key: string, depth = 0): Json | null {
  if (depth > 14 || node == null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findRenderer(child, key, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  const obj = node as Json;
  for (const [k, v] of Object.entries(obj)) {
    if (k === key) {
      const vr = asObj(v);
      if (vr) return vr;
    }
    const hit = findRenderer(v, key, depth + 1);
    if (hit) return hit;
  }
  return null;
}

function shelvesFromResponse(data: Json, includeOrphans = false): Shelf[] {
  const shelves: Shelf[] = [];
  collectShelves(data, shelves);
  if (includeOrphans) {
    const orphans: CardItem[] = [];
    collectOrphans(data, orphans);
    const seenIds = new Set<string>();
    const unique = orphans.filter((o) => {
      const key = o.videoId ?? o.browseId ?? o.title;
      if (seenIds.has(key)) return false;
      seenIds.add(key);
      return true;
    });
    if (unique.length > 0) {
      shelves.push({ title: "Results", strapline: "", items: unique });
    }
  }
  // Drop shelves that are pure duplicates of an earlier one (same first id).
  const seen = new Set<string>();
  return shelves.filter((s) => {
    const key = `${s.title}|${s.items[0]?.videoId ?? s.items[0]?.browseId ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Shared zod shapes
// ---------------------------------------------------------------------------

const cardItem = z.object({
  kind: z.enum(["song", "video", "album", "artist", "playlist", "mood"]),
  videoId: z.string().nullable(),
  browseId: z.string().nullable(),
  title: z.string(),
  subtitle: z.string(),
  artist: z.string(),
  album: z.string(),
  thumb: z.string(),
  durationSec: z.number().nullable(),
  wide: z.boolean(),
});

const shelf = z.object({
  title: z.string(),
  strapline: z.string(),
  items: z.array(cardItem),
});

const trackInput = z.object({
  videoId: z.string().min(1).max(32),
  title: z.string().min(1).max(300),
  artist: z.string().max(300).default(""),
  album: z.string().max(300).default(""),
  thumb: z.string().max(2000).default(""),
  durationSec: z.number().int().positive().max(86400).nullable().default(null),
});

const trackOut = z.object({
  videoId: z.string(),
  title: z.string(),
  artist: z.string(),
  album: z.string(),
  thumb: z.string(),
  durationSec: z.number().nullable(),
});

type TrackRow = {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  thumb: string;
  durationSec: number | null;
};

// ---------------------------------------------------------------------------
// Server-side audio proxy (the playback path)
//
// Why a proxy at all: the googlevideo URLs YouTube mints are bound to
// the IP that resolved them. The previous design handed the resolved
// URL to the browser, where it 403'd — the browser's IP is not the
// server's — so every song failed in the browser even though the same
// URL fetched fine from here. Now the server downloads the media
// itself, stores it as a blob, and the browser plays a same-origin
// blob URL. The IP binding becomes the server's problem, and it is
// the server that resolved the URL.
//
// Which format the proxy fetches: the adaptive audio URLs (itag
// 139/140/251) are served with a hard window — verified repeatedly
// from this network, only the first 1 MiB of each adaptive URL is
// fetchable; any Range whose end passes byte 1048576 returns 403,
// regardless of client, User-Agent, pacing or request size, and the
// window does not slide with time or bytes served. The progressive
// muxed format (itag 18, 360p MP4) has no such window: its URL
// downloads in full via parallel Range chunks (verified end-to-end:
// complete 11 MB and 23 MB files, valid MP4 boxes), and itag 18 was
// present for every song tested. Browsers play its audio track in a
// plain <audio> element, so the proxy prefers itag 18 and falls back
// to the best adaptive audio only for the rare video with no
// progressive format (that fallback may be window-truncated; it is
// logged server-side when used).
//
// Resolution still comes from the anonymous ANDROID / IOS InnerTube
// `player` calls — the WEB / WEB_REMIX endpoints are bot-gated, and
// embedding music.youtube.com itself (ytmdesktop2-style) is not an
// option in a browser: the site sends `X-Frame-Options: SAMEORIGIN`,
// which Electron can strip and a web page cannot.
// ---------------------------------------------------------------------------

interface StreamClient {
  userAgent: string;
  client: Record<string, unknown>;
}

const STREAM_CLIENTS: StreamClient[] = [
  {
    userAgent:
      "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
    client: {
      clientName: "ANDROID",
      clientVersion: "20.10.38",
      androidSdkVersion: 34,
      hl: "en",
      gl: "US",
    },
  },
  {
    userAgent:
      "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X;)",
    client: {
      clientName: "IOS",
      clientVersion: "20.10.4",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.1.22D72",
      hl: "en",
      gl: "US",
    },
  },
];

interface ResolvedStream {
  /** Upstream googlevideo URL — server-side only, never sent to the client. */
  url: string;
  /** The resolving client's User-Agent, reused for the media fetch. */
  userAgent: string;
  /** Content type the proxied bytes are stored and served as. */
  blobType: string;
  /** Blob key extension matching the stored container. */
  ext: "mp4" | "webm";
  durationSec: number | null;
  expiresAt: number;
  /** True when the uncapped progressive format (itag 18) was found. */
  progressive: boolean;
}

// Signed googlevideo URLs live for ~6 hours; cache the resolution per
// video and reuse while comfortably inside the lifetime.
const streamCache = new Map<string, ResolvedStream>();
// Durations learned at resolve time, so a blob-cache hit can still
// report the track length without re-resolving.
const streamMeta = new Map<string, { durationSec: number | null }>();

async function resolveStream(videoId: string): Promise<ResolvedStream> {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt - Date.now() > 5 * 60 * 1000) return cached;
  let lastReason = "unavailable";
  for (const sc of STREAM_CLIENTS) {
    let data: Json;
    try {
      const res = await fetch(
        `https://music.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": sc.userAgent,
          },
          body: JSON.stringify({
            context: { client: sc.client },
            videoId,
            racyCheckOk: true,
            contentCheckOk: true,
          }),
        },
      );
      if (!res.ok) continue;
      data = (await res.json()) as Json;
    } catch {
      continue;
    }
    const status = asObj(data.playabilityStatus);
    if (status?.status !== "OK") {
      if (typeof status?.reason === "string") lastReason = status.reason;
      continue;
    }
    const sd = asObj(data.streamingData);
    const details = asObj(data.videoDetails);
    const lenSec =
      typeof details?.lengthSeconds === "string"
        ? Number(details.lengthSeconds)
        : NaN;
    const durationSec =
      Number.isFinite(lenSec) && lenSec > 0 ? lenSec : null;
    const ttlSec =
      typeof sd?.expiresInSeconds === "number" ? sd.expiresInSeconds : 3600;
    const base = {
      userAgent: sc.userAgent,
      durationSec,
      // Stay well inside the signed lifetime.
      expiresAt: Date.now() + Math.min(ttlSec, 5 * 3600) * 1000,
    };
    // First choice: the progressive muxed format — itag 18 when offered
    // (it was, for every song tested), else any direct progressive URL.
    // Its googlevideo URL carries no 1 MiB window, so the proxy can
    // download the whole file. Stored as audio/mp4: the container is
    // MP4 and the <audio> element plays its audio track.
    const progressive = Array.isArray(sd?.formats) ? sd.formats : [];
    let prog: Json | null = null;
    for (const raw of progressive) {
      const f = asObj(raw);
      if (!f || typeof f.url !== "string") continue;
      if (f.itag === 18) {
        prog = f;
        break;
      }
      if (!prog) prog = f;
    }
    if (prog && typeof prog.url === "string") {
      const resolved: ResolvedStream = {
        ...base,
        url: prog.url,
        blobType: "audio/mp4",
        ext: "mp4",
        progressive: true,
      };
      streamCache.set(videoId, resolved);
      streamMeta.set(videoId, { durationSec });
      return resolved;
    }
    // Fallback: the best adaptive audio format. Its URL is capped at
    // 1 MiB by googlevideo (see the section header), so this path can
    // only ever serve the start of a track — better than silence for
    // the rare video with no progressive format, and logged as such.
    const formats = Array.isArray(sd?.adaptiveFormats)
      ? sd.adaptiveFormats
      : [];
    const audio: { url: string; mimeType: string; bitrate: number }[] = [];
    for (const raw of formats) {
      const f = asObj(raw);
      if (!f) continue;
      if (typeof f.url !== "string" || typeof f.mimeType !== "string") {
        continue;
      }
      if (!f.mimeType.startsWith("audio/")) continue;
      audio.push({
        url: f.url,
        mimeType: f.mimeType,
        bitrate: typeof f.bitrate === "number" ? f.bitrate : 0,
      });
    }
    if (audio.length === 0) continue;
    const byBitrate = (a: { bitrate: number }, b: { bitrate: number }) =>
      b.bitrate - a.bitrate;
    const pick =
      audio
        .filter((f) => f.mimeType.startsWith("audio/mp4"))
        .sort(byBitrate)[0] ?? [...audio].sort(byBitrate)[0];
    if (!pick) continue;
    const blobType = pick.mimeType.split(";")[0]?.trim() || "audio/mp4";
    console.warn(
      `[ytm-stream] ${videoId}: no progressive format; adaptive fallback (${blobType}) is window-capped at 1 MiB and will truncate`,
    );
    const resolved: ResolvedStream = {
      ...base,
      url: pick.url,
      blobType,
      ext: blobType === "audio/webm" ? "webm" : "mp4",
      progressive: false,
    };
    streamCache.set(videoId, resolved);
    streamMeta.set(videoId, { durationSec });
    return resolved;
  }
  throw new Error(`This track can't be streamed (${lastReason}).`);
}

// ---------------------------------------------------------------------------
// The proxy download: fetch the whole media file from googlevideo with
// parallel Range chunks, retrying throttled chunks with backoff. The
// upstream URL is bound to this server's IP — which is exactly the IP
// doing the fetching — so the binding that broke browser playback is
// satisfied here.
// ---------------------------------------------------------------------------

const PROXY_CHUNK = 1024 * 1024;
const PROXY_WORKERS = 6;
const PROXY_MAX_BYTES = 96 * 1024 * 1024;
const PROXY_MAX_TRACKS = 48;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fetchChunk(
  videoId: string,
  url: string,
  userAgent: string,
  start: number,
  end: number,
): Promise<{ buf: Uint8Array; total: number }> {
  let lastErr = "unknown error";
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Range: `bytes=${start}-${end}`, "User-Agent": userAgent },
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 206) {
        const cr = res.headers.get("content-range") ?? "";
        const total = Number(cr.split("/")[1]);
        const buf = new Uint8Array(await res.arrayBuffer());
        return {
          buf,
          total: Number.isFinite(total) && total > 0 ? total : buf.length,
        };
      }
      if (res.status === 200 && start === 0) {
        // The server ignored the Range header and sent the whole file.
        const buf = new Uint8Array(await res.arrayBuffer());
        return { buf, total: buf.length };
      }
      lastErr = `HTTP ${res.status}`;
      console.error(
        `[ytm-proxy] ${videoId}: chunk ${start}-${end} attempt ${attempt} -> ${lastErr}`,
      );
      await res.body?.cancel().catch(() => undefined);
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
      console.error(
        `[ytm-proxy] ${videoId}: chunk ${start}-${end} attempt ${attempt} -> ${lastErr}`,
      );
    }
    if (attempt < 4) await sleep(700 * attempt);
  }
  throw new Error(`download stalled at byte ${start} (${lastErr})`);
}

async function fetchMediaBytes(
  videoId: string,
  stream: ResolvedStream,
): Promise<Uint8Array> {
  const first = await fetchChunk(
    videoId,
    stream.url,
    stream.userAgent,
    0,
    PROXY_CHUNK - 1,
  );
  const total = first.total;
  if (total > PROXY_MAX_BYTES) {
    throw new Error(
      `this track is too large to proxy (${Math.round(total / 1048576)} MB)`,
    );
  }
  if (first.buf.length >= total) return first.buf;
  const count = Math.ceil(total / PROXY_CHUNK);
  const parts: (Uint8Array | null)[] = new Array<Uint8Array | null>(
    count,
  ).fill(null);
  parts[0] = first.buf;
  let next = 1;
  const worker = async () => {
    while (next < count) {
      const i = next++;
      const start = i * PROXY_CHUNK;
      const end = Math.min(start + PROXY_CHUNK - 1, total - 1);
      const { buf } = await fetchChunk(
        videoId,
        stream.url,
        stream.userAgent,
        start,
        end,
      );
      parts[i] = buf;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(PROXY_WORKERS, count - 1) }, worker),
  );
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    if (!part) throw new Error("download incomplete (missing chunk)");
    out.set(part, offset);
    offset += part.length;
  }
  if (offset !== total) {
    throw new Error(
      `download incomplete (${offset} of ${total} bytes)`,
    );
  }
  return out;
}

/** Keep the proxied-audio cache bounded: newest tracks stay, rest go. */
async function pruneAudioCache(ctx: Ctx, keepKey: string): Promise<void> {
  try {
    const items = await ctx.blobs.list("audio/");
    if (items.length <= PROXY_MAX_TRACKS) return;
    const oldestFirst = [...items].sort(
      (a, b) => a.createdAtMs - b.createdAtMs,
    );
    for (const item of oldestFirst.slice(
      0,
      items.length - PROXY_MAX_TRACKS,
    )) {
      if (item.key !== keepKey) await ctx.blobs.delete(item.key);
    }
  } catch {
    // Pruning is housekeeping; never fail a play over it.
  }
}

// One in-flight proxy job per video: concurrent plays of the same
// track share a single download.
const proxyJobs = new Map<
  string,
  Promise<{ url: string; mimeType: string; durationSec: number | null }>
>();

async function proxyTrack(
  ctx: Ctx,
  videoId: string,
): Promise<{ url: string; mimeType: string; durationSec: number | null }> {
  const stream = await resolveStream(videoId);
  let bytes: Uint8Array;
  try {
    bytes = await fetchMediaBytes(videoId, stream);
  } catch (e) {
    // A stale signed URL is the likeliest cause; drop the cached
    // resolution so the next attempt mints a fresh one.
    streamCache.delete(videoId);
    const detail = e instanceof Error ? e.message : String(e);
    console.error(`[ytm-proxy] ${videoId}: ${detail}`);
    throw new Error(`This track's audio couldn't be fetched (${detail}).`);
  }
  const key = `audio/${videoId}.${stream.ext}`;
  await ctx.blobs.put(key, bytes, { contentType: stream.blobType });
  void pruneAudioCache(ctx, key);
  return {
    url: await ctx.blobs.getUrl(key, { expiresInSeconds: 6 * 3600 }),
    mimeType: stream.blobType,
    durationSec: stream.durationSec,
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

const SEARCH_PARAMS: Record<string, string> = {
  songs: "EgWKAQIIAWoKEAoQAxAEEAkQBQ%3D%3D",
  videos: "EgWKAQIQAWoKEAoQAxAEEAkQBQ%3D%3D",
  albums: "EgWKAQIYAWoKEAoQAxAEEAkQBQ%3D%3D",
  artists: "EgWKAQIgAWoKEAoQAxAEEAkQBQ%3D%3D",
  playlists: "EgWKAQIoAWoKEAoQAxAEEAkQBQ%3D%3D",
};

export const Actions = {
  getHome: defineAction({
    description:
      "Fetches the anonymous YouTube Music home feed shelves (logged-out).",
    request: z.object({ refresh: z.boolean().default(false) }),
    response: z.object({ shelves: z.array(shelf) }),
    async handler(_ctx, args) {
      const cached = feedCache.get("home");
      if (!args.refresh && cached && Date.now() - cached.at < FEED_TTL_MS) {
        return cached.data as { shelves: Shelf[] };
      }
      const data = await innertube("browse", { browseId: "FEmusic_home" });
      const result = { shelves: shelvesFromResponse(data) };
      feedCache.set("home", { at: Date.now(), data: result });
      return result;
    },
  }),

  getExplore: defineAction({
    description:
      "Fetches the anonymous YouTube Music explore feed: charts, moods and genres.",
    request: z.object({ refresh: z.boolean().default(false) }),
    response: z.object({ shelves: z.array(shelf) }),
    async handler(_ctx, args) {
      const cached = feedCache.get("explore");
      if (!args.refresh && cached && Date.now() - cached.at < FEED_TTL_MS) {
        return cached.data as { shelves: Shelf[] };
      }
      const data = await innertube("browse", { browseId: "FEmusic_explore" });
      const result = { shelves: shelvesFromResponse(data) };
      feedCache.set("explore", { at: Date.now(), data: result });
      return result;
    },
  }),

  searchMusic: defineAction({
    description:
      "Searches YouTube Music anonymously with an optional type filter (songs, videos, albums, artists, playlists).",
    request: z.object({
      query: z.string().trim().min(1).max(200),
      filter: z
        .enum(["all", "songs", "videos", "albums", "artists", "playlists"])
        .default("all"),
    }),
    response: z.object({ shelves: z.array(shelf) }),
    async handler(_ctx, args) {
      const body: Record<string, unknown> = { query: args.query };
      const params = SEARCH_PARAMS[args.filter];
      if (params) body.params = params;
      const data = await innertube("search", body);
      let shelves = shelvesFromResponse(data, args.filter === "all");
      if (args.filter !== "all" && shelves.length > 0) {
        const label = args.filter[0]!.toUpperCase() + args.filter.slice(1);
        shelves = shelves.map((s, i) =>
          i === 0 ? { ...s, title: s.title || label } : s,
        );
      }
      return { shelves };
    },
  }),

  getBrowse: defineAction({
    description:
      "Opens an artist, album, playlist or mood page by its YouTube browse id, anonymously.",
    request: z.object({ browseId: z.string().min(1).max(200) }),
    response: z.object({
      header: z.object({
        title: z.string(),
        subtitle: z.string(),
        description: z.string(),
        thumb: z.string(),
      }),
      shelves: z.array(shelf),
    }),
    async handler(_ctx, args) {
      const data = await innertube("browse", { browseId: args.browseId });
      const detail = findRenderer(data, "musicDetailHeaderRenderer");
      const immersive = findRenderer(data, "musicImmersiveHeaderRenderer");
      const visual = findRenderer(data, "musicVisualHeaderRenderer");
      const headerRenderer = detail ?? immersive ?? visual;
      let header = { title: "", subtitle: "", description: "", thumb: "" };
      if (headerRenderer) {
        header = {
          title: runsText(headerRenderer.title),
          subtitle: runsText(headerRenderer.subtitle),
          description:
            runsText(headerRenderer.description) ||
            runsText(
              asObj(headerRenderer.thumbnail)?.croppedSquareThumbnailRenderer,
            ),
          thumb: thumbFromRenderer(headerRenderer),
        };
      }
      if (!header.description) {
        const descShelf = findRenderer(data, "musicDescriptionShelfRenderer");
        if (descShelf) {
          header.description = runsText(descShelf.description);
        }
      }
      const shelves = shelvesFromResponse(data);
      if (!header.title && shelves.length > 0) {
        header.title = shelves[0]!.items[0]?.title ?? "";
      }
      return { header, shelves };
    },
  }),

  getUpNext: defineAction({
    description:
      "Fetches the anonymous Up Next radio queue for a video: the tracks YouTube would play after it, logged-out.",
    request: z.object({ videoId: z.string().min(1).max(32) }),
    response: z.object({ tracks: z.array(trackOut) }),
    async handler(_ctx, args) {
      const data = await innertube("next", {
        videoId: args.videoId,
        playlistId: `RDAMVM${args.videoId}`,
        isAudioOnly: true,
      });
      const panel = findRenderer(data, "playlistPanelRenderer");
      const contents = Array.isArray(panel?.contents) ? panel.contents : [];
      const tracks: TrackRow[] = [];
      for (const c of contents) {
        const vr = asObj(asObj(c)?.playlistPanelVideoRenderer);
        if (!vr || typeof vr.videoId !== "string") continue;
        const byline = runsList(vr.longBylineText)
          .map((p) => p.text)
          .join("")
          .split("•")
          .map((s) => s.trim())
          .filter(Boolean);
        tracks.push({
          videoId: vr.videoId,
          title: runsText(vr.title),
          artist: byline[0] ?? "",
          album: byline[1] ?? "",
          thumb:
            bestThumb(vr.thumbnail) ||
            `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
          durationSec: parseDuration(runsText(vr.lengthText)),
        });
      }
      return { tracks };
    },
  }),

  getStream: defineAction({
    description:
      "Returns a playable same-origin URL for a track: the server resolves the song via YouTube's anonymous player endpoint, downloads the media itself (the signed URLs are IP-bound and 403 in the browser), caches it as a blob, and returns the blob URL for the audio element.",
    request: z.object({ videoId: z.string().min(1).max(32) }),
    response: z.object({
      url: z.string(),
      mimeType: z.string(),
      durationSec: z.number().nullable(),
    }),
    async handler(ctx, args) {
      const videoId = args.videoId;
      // Fast path: this track was already proxied — just re-mint the
      // blob URL, no upstream traffic at all.
      for (const ext of ["mp4", "webm"] as const) {
        const key = `audio/${videoId}.${ext}`;
        const head = await ctx.blobs.head(key).catch(() => null);
        if (head && head.size > 0) {
          return {
            url: await ctx.blobs.getUrl(key, { expiresInSeconds: 6 * 3600 }),
            mimeType: ext === "mp4" ? "audio/mp4" : "audio/webm",
            durationSec: streamMeta.get(videoId)?.durationSec ?? null,
          };
        }
      }
      let job = proxyJobs.get(videoId);
      if (!job) {
        job = proxyTrack(ctx, videoId).finally(() => {
          proxyJobs.delete(videoId);
        });
        proxyJobs.set(videoId, job);
      }
      return job;
    },
  }),

  getLyrics: defineAction({
    description:
      "Fetches synced lyrics for a track from LRCLIB, matched by title, artist and duration.",
    request: z.object({
      title: z.string().trim().min(1).max(300),
      artist: z.string().max(300).default(""),
      durationSec: z.number().int().positive().max(86400).nullable().default(null),
    }),
    response: z.object({
      found: z.boolean(),
      lines: z.array(z.object({ timeSec: z.number(), text: z.string() })),
      plain: z.string(),
    }),
    async handler(_ctx, args) {
      const cleanTitle = args.title
        .replace(/\s*\((feat\.|featuring|with)[^)]*\)/gi, "")
        .replace(/\s*-\s*(official|music)?\s*video.*$/gi, "")
        .trim();
      const params = new URLSearchParams({ track_name: cleanTitle });
      if (args.artist) {
        params.set(
          "artist_name",
          args.artist.split(/[,&]/)[0]?.trim() ?? args.artist,
        );
      }
      const res = await fetch(
        `https://lrclib.net/api/search?${params.toString()}`,
        { headers: { "User-Agent": "YouTubeMusicDesktop/1.0" } },
      );
      if (!res.ok) return { found: false, lines: [], plain: "" };
      const hits = (await res.json()) as {
        duration?: number;
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
        instrumental?: boolean;
      }[];
      if (!Array.isArray(hits) || hits.length === 0) {
        return { found: false, lines: [], plain: "" };
      }
      const scored = [...hits].sort((a, b) => {
        const da =
          args.durationSec != null && a.duration
            ? Math.abs(a.duration - args.durationSec)
            : 30;
        const db =
          args.durationSec != null && b.duration
            ? Math.abs(b.duration - args.durationSec)
            : 30;
        const sa = (a.syncedLyrics ? 0 : 10) + da;
        const sb = (b.syncedLyrics ? 0 : 10) + db;
        return sa - sb;
      });
      const hit = scored[0];
      if (!hit || hit.instrumental) {
        return { found: false, lines: [], plain: "" };
      }
      const lines: { timeSec: number; text: string }[] = [];
      if (hit.syncedLyrics) {
        for (const raw of hit.syncedLyrics.split("\n")) {
          const m = /^\[(\d+):([0-5]\d)(?:\.(\d+))?\]\s?(.*)$/.exec(raw);
          if (!m) continue;
          const timeSec =
            Number(m[1]) * 60 +
            Number(m[2]) +
            (m[3] ? Number(`0.${m[3]}`) : 0);
          lines.push({ timeSec, text: m[4] ?? "" });
        }
        lines.sort((a, b) => a.timeSec - b.timeSec);
      }
      return {
        found: lines.length > 0 || !!hit.plainLyrics,
        lines,
        plain: hit.plainLyrics ?? "",
      };
    },
  }),

  // -------------------------------------------------------------------------
  // Local library (the user's own rows; nothing to do with a Google account)
  // -------------------------------------------------------------------------

  getLibrary: defineAction({
    description:
      "Returns the user's local library: liked tracks, playlists with counts, recent history and saved albums/artists.",
    request: z.object({}),
    response: z.object({
      likes: z.array(trackOut),
      playlists: z.array(
        z.object({ id: z.number(), name: z.string(), count: z.number() }),
      ),
      history: z.array(trackOut),
      saved: z.array(
        z.object({
          browseId: z.string(),
          kind: z.enum(["album", "artist", "playlist"]),
          title: z.string(),
          subtitle: z.string(),
          thumb: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [likeRows, playlistRows, itemRows, historyRows, savedRows] =
        await Promise.all([
          db.select().from(schema.likes).orderBy(desc(schema.likes.id)),
          db.select().from(schema.playlists).orderBy(desc(schema.playlists.id)),
          db.select().from(schema.playlistItems),
          db.select().from(schema.history).orderBy(desc(schema.history.id)).limit(50),
          db.select().from(schema.saved).orderBy(desc(schema.saved.id)),
        ]);
      const counts = new Map<number, number>();
      for (const it of itemRows) {
        counts.set(it.playlistId, (counts.get(it.playlistId) ?? 0) + 1);
      }
      const toTrack = (r: TrackRow & object): TrackRow => ({
        videoId: (r as TrackRow).videoId,
        title: (r as TrackRow).title,
        artist: (r as TrackRow).artist,
        album: (r as TrackRow).album,
        thumb: (r as TrackRow).thumb,
        durationSec: (r as TrackRow).durationSec,
      });
      return {
        likes: likeRows.map(toTrack),
        playlists: playlistRows.map((p) => ({
          id: p.id,
          name: p.name,
          count: counts.get(p.id) ?? 0,
        })),
        history: historyRows.map(toTrack),
        saved: savedRows.map((s) => ({
          browseId: s.browseId,
          kind: s.kind,
          title: s.title,
          subtitle: s.subtitle,
          thumb: s.thumb,
        })),
      };
    },
  }),

  toggleLike: defineAction({
    description: "Likes or unlikes a track in the local library.",
    request: z.object({ track: trackInput }),
    response: z.object({ liked: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.likes)
        .where(eq(schema.likes.videoId, args.track.videoId));
      if (existing.length > 0) {
        await db
          .delete(schema.likes)
          .where(eq(schema.likes.videoId, args.track.videoId));
        ctx.invalidateQueries();
        return { liked: false };
      }
      await db.insert(schema.likes).values({ ...args.track });
      ctx.invalidateQueries();
      return { liked: true };
    },
  }),

  createPlaylist: defineAction({
    description: "Creates a local playlist with the given name.",
    request: z.object({ name: z.string().trim().min(1).max(80) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .insert(schema.playlists)
        .values({ name: args.name })
        .returning({ id: schema.playlists.id });
      const row = rows[0];
      if (!row) throw new Error("createPlaylist: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deletePlaylist: defineAction({
    description: "Deletes a local playlist and its items.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.playlistItems)
        .where(eq(schema.playlistItems.playlistId, args.id));
      await db
        .delete(schema.playlists)
        .where(eq(schema.playlists.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getPlaylistItems: defineAction({
    description: "Lists the tracks in one local playlist, in added order.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ items: z.array(trackOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.playlistItems)
        .where(eq(schema.playlistItems.playlistId, args.id))
        .orderBy(asc(schema.playlistItems.id));
      return {
        items: rows.map((r) => ({
          videoId: r.videoId,
          title: r.title,
          artist: r.artist,
          album: r.album,
          thumb: r.thumb,
          durationSec: r.durationSec,
        })),
      };
    },
  }),

  addToPlaylist: defineAction({
    description: "Adds a track to a local playlist (no duplicates).",
    request: z.object({
      playlistId: z.number().int().positive(),
      track: trackInput,
    }),
    response: z.object({ added: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.playlistItems)
        .where(eq(schema.playlistItems.playlistId, args.playlistId));
      if (existing.some((r) => r.videoId === args.track.videoId)) {
        return { added: false };
      }
      await db.insert(schema.playlistItems).values({
        playlistId: args.playlistId,
        ...args.track,
      });
      ctx.invalidateQueries();
      return { added: true };
    },
  }),

  removeFromPlaylist: defineAction({
    description: "Removes a track from a local playlist.",
    request: z.object({
      playlistId: z.number().int().positive(),
      videoId: z.string().min(1).max(32),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.playlistItems)
        .where(eq(schema.playlistItems.playlistId, args.playlistId));
      for (const r of rows) {
        if (r.videoId === args.videoId) {
          await db
            .delete(schema.playlistItems)
            .where(eq(schema.playlistItems.id, r.id));
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleSave: defineAction({
    description: "Saves or unsaves an album, artist or playlist page locally.",
    request: z.object({
      browseId: z.string().min(1).max(200),
      kind: z.enum(["album", "artist", "playlist"]),
      title: z.string().min(1).max(300),
      subtitle: z.string().max(300).default(""),
      thumb: z.string().max(2000).default(""),
    }),
    response: z.object({ saved: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.saved)
        .where(eq(schema.saved.browseId, args.browseId));
      if (existing.length > 0) {
        await db
          .delete(schema.saved)
          .where(eq(schema.saved.browseId, args.browseId));
        ctx.invalidateQueries();
        return { saved: false };
      }
      await db.insert(schema.saved).values({ ...args });
      ctx.invalidateQueries();
      return { saved: true };
    },
  }),

  recordPlay: defineAction({
    description:
      "Records a played track in local history (keeps the newest 200 plays).",
    request: z.object({ track: trackInput }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.history).values({ ...args.track });
      const rows = await db
        .select({ id: schema.history.id })
        .from(schema.history)
        .orderBy(desc(schema.history.id));
      const stale = rows.slice(200);
      for (const r of stale) {
        await db.delete(schema.history).where(eq(schema.history.id, r.id));
      }
      return { ok: true };
    },
  }),

  clearHistory: defineAction({
    description: "Clears the local play history.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.history);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
