// A tiny router: the app is one window, so a stack of "routes" is enough.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useSettings } from "../theme/settings";
import type { AutoId, MixId } from "../library/insights";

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
  | { name: "auto"; id: AutoId }
  | { name: "mix"; id: MixId }
  | { name: "stats" }
  | { name: "downloads" }
  | { name: "import" }
  | { name: "localfiles" };

type Nav = {
  stack: Route[];
  index: number;
  way: Way;
  route: () => Route;
  go: (r: Route) => void;
  replace: (r: Route) => void;
  back: () => void;
  forward: () => void;
};

/** In the Centre layout the lyrics and Up next open on demand: whether they are. */
export const usePanel = create<{ shown: boolean }>(() => ({ shown: false }));

/** What stands in Studio's right sidebar (aside.tsx). */
export type SideId = "lyrics" | "queue" | "info";
export const useSide = create<{ open: SideId | null }>(() => ({ open: null }));

/** In Marquee: the open page's picture. The app takes its colours from it until something plays. */
export const useMood = create<{ thumb?: string }>(() => ({}));

/** The library panel beside the slim side menu. */
export const useFly = create<{ open: boolean }>(() => ({ open: false }));

/** The window over the whole screen, as F11 does in a browser. The next start is full screen again. */
export const useFull = create(persist<{ on: boolean }>(() => ({ on: false }), { name: "kairos.full" }));

/** How you got to a page, so it comes in from that side: a menu page, deeper in, or back. */
export type Way = "menu" | "in" | "back";
const MENU_PAGES = new Set<Route["name"]>(["home", "search", "library", "liked", "history", "stats", "downloads", "localfiles", "settings"]);

const same = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b);

export const useNav = create<Nav>((set, get) => ({
  stack: [{ name: useSettings.getState().startPage }],
  index: 0,
  way: "menu",
  route: () => get().stack[get().index],
  go: (r) =>
    set((s) => {
      if (same(s.stack[s.index], r)) return s;
      const stack = [...s.stack.slice(0, s.index + 1), r].slice(-50);
      return { stack, index: stack.length - 1, way: MENU_PAGES.has(r.name) ? "menu" : "in" };
    }),
  replace: (r) => set((s) => ({ stack: s.stack.map((x, i) => (i === s.index ? r : x)) })),
  back: () => set((s) => ({ index: Math.max(0, s.index - 1), way: "back" })),
  forward: () => set((s) => ({ index: Math.min(s.stack.length - 1, s.index + 1), way: "in" })),
}));
