// The background behind every page when it's a drawn one (crayonArt.ts), a pixel-art loop (pixelArt.ts), a live wallpaper (liveArt.ts), a still one (stillArt.ts) or your own GIF (library/ownPics.ts). Settings, Appearance, Background.

import { useEffect, useRef, useState } from "react";
import { feel, follower, pulse, STILL } from "../player/pulse";
import { useOwnPics } from "../library/ownPics";
import { usePlayer } from "../player/store";
import { motionOf, useSettings, type Values } from "../theme/settings";
import type { Tick, Want } from "./crayon.worker";
import { DRAWN_IDS, type DrawnId } from "./crayonArt";
import { isLive, LIVE_IDS, type LiveId } from "./liveArt";
import { isStill, STILL_IDS, type StillId } from "./stillArt";
import { isPixel, PIXEL_IDS, ROWS, type PixelId } from "./pixelArt";
import { pickFor } from "./sceneArt";

/** How fast backgrounds and scenes move: the app's own movement setting, times the slider. */
export const useSpeed = () => useSettings((s) => (SPEED[motionOf(s)] * s.backSpeed) / 100);

const SPEED = { off: 0, slow: 0.6, normal: 1, fast: 1.5 };
const EVERY = 1000 / 12; // ms between two frames: hand-made animation has few, and it leaves the PC alone
const SMOOTH = 1000 / 24; // a live wallpaper glides
const MOST = 1.8e6; // dots in one frame
const MOST_LIVE = 4e5; // each of its dots is a lot of work for the graphics chip
const MELT = 1.2; // seconds that frames go on after a new painting, so it can melt in while nothing plays

/** The GIF of yours that's picked, or this song's; null when you have none. */
export function useMine(song = ""): OwnId | null {
  const mine = useSettings((s) => s.mine);
  return useOwnPics(({ list }) => (list.length ? (`own:${list.some((p) => p.id === mine) ? mine : pickFor(song, list).id}` as const) : null));
}

/** All that Kairos can draw behind the app. */
const ALL_IDS = [...LIVE_IDS, ...STILL_IDS, ...PIXEL_IDS, ...DRAWN_IDS];
const drawnOf = (back: Values["back"], song = "", mine: OwnId | null): BackId | null => (back === "cover" ? null : back === "song" ? pickFor(song, ALL_IDS) : back === "mine" ? mine : back === "live" ? pickFor(song, LIVE_IDS) : back === "still" ? pickFor(song, STILL_IDS) : back === "auto" ? pickFor(song, DRAWN_IDS) : back === "pixels" ? pickFor(song, PIXEL_IDS) : back);

export function Drawn() {
  const back = useSettings((s) => (s.theme === "black" ? "cover" : s.back)); // pure black has nothing behind it
  const song = usePlayer((s) => s.queue[s.index]?.id);
  const id = drawnOf(back, song, useMine(song));
  return id && <Sheet id={id} />;
}

type OwnId = `own:${number}`;
export type BackId = DrawnId | PixelId | LiveId | StillId | OwnId;
/** One of the backgrounds. With the lyrics (`view`) it's the dark one, sharp to watch or dimmed `behind` the words. */
export function Sheet({ id, view, idle = false }: { id: BackId; view?: "behind" | "watch"; idle?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const speed = useSpeed();
  const beat = useSettings((s) => (s.beatBack && motionOf(s) !== "off" ? s.beat : "off"));
  const dim = useSettings((s) => s.backDim);
  const picked = useSettings((s) => (view === "watch" ? 0 : s.backBlur));
  const going = usePlayer((s) => s.playing) || idle;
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
    canvas.style.opacity = "0"; // black until the first painting is done
    const over = canvas.transferControlToOffscreen();
    const worker = new Worker(new URL("./crayon.worker.ts", import.meta.url), { type: "module" });
    worker.postMessage({ canvas: over }, [over]);
    let made = "", look = "", asked = 0, t = 4, last = 0, melt = 0;
    const step = () => {
      asked = 0;
      const { clientWidth: cw, clientHeight: ch } = el;
      if (!cw || !ch || document.hidden) return void (last = 0);
      const root = document.documentElement;
      const accent = (getComputedStyle(el).getPropertyValue("--scene") || getComputedStyle(root).getPropertyValue("--accent-fill")).trim() || "240 177 60";
      const day = !view && root.dataset.theme === "light";
      const own = now.id.startsWith("own:") ? useOwnPics.getState().list.find((p) => `own:${p.id}` === now.id) : undefined;
      if (now.id.startsWith("own:") && !own) return void (last = 0); // just removed
      const key = `${now.id}|${cw}x${ch}|${own ? "" : accent}|${day}|${now.blur}`;
      if (key !== made) {
        const screen = devicePixelRatio || 1;
        // Each dot of a loop is a whole number of the screen's, so they all come out equally big.
        const dot = Math.max(1, Math.round((ch * screen) / ROWS)) / screen, dots: Want["dots"] = [Math.ceil(cw / dot), Math.ceil(ch / dot)];
        const pixel = isPixel(now.id);
        look = pixel ? `width:${dots[0] * dot}px;height:${dots[1] * dot}px;${now.blur ? "" : "image-rendering:pixelated"}` : "";
        // A blurred picture needs fewer dots: the blur covers at least two of them, or stretching it would show squares.
        const scale = pixel ? (now.blur ? Math.min(1, 2 / now.blur) : 1 / dot) : isLive(now.id) ? Math.min(Math.sqrt(MOST_LIVE / (cw * ch)), now.blur ? 2 / now.blur : 9, screen) : Math.min(devicePixelRatio || 1, Math.sqrt(MOST / (cw * ch)), now.blur ? 3 / now.blur : 9, own ? Math.max(own.w / cw, own.h / ch) : 9);
        made = key;
        const want: Want = { id: own ? "own" : (now.id as Exclude<BackId, OwnId>), file: own?.file, w: Math.round((pixel ? dots[0] * dot : cw) * scale), h: Math.round((pixel ? dots[1] * dot : ch) * scale), dots, accent: accent.split(/\s+/).map(Number) as Want["accent"], day, blur: now.blur * scale };
        worker.postMessage({ want });
      }
      const at = performance.now();
      const dt = last ? Math.min(0.2, (at - last) / 1000) : 0;
      last = at;
      const moving = now.going && now.speed > 0 && !isStill(now.id);
      if (!moving && melt <= 0) return void (last = 0);
      melt -= dt;
      if (moving) t += dt * now.speed;
      const { level, kick } = follow(moving && beat !== "off" ? pulse : STILL, dt);
      const tick: Tick = { t, dt, level, kick };
      worker.postMessage({ tick });
      asked = window.setTimeout(step, own || isLive(now.id) || isStill(now.id) ? SMOOTH : EVERY);
    };
    const wake = () => {
      if (!asked) asked = window.setTimeout(step);
    };
    worker.onmessage = () => ((canvas.style.cssText = look), (melt = MELT), wake());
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
  }, [beat, view]);
  return <div ref={box} className="drawn" style={{ opacity: view === "watch" ? 1 : view ? 0.56 : 1 - dim / 100 }} />;
}
