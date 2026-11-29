// Shared InnerTube plumbing for the Vercel Serverless Functions.
//
// Ported from the Muse Spaces server (server/src/actions.ts). Catalogue
// data comes from YouTube's anonymous InnerTube API (WEB_REMIX client),
// no cookies, no account. Stream resolution uses the anonymous ANDROID /
// IOS player endpoints. No @hatch/space-sdk, no drizzle, no zod here.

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

export async function innertube(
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
export const feedCache = new Map<string, { at: number; data: unknown }>();
export const FEED_TTL_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------------------
// Renderer parsing helpers
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

function asObj(v: unknown): Json | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Json)
    : null;
}

export function runsText(v: unknown): string {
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

export function runsList(v: unknown): { text: string; browseId?: string }[] {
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

export function bestThumb(v: unknown): string {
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

export function thumbFromRenderer(v: unknown): string {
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

export function parseDuration(text: string): number | null {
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

export function findRenderer(node: unknown, key: string, depth = 0): Json | null {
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

export function shelvesFromResponse(data: Json, includeOrphans = false): Shelf[] {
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

export const SEARCH_PARAMS: Record<string, string> = {
  songs: "EgWKAQIIAWoKEAoQAxAEEAkQBQ%3D%3D",
  videos: "EgWKAQIQAWoKEAoQAxAEEAkQBQ%3D%3D",
  albums: "EgWKAQIYAWoKEAoQAxAEEAkQBQ%3D%3D",
  artists: "EgWKAQIgAWoKEAoQAxAEEAkQBQ%3D%3D",
  playlists: "EgWKAQIoAWoKEAoQAxAEEAkQBQ%3D%3D",
};

interface StreamClient {
  userAgent: string;
  client: Record<string, unknown>;
  /** InnerTube host; defaults to music.youtube.com. */
  host?: string;
}

const STREAM_CLIENTS: StreamClient[] = [
  // Music clients first: the catalogue (WEB_REMIX) works from Vercel's
  // datacentre IPs, but the plain ANDROID/IOS player calls get bot-gated
  // there ("Sign in to confirm you're not a bot"). The music-specific and
  // embedded clients are tried first as they are the least gated.
  {
    userAgent:
      "com.google.android.apps.youtube.music/7.09.53 (Linux; U; Android 14) gzip",
    client: {
      clientName: "ANDROID_MUSIC",
      clientVersion: "7.09.53",
      androidSdkVersion: 34,
      hl: "en",
      gl: "US",
    },
  },
  {
    userAgent:
      "com.google.ios.youtubemusic/7.09.53 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X;)",
    client: {
      clientName: "IOS_MUSIC",
      clientVersion: "7.09.53",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.1.22D72",
      hl: "en",
      gl: "US",
    },
  },
  {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    client: {
      clientName: "WEB_REMIX",
      clientVersion: "1.20240111.09.00",
      hl: "en",
      gl: "US",
    },
  },
  {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    client: {
      clientName: "WEB_EMBEDDED_PLAYER",
      clientVersion: "1.20240111.09.00",
      hl: "en",
      gl: "US",
    },
  },
  {
    // TV clients are historically the least bot-gated player clients.
    userAgent:
      "Mozilla/5.0 (Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36",
    client: {
      clientName: "TVHTML5",
      clientVersion: "7.20240111.09.00",
      hl: "en",
      gl: "US",
    },
  },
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
  {
    // Desktop web client against the www host — a different code path
    // from the music host, tried last.
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    host: "www.youtube.com",
    client: {
      clientName: "WEB",
      clientVersion: "2.20240111.09.00",
      hl: "en",
      gl: "US",
    },
  },
  {
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    host: "www.youtube.com",
    client: {
      clientName: "MWEB",
      clientVersion: "2.20240111.09.00",
      hl: "en",
      gl: "US",
    },
  },
];

export interface ResolvedStream {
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

export async function resolveStream(videoId: string): Promise<ResolvedStream> {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt - Date.now() > 5 * 60 * 1000) return cached;
  let lastReason = "unavailable";
  for (const sc of STREAM_CLIENTS) {
    let data: Json;
    try {
      const res = await fetch(
        `https://${sc.host ?? "music.youtube.com"}/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`,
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

