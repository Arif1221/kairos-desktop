// The background behind every page when it's a drawn one (crayonArt.ts). Settings, Appearance, Background.

import { useEffect, useRef, useState } from "react";
import { feel, follower, pulse, STILL } from "../player/pulse";
import { usePlayer } from "../player/store";
import { useSettings, type Values } from "../theme/settings";
import type { Tick, Want } from "./crayon.worker";
import { DRAWN_IDS, type DrawnId } from "./crayonArt";
import { pickFor } from "./sceneArt";

const SPEED = { off: 0, slow: 0.6, normal: 1, fast: 1.5 };
const EVERY = 1000 / 12; // ms between two frames: hand-made animation has few, and it leaves the PC alone
const MOST = 1.8e6; // dots in one frame
const MELT = 1.2; // seconds that frames go on after a new painting, so it can melt in while nothing plays

const drawnOf = (back: Values["back"], song = ""): DrawnId | null => (back === "cover" ? null : back === "auto" ? pickFor(song, DRAWN_IDS) : back);

export function Drawn() {
  const back = useSettings((s) => (s.theme === "black" ? "cover" : s.back)); // pure black has nothing behind it
  const song = usePlayer((s) => s.queue[s.index]?.id);
  const id = drawnOf(back, song);
  return id && <Sheet id={id} />;
}

function Sheet({ id }: { id: DrawnId }) {
  const box = useRef<HTMLDivElement>(null);
  const speed = useSettings((s) => SPEED[s.motion]);
  const beat = useSettings((s) => (s.beatBack ? s.beat : "off"));
  const dim = useSettings((s) => s.backDim);
  const picked = useSettings((s) => s.backBlur);
  const going = usePlayer((s) => s.playing);
  const [blur, setBlur] = useState(picked);
  useEffect(() => {
    const t = setTimeout(setBlur, 150, picked); // not a new painting for every step of the slider
    return () => clearTimeout(t);
  }, [picked]);
  const live = useRef({ id, blur, going, speed, wake: () => {} });
  Object.assign(live.current, { id, blur, going, speed });
  useEffect(() => live.current.wake(), [id, blur, going, speed]);
  useEffect(() => {
    const el = box.current!;
    const now = live.current;
    const follow = follower(beat, "silky");
    const stop = beat === "off" ? () => {} : feel();
    const canvas = el.appendChild(document.createElement("canvas")); // a canvas can be handed over only once
    const over = canvas.transferControlToOffscreen();
    const worker = new Worker(new URL("./crayon.worker.ts", import.meta.url), { type: "module" });
    worker.postMessage({ canvas: over }, [over]);
    let made = "", asked = 0, t = 4, last = 0, melt = 0;
    const step = () => {
      asked = 0;
      const { clientWidth: cw, clientHeight: ch } = el;
      if (!cw || !ch || document.hidden) return void (last = 0);
      const root = document.documentElement;
      const accent = getComputedStyle(root).getPropertyValue("--accent-fill").trim() || "240 177 60";
      const day = root.dataset.theme === "light";
      const key = `${now.id}|${cw}x${ch}|${accent}|${day}|${now.blur}`;
      if (key !== made) {
        // A blurred picture needs fewer dots.
        const scale = Math.min(devicePixelRatio || 1, Math.sqrt(MOST / (cw * ch)), now.blur ? 6 / now.blur : 9);
        made = key;
        const want: Want = { id: now.id, w: Math.round(cw * scale), h: Math.round(ch * scale), accent: accent.split(/\s+/).map(Number) as Want["accent"], day, blur: now.blur * scale };
        worker.postMessage({ want });
      }
      const at = performance.now();
      const dt = last ? Math.min(0.2, (at - last) / 1000) : 0;
      last = at;
      const moving = now.going && now.speed > 0;
      if (!moving && melt <= 0) return void (last = 0);
      melt -= dt;
      if (moving) t += dt * now.speed;
      const { level, kick } = follow(moving && beat !== "off" ? pulse : STILL, dt);
      const tick: Tick = { t, dt, level, kick };
      worker.postMessage({ tick });
      asked = window.setTimeout(step, EVERY);
    };
    const wake = () => {
      if (!asked) asked = window.setTimeout(step);
    };
    worker.onmessage = () => ((melt = now.speed ? MELT : 0.2), wake());
    now.wake = wake;
    wake();
    const room = new ResizeObserver(wake);
    room.observe(el);
    const colours = new MutationObserver(wake); // useTheme writes them on <html>
    colours.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme"] });
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearTimeout(asked);
      now.wake = () => {};
      room.disconnect();
      colours.disconnect();
      document.removeEventListener("visibilitychange", wake);
      worker.terminate();
      canvas.remove();
      stop();
    };
  }, [beat]);
  return <div ref={box} className="drawn" style={{ opacity: 1 - dim / 100 }} />;
}
