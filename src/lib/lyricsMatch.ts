// Which search result is really the song asked for, by the same rules as the Android app (LyricsMatch.kt).
// The services only have a search, and a wrong pick would show another song's words.

import { words } from "./videoMatch.ts";

export type Asked = { title: string; artist: string };
export type Candidate<T> = { title: string; artist: string; duration?: number; ref: T };

const APART = 3; // seconds; further off is another version, so its timing would be wrong
const COMMON = new Set(["the", "and", "a", "of"]); // sharing one says nothing: The Weeknd isn't The Beatles

/** "Song (Remastered 2011) [feat. X]" and "song" compare equal. */
export function norm(s: string): string {
  const bare = words(s.replace(/[([（【][^)\]）】]*[)\]）】]/g, " ").replace(/\s(?:feat|ft|featuring)\.?\s.*$/i, ""));
  return (bare.length ? bare : words(s)).join(" ");
}

/** 0 is a different song; higher is a closer title. */
export function titleScore(want: string, got: string): number {
  const [a, b] = [norm(want), norm(got)];
  if (!a || !b) return 0;
  if (a === b) return 3;
  if (a.length >= 3 && b.length >= 3 && (` ${b} `.includes(` ${a} `) || ` ${a} `.includes(` ${b} `))) return 1.5; // whole words: "Air" isn't in "Fairytale"
  const [ta, tb] = [new Set(a.split(" ")), new Set(b.split(" "))];
  return [...ta].filter((w) => tb.has(w)).length / Math.max(ta.size, tb.size) >= 0.75 ? 1 : 0;
}

/** 1 the same artist, -1 another one, 0 when a name is missing. */
export function artistScore(want: string, got: string): number {
  const [a, b] = [norm(want), norm(got)];
  if (!a || !b) return 0;
  const has = new Set(b.split(" "));
  if (a.split(" ").some((w) => !COMMON.has(w) && has.has(w))) return 1;
  const [x, y] = [a.replace(/ /g, ""), b.replace(/ /g, "")]; // "TheWeekndVEVO"
  return x === y || (x.length >= 4 && y.includes(x)) || (y.length >= 4 && x.includes(y)) ? 1 : -1;
}

/** The best candidate under any reading of the song's name, or undefined when none is the same song. */
export function best<T>(asked: Asked[], duration: number | undefined, found: Candidate<T>[]): T | undefined {
  let top: T | undefined;
  let high = 0;
  for (const q of asked)
    for (const c of found) {
      const t = titleScore(q.title, c.title);
      const a = artistScore(q.artist, c.artist);
      const known = !!duration && !!c.duration;
      // An artist can be written in another script, so a different name alone doesn't rule a song out;
      // but then the title must be the same and the lengths must agree.
      if (!t || (a < 0 && (t < 3 || !known))) continue;
      const off = known ? Math.abs(duration! - c.duration!) : 0;
      const s = t + a - off * 0.2;
      if (off <= APART && s > high) [high, top] = [s, c.ref];
    }
  return top;
}

const NOISE = /\s*[([][^)\]]*\b(?:official|video|audio|lyrics?|lyrical|full|hd|4k|hq|visuali[sz]er|song|music)\b[^)\]]*[)\]]/gi;

/**
 * What a song may be called elsewhere, the likeliest first. An upload can be titled
 * "Arijit Singh - Channa Mereya | Lyrical Video" by "Sony Music India"; either side of the dash can be the song.
 */
export function readings(title: string, artist: string): Asked[] {
  const bare = title.replace(/\s*[([](?:from|feat|ft|with|prod)\b[^)\]]*[)\]]/gi, "").replace(NOISE, "").trim() || title.trim();
  const out: Asked[] = [{ title: bare, artist }];
  const first = bare.split(/\s*[|｜]\s*/)[0].replace(/^(?:full video|full song|lyrical|lyric video|official video|video|audio)\s*:\s*/i, "").trim();
  const sides = first.split(/\s+[-–—]\s+/);
  if (sides.length > 1) out.push({ title: sides[1], artist: sides[0] }, { title: sides[0], artist: `${sides[1]} ${artist}` });
  else if (first && first !== bare) {
    // "Film: Song 8K Full Song | Actor | Singer | Label": the song is after the colon, the singer in one of the parts.
    const people = `${bare.split(/\s*[|｜]\s*/).slice(1).join(", ")}, ${artist}`;
    const short = first.replace(/(?:\s+(?:official|full|hd|4k|8k|hq|lyrical|lyrics?|music|video|audio|song)){2,}$/i, "");
    const song = short.replace(/^[^:]+:\s+/, "");
    for (const title of new Set([song, short, first])) if (title) out.push({ title, artist: people });
  }
  return out;
}

/** What to type into a service's search box: the likeliest reading, without a long list of actors and labels. */
export function freeText(asked: Asked[], artist: string): string {
  const r = asked[1] ?? { title: asked[0].title, artist };
  return words(r.artist).length > 4 ? r.title : `${r.title} ${r.artist}`;
}
