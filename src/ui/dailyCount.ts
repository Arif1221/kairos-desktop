// How many people use Kairos on a day: once a day the app opens one tiny page of Kairos's site in a hidden frame, and the site counts
// that the page was opened. Nothing is sent along: no id, no song, no name. Said once before the first time; off in Settings, General.

import { inTauri } from "../lib/inTauri";
import { cutOff } from "../lib/online";
import { useSeen } from "../lib/seen";
import { useSettings } from "../theme/settings";
import { confirmed } from "./common";

const PAGE = "https://kairos-music.vercel.app/count/windows";
const LAST = "kairos.counted";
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
  if (localStorage.getItem(LAST) === today()) return;
  localStorage.setItem(LAST, today()); // first: whatever goes wrong, it isn't tried over and over
  const frame = Object.assign(document.createElement("iframe"), { src: PAGE, title: "", tabIndex: -1 });
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", width: "1px", height: "1px", left: "-9px", border: "0" });
  document.body.append(frame);
  setTimeout(() => frame.remove(), 15_000);
}

if (inTauri) {
  const go = () => void count().catch((e) => console.warn("[kairos] daily count", e));
  setTimeout(go, 45_000); // long after the app has opened
  setInterval(go, 3_600_000);
}
