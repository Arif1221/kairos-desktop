// Reading what the user brings to Import a playlist: links, lists, files, and other
// services' public playlist pages. No network here, so all of it is tested.

/** A song to look for. A typed line has everything in `title`; a Spotify song link has only `spotify` until it's read. */
export type Wanted = { title: string; artist: string; seconds?: number; spotify?: string };
export type Service = "youtube" | "spotify" | "apple" | "deezer";
export type Link = { service: Service; url: string; id: string };
/** `total` is how many songs the service says the list has, when it says. */
export type Listing = { name: string; songs: Wanted[]; total?: number };

const MAX_SONGS = 5000;

/** Links from the phone apps' Share button, which lead to the real one. */
const SHORT = /https?:\/\/(?:link\.deezer\.com\/s\/|deezer\.page\.link\/|spotify\.link\/|spotify\.app\.link\/)[\w-]+/i;
export const shortLink = (text: string): string | null => text.match(SHORT)?.[0] ?? null;

/** The playlist or album a link points to, if the text is one we can read. Words around the link are fine ("Listen to … https://…"). */
export function linkFrom(text: string): Link | null {
  const links = text.match(/https?:\/\/[^\s<>"']+/gi);
  if (links && links.length > 1) return null; // a list of songs copied from Spotify
  const t = links ? links[0] : text.trim();
  const uri = t.match(/^spotify:(playlist|album):([A-Za-z0-9]{10,40})$/);
  if (uri) return { service: "spotify", id: uri[2], url: `https://open.spotify.com/embed/${uri[1]}/${uri[2]}` };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) {
    // An album page of YouTube Music has its id in the path.
    const page = u.pathname.match(/\/browse\/(MPREb_[\w-]+|VL[\w-]+)/)?.[1];
    const id = page?.replace(/^VL/, "") ?? u.searchParams.get("list")?.replace(/^VL/, "");
    return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? { service: "youtube", id, url: t } : null;
  }
  if (host === "open.spotify.com") {
    const m = u.pathname.match(/\/(playlist|album)\/([A-Za-z0-9]{10,40})/);
    return m && { service: "spotify", id: m[2], url: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  }
  if (host === "music.apple.com") {
    const m = u.pathname.match(/^\/[a-z]{2}\/(?:playlist|album)\/(?:[^/]+\/)?((?:pl\.)?[A-Za-z0-9.-]+)$/);
    return m && { service: "apple", id: m[1], url: `https://music.apple.com${u.pathname}` };
  }
  if (host === "deezer.com" || host.endsWith(".deezer.com")) {
    const m = u.pathname.match(/\/(playlist|album)\/(\d+)/);
    return m && { service: "deezer", id: m[2], url: `https://api.deezer.com/${m[1]}/${m[2]}` };
  }
  return null;
}

type Json = unknown;
const str = (v: Json) => (typeof v === "string" ? v.replace(/\u00a0/g, " ").trim() : "");
const num = (v: Json) => (typeof v === "number" && v > 0 ? v : undefined);

/** Every object inside `node` that `test` accepts, in order. */
function objects(node: Json, test: (o: Record<string, Json>) => boolean, out: Record<string, Json>[] = []) {
  if (Array.isArray(node)) for (const v of node) objects(v, test, out);
  else if (node && typeof node === "object") {
    const o = node as Record<string, Json>;
    if (test(o)) out.push(o);
    else for (const v of Object.values(o)) objects(v, test, out);
  }
  return out;
}

function pageJson(html: string, id: string): Json {
  const m = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`));
  if (!m) throw new Error("That page doesn't show its songs. Is the playlist public?");
  return JSON.parse(m[1]);
}

/** One song's page. Copying songs in Spotify's app gives a link for each, which gets past the 100 below. */
export function spotifySong(html: string): Wanted {
  const t = objects(pageJson(html, "__NEXT_DATA__"), (o) => o.type === "track" && Array.isArray(o.artists))[0];
  if (!t) throw new Error("Spotify didn't show that song.");
  const ms = num(t.duration);
  return { title: str(t.title) || str(t.name), artist: (t.artists as Record<string, Json>[]).map((a) => str(a.name)).join(", "), seconds: ms && ms / 1000 };
}

/** The guest token in that same page, which lets a website's player ask for the songs after the first 100. */
export const spotifyToken = (html: string) => html.match(/"accessToken"\s*:\s*"([\w-]{40,})"/)?.[1];

/** One page of what Spotify's web player asks for: 100 songs of a playlist. */
export function spotifyPage(json: Json): { songs: Wanted[]; total: number } {
  const list = objects(json, (o) => Array.isArray(o.items) && typeof o.totalCount === "number")[0];
  if (!list) throw new Error("Spotify didn't show the rest of that playlist.");
  const songs = objects(list.items, (o) => typeof o.name === "string" && "trackDuration" in o).map((t) => {
    const ms = num((t.trackDuration as Record<string, Json> | null)?.totalMilliseconds);
    const by = (t.artists as { items?: { profile?: { name?: Json } }[] } | undefined)?.items ?? [];
    return { title: str(t.name), artist: by.map((a) => str(a.profile?.name)).filter(Boolean).join(", "), seconds: ms && ms / 1000 };
  });
  return { songs: songs.filter((s) => s.title), total: list.totalCount as number };
}

/** The page Spotify makes for embedding a playlist in a website. It lists the first 100 songs. */
export function spotifySongs(html: string): Listing {
  const list = objects(pageJson(html, "__NEXT_DATA__"), (o) => Array.isArray(o.trackList))[0];
  if (!list) throw new Error("Spotify didn't show that playlist. It may be private. If it's public, try again.");
  const songs = (list.trackList as Record<string, Json>[]).map((t) => {
    const ms = num(t.duration);
    return { title: str(t.title), artist: str(t.subtitle), seconds: ms && ms / 1000 };
  });
  return { name: str(list.name) || str(list.title), songs: songs.filter((s) => s.title) };
}

export function appleSongs(html: string): Listing {
  const page = pageJson(html, "serialized-server-data");
  const isTrack = (o: Record<string, Json>) => typeof o.title === "string" && typeof o.id === "string" && o.id.startsWith("track-lockup");
  const head = objects(page, (o) => typeof o.id === "string" && o.id.includes("detail-header") && Array.isArray(o.items))[0];
  const top = (head?.items as Record<string, Json>[] | undefined)?.[0];
  const by = (top?.subtitleLinks as Record<string, Json>[] | undefined)?.map((l) => str(l.title)).join(", ") ?? "";
  const songs = objects(page, isTrack).map((t) => {
    const ms = num(t.duration);
    return { title: str(t.title), artist: str(t.artistName) || by, seconds: ms && ms / 1000 };
  });
  return { name: str(top?.title), songs, total: Number(top?.trackCount) || undefined };
}

/** One page of a Deezer playlist's or album's songs. */
export function deezerSongs(json: Json): { songs: Wanted[]; total?: number; more: boolean } {
  const d = (json ?? {}) as { error?: Json; data?: Record<string, Json>[]; total?: Json; next?: Json };
  if (d.error || !Array.isArray(d.data)) throw new Error("That playlist is private or doesn't exist.");
  const songs = d.data.map((t) => ({ title: str(t.title), artist: str((t.artist as Record<string, Json>)?.name), seconds: num(t.duration) }));
  return { songs: songs.filter((s) => s.title), total: num(d.total), more: !!d.next };
}

/** Rows of a CSV or TSV file. Quoted cells may hold commas, quotes and line breaks. */
export function cells(text: string, sep: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep || c === "\n") {
      rows[rows.length - 1].push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

const TITLE = /^(track ?name|title|name|song( name| title)?|track)$/i;
const ARTIST = /^(artist( ?names?)?(\(s\))?|artists?|artist name\(s\)|track artist)$/i;
const LENGTH = /^((track )?duration|length|time)( ?\(ms\)|_ms)?$/i;

/** Songs from pasted text or a file: a table with a header (Exportify, TuneMyMusic), an M3U list, or one song per line. */
export function songsFrom(text: string): Wanted[] {
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.slice(0, clean.search(/\r?\n|$/));
  const sep = [",", "\t", ";"].find((s) => cells(first, s)[0]?.some((h) => TITLE.test(h)) && cells(first, s)[0].length > 1);
  if (sep) {
    const [head, ...rows] = cells(clean, sep);
    const at = (re: RegExp) => head.findIndex((h) => re.test(h));
    const [t, a, d] = [at(TITLE), at(ARTIST), at(LENGTH)];
    const ms = d >= 0 && /ms/i.test(head[d]);
    return rows
      .map((r) => {
        const [m, s] = (r[d] ?? "").includes(":") ? r[d].split(":").map(Number) : [0, Number(r[d]) / (ms ? 1000 : 1)];
        return { title: r[t] ?? "", artist: (r[a] ?? "").replace(/;/g, ", "), seconds: num(m * 60 + s) };
      })
      .filter((w) => w.title)
      .slice(0, MAX_SONGS);
  }
  const m3u = /^#EXTM3U/i.test(clean);
  return clean
    .split(/\r?\n/)
    .map((l) => (m3u ? (l.match(/^#EXTINF:[^,]*,(.*)/i)?.[1] ?? "") : l.replace(/^\s*\d+[.)]\s+/, "").replace(/\t+/g, " - ")).trim())
    .filter((l) => l.length > 1)
    .slice(0, MAX_SONGS)
    .map((title) => {
      const spotify = title.match(/(?:open\.spotify\.com\/(?:intl-\w+\/)?track\/|spotify:track:)([A-Za-z0-9]{10,40})/)?.[1];
      return spotify ? { title: "Spotify song", artist: "", spotify } : { title, artist: "" };
    });
}

/** Drops what differs between services: "(feat. …)", '(From "Film")', "- Remastered 2011". */
export const plainTitle = (s: string) =>
  s
    .replace(/\s*[([](?:from|feat|ft|with|prod)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(?:from\b.*|.*\bremaster(?:ed)?\b.*|single version|radio edit)$/i, "")
    .replace(/\s*[([][^)\]]*\b(?:remaster(?:ed)?|official|lyrics?|audio|video)\b[^)\]]*[)\]]/gi, "")
    .trim() || s;

const SKIP = new Set(["the", "and", "feat", "ft", "official", "video", "audio", "lyric", "lyrics"]);
const wordsOf = (s: string) =>
  new Set(s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/\b(\p{L})\.(?=\p{L}\b)/gu, "$1").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").split(" ").filter((w) => w && !SKIP.has(w)));
const OTHER = /\b(remix|cover|live|karaoke|instrumental|slowed|reverb|sped|lofi|lo-fi|acoustic|8d|mashup|tribute|nightcore)\b/gi;
const versions = (s: string) => new Set((s.match(OTHER) ?? []).map((v) => v.toLowerCase()));

export const searchText = (w: Wanted) => `${plainTitle(w.title)} ${w.artist.split(",")[0]}`.trim();

/** How sure we are that a search result is the wanted song: 1 is certain, 0 is no. */
export function likeness(w: Wanted, got: { title: string; artists: { name: string }[]; duration?: number }): number {
  const want = wordsOf(searchText(w));
  const title = wordsOf(plainTitle(got.title));
  const have = new Set([...title, ...wordsOf(got.artists.map((a) => a.name).join(" "))]);
  if (!want.size || !title.size) return 0;
  const shared = [...want].filter((x) => have.has(x)).length / want.size;
  const extra = [...title].filter((x) => !want.has(x)).length / title.size;
  // A remix or live take is another recording, unless that's what was asked for.
  const [va, vb] = [versions(`${w.title} ${w.artist}`), versions(got.title)];
  const version = [...va].some((v) => !vb.has(v)) || [...vb].some((v) => !va.has(v)) ? 0.4 : 0;
  const off = w.seconds && got.duration ? Math.abs(w.seconds - got.duration) : 0;
  return Math.max(0, shared - 0.35 * extra - version - (off > 20 ? 0.3 : off > 7 ? 0.1 : 0));
}
export const SURE = 0.62;
export const MAYBE = 0.3;
