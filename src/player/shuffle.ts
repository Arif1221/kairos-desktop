// Smart shuffle: random, but songs by the same artist are spread out across
// the list instead of landing next to each other, and two songs from one
// album never play back to back when it can be avoided.

import type { Track } from "../yt/types";

type Pick = { artists: { name: string }[]; album?: { name: string } };

export function plainShuffle<T>(list: T[], rand = Math.random): T[] {
  // Fisher–Yates: every order is equally likely.
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const artistOf = (t: Pick) => (t.artists[0]?.name ?? "").toLowerCase();
const albumOf = (t: Pick) => (t.album?.name ?? "").toLowerCase();

/**
 * Each artist's songs get evenly spaced slots between 0 and 1, starting at a
 * random offset, with a little jitter; sorting by slot interleaves artists.
 * (The "balanced shuffle" idea: spread each group evenly over the list.)
 */
export function smartShuffle<T extends Pick>(list: T[], rand = Math.random): T[] {
  if (list.length < 3) return plainShuffle(list, rand);
  const groups = new Map<string, T[]>();
  for (const t of plainShuffle(list, rand)) {
    const k = artistOf(t);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const slots: { t: T; at: number }[] = [];
  for (const songs of groups.values()) {
    const step = 1 / songs.length;
    const start = rand() * step;
    songs.forEach((t, i) => slots.push({ t, at: start + i * step + (rand() - 0.5) * step * 0.2 }));
  }
  const order = slots.sort((a, b) => a.at - b.at).map((s) => s.t);
  // Pass 2: walk the spread order, each time taking the first song that
  // doesn't repeat the last artist (or album); when the biggest artist has
  // more songs left than everyone else together, it has to go now.
  const out: T[] = [];
  const sameArtist = (a: T, b: T) => artistOf(a) === artistOf(b);
  const sameAlbum = (a: T, b: T) => !!albumOf(a) && albumOf(a) === albumOf(b);
  while (order.length) {
    const last = out[out.length - 1];
    const left = new Map<string, number>();
    for (const t of order) left.set(artistOf(t), (left.get(artistOf(t)) ?? 0) + 1);
    const [big, bigN] = [...left.entries()].sort((x, y) => y[1] - x[1])[0];
    let k = -1;
    if (bigN > order.length - bigN && (!last || artistOf(last) !== big)) k = order.findIndex((t) => artistOf(t) === big);
    if (k < 0 && last) k = order.findIndex((t) => !sameArtist(last, t) && !sameAlbum(last, t));
    if (k < 0 && last) k = order.findIndex((t) => !sameArtist(last, t));
    if (k < 0) k = 0;
    out.push(order.splice(k, 1)[0]);
  }
  return out;
}

export function shuffleTracks(list: Track[], smart: boolean): Track[] {
  return smart ? smartShuffle(list) : plainShuffle(list);
}
