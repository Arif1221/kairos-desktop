// Picks another upload of the same song.

import type { Track } from "../yt/types";

// Versions that aren't the song itself, unless the song's own title says so.
export const OTHER_VERSION = /\b(remix|cover|live|karaoke|instrumental|slowed|sped|reverb|lo-?fi|bass boosted|nightcore|mashup|dance|reaction|zumba|8d|teaser|trailer|making|behind|joker)\b/i;

const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
export const bareTitle = (s: string) => plain(s).replace(/\s*[([].*$/, "").trim();

/** The best stand-in for a song: same title and artist, almost the same length, the artist's own upload first. */
export function pickUpload(song: Track, found: Track[]): Track | undefined {
  const want = bareTitle(song.title);
  const artist = plain(song.artists[0]?.name ?? "");
  const off = (t: Track) => (song.duration && t.duration ? Math.abs(t.duration - song.duration) : 3);
  const own = (t: Track) => t.artists.some((a) => plain(a.name) === artist);
  return found
    .filter((t) => t.id !== song.id && plain(t.title).includes(want) && (!OTHER_VERSION.test(t.title) || OTHER_VERSION.test(song.title)))
    .filter((t) => own(t) || plain(t.title).includes(artist))
    .filter((t) => off(t) <= (own(t) ? 30 : 5))
    .sort((a, b) => off(a) + (own(a) ? 0 : 4) - off(b) - (own(b) ? 0 : 4))[0];
}
