// The player bar becomes the full player and back: its cover swings over to its place, and the bar itself draws together into the
// panel with the controls. Closing is the same way home.

import { motionOf, useSettings } from "../theme/settings";

// Not a record: that one is turning. The 3D ones swing in by themselves. A video or the edge-to-edge cover has none of these, and fades as before.
const BIG = ".nowplaying :is(.cover-cover, .cover-framed) .half .np-art, .nowplaying .deck-item.cover .art";
const TIME = { open: 620, close: 460 };
let stop = () => {};
let settle = 0;

/** Slow at both ends, `a` early and `b` late: sideways and upwards don't keep the same pace, so the cover swings instead of sliding. */
const pace = (a: number, b: number) => (t: number) => (t ** a) / (t ** a + (1 - t) ** b);

/** The bar's surface on its way to the panel, under everything else in the player. */
function drawTogether(bar: DOMRect, panel: HTMLElement, desk: HTMLElement, to: DOMRect, look: { background: string; boxShadow: string; borderRadius: string }, open: boolean) {
  const pane = document.createElement("div");
  Object.assign(pane.style, { position: "fixed", zIndex: "-1", pointerEvents: "none", contain: "strict", background: look.background, boxShadow: look.boxShadow });
  panel.append(pane);
  desk.classList.add("hollow"); // the pane is its surface until it's there
  const at = (r: DOMRect, borderRadius: string) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius });
  const ends = [at(bar, "26px"), at(to, look.borderRadius)];
  if (open) pane.animate(ends, { duration: TIME.open - 60, easing: "cubic-bezier(0.3, 0, 0.1, 1)", fill: "both" });
  else {
    pane.animate(ends.reverse(), { duration: TIME.close - 60, delay: 30, easing: "cubic-bezier(0.4, 0, 0.1, 1)", fill: "both" });
    pane.animate({ opacity: [1, 0] }, { duration: 130, delay: TIME.close - 150, fill: "forwards" }); // the bar's own is there by now
  }
  return () => {
    pane.remove();
    if (open) desk.classList.remove("hollow");
  };
}

/** Call it right after the player opened or began to close, before that is drawn. */
export function flyCover(open: boolean) {
  stop();
  const bar = document.querySelector<HTMLElement>(".playerbar");
  const panel = document.querySelector<HTMLElement>(".nowplaying");
  // Its parts come in one after the other (nowplaying.css), but only while it opens: the next song shouldn't wait for that.
  const still = motionOf(useSettings.getState()) === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel?.toggleAttribute("data-coming", open && !still);
  clearTimeout(settle);
  settle = window.setTimeout(() => panel?.removeAttribute("data-coming"), 1400);
  const small = bar?.querySelector<HTMLElement>(".pb-art .art");
  const big = document.querySelector<HTMLElement>(BIG);
  const desk = panel?.querySelector<HTMLElement>(".mq-desk");
  if (big) big.style.visibility = ""; // both as they were, if it was still closing
  desk?.classList.remove("hollow");
  if (!bar || !panel || !small || !big || still) return;
  const lean = big.closest<HTMLElement>(".cover");
  lean?.classList.add("flat"); // measured as it is without leaning
  bar.style.display = "grid"; // hidden while the player is open
  const [s, seen, box] = [small, big, panel].map((el) => el.getBoundingClientRect());
  // The player itself is sliding in. Undoing that here is cheaper than stopping it to measure.
  const slide = new DOMMatrix(getComputedStyle(panel).transform);
  const from = bar.getBoundingClientRect();
  // All that has to be measured, before anything changes: each reading after a change lays the window out again.
  const to = desk?.getBoundingClientRect(), { borderRadius } = getComputedStyle(big);
  const surface = desk && (({ background, boxShadow, borderRadius }) => ({ background, boxShadow, borderRadius }))(getComputedStyle(desk));
  bar.style.display = "";
  lean?.classList.remove("flat");
  if (!s.width || !seen.width) return;
  const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
  const b = { left: (seen.left - cx) / slide.a + cx - slide.e, top: (seen.top - cy) / slide.d + cy - slide.f, width: seen.width / slide.a, height: seen.height / slide.d };

  const ghost = big.cloneNode(true) as HTMLElement;
  const picture = small.querySelector("img")?.currentSrc; // the big one may still be loading
  Object.assign(ghost.style, {
    position: "fixed", zIndex: "29", margin: "0", pointerEvents: "none", transformOrigin: "0 0", willChange: "transform",
    left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`,
    boxShadow: "none", // a wide blurred shadow is slow to draw
    borderRadius, ...(picture && { background: `url("${picture}") center / cover` }),
  });
  ghost.setAttribute("aria-hidden", "true");
  document.body.append(ghost); // not in .app: its :has() rules would restyle the whole window
  small.style.visibility = big.style.visibility = "hidden";
  const [dx, dy, small1] = [s.left - b.left, s.top - b.top, s.width / b.width];
  const [side, up] = open ? [pace(1.5, 3.4), pace(1.9, 3)] : [pace(2.2, 2.2), pace(2.7, 2)];
  const way = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24, x = open ? 1 - side(t) : side(t), y = open ? 1 - up(t) : up(t);
    return { transform: `translate(${dx * x}px, ${dy * y}px) scale(${1 + (small1 - 1) * y}) rotate(${Math.sin(Math.PI * y) * -5}deg)` };
  });
  const clearPane = desk && to && surface ? drawTogether(from, panel, desk, to, surface, open) : undefined;
  const flight = ghost.animate(way, { duration: open ? TIME.open : TIME.close, fill: "both" });
  stop = () => {
    stop = () => {};
    flight.cancel();
    ghost.remove();
    clearPane?.();
    small.style.visibility = "";
    if (open) big.style.visibility = ""; // closed, the player is still there for a frame or two: its cover would flash
  };
  flight.onfinish = () => stop();
}
