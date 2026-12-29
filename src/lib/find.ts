// Which songs a search means: the ones that have the most of its words come first.

import type { Track } from "../yt/types.ts";
import { words } from "./videoMatch.ts";

/** How much of what you typed is in the song's name, artist or album, from 0 to 1. The last word may still be half typed. */
function match(q: string[], t: Track) {
  const own = words(`${t.title} ${t.artists.map((a) => a.name).join(" ")} ${t.album?.name ?? ""}`);
  return q.filter((w) => own.some((o) => o === w || (w.length > 2 && o.startsWith(w)))).length / (q.length || 1);
}

/** The lists as one, each song once: the best matches first, and among equals the order they came in, a song of each list in turn. */
export function bestFirst(q: string, ...lists: Track[][]): Track[] {
  const asked = words(q), all = new Map<string, Track>();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i] && !all.has(l[i].id)) all.set(l[i].id, l[i]);
  return [...all.values()].map((t) => [match(asked, t), t] as const).sort((a, b) => b[0] - a[0]).map(([, t]) => t);
}

/** Your own songs with all of the words, each once. */
export function mine(q: string, songs: Track[]): Track[] {
  const asked = words(q);
  return asked.length ? [...new Map(songs.map((t) => [t.id, t])).values()].filter((t) => match(asked, t) === 1) : [];
}
