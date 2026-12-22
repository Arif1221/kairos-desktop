// Auto playlists and listening stats, worked out from your plays on this PC.

import type { Track } from "../yt/types";
import type { Play } from "./store";

const DAY = 86_400_000;

export type AutoId = "most-played" | "on-repeat" | "forgotten" | "recent-likes";
export const AUTO_LISTS: { id: AutoId; title: string; about: string }[] = [
  { id: "most-played", title: "Most played", about: "The songs you've played most, all time" },
  { id: "on-repeat", title: "On repeat", about: "What you've played most in the last 30 days" },
  { id: "forgotten", title: "Forgotten gems", about: "Songs you loved that you haven't played for a month" },
  { id: "recent-likes", title: "Recently liked", about: "The last songs you liked" },
];

function counts(plays: Play[], from = 0, to = Infinity) {
  const m = new Map<string, number>();
  for (const p of plays) if (p.at >= from && p.at < to) m.set(p.id, (m.get(p.id) ?? 0) + 1);
  return m;
}

const top = (m: Map<string, number>, known: Record<string, Track>, min: number, n: number) =>
  [...m.entries()]
    .filter(([id, c]) => c >= min && known[id])
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id]) => known[id]);

export function autoPlaylist(id: AutoId, plays: Play[], known: Record<string, Track>, liked: Track[], now = Date.now()): Track[] {
  switch (id) {
    case "most-played":
      return top(counts(plays), known, 2, 50);
    case "on-repeat":
      return top(counts(plays, now - 30 * DAY), known, 3, 30);
    case "forgotten": {
      const recent = counts(plays, now - 30 * DAY);
      return top(counts(plays, 0, now - 30 * DAY), known, 3, 40).filter((t) => !recent.has(t.id));
    }
    case "recent-likes":
      return liked.slice(0, 50);
  }
}

const dayKey = (t: number) => new Date(t).toDateString();

export type Stats = {
  plays: number;
  minutes: number;
  songs: number;
  streak: number;
  topSongs: { track: Track; plays: number }[];
  topArtists: { name: string; id?: string; plays: number }[];
  week: { label: string; minutes: number }[];
};

export function stats(plays: Play[], known: Record<string, Track>, now = Date.now()): Stats {
  const len = (id: string) => (known[id]?.duration ?? 180) / 60;
  const all = counts(plays);
  const artists = new Map<string, { name: string; id?: string; plays: number }>();
  for (const p of plays) {
    for (const a of known[p.id]?.artists ?? []) {
      const k = a.id ?? a.name;
      const cur = artists.get(k) ?? { name: a.name, id: a.id, plays: 0 };
      cur.plays++;
      artists.set(k, cur);
    }
  }
  // Streak: days in a row with at least one play, ending today or yesterday.
  const days = new Set(plays.map((p) => dayKey(p.at)));
  let streak = 0;
  let d = days.has(dayKey(now)) ? now : now - DAY;
  while (days.has(dayKey(d))) {
    streak++;
    d -= DAY;
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const start = new Date(now - (6 - i) * DAY);
    start.setHours(0, 0, 0, 0);
    const from = start.getTime();
    const minutes = plays.filter((p) => p.at >= from && p.at < from + DAY).reduce((m, p) => m + len(p.id), 0);
    return { label: start.toLocaleDateString(undefined, { weekday: "short" }), minutes: Math.round(minutes) };
  });
  return {
    plays: plays.length,
    minutes: Math.round(plays.reduce((m, p) => m + len(p.id), 0)),
    songs: all.size,
    streak,
    topSongs: [...all.entries()]
      .filter(([id]) => known[id])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id, n]) => ({ track: known[id], plays: n })),
    topArtists: [...artists.values()].sort((a, b) => b.plays - a.plays).slice(0, 6),
    week,
  };
}

export type Taste = { songs: Track[]; artists: { name: string; id: string }[]; last?: Track; heard: Set<string> };

/** What you're into now: recent listens count most, and halve in weight every 10 days. Likes fill in while there are few listens. */
export function taste(plays: Play[], known: Record<string, Track>, liked: Track[], online: (id: string) => boolean, now = Date.now()): Taste {
  const songs = new Map<string, number>();
  const artists = new Map<string, { name: string; id: string; w: number }>();
  const add = (t: Track, w: number) => {
    songs.set(t.id, (songs.get(t.id) ?? 0) + w);
    const a = t.artists[0];
    if (a?.id) artists.set(a.id, { name: a.name, id: a.id, w: (artists.get(a.id)?.w ?? 0) + w });
  };
  const all = { ...known };
  for (const t of liked) all[t.id] ??= t;
  for (const p of plays) if (all[p.id] && online(p.id)) add(all[p.id], 0.5 ** ((now - p.at) / (10 * DAY)));
  liked.slice(0, 30).forEach((t, i) => online(t.id) && add(t, 0.3 / (i + 1)));
  // One song per artist, so one favourite doesn't fill the page.
  const seen = new Set<string>();
  const picks = [...songs]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => all[id])
    .filter((t) => {
      const who = t.artists[0]?.name ?? t.id;
      return !seen.has(who) && !!seen.add(who);
    })
    .slice(0, 4);
  const last = [...plays].reverse().find((p) => all[p.id] && online(p.id));
  return {
    songs: picks,
    artists: [...artists.values()].sort((a, b) => b.w - a.w).slice(0, 2).map(({ name, id }) => ({ name, id })),
    last: last && all[last.id],
    heard: new Set(plays.filter((p) => p.at > now - 7 * DAY).map((p) => p.id)),
  };
}

/** Takes turns between the lists; skips songs in `skip` and the same song under another id. */
export function blend(lists: Track[][], skip: Set<string>, max: number): Track[] {
  const out: Track[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++)
    for (const l of lists) {
      const t = l[i];
      const name = t && `${t.title}|${t.artists[0]?.name}`.toLowerCase();
      if (!t || skip.has(t.id) || seen.has(t.id) || seen.has(name)) continue;
      seen.add(t.id).add(name);
      if (out.push(t) >= max) return out;
    }
  return out;
}
