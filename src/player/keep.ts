// Where the queue is kept between starts.

import type { PersistStorage } from "zustand/middleware";

const LATER = 5000;
const MOST = 500;

/** The part of a long queue that is saved: the song being played, some before it, and what comes next. */
export function around<T>(queue: T[], index: number) {
  const from = Math.max(0, Math.min(index - 100, queue.length - MOST));
  return { queue: queue.slice(from, from + MOST), index: index - from };
}

/** Saves at once, except when only the position moved: that comes several times a second, and each save writes the whole queue. */
export function calmStorage<S extends { queue: unknown[]; position: number }>(): PersistStorage<S> {
  let saved: S | undefined;
  let at = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const same = (a: S, b: S) =>
    (Object.keys(a) as (keyof S)[]).every((k) => k === "position" || k === "queue" || a[k] === b[k]) && a.queue.length === b.queue.length && a.queue.every((t, i) => t === b.queue[i]);
  return {
    getItem: (name) => JSON.parse(localStorage.getItem(name) ?? "null"),
    removeItem: (name) => localStorage.removeItem(name),
    setItem: (name, value) => {
      const wait = saved && same(saved, value.state);
      clearTimeout(timer);
      const save = () => {
        saved = value.state;
        at = Date.now();
        localStorage.setItem(name, JSON.stringify(value));
      };
      if (wait) timer = setTimeout(save, Math.max(0, at + LATER - Date.now()));
      else save();
    },
  };
}
