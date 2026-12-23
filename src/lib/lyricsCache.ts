// Lyrics that were found once are kept on this PC, so they show at once the next time, also offline.

import type { Lyrics } from "./lyrics";

const MAX = 800;
let db: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (db ??= new Promise((done, fail) => {
    const r = indexedDB.open("kairos.lyrics", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("found", { keyPath: "key" }).createIndex("at", "at");
    r.onsuccess = () => done(r.result);
    r.onerror = () => ((db = null), fail(r.error));
  }));
}

type Saved = { key: string; at: number; lyrics: Lyrics };

/** A kept answer. Untimed ones count for a week only, as someone may have timed them since. */
export async function keptLyrics(key: string): Promise<Lyrics | undefined> {
  try {
    const store = (await open()).transaction("found").objectStore("found");
    const hit = await new Promise<Saved | undefined>((done, fail) => {
      const r = store.get(key) as IDBRequest<Saved | undefined>;
      r.onsuccess = () => done(r.result);
      r.onerror = () => fail(r.error);
    });
    return hit && (hit.lyrics.synced || Date.now() - hit.at < 7 * 864e5) ? hit.lyrics : undefined;
  } catch {
    return undefined; // a cache that can't be read is only slower
  }
}

export async function keepLyrics(key: string, lyrics: Lyrics) {
  try {
    const store = (await open()).transaction("found", "readwrite").objectStore("found");
    store.put({ key, at: Date.now(), lyrics } satisfies Saved);
    const count = store.count();
    count.onsuccess = () => {
      let extra = count.result - MAX;
      if (extra <= 0) return;
      const oldest = store.index("at").openCursor();
      oldest.onsuccess = () => {
        if (!oldest.result || extra-- <= 0) return;
        oldest.result.delete();
        oldest.result.continue();
      };
    };
  } catch {
    /* no room or no access: it's looked up again next time */
  }
}
