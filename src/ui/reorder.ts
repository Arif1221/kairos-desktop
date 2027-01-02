// Drag a row by its handle to move it. Uses pointer events, because Windows' own
// drag and drop is taken over by the app window for files.

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

type Drag = { from: number; to: number };

/** Rows need data-row={i}. Put handle(i) on the grip and mark(i) in the row's class. */
export function useReorder(move: (from: number, to: number) => void) {
  const newest = useRef(move); // rows keep the handle they were drawn with, the list may have changed since
  newest.current = move;
  const onMove = (from: number, to: number) => newest.current(from, to);
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = useRef<{ drag: Drag; list: HTMLElement; scroller: HTMLElement | null; y: number; raf: number } | null>(null);

  const follow = () => {
    const l = live.current;
    if (!l) return;
    if (l.scroller) {
      const r = l.scroller.getBoundingClientRect();
      const edge = l.y < r.top + 60 ? l.y - r.top - 60 : l.y > r.bottom - 60 ? l.y - r.bottom + 60 : 0;
      if (edge) l.scroller.scrollTop += edge / 6; // near the edge the list scrolls along
    }
    const rows = [...l.list.querySelectorAll<HTMLElement>("[data-row]")];
    const over = rows.find((r) => l.y < r.getBoundingClientRect().bottom) ?? rows[rows.length - 1];
    const to = Number(over?.dataset.row ?? l.drag.from);
    if (to !== l.drag.to) setDrag((l.drag = { ...l.drag, to }));
    l.raf = requestAnimationFrame(follow);
  };
  const stop = (save: boolean) => {
    const l = live.current;
    if (!l) return;
    cancelAnimationFrame(l.raf);
    live.current = null;
    setDrag(null);
    if (save && l.drag.to !== l.drag.from) onMove(l.drag.from, l.drag.to);
  };
  const handle = (i: number) => ({
    title: "Drag to move (or use the up and down keys)",
    "aria-label": "Move",
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const list = e.currentTarget.closest<HTMLElement>("[data-list]");
      if (e.button !== 0 || !list) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const start = { from: i, to: i };
      live.current = { drag: start, list, scroller: e.currentTarget.closest<HTMLElement>(".queue, .main, .board-body"), y: e.clientY, raf: requestAnimationFrame(follow) };
      setDrag(start);
    },
    onPointerMove: (e: PointerEvent) => {
      if (live.current) live.current.y = e.clientY;
    },
    onPointerUp: () => stop(true),
    onPointerCancel: () => stop(false),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      e.stopPropagation(); // these keys change the volume elsewhere
      onMove(i, i + (e.key === "ArrowUp" ? -1 : 1));
    },
  });
  const mark = (i: number) => (!drag ? "" : i === drag.from ? "moving" : i !== drag.to ? "" : drag.to < drag.from ? "drop-above" : "drop-below");
  return { handle, mark, held: drag?.from };
}
