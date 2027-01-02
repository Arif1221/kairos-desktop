// Keeps the playlists and likes here the same as on your phone. What changed is found by comparing the library with the note made the
// last time (lib/inStep.ts), so nothing else in the app has to know about it. player/remote.ts carries it over your Wi-Fi.

import { create } from "zustand";
import { emptyDoc, isLive, KEEP_DELETED, likesOf, merge, notice, prune, readDoc, sign, songsOf, weave, writeDoc, type LibraryDoc, type SharedList } from "../lib/inStep";
import { autoBackup } from "../library/backup";
import { useLibrary } from "../library/store";
import type { Track } from "../yt/types";

/** Playlists that were deleted here or on the phone, for as long as they can come back. */
export const useDeleted = create<{ lists: SharedList[] }>(() => ({ lists: [] }));

let db: Promise<IDBDatabase> | null = null;
const open = () =>
  (db ??= new Promise((done, fail) => {
    const r = indexedDB.open("kairos.instep", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("doc");
    r.onsuccess = () => done(r.result);
    r.onerror = () => ((db = null), fail(r.error));
  }));
const run = async <T,>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const t = (await open()).transaction("doc", mode);
  return new Promise((done, fail) => {
    const r = ask(t.objectStore("doc"));
    t.oncomplete = () => done(r.result);
    t.onerror = t.onabort = () => fail(t.error);
  });
};

let doc: LibraryDoc | null = null;
const shared = (t: Track) => /^[\w-]{11}$/.test(t.id); // a file of this PC stays here
const own = (t: Track) => !shared(t);
const idOf = (t: Track) => t.id;

/** One thing at a time: reading, merging and writing don't mix. */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(f: () => Promise<T>): Promise<T> => {
  const p = turn.then(f, f);
  turn = p.catch(() => undefined);
  return p;
};

async function look(): Promise<LibraryDoc> {
  if (!doc) {
    const kept = await run<string | undefined>("readonly", (s) => s.get("doc"));
    doc = (kept && readDoc(kept, Date.now())) || emptyDoc();
  }
  const { liked, playlists } = useLibrary.getState(), was = doc;
  // A list with only files of this PC would be an empty one on the phone.
  const lists = playlists.filter((p) => was.lists.has(p.id) || !p.tracks.length || p.tracks.some(shared));
  return (doc = notice(was, liked.filter(shared), lists.map((p) => ({ id: p.id, name: p.name, made: p.created, songs: p.tracks.filter(shared) })), Date.now()));
}
async function keep(d: LibraryDoc) {
  doc = d;
  useDeleted.setState({ lists: [...d.lists.values()].filter((l) => !isLive(l) && Date.now() - l.gone < KEEP_DELETED && songsOf(l).length).sort((a, b) => b.gone - a.gone) });
  await run("readwrite", (s) => s.put(writeDoc(d), "doc"));
}

const same = (a: Track[], b: Track[]) => a.length === b.length && a.every((t, i) => t.id === b[i].id);
/** Makes the library what the note says. Gives how many playlists and likes are new here. */
function apply(d: LibraryDoc, renamed: Map<string, string>) {
  const s = useLibrary.getState();
  const have = new Map([...s.liked, ...s.playlists.flatMap((p) => p.tracks)].map((t) => [t.id, t])); // these know more of a song than the phone does
  const best = (l: Track[]) => l.map((t) => have.get(t.id) ?? t);
  const put = (now: Track[], wanted: Track[]) => {
    // The same songs in the same order: also when one is in the list twice here.
    if (same([...new Map(now.filter(shared).map((t) => [t.id, t])).values()], wanted)) return now;
    const out = weave(now, best(wanted), own, idOf); return same(now, out) ? now : out;
  };
  const liked = put(s.liked, likesOf(d)), before = new Set(s.liked.map(idOf));
  const here = s.playlists.map((p) => ({ ...p, id: renamed.get(p.id) ?? p.id }));
  const known = new Set(here.map((p) => p.id));
  const fresh = [...d.lists.values()].filter((l) => isLive(l) && !known.has(l.id)).sort((a, b) => a.made - b.made);
  const playlists = [
    ...here.filter((p) => { const l = d.lists.get(p.id); return !l || isLive(l); }).map((p) => { const l = d.lists.get(p.id); return l ? { ...p, name: l.name, tracks: put(p.tracks, songsOf(l)) } : p; }),
    ...fresh.map((l) => ({ id: l.id, name: l.name, tracks: best(songsOf(l)), created: l.made || Date.now() })),
  ];
  const changed = liked !== s.liked || playlists.length !== s.playlists.length || playlists.some((p, i) => { const q = s.playlists[i]; return p.id !== q.id || p.name !== q.name || p.tracks !== q.tracks; });
  if (changed) useLibrary.setState({ liked, playlists });
  return { lists: fresh.length, likes: liked.filter((t) => !before.has(t.id)).length };
}

/** This PC's library as text, and a sign to tell it from others. */
export const libraryText = () => inTurn(async () => {
  const d = prune(await look(), Date.now());
  await keep(d);
  return { text: writeDoc(d), sign: sign(d) };
});
/** The phone's library arrived. `answer`: what to send back, when the phone doesn't have all of it yet. */
export const takeLibrary = (text: string) => inTurn(async () => {
  const theirs = readDoc(text, Date.now());
  if (!theirs) return null;
  const first = !doc && !(await run<string | undefined>("readonly", (s) => s.get("doc")));
  if (first) await autoBackup(true).catch((e) => console.warn("[kairos] backup before the first sync", e));
  const { doc: both, renamed } = merge(await look(), theirs);
  const came = apply(both, renamed);
  await keep(both);
  const now = sign(both);
  return { came, first, sign: now, answer: now === sign(theirs) ? null : writeDoc(both) };
});
/** Brings a deleted playlist back, here and on the phone. */
export const restoreList = (id: string) => inTurn(async () => {
  const d = await look(), l = d.lists.get(id);
  if (!l || isLive(l)) return;
  const lists = new Map(d.lists).set(id, { ...l, nameAt: Date.now() + 1 });
  apply({ ...d, lists }, new Map());
  await keep({ ...d, lists });
});
/** Calls `f` a moment after your playlists or likes changed. */
export function onLibrary(f: () => void) {
  let t = 0;
  return useLibrary.subscribe((s, p) => {
    if (s.liked === p.liked && s.playlists === p.playlists) return;
    clearTimeout(t);
    t = window.setTimeout(f, 3000);
  });
}
