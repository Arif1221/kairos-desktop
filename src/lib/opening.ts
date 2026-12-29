// The opening (index.html, public/boot.css): a record starts to turn in the dark. Once the first page is drawn, that record
// goes to its place on Home, behind its sleeve, while the rest of the window comes in around it (styles.css, .intro).

import { motionOf, useSettings } from "../theme/settings";

const LEAST = 1150; // ms until the needle is down
const FLIGHT = 1150;
const root = document.documentElement;

/** Keeps the song's colour for the glow of the next opening (public/boot.js). */
const keepGlow = () => localStorage.setItem("kairos.glow", getComputedStyle(root).getPropertyValue("--hot").trim());

/** Home's own record comes from where the opening's lies, so it can go behind the sleeve. */
function fly(from: Element): boolean {
  const out = document.querySelector<HTMLElement>(".home .hm-out"), disc = out?.querySelector(".hm-disc");
  if (!out || !disc) return false;
  for (let el: Element | null = out; el; el = el.parentElement) el.getAnimations().forEach((a) => a.finish()); // else it's measured halfway in
  const a = from.getBoundingClientRect(), b = out.getBoundingClientRect();
  if (!b.width || b.bottom > innerHeight) return false;
  const x = a.x + a.width / 2 - b.x - b.width / 2, y = a.y + a.height / 2 - b.y - b.height / 2;
  out.animate({ transform: [`translate(${x}px, ${y}px) scale(${a.width / b.width})`, "none"] }, { duration: FLIGHT, delay: 400, easing: "cubic-bezier(0.55, 0, 0.12, 1)", fill: "backwards" });
  disc.animate({ rotate: ["-1turn", "0turn"] }, { duration: FLIGHT + 900, easing: "cubic-bezier(0.3, 0.4, 0.3, 1)" });
  return true;
}

export function endOpening() {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || motionOf(useSettings.getState()) === "off";
  const drawn = new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  void drawn.then(() => setTimeout(() => {
    setTimeout(keepGlow, 4000); // once the cover has been read
    if (still) return splash.remove();
    const flies = fly(splash.querySelector(".sp-disc")!);
    root.classList.add("intro");
    splash.classList.add("gone", flies ? "flies" : "dives");
    setTimeout(() => splash.remove(), 700);
    setTimeout(() => {
      document.querySelector(".page")?.toggleAttribute("data-here", true); // or its own way in would follow this one
      root.classList.remove("intro");
    }, 2000);
  }, still ? 0 : Math.max(0, LEAST - performance.now())));
}
