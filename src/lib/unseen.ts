// WebView2 goes on drawing at full speed in a window that is minimised or behind another one. Rust tells when nobody
// can see this one (src-tauri/src/place.rs): then frames wait and CSS animations stand still (styles.css). Hiding the
// web view instead would leave the window white, and slow down the timers that downloads and fades need.

import { listen } from "@tauri-apps/api/event";
import { inTauri } from "./http";

const frame = window.requestAnimationFrame.bind(window);
const drop = window.cancelAnimationFrame.bind(window);
const held = new Map<number, FrameRequestCallback>(); // under numbers below 0, which the browser never gives
let unseen = false;
let last = 0;

function run(id: number) {
  frame((t) => {
    const f = held.get(id);
    held.delete(id);
    f?.(t);
  });
}

if (inTauri) {
  window.requestAnimationFrame = (f) => (unseen ? (held.set(--last, f), last) : frame(f));
  window.cancelAnimationFrame = (id) => (id < 0 ? void held.delete(id) : drop(id));
  Object.defineProperty(document, "hidden", { configurable: true, get: () => unseen });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (unseen ? "hidden" : "visible") });
  void listen<boolean>("unseen", ({ payload }) => {
    if (payload === unseen) return;
    unseen = payload;
    document.documentElement.classList.toggle("unseen", unseen);
    if (!unseen) [...held.keys()].forEach(run);
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
