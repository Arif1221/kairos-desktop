// Finds the music video that goes with a song, by the same rules as the Android app (VideoMatch.kt).
// A song on YouTube Music is usually an upload with only a still picture; its video is another upload,
// which has to be searched for and checked: same title, same artist, nearly the same length.

export type VideoHit = { id: string; title: string; by: string; duration?: number; views?: number; thumb?: string };
type Song = { title: string; artist: string; duration?: number };

// Not the song's own video, unless the song's title says so itself.
const OFF = [
  "reaction", "react", "cover", "karaoke", "instrumental", "remix", "slowed", "reverb", "8d", "sped up", "bass boosted", "tutorial", "lesson",
  "mashup", "live", "shorts", "status", "ringtone", "whatsapp", "trailer", "teaser", "making", "behind the scenes", "fmv", "edit", "parody",
  "jukebox", "nonstop", "non-stop", "acoustic", "unplugged",
];
const GENERIC = new Set(["official", "video", "full", "song", "music", "new", "lyrical", "hd", "4k"]);

/** Uploads that are the sound over a picture or over moving words, told by their title. */
export const NOT_A_VIDEO = /(?<![\p{L}\p{N}])(lyrics?|lyric video|visuali[sz]er|official audio|audio only|letra|testo)(?![\p{L}\p{N}])/iu;

/**
 * YouTube Music marks no official video for many film songs and studio sessions, though a label's channel has one.
 * Such an upload counts when millions watched it and its title says what it is; fan edits rarely have both.
 */
export const wellKnown = (h: VideoHit): boolean =>
  (h.views ?? 0) >= 2e6 && !NOT_A_VIDEO.test(h.title) && /\b((official|full|music|film)\s+(music\s+)?(video|song|version)|coke studio|studio sessions?|mtv)\b/i.test(h.title);

/** On the artist's own channel, and called a video there. */
export function ownVideo(artist: string, h: VideoHit): boolean {
  const name = words(artist).join("");
  return name.length > 2 && words(h.by).join("").startsWith(name) && words(h.title).includes("video") && !NOT_A_VIDEO.test(h.title);
}

/** Lowercase words without Latin accents. Vowel signs of Bengali, Hindi and so on stay: they change the word. */
export const words = (s: string): string[] =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/['’‘`]/g, "").split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);

/** The song's own name, without "(From …)", "(feat. …)", "[Remastered]" and the like. A video rarely repeats those. */
export function coreTitle(title: string): string {
  const t = title
    .replace(/\s*[([][^)\]]*[)\]]/g, " ")
    .replace(/\s+[-–—]\s+(from|feat\.?|ft\.?|with|remaster|remastered|original|theme)(?![\p{L}\p{N}]).*$/iu, " ")
    .trim();
  return t || title.trim();
}

const mentions = (text: string, word: string) => (/[ -]/.test(word) ? text.includes(word) : words(text).includes(word));

/** A cover, remix, live take and so on, unless the song is one itself. */
export const otherVersion = (song: string, title: string) => OFF.some((w) => mentions(title.toLowerCase(), w) && !mentions(song.toLowerCase(), w));

/** A "… - Topic" channel's upload, or "(Official Audio)": the song's sound over its cover. */
function isAudioOnly({ title, by }: VideoHit): boolean {
  return /(^|- )topic$/i.test(by.trim()) || /[([]\s*(official\s+)?(audio|art\s*track|audio\s+only)\s*[)\]]|official audio/i.test(title);
}

/** The hits good enough to be this song's video, best first. `relaxed` forgives a few more missing words. */
export function rankVideos(song: Song, hits: VideoHit[], relaxed = false): VideoHit[] {
  const all = words(coreTitle(song.title));
  const long = all.filter((w) => w.length > 1);
  const want = long.length ? long : all; // a song can be called "7"
  if (!want.length) return [];
  const artist = words(song.artist).filter((w) => w.length > 2 && w !== "the");
  const scored: [VideoHit, number][] = [];
  for (const h of hits) {
    if (isAudioOnly(h)) continue;
    const t = h.title.toLowerCase();
    const has = new Set(words(`${h.title} ${h.by}`));
    const found = want.filter((w) => has.has(w)).length;
    const miss = relaxed ? Math.max(1, Math.floor(want.length / 3)) : want.length >= 3 ? 1 : 0;
    if (!found || found < want.length - miss) continue;
    if (otherVersion(song.title, h.title)) continue;
    let score = (3 * found) / want.length;
    const channel = words(h.by).join(""); // channels are written together: "AdeleVEVO"
    const byArtist = artist.filter((w) => has.has(w) || (w.length > 3 && channel.includes(w))).length;
    // "Lionel Richie - Hello" isn't Adele's. A label's upload that names nobody is still fine.
    const parts = h.title.split(/\s+[-–—]\s+/);
    const before = parts.length > 1 ? words(parts[0]) : [];
    if (artist.length && !byArtist && before.length && !before.some((w) => all.includes(w) || GENERIC.has(w))) continue;
    if (song.duration && h.duration) {
      const off = Math.abs(h.duration - song.duration); // an intro or an outro is fine; another song is far off
      if (off > (relaxed ? Math.max(75, song.duration / 3) : Math.max(45, song.duration / 4))) continue;
      score -= off / 45;
    } else if (!h.duration) score -= 1.5; // a stream or a premiere
    if (artist.length) score += (2 * byArtist) / artist.length;
    if (t.includes("official")) score += 1;
    if (mentions(t, "audio") && !mentions(t, "video")) score -= 1.5;
    if (mentions(t, "lyric") || mentions(t, "lyrics")) score -= 0.5;
    if (h.views) score += 0.3 * Math.log10(h.views);
    scored.push([h, score]);
  }
  return scored.filter(([, s]) => s >= (relaxed ? 1.4 : 2)).sort((a, b) => b[1] - a[1]).map(([h]) => h);
}

/**
 * How much of the picture changes between YouTube's preview frames (grey values, one array per frame).
 * Still uploads measure 0.00 to 0.03, real videos 0.10 to 0.18. Undefined: too few frames to tell.
 */
export function movement(frames: Uint8Array[]): number | undefined {
  const cut = Math.floor(frames.length / 20); // the first and last few are often a title card or a fade
  const core = frames.slice(cut, frames.length - cut);
  if (core.length < 5) return undefined;
  const changed = core.slice(1).map((b, k) => {
    let n = 0;
    for (let i = 0; i < b.length; i++) if (Math.abs(b[i] - core[k][i]) > 24) n++;
    return n / b.length;
  });
  return changed.sort((x, y) => x - y)[changed.length >> 1];
}

/** "1.2B views" as a number. */
export function viewCount(text: string): number | undefined {
  const m = /([\d.,]+)\s*([KMB])?/i.exec(text);
  if (!m) return undefined;
  const unit = m[2]?.toUpperCase();
  const n = unit ? parseFloat(m[1].replace(",", ".")) : Number(m[1].replace(/[.,]/g, ""));
  return n * (unit === "K" ? 1e3 : unit === "M" ? 1e6 : unit === "B" ? 1e9 : 1) || undefined;
}

/** The video id in a YouTube link, or null. */
export const linkId = (s: string): string | null => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/.exec(s)?.[1] ?? null;
