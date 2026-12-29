// Auto playlists and listening stats, worked out from your plays on this PC.

import type { Track } from "../yt/types";
import type { Play } from "./store";

const DAY = 86_400_000;

export type AutoId = "most-played" | "on-repeat" | "this-time" | "new-finds" | "forgotten" | "recent-likes";
export const AUTO_LISTS: { id: AutoId; title: string; about: string }[] = [
  { id: "most-played", title: "Most played", about: "The songs you've played most, all time" },
  { id: "on-repeat", title: "On repeat", about: "What you've played most in the last 30 days" },
  { id: "this-time", title: "Around this time", about: "What you usually play at this time of day" },
  { id: "new-finds", title: "New finds", about: "Songs from the last two weeks that you came back to" },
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
    case "this-time": {
      const hour = new Date(now).getHours();
      const near = (at: number) => (new Date(at).getHours() - hour + 26) % 24 <= 4; // two hours either way
      return top(counts(plays.filter((p) => near(p.at))), known, 1, 40);
    }
    case "new-finds": {
      const before = counts(plays, 0, now - 14 * DAY);
      return top(counts(plays, now - 14 * DAY), known, 2, 60).filter((t) => !before.has(t.id)).slice(0, 40);
    }
    case "forgotten": {
      const recent = counts(plays, now - 30 * DAY);
      return top(counts(plays, 0, now - 30 * DAY), known, 3, 40).filter((t) => !recent.has(t.id));
    }
    case "recent-likes":
      return liked.slice(0, 50);
  }
}

const dayKey = (t: number) => new Date(t).toDateString();

/** The days with music in them. Plays are in order, so a date is only worked out where another day begins. */
function daysOf(plays: Play[]): Set<string> {
  const days = new Set<string>();
  let from = 0, to = 0;
  for (const { at } of plays) {
    if (at >= from && at < to) continue;
    const d = new Date(at);
    days.add(dayKey(at));
    from = d.setHours(0, 0, 0, 0);
    to = d.setDate(d.getDate() + 1);
  }
  return days;
}

/** Days in a row with at least one play, ending today or yesterday. */
export function streak(plays: Play[], now = Date.now()): number {
  const days = daysOf(plays);
  let n = 0;
  for (let d = days.has(dayKey(now)) ? now : now - DAY; days.has(dayKey(d)); d -= DAY) n++;
  return n;
}

/** The songs of an artist you played last, then the ones you like. */
export function songsBy(artist: string, plays: Play[], known: Record<string, Track>, liked: Track[], most = 20): Track[] {
  const found = new Map<string, Track>();
  const look = (t?: Track) => t && !found.has(t.id) && t.artists.some((a) => a.id === artist) && found.set(t.id, t);
  for (let i = plays.length - 1; i >= 0 && found.size < most; i--) look(known[plays[i].id]);
  for (let i = 0; i < liked.length && found.size < most; i++) look(liked[i]);
  return [...found.values()];
}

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
    streak: streak(plays, now),
    topSongs: [...all.entries()]
      .filter(([id]) => known[id])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id, n]) => ({ track: known[id], plays: n })),
    topArtists: [...artists.values()].sort((a, b) => b.plays - a.plays).slice(0, 6),
    week,
  };
}

/** The last 7 days: minutes, plays by the day, at which hours you listened, and today's minutes. */
export function lastWeek(plays: Play[], known: Record<string, Track>, now = Date.now()) {
  const midnight = (back: number) => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.setDate(d.getDate() - back);
  };
  const within = (a: number, b: number) => plays.filter((p) => p.at >= a && p.at < b);
  const minutes = (list: Play[]) => Math.round(list.reduce((m, p) => m + (known[p.id]?.duration ?? 180) / 60, 0));
  const these = within(midnight(6), midnight(-1));
  const hours = Array<number>(24).fill(0);
  for (const p of these) hours[new Date(p.at).getHours()]++;
  return { minutes: minutes(these), today: minutes(within(midnight(0), midnight(-1))), hours, days: [6, 5, 4, 3, 2, 1, 0].map((back) => ({ at: midnight(back), plays: within(midnight(back), midnight(back - 1)).length })) };
}

/** The minutes of a day with music in it, over the last month. Today doesn't count yet. */
export function usualDay(plays: Play[], known: Record<string, Track>, now = Date.now()): number {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const past = plays.filter((p) => p.at < today && p.at >= today - 30 * DAY);
  const days = daysOf(past).size;
  return days ? Math.round(past.reduce((m, p) => m + (known[p.id]?.duration ?? 180) / 60, 0) / days) : 0;
}

export type Taste = { songs: Track[]; artists: { name: string; id: string }[]; last?: Track; heard: Set<string> };

/** The first `keep` stay; `n` more take turns from the 18 after them, a new set for each `turn`. */
function turns<T>(list: T[], keep: number, n: number, turn: number): T[] {
  const rest = list.slice(keep, keep + 18);
  const from = turn * n;
  return [...list.slice(0, keep), ...rest.slice(0, n).map((_, i) => rest[(from + i) % rest.length])];
}

/** What you're into now: recent listens count most, and halve in weight every 2 days. Likes fill in while there are few listens. */
export function taste(plays: Play[], known: Record<string, Track>, liked: Track[], online: (id: string) => boolean, now = Date.now(), turn = Math.floor(now / 3_600_000)): Taste {
  const songs = new Map<string, number>();
  const artists = new Map<string, { name: string; id: string; w: number }>();
  const add = (t: Track, w: number) => {
    songs.set(t.id, (songs.get(t.id) ?? 0) + w);
    const a = t.artists[0];
    if (a?.id) artists.set(a.id, { name: a.name, id: a.id, w: (artists.get(a.id)?.w ?? 0) + w });
  };
  const all = { ...known };
  for (const t of liked) all[t.id] ??= t;
  for (const p of plays) if (all[p.id] && online(p.id)) add(all[p.id], 0.5 ** ((now - p.at) / (2 * DAY)));
  liked.slice(0, 30).forEach((t, i) => online(t.id) && add(t, 0.3 / (i + 1)));
  // One song per artist, so one favourite doesn't fill the page.
  const seen = new Set<string>();
  const picks = [...songs]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => all[id])
    .filter((t) => {
      const who = t.artists[0]?.name ?? t.id;
      return !seen.has(who) && !!seen.add(who);
    });
  const last = [...plays].reverse().find((p) => all[p.id] && online(p.id));
  return {
    songs: turns(picks, 2, 2, turn),
    artists: turns([...artists.values()].sort((a, b) => b.w - a.w), 2, 3, turn).map(({ name, id }) => ({ name, id })),
    last: last && all[last.id],
    heard: new Set(plays.filter((p) => p.at > now - 7 * DAY).map((p) => p.id)),
  };
}

export type MixId = "mix-1" | "mix-2" | "mix-3" | "mix-4";
/** A playlist around one artist you play: `yours` are songs you know, and the page adds new ones after `seed`. */
export type DailyMix = { id: MixId; title: string; artist: string; seed: Track; yours: Track[] };

/** The same all day: worked out from what was played before today, except on the very first day. */
export function dailyMixes(plays: Play[], known: Record<string, Track>, liked: Track[], online: (id: string) => boolean, now = Date.now()): DailyMix[] {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const before = plays.filter((p) => p.at < today);
  const used = before.length ? before : plays;
  const played = top(counts(used), known, 1, Infinity).concat(liked).filter((t) => online(t.id));
  return taste(used, known, liked, online, today, Math.round(today / DAY)).songs.map((seed, i) => {
    const artist = seed.artists[0]?.name ?? seed.title;
    return { id: `mix-${i + 1}` as MixId, title: `Daily mix ${i + 1}`, artist, seed, yours: [seed, ...played.filter((t) => t.id !== seed.id && t.artists.some((a) => a.name === artist))].slice(0, 12) };
  });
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

/**
 * Songs, the last played first, on a ruler of the days they were played on: `days` are those days (their midnights, the newest
 * first), `spots` where each song stands (1.5: half through the second), `last` when each was played, `count` how often.
 */
export function dayline(songs: { id: string }[], plays: Play[], now = Date.now()) {
  const last = new Map<string, number>(), count = new Map<string, number>();
  for (const p of plays) {
    last.set(p.id, p.at);
    count.set(p.id, (count.get(p.id) ?? 0) + 1);
  }
  const days: number[] = [], each: number[] = [];
  for (const { id } of songs) {
    const at = last.get(id);
    const day = Math.min(new Date(at ?? days[days.length - 1] ?? now).setHours(0, 0, 0, 0), days[days.length - 1] ?? Infinity); // one without a time goes with the one before it
    if (day !== days[days.length - 1]) days.push(day), each.push(0);
    each[each.length - 1]++;
  }
  return { days, spots: each.flatMap((n, d) => Array.from({ length: n }, (_, i) => d + i / n)), last, count };
}
