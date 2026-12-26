// The cover flies between the player bar and the full player, so opening it doesn't swap one picture for another.

import { motionOf, useSettings } from "../theme/settings";

// Not a record: that one is turning. The 3D ones swing in by themselves. A video or the edge-to-edge cover has none of these, and fades as before.
const BIG = ".nowplaying :is(.cover-cover, .cover-framed) .up .np-art, .nowplaying .deck-item.cover .art";
let stop = () => {};

/** Call it right after the player opened or began to close, before that is drawn. */
export function flyCover(open: boolean) {
  stop();
  const bar = document.querySelector<HTMLElement>(".playerbar");
  const panel = document.querySelector<HTMLElement>(".nowplaying");
  const small = bar?.querySelector<HTMLElement>(".pb-art .art");
  const big = document.querySelector<HTMLElement>(BIG);
  if (!bar || !panel || !small || !big || motionOf(useSettings.getState()) === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lean = big.closest<HTMLElement>(".cover");
  lean?.classList.add("flat"); // measured as it is without leaning
  bar.style.display = "grid"; // hidden while the player is open
  const [s, seen, box] = [small, big, panel].map((el) => el.getBoundingClientRect());
  // The player itself is sliding in. Undoing that here is cheaper than stopping it to measure.
  const slide = new DOMMatrix(getComputedStyle(panel).transform);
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
    borderRadius: getComputedStyle(big).borderRadius, ...(picture && { background: `url("${picture}") center / cover` }),
  });
  ghost.setAttribute("aria-hidden", "true");
  document.body.append(ghost); // not in .app: its :has() rules would restyle the whole window
  small.style.visibility = big.style.visibility = "hidden";
  const inBar = { transform: `translate(${s.left - b.left}px, ${s.top - b.top}px) scale(${s.width / b.width}, ${s.height / b.height})` };
  const flight = ghost.animate(open ? [inBar, { transform: "none" }] : [{ transform: "none" }, inBar], { duration: open ? 420 : 300, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "forwards" });
  stop = () => {
    stop = () => {};
    flight.cancel();
    ghost.remove();
    small.style.visibility = big.style.visibility = "";
  };
  flight.onfinish = () => stop();
}
