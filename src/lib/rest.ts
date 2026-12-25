// When YouTube says "too many requests", the whole app leaves it alone for a while, longer each time it says so again.
// Asking on would only make that last longer.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { BLOCKED } from "./trouble.ts";

const MIN = 60_000;
const WAITS = [15 * MIN, 30 * MIN, 60 * MIN, 120 * MIN];
/** `until`: when to ask again, 0 while all is well. `last`: when the last wait ended. `tries`: waits in a row. */
export type Rest = { until: number; last: number; tries: number };

/** The next wait. After three good hours it starts from the shortest again. */
export function nextRest(was: Rest, now: number): Rest {
  const tries = now - was.last < 180 * MIN ? Math.min(was.tries + 1, WAITS.length) : 1;
  return { ...was, tries, until: now + WAITS[tries - 1] };
}

export const useRest = create<Rest>()(persist((): Rest => ({ until: 0, last: 0, tries: 0 }), { name: "kairos-rest" }));
export const resting = () => useRest.getState().until > Date.now();

let timer: ReturnType<typeof setTimeout> | undefined;
function wake() {
  const { until } = useRest.getState();
  if (until > Date.now()) timer = setTimeout(wake, until - Date.now());
  else if (until) useRest.setState({ until: 0, last: until });
}
wake(); // a wait goes on over a restart

/** YouTube asked for a break. Answers to what was already on its way don't make it longer. */
export function takeRest() {
  if (resting()) return;
  clearTimeout(timer);
  useRest.setState(nextRest(useRest.getState(), Date.now()));
  wake();
}

/** You want to try now. If YouTube still says no, the wait is as long as this one was. */
export function endRest() {
  if (!resting()) return;
  clearTimeout(timer);
  useRest.setState((r) => ({ until: 0, last: Date.now(), tries: r.tries - 1 }));
}

/** Runs `then` when a wait is over. Returns how to stop listening. */
export const onAwake = (then: () => void) => useRest.subscribe((r, was) => void (was.until && !r.until && then()));

export const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const RESTING = "Kairos is giving YouTube a break (status code 429).";
export const isBlock = (e: unknown) => BLOCKED.test(String(e));
/** What a block means, and when it's tried again. */
export const blockText = (until: number) =>
  `It saw too many requests from this connection. ${until > Date.now() ? `Kairos tries again by itself at ${clock(until)}.` : "Try again in an hour or so."} Songs on this PC still play.`;
