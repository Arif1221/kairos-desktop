// Things lean towards the mouse, as if they stood in the room. This only says where the mouse is
// (--tx and --ty, from -1 to 1); how far each thing leans is in depth.css.

import { useSettings } from "../theme/settings";

/** What you point at, and the part of it that leans. */
const LEANS = [[".card", ".card-art"], [".cover-box", ".cover"], [".deck-item.cover", ".art"], [".hero", ".hero-art"], [".mq-hero", ""], [".mq-top", ".mq-face"], [".artist-hero", ""]] as const;

let now: HTMLElement | null = null;
function rest() {
  now?.classList.remove("leaning");
  now?.style.removeProperty("--tx");
  now?.style.removeProperty("--ty");
  now = null;
}

export function watchTilt() {
  const move = (e: PointerEvent) => {
    const at = e.target instanceof Element ? e.target : null;
    const { depth, motion } = useSettings.getState();
    if (!at || !depth || motion === "off" || e.pointerType === "touch" || document.querySelector(".main.scrolling")) return rest();
    let el: HTMLElement | null = null;
    for (const [area, part] of LEANS) {
      const over = at.closest<HTMLElement>(area);
      if (over && (el = part ? over.querySelector<HTMLElement>(part) : over)) break;
    }
    if (el !== now) rest();
    if (!el) return;
    const r = el.getBoundingClientRect();
    const side = (v: number) => Math.max(-1, Math.min(1, v * 2 - 1)).toFixed(3);
    el.style.setProperty("--tx", side((e.clientX - r.left) / r.width));
    el.style.setProperty("--ty", side((e.clientY - r.top) / r.height));
    el.classList.add("leaning");
    now = el;
  };
  document.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", rest);
  return () => {
    rest();
    document.removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", rest);
  };
}
