// A tiny router: the app is one window, so a stack of "routes" is enough.

import { create } from "zustand";
import { useSettings } from "../theme/settings";

export type Route =
  | { name: "home" }
  | { name: "search"; q: string }
  | { name: "album"; id: string }
  | { name: "playlist"; id: string }
  | { name: "artist"; id: string }
  | { name: "liked" }
  | { name: "history" }
  | { name: "local"; id: string }
  | { name: "settings" }
  | { name: "library" }
  | { name: "auto"; id: "most-played" | "on-repeat" | "forgotten" | "recent-likes" }
  | { name: "stats" }
  | { name: "downloads" }
  | { name: "import" }
  | { name: "localfiles" };

type Nav = {
  stack: Route[];
  index: number;
  route: () => Route;
  go: (r: Route) => void;
  replace: (r: Route) => void;
  back: () => void;
  forward: () => void;
};

/** The player over the whole screen. */
export const useFull = create<{ on: boolean }>(() => ({ on: false }));

const same = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b);

export const useNav = create<Nav>((set, get) => ({
  stack: [{ name: useSettings.getState().startPage }],
  index: 0,
  route: () => get().stack[get().index],
  go: (r) =>
    set((s) => {
      if (same(s.stack[s.index], r)) return s;
      const stack = [...s.stack.slice(0, s.index + 1), r].slice(-50);
      return { stack, index: stack.length - 1 };
    }),
  replace: (r) => set((s) => ({ stack: s.stack.map((x, i) => (i === s.index ? r : x)) })),
  back: () => set((s) => ({ index: Math.max(0, s.index - 1) })),
  forward: () => set((s) => ({ index: Math.min(s.stack.length - 1, s.index + 1) })),
}));
