// The background behind every page when it's one of the silks (silkArt.ts), a moving picture (picArt.ts) or your own GIF (library/ownPics.ts), and the pictures of Zen (liveArt.ts). Settings, Appearance, Background.

import { useEffect, useRef, useState } from "react";
import { feel, follower, pulse, STILL } from "../player/pulse";
import { useOwnPics } from "../library/ownPics";
import { usePlayer } from "../player/store";
import { motionOf, useSettings, type Values } from "../theme/settings";
import type { Tick, Want } from "./crayon.worker";
import { comesPainted, type LiveId } from "./liveArt";
import { isPic, PIC_IDS } from "./picArt";
import { isSilk, SILK_IDS } from "./silkArt";
import { pickFor, SCENE_NAMES } from "./sceneArt";
import { Scene } from "./scene";
import { VIEWS } from "./sound";
import { useSound } from "../player/sound";
import { useZen } from "../player/mood";
import { hearing } from "../player/sounds";

/** How fast backgrounds and scenes move: the app's own movement setting, times the slider. */
export const useSpeed = () => useSettings((s) => (SPEED[motionOf(s)] * s.backSpeed) / 100);

const SPEED = { off: 0, slow: 0.6, normal: 1, fast: 1.5 };
const LIVELY = 1.35; // behind the app they move a little more than as pictures to watch
const EVERY = 1000 / 24; // ms between two looks at the music; the frames keep their own time (crayon.worker.ts)
const MOST = 2.1e6; // dots in one frame: a full HD screen

/** The GIF of yours that's picked, or this song's; null when you have none. */
export function useMine(song = ""): OwnId | null {
  const mine = useSettings((s) => s.mine);
  return useOwnPics(({ list }) => (list.length ? (`own:${list.some((p) => p.id === mine) ? mine : pickFor(song, list).id}` as const) : null));
}

const ALL = [...SILK_IDS, ...PIC_IDS];
/** What is behind the app for this song. */
export const drawnOf = (back: Values["back"], song = "", mine: OwnId | null): BackId | null => (back === "cover" ? null : back === "song" ? pickFor(song, ALL) : back === "mine" ? mine : back);

/** The picture of the scene you hear, for behind the app; null when that's off, or you hear none. */
export function useSceneBack() {
  const mood = useSound((s) => hearing(s).scene);
  return useSettings((s) => (s.backOn && s.sceneBack && s.theme !== "black" && mood && VIEWS[mood]) || null);
}

export function Drawn() {
  const scene = useSceneBack();
  const under = useZen((z) => z.on); // Zen covers it: it rests
  const back = useSettings((s) => (s.theme === "black" || !s.backOn ? "cover" : s.back)); // pure black has nothing behind it
  const song = usePlayer((s) => s.queue[s.index]?.id);
  const id = drawnOf(back, song, useMine(song));
  if (scene && scene in SCENE_NAMES) return <div className="drawn dark-scene"><Scene id={scene} behind /></div>;
  return (scene || id) && <Sheet id={(scene ?? id) as BackId} rest={under} />;
}

const solid = (id: string) => !id.startsWith("own:"); // a GIF of yours is painted only when it changes
type OwnId = `own:${number}`;
export type BackId = LiveId | OwnId;
/** One of the backgrounds. With the lyrics (`view`) it's the dark one, sharp to watch or dimmed `behind` the words. */
export function Sheet({ id, view, idle = false, rest = false }: { id: BackId; view?: "behind" | "watch"; idle?: boolean; rest?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const speed = useSpeed() * (view ? 1 : LIVELY);
  const beat = useSettings((s) => (s.beatBack && motionOf(s) !== "off" ? s.beat : "off"));
  const dim = useSettings((s) => s.backDim);
  const picked = useSettings((s) => (view === "watch" ? 0 : s.backBlur));
  const going = (usePlayer((s) => s.playing) || idle) && !rest;
  const [blur, setBlur] = useState(picked);
  useEffect(() => {
    const t = setTimeout(setBlur, 150, picked); // not a new painting for every step of the slider
    return () => clearTimeout(t);
  }, [picked]);
  const live = useRef({ id, blur, going, speed, idle, dim, wake: () => {} });
  Object.assign(live.current, { id, blur, going, speed, idle, dim });
  useEffect(() => live.current.wake(), [id, blur, going, speed, dim]);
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
    let made = "", asked = 0, last = 0, held = Infinity, accent = "", fade = "", stale = true;
    const step = () => {
      asked = 0;
      if (!el.clientWidth || !el.clientHeight || document.hidden) return void (last = 0);
      // A place is always 16 by 9, and the window shows as much of it as fits (object-fit).
      const wide = comesPainted(now.id) ? Math.max(el.clientWidth, (el.clientHeight * 16) / 9) : 0, cw = wide || el.clientWidth, ch = wide ? (wide * 9) / 16 : el.clientHeight;
      const root = document.documentElement;
      if (stale) accent = (getComputedStyle(el).getPropertyValue("--scene") || (isPic(now.id) && !useSettings.getState().albumBack && "0 0 0") || ((isSilk(now.id) || isPic(now.id)) && root.style.getPropertyValue("--album")) || getComputedStyle(root).getPropertyValue("--accent-fill")).trim() || "240 177 60"; // the page has to be up to date for this, so not at every step
      // The page's colour over it is painted in, so that nothing under the picture has to be drawn: a fifth more frames while a page scrolls.
      fade = solid(now.id) && !view ? `rgb(${root.style.getPropertyValue("--bg")} / ${(now.dim / 100) * (Number(getComputedStyle(root).getPropertyValue("--fade")) || 1)})` : "";
      stale = false;
      const day = !view && root.dataset.theme === "light";
      const own = now.id.startsWith("own:") ? useOwnPics.getState().list.find((p) => `own:${p.id}` === now.id) : undefined;
      if (now.id.startsWith("own:") && !own) return void (last = 0); // just removed
      const key = `${now.id}|${cw}x${ch}|${own ? "" : accent}|${day}|${now.blur}`;
      if (key !== made) {
        const screen = devicePixelRatio || 1;
        // A blurred picture needs fewer dots: the blur covers at least two of them, or stretching it would show squares. A silk is soft all over, so stretching a small one is all the blur it needs.
        const silk = (isSilk(now.id) || isPic(now.id)) && now.blur > 0, most = Math.min(Math.sqrt(MOST / (cw * ch)), screen);
        const scale = own ? Math.min(most, now.blur ? 3 / now.blur : 9, Math.max(own.w / cw, own.h / ch)) : silk ? Math.min(0.5, Math.max(0.2, 1.2 / now.blur)) : Math.min(most, now.blur ? 2 / now.blur : 9);
        made = key;
        const want: Want = { id: own ? "own" : (now.id as Exclude<BackId, OwnId>), file: own?.file, w: Math.round(cw * scale), h: Math.round(ch * scale), accent: accent.split(/\s+/).map(Number), day, blur: silk && now.blur <= 6 ? 0 : now.blur * scale };
        worker.postMessage({ want });
      }
      const at = performance.now();
      const dt = last ? Math.min(0.2, (at - last) / 1000) : 0;
      last = at;
      const moving = now.going && now.speed > 0;
      const { level, kick } = follow(moving && beat !== "off" ? pulse : STILL, dt);
      // Every new frame also frosts the panels over it again. To look at, it runs at full rate; behind the app, soft and slow, half of that shows no difference.
      const rate = now.idle || view === "watch" ? 61 : !document.hasFocus() ? 12 : now.id === "tunnel" ? 30 : isSilk(now.id) || isPic(now.id) ? 20 : 37;
      const rests = !!document.querySelector(".main.scrolling"); // it drifts on once the page stands still: both at once is more than a built-in graphics chip keeps up with
      const tick: Tick = { speed: moving && !rests && at > held ? now.speed : 0, level, kick, rate: rests ? 12 : rate, fade }; // its first frame is what Zen shows before it (public/pics/zen), so it moves once it has taken over
      worker.postMessage({ tick });
      if (moving) asked = window.setTimeout(step, EVERY);
      else last = 0;
    };
    const wake = () => {
      if (!asked) asked = window.setTimeout(step);
    };
    worker.onmessage = () => ((canvas.style.opacity = ""), (el.dataset.on = ""), (held = Math.min(held, performance.now() + 600)), wake());
    const anew = () => ((stale = true), wake());
    now.wake = anew;
    wake();
    const room = new ResizeObserver(wake);
    room.observe(el);
    const colours = new MutationObserver(anew); // useTheme writes them on <html>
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
  return <div ref={box} className="drawn" style={{ opacity: view === "watch" || (!view && solid(id)) ? 1 : view ? 0.56 : `calc(1 - ${dim / 100} * var(--fade, 1))` }} />;
}
