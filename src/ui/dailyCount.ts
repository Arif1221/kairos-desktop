// How many people use Kairos on a day: once a day the app opens one tiny page of Kairos's site in a hidden frame, and the site counts
// that the page was opened. Nothing is sent along: no id, no song, no name. Said once before the first time; off in Settings, General.

import { inTauri } from "../lib/inTauri";
import { cutOff } from "../lib/online";
import { useSeen } from "../lib/seen";
import { useSettings } from "../theme/settings";
import { confirmed } from "./common";

const PAGE = "https://kairos-music.vercel.app/count/windows";
const LAST = "kairos.counted.on"; // the last day that was counted
const TRIED = "kairos.counted.tries"; // "2027-01-02 1"
let busy = false;
const today = () => new Date().toLocaleDateString("en-CA");

async function count() {
  const s = useSettings.getState();
  if (cutOff() || s.dailyCount === "off" || !useSeen.getState().tour) return;
  if (s.dailyCount === "ask") {
    if (document.querySelector("dialog[open]")) return; // one question at a time
    const ok = await confirmed("Counting who listens", "Once a day Kairos opens a tiny page on its own site, so its maker can see how many people use it. No name, no ID, nothing about your music. You can also turn it off later in Settings, General.", "OK", "Turn it off");
    s.set({ dailyCount: ok ? "on" : "off" });
    if (!ok) return;
  }
  const day = today(), [when, n] = (localStorage.getItem(TRIED) ?? "").split(" ");
  const tries = when === day ? Number(n) || 0 : 0;
  if (busy || localStorage.getItem(LAST) === day || tries >= 3) return;
  localStorage.setItem(TRIED, `${day} ${tries + 1}`); // first: whatever goes wrong, it isn't tried over and over
  busy = true;
  const frame = Object.assign(document.createElement("iframe"), { src: PAGE, title: "", tabIndex: -1 });
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", width: "1px", height: "1px", left: "-9px", border: "0" });
  // The page says so once the visit has really gone out; only then is the day done.
  const heard = (e: MessageEvent) => {
    if (e.source === frame.contentWindow && e.data === "kairos-counted") localStorage.setItem(LAST, day);
  };
  window.addEventListener("message", heard);
  document.body.append(frame);
  setTimeout(() => {
    frame.remove();
    window.removeEventListener("message", heard);
    busy = false;
  }, 20_000);
}

if (inTauri) {
  const go = () => void count().catch((e) => console.warn("[kairos] daily count", e));
  setTimeout(go, 45_000); // long after the app has opened
  setInterval(go, 3_600_000);
}
