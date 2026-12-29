// Long lists draw only the rows near the screen. Chromium repaints every row of a list on each
// scroll step, on screen or not, so with a thousand songs that alone took longer than a frame.
// Padding stands in for the rest, so the scroll bar and positions stay the same.

import { useLayoutEffect, useRef, useState } from "react";
import { rowsNear } from "../lib/rowsNear";

const ENOUGH = 80; // shorter lists are cheap: draw them whole
const FIRST = 24; // of a longer one, until it's known how many fit

/** Put `ref` and `style` on the element that holds the rows (data-row={i}, all the same height), and draw from..to. `keep` stays drawn; `start` is the row it opens at. */
export function useRows(count: number, keep?: number, start?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState({ from: 0, to: FIRST, height: 0 });
  const long = count > ENOUGH;

  useLayoutEffect(() => {
    const list = ref.current;
    const scroller = list?.closest<HTMLElement>(".queue, .main");
    if (!long || !list || !scroller) return;
    const look = () => {
      const height = list.querySelector<HTMLElement>("[data-row]")?.getBoundingClientRect().height;
      if (!height) return; // hidden
      const above = scroller.getBoundingClientRect().top - list.getBoundingClientRect().top;
      const next = { ...rowsNear(above, scroller.clientHeight, height, count), height };
      setNear((n) => (n.from === next.from && n.to === next.to && Math.abs(n.height - height) < 0.01 ? n : next));
    };
    look();
    scroller.addEventListener("scroll", look, { passive: true });
    const size = new ResizeObserver(look); // the window, the look, or something above the list changed
    size.observe(scroller);
    size.observe(list);
    return () => {
      scroller.removeEventListener("scroll", look);
      size.disconnect();
    };
  }, [long, count]);

  // Opens at `start`. A long list first needs its row height, so that it is tall enough to scroll there.
  const opened = useRef(start === undefined);
  useLayoutEffect(() => {
    const list = ref.current;
    const height = list?.querySelector<HTMLElement>("[data-row]")?.getBoundingClientRect().height;
    if (opened.current || !height || (long && !near.height)) return;
    opened.current = true;
    const scroller = list!.closest<HTMLElement>(".queue, .main");
    if (scroller) scroller.scrollTop = start! * height;
  }, [long, near.height, start]);

  if (!long) return { ref, from: 0, to: count, long, style: undefined };
  let from = Math.min(near.from, Math.max(0, count - 1));
  let to = Math.min(near.to, count);
  if (keep !== undefined) [from, to] = [Math.min(from, keep), Math.max(to, keep + 1)];
  return { ref, from, to, long, style: { paddingTop: from * near.height, paddingBottom: (count - to) * near.height } };
}
