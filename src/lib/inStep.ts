// Playlists and likes, the same on this PC and your phone. Each has all of it and a note of when each thing last changed; when they
// meet, the later change wins, song by song. No network and no library here, so it's tested. Kairos on Android has the same in
// online/InStep.kt, and both are tested with test/instep.json: change them together.

import type { Track } from "../yt/types";
import { readSong, writeSong } from "./together.ts";

/** A song in a list (or among the likes), when that last changed, and whether the change was taking it out. */
export type Mark = { song: Track; at: number; off: boolean };
export type SharedList = { id: string; name: string; nameAt: number; made: number; gone: number; order: string[]; orderAt: number; songs: Map<string, Mark> };
export type LibraryDoc = { likes: Map<string, Mark>; lists: Map<string, SharedList> };
/** A playlist as the library has it: only the songs that can play on both. */
export type Mine = { id: string; name: string; made: number; songs: Track[] };

export const emptyDoc = (): LibraryDoc => ({ likes: new Map(), lists: new Map() });
const DAY = 86_400_000;
/** A deleted playlist can be brought back for this long. */
export const KEEP_DELETED = 30 * DAY;
const KEEP_MARKS = 180 * DAY;

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const lastEdit = (l: SharedList) => Math.max(l.nameAt, l.orderAt, ...[...l.songs.values()].map((m) => m.at));
/** A list that was changed after it was deleted elsewhere stays. */
export const isLive = (l: SharedList) => lastEdit(l) > l.gone;
/** The songs of a list, in order. Ones the order doesn't know yet (added on the other side meanwhile) come last. */
export function songsOf(l: SharedList): Track[] {
  const known = new Set(l.order);
  const late = [...l.songs].filter(([id, m]) => !m.off && !known.has(id)).sort(([a, m], [b, n]) => m.at - n.at || compare(a, b)).map(([id]) => id);
  return [...new Set([...l.order, ...late])].flatMap((id) => { const m = l.songs.get(id); return m && !m.off ? [m.song] : []; });
}
export const likesOf = (d: LibraryDoc): Track[] => [...d.likes].filter(([, m]) => !m.off).sort(([a, m], [b, n]) => n.at - m.at || compare(a, b)).map(([, m]) => m.song);

/** What `was` becomes with the library as it is now: everything that differs changed just now. The first time, all of it is old. */
export function notice(was: LibraryDoc, likes: Track[], lists: Mine[], now: number): LibraryDoc {
  const first = !was.likes.size && !was.lists.size;
  const marks = (old: Map<string, Mark>, songs: Track[], at: (i: number) => number) => {
    const out = new Map(old);
    const here = new Set(songs.map((s) => s.id));
    songs.forEach((song, i) => { const m = old.get(song.id); if (!m || m.off) out.set(song.id, { song, at: at(i), off: false }); });
    for (const [id, m] of old) if (!m.off && !here.has(id)) out.set(id, { ...m, at: now, off: true });
    return out;
  };
  const doc: LibraryDoc = { likes: marks(was.likes, likes, (i) => (first ? likes.length - i : now)), lists: new Map(was.lists) };
  const here = new Set(lists.map((l) => l.id));
  for (const l of was.lists.values()) if (isLive(l) && !here.has(l.id)) doc.lists.set(l.id, { ...l, gone: now });
  for (const l of lists) {
    const old = was.lists.get(l.id);
    const at = first ? 1 : now;
    const next: SharedList = old
      ? { ...old, ...(old.name !== l.name && { name: l.name, nameAt: now }), songs: marks(old.songs, l.songs, () => now) }
      : { id: l.id, name: l.name, nameAt: at, made: l.made, gone: 0, order: [...new Set(l.songs.map((s) => s.id))], orderAt: at, songs: marks(new Map(), l.songs, () => at) };
    const order = [...new Set(l.songs.map((s) => s.id))];
    if (songsOf(next).map((s) => s.id).join() !== order.join()) Object.assign(next, { order, orderAt: now });
    doc.lists.set(l.id, next);
  }
  return doc;
}

const later = (a: Mark | undefined, b: Mark | undefined): Mark => (!a ? b! : !b ? a : a.at !== b.at ? (a.at > b.at ? a : b) : a.off ? b : a);
const both = (a: Map<string, Mark>, b: Map<string, Mark>) => new Map([...new Set([...a.keys(), ...b.keys()])].map((id) => [id, later(a.get(id), b.get(id))]));
function oneList(a: SharedList, b: SharedList): SharedList {
  const name = a.nameAt !== b.nameAt ? a.nameAt > b.nameAt : a.name >= b.name;
  const order = a.orderAt !== b.orderAt ? a.orderAt > b.orderAt : a.order.join() >= b.order.join();
  return {
    id: a.id, name: (name ? a : b).name, nameAt: Math.max(a.nameAt, b.nameAt), made: Math.min(a.made, b.made), gone: Math.max(a.gone, b.gone),
    order: (order ? a : b).order, orderAt: Math.max(a.orderAt, b.orderAt), songs: both(a.songs, b.songs),
  };
}

/** Lists of one name that each side made by itself are one list: they take the same id, whichever side asks. */
function sameNames(a: LibraryDoc, b: LibraryDoc): Map<string, string> {
  const alone = (x: LibraryDoc, y: LibraryDoc) => {
    const by = new Map<string, string[]>();
    for (const l of [...x.lists.values()].sort((p, q) => compare(p.id, q.id))) if (isLive(l) && !y.lists.has(l.id)) {
      const k = l.name.trim().toLowerCase();
      by.set(k, [...(by.get(k) ?? []), l.id]);
    }
    return by;
  };
  const ours = alone(a, b), theirs = alone(b, a), to = new Map<string, string>();
  for (const [name, ids] of ours) ids.forEach((id, i) => {
    const other = theirs.get(name)?.[i];
    if (other) { const keep = id < other ? id : other; to.set(id, keep); to.set(other, keep); }
  });
  return to;
}

/** Both libraries as one. The same whichever side does it. `renamed`: lists of `a` that go by another id now. */
export function merge(a: LibraryDoc, b: LibraryDoc): { doc: LibraryDoc; renamed: Map<string, string> } {
  const to = sameNames(a, b);
  const named = (d: LibraryDoc) => new Map([...d.lists.values()].map((l) => { const id = to.get(l.id) ?? l.id; return [id, { ...l, id }]; }));
  const x = named(a), y = named(b), lists = new Map<string, SharedList>();
  for (const id of new Set([...x.keys(), ...y.keys()])) { const p = x.get(id), q = y.get(id); lists.set(id, p && q ? oneList(p, q) : (p ?? q)!); }
  return { doc: { likes: both(a.likes, b.likes), lists }, renamed: new Map([...to].filter(([from, id]) => from !== id && a.lists.has(from))) };
}

/** Forgets what was taken out long ago. */
export function prune(d: LibraryDoc, now: number): LibraryDoc {
  const marks = (m: Map<string, Mark>) => new Map([...m].filter(([, x]) => !x.off || now - x.at < KEEP_MARKS));
  return { likes: marks(d.likes), lists: new Map([...d.lists].map(([id, l]) => [id, { ...l, songs: isLive(l) || now - l.gone < KEEP_DELETED ? marks(l.songs) : new Map<string, Mark>() }])) };
}

/** The same text for the same library: what two sides compare to know that they are in step. */
export function sign(d: LibraryDoc): string {
  const marks = (m: Map<string, Mark>) => [...m].map(([id, x]) => `${id}:${x.at}:${x.off ? 1 : 0}`).sort(compare).join();
  const lists = [...d.lists.values()].map((l) => [l.id, l.name, l.nameAt, l.made, l.gone, l.orderAt, l.order.join(), marks(l.songs)].join("|")).sort(compare);
  return [marks(d.likes), ...lists].join("\n");
}

const writeMarks = (m: Map<string, Mark>) => [...m.values()].map((x) => [writeSong(x.song), x.at, x.off ? 1 : 0]);
export const writeDoc = (d: LibraryDoc): string => JSON.stringify({
  v: 1, likes: writeMarks(d.likes),
  lists: [...d.lists.values()].map((l) => ({ id: l.id, name: l.name, nameAt: l.nameAt, made: l.made, gone: l.gone, order: l.order, orderAt: l.orderAt, songs: writeMarks(l.songs) })),
});
/** Null when it isn't a library. A time from the future (a clock that is wrong) counts as now, or it would win for years. */
export function readDoc(json: string, now: number): LibraryDoc | null {
  try {
    const o = JSON.parse(json);
    if (o?.v !== 1 || !Array.isArray(o.likes) || !Array.isArray(o.lists)) return null;
    const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(Math.round(v), now + 300_000)) : 0);
    const marks = (v: unknown) => new Map<string, Mark>((Array.isArray(v) ? v : []).flatMap((x): [string, Mark][] => { const song = readSong(x?.[0]); return song ? [[song.id, { song, at: time(x[1]), off: x[2] === 1 }]] : []; }));
    return {
      likes: marks(o.likes),
      lists: new Map(o.lists.slice(0, 2000).flatMap((l: Record<string, unknown>): [string, SharedList][] => (typeof l?.id === "string" && /^[\w-]{1,64}$/.test(l.id) && typeof l.name === "string"
        ? [[l.id, { id: l.id, name: l.name.slice(0, 200) || "Playlist", nameAt: time(l.nameAt), made: time(l.made), gone: time(l.gone), order: Array.isArray(l.order) ? l.order.filter((x) => typeof x === "string") : [], orderAt: time(l.orderAt), songs: marks(l.songs) }]]
        : []))),
    };
  } catch {
    return null;
  }
}

/** `wanted` in place of the songs that are in step, with this device's own files still after the song they came after. */
export function weave<T>(now: T[], wanted: T[], own: (t: T) => boolean, id: (t: T) => string): T[] {
  const after = new Map<string, T[]>(); // "" is the top
  let last = "";
  for (const t of now) if (own(t)) after.set(last, [...(after.get(last) ?? []), t]); else last = id(t);
  const out = [...(after.get("") ?? [])];
  const placed = new Set([""]);
  for (const t of wanted) { out.push(t); if (!placed.has(id(t))) { placed.add(id(t)); out.push(...(after.get(id(t)) ?? [])); } }
  for (const [k, v] of after) if (!placed.has(k)) out.push(...v);
  return out;
}

const PART = 150_000; // letters: sealed, the longest line is half a megabyte
/** A long text as messages, and back. */
export const inParts = (text: string, id: string) => {
  const n = Math.max(1, Math.ceil(text.length / PART));
  return Array.from({ length: n }, (_, i) => ({ id, i, of: n, d: text.slice(i * PART, (i + 1) * PART) }));
};
export function joiner() {
  let id = "", parts: string[] = [];
  return (p: { id: string; i: number; of: number; d: string }): string | null => {
    if (p.i === 0) { id = p.id; parts = []; }
    if (p.id !== id || p.i !== parts.length || p.of > 200) return null;
    parts.push(p.d);
    if (parts.length < p.of) return null;
    const text = parts.join("");
    parts = []; id = "";
    return text;
  };
}
