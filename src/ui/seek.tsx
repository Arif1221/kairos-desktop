// The seek bar, in both players. seekArt.ts draws it; the scenes are small pictures
// (big player only, the bottom bar shows Glow instead).

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { seek } from "../player/engine";
import { usePlayer } from "../player/store";
import { motionOf, useSettings, type SeekScene } from "../theme/settings";
import { time } from "../lib/format";
import { hash } from "../lib/lyricsPrefs";
import { SeekPet } from "./pets";
import { drawSeek, isPicture, moves, playhead, ROOM, type Frame } from "./seekArt";
import { Effects, type SeekFx } from "./seekFx";
import { demo, feel, follower, pulse, STILL } from "../player/pulse";

export const SIMPLE_SEEKS: [SeekScene, string][] = [
  ["glow", "Glow"],
  ["classic", "Line"],
  ["thick", "Thick"],
  ["hair", "Hairline"],
  ["dashes", "Dashes"],
  ["dots", "Dots"],
  ["squiggle", "Squiggle"],
  ["bars", "Song bars"],
  ["waveform", "Waveform"],
];
export const SEEK_SCENES: [SeekScene, string][] = [
  ["starry", "Moonlit Sky"],
  ["waves", "Sailing Boat"],
  ["sunset", "Setting Sun"],
  ["aurora", "Northern Lights"],
  ["rain", "Night Bus"],
  ["pulse", "Neon Pulse"],
];
export const SEEK_FX: [SeekFx, string][] = [
  ["off", "None"],
  ["sparks", "Sparks"],
  ["comet", "Comet"],
  ["notes", "Notes"],
  ["bubbles", "Bubbles"],
  ["rings", "Rings"],
];
const simple = (s: SeekScene) => SIMPLE_SEEKS.some(([id]) => id === s);

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const AMOUNT = { few: 0.45, normal: 1, many: 2 };
const GLIDE = { crisp: 22, smooth: 14, silky: 8 }; // how fast the playhead catches up after a jump
const SPEED = { off: 0, slow: 0.55, normal: 1, fast: 1.8 };

type Art = { scene: SeekScene; id: string; share: number; big: boolean; live: boolean; peek?: number | null; held?: boolean; fx?: SeekFx; mode?: "still" | "music" | "demo" };
/**
 * The bar itself, on a canvas. It draws when something changed, and by itself only while a moving style plays
 * or while it moves with the music (`mode`; "demo" makes the music up). `share`: how far the song is, 0 to 1. `peek`: the pointer's place. `held`: being dragged.
 */
export function SeekArt({ scene, id, share, big, live, peek = null, held = false, fx = "off", mode = "still" }: Art) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useSettings(motionOf);
  const strength = useSettings((s) => s.seekBeat);
  const soft = useSettings((s) => s.seekSmooth);
  const amount = useSettings((s) => s.seekFxAmount);
  const tint = useSettings((s) => s.seekTint);
  const react = mode !== "still" && strength !== "off";
  const theme = useSettings((s) => s.theme + s.template + s.accent + s.followArt);
  const now = useRef({ share, peek, held });
  now.current = { share, peek, held };
  const wake = useRef<() => void>(() => undefined);
  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d");
    if (!g) return;
    const seed = parseInt(hash(id || "kairos"), 36) % 9973;
    const speed = reduced.matches ? 0 : SPEED[motion];
    const hears = react && live && speed > 0;
    const goes = live && speed > 0 && (hears || moves(scene) || fx !== "off");
    const effects = new Effects(speed ? fx : "off", AMOUNT[amount]);
    const picture = isPicture(scene);
    const rest = scene === "aurora" ? 32 : 19; // the northern lights are many strips, and slow anyway
    const every = picture && fx === "off" ? rest : big ? 20 : 31; // ms between drawings: some 48 a second, and 29 for the small bar, whatever the screen has. Only your finger and a jump get every frame
    // Always draw on a copy first, then show it in one go: clearing the visible canvas
    // and painting straight onto it can leave a blank frame, which reads as a flash.
    // With an effect on top, a picture still redraws less often: the effect flies over a copy of it.
    const copy = document.createElement("canvas");
    let painted = 0;
    let nap = 0;
    const still = hears && mode === "music" ? feel() : undefined;
    const follow = follower(strength, soft);
    let [w, h, lift, x, t, frame, last, drawn] = [0, 0, 0, -1, el.dataset.t ? Number(el.dataset.t) : 0, 0, 0, 0];
    let [held, jumping, dropped] = [false, false, false];
    const css = getComputedStyle(el);
    // Reading styles is slow, so not at every drawing.
    let look: Frame["look"] | null = null;
    let readAt = 0;
    const colour = (stamp: number) => {
      if (look && stamp - readAt < 500) return look;
      const v = (name: string) => css.getPropertyValue(name).trim();
      const accent = v("--accent");
      if (!accent) return null;
      readAt = stamp;
      const pale = document.documentElement.dataset.theme === "light" && !el.closest(".np-video, .app:has(> .watch)");
      return (look = { accent, accent2: pale ? accent : v("--accent-fill"), text: v("--text"), knob: pale ? accent : "255 255 255" });
    };
    const draw = (stamp: number) => {
      frame = 0;
      const since = last ? Math.min(0.1, (stamp - last) / 1000) : 0;
      last = stamp;
      const { share: to, peek: at, held: grab } = now.current;
      const goal = to * w;
      const up = at !== null || grab ? 1 : 0;
      lift += (up - lift) * (speed ? Math.min(1, since * 14 || 0.2) : 1);
      if (Math.abs(up - lift) < 0.02) lift = up;
      // A jump glides over; the song's own small steps and your finger don't need that.
      const far = Math.abs(goal - x);
      // While it moves anyway, it also evens out the song's steps, four a second, into one motion.
      const step = far < w * 0.012;
      if (x < 0 || grab || !speed || far < 0.05 || (step && !goes)) x = goal;
      else x += (goal - x) * Math.min(1, since * (step ? 5 : GLIDE[soft]) || 0.02);
      if ((held && !grab) || (jumping && step)) dropped = true; // it has landed: time for a burst
      held = grab;
      jumping = !grab && !step && x !== goal;
      if (goes) t += since * speed;
      const settling = lift !== up || (x !== goal && !step);
      if (w <= 0 || h <= 0) return; // put away, as the bottom bar is under the open player
      if (settling || !goes && !effects.busy || stamp - drawn > every) {
        const dt = drawn ? Math.min(0.05, (stamp - drawn) / 1000) : 0;
        drawn = stamp;
        const dpr = window.devicePixelRatio || 1;
        const paint = colour(stamp);
        if (!paint) return;
        g.setTransform(dpr, 0, 0, dpr, ROOM * dpr, ROOM * dpr);
        g.clearRect(-ROOM, -ROOM, w + ROOM * 2, h + ROOM * 2);
        const f: Frame = { g, w, h, x, lift, peek: at === null || grab ? null : at * w, t, going: live, big, seed, beat: hears ? follow(mode === "demo" ? demo(stamp / 1000) : pulse, dt) : STILL, look: paint, tint };
        const back = copy.getContext("2d");
        if (back) {
          if (!picture || fx === "off" || settling || stamp - painted > rest || copy.width !== el.width || copy.height !== el.height) {
            painted = stamp;
            if (copy.width !== el.width || copy.height !== el.height) [copy.width, copy.height] = [el.width, el.height];
            back.setTransform(dpr, 0, 0, dpr, ROOM * dpr, ROOM * dpr);
            back.clearRect(-ROOM, -ROOM, w + ROOM * 2, h + ROOM * 2);
            drawSeek(scene, { ...f, g: back });
          }
          g.drawImage(copy, -ROOM, -ROOM, w + ROOM * 2, h + ROOM * 2);
        } else drawSeek(scene, f);
        effects.draw({ ...f, x: playhead(scene, f) }, dt, dropped);
        dropped = false;
      }
      // Between two drawings it sleeps, so the window rests too.
      if (goes && !settling) nap = window.setTimeout(ask, every - 2);
      else if (settling || effects.busy) ask();
      else last = 0;
    };
    const ask = () => {
      clearTimeout(nap);
      if (!frame) frame = requestAnimationFrame(draw);
    };
    wake.current = ask;
    const size = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      const nw = el.offsetWidth - ROOM * 2;
      const nh = el.offsetHeight - ROOM * 2;
      const pw = Math.round((nw + ROOM * 2) * dpr);
      const ph = Math.round((nh + ROOM * 2) * dpr);
      if (nw === w && nh === h && pw === el.width && ph === el.height) return; // nothing moved: keep the picture
      [w, h] = [nw, nh];
      el.width = pw; // resizing clears the canvas…
      el.height = ph;
      x = -1;
      drawn = 0; // …so the next drawing must paint, not be skipped by the throttle
      draw(performance.now()); // at once: a resized canvas is empty
    });
    size.observe(el);
    // The colours sit on <html> and arrive a moment after the song.
    const colours = new MutationObserver(() => {
      look = null;
      ask();
    });
    colours.observe(document.documentElement, { attributeFilter: ["style", "data-theme"] });
    return () => {
      el.dataset.t = String(t); // a paused scene stays as it was
      clearTimeout(nap);
      cancelAnimationFrame(frame);
      still?.();
      size.disconnect();
      colours.disconnect();
    };
  }, [scene, id, big, live, motion, theme, react, fx, mode, strength, soft, amount, tint]);
  useEffect(() => wake.current(), [share, peek, held]);
  return <canvas ref={canvas} className="sk-art" aria-hidden="true" />;
}

export function Seek({ big = false }: { big?: boolean }) {
  const chosen = useSettings((s) => s.seekScene);
  const timeLeft = useSettings((s) => s.timeLeft);
  const set = useSettings((s) => s.set);
  const position = usePlayer((s) => (s.queue[s.index] ? s.position : 0));
  const duration = usePlayer((s) => (s.queue[s.index] ? s.duration || (s.queue[s.index].duration ?? 0) : 0));
  const playing = usePlayer((s) => s.playing);
  const id = usePlayer((s) => s.queue[s.index]?.id ?? "");
  const fx = useSettings((s) => s.seekFx);
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null); // 0..1 under the pointer
  const bar = useRef<HTMLDivElement>(null);
  const scene = big || simple(chosen) ? chosen : "glow";
  const shown = drag ?? position;
  const pct = duration ? Math.min(100, (shown / duration) * 100) : 0;
  const share = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowRight: position + 5, ArrowUp: position + 5, ArrowLeft: position - 5, ArrowDown: position - 5, PageUp: position + 30, PageDown: position - 30, Home: 0, End: duration - 5 }[e.key];
    if (to === undefined || e.shiftKey) return; // Shift+arrows change the song
    e.preventDefault();
    e.stopPropagation(); // the window's own arrow keys would move it a second time
    if (duration) seek(Math.min(duration, Math.max(0, to)));
  };
  const end = (
    <button className="time" title="Switch between time left and length" onClick={() => set({ timeLeft: !timeLeft })}>
      {timeLeft && duration ? `-${time(Math.max(0, duration - shown))}` : time(duration)}
    </button>
  );
  const track = (
    <div
      ref={bar}
      className={`sk sk-${scene} ${simple(scene) ? "simple" : "scene"} ${playing ? "" : "still"} ${drag != null ? "dragging" : ""}`}
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-disabled={!duration}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${time(shown)} of ${time(duration)}`}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        if (!duration || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(share(e) * duration);
      }}
      onPointerMove={(e) => {
        const at = share(e);
        setHover(at);
        if (drag != null) setDrag(at * duration);
      }}
      onPointerUp={(e) => {
        if (drag == null) return;
        seek(share(e) * duration);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onPointerLeave={() => setHover(null)}
      style={{ ["--pct" as string]: `${pct}%` }}
    >
      <SeekArt scene={scene} id={id} share={pct / 100} big={big} live={playing} peek={duration ? hover : null} held={drag != null} fx={fx} mode="music" />
      <SeekPet big={big} />
      {hover != null && duration > 0 && <span className="sk-tip" style={{ left: `${hover * 100}%` }}>{time(hover * duration)}</span>}
    </div>
  );
  if (!big) return <div className="seek"><span className="time">{time(shown)}</span>{track}{end}</div>;
  return <div className="seek-big">{track}<div className="seek-times"><span className="time">{time(shown)}</span>{end}</div></div>;
}
