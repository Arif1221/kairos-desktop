// A drawn scene to watch: when a song has no words, instead of the lyrics, and behind an empty player.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { feel, follower, pulse, STILL } from "../player/pulse";
import { usePlayer } from "../player/store";
import { useOwnPics } from "../library/ownPics";
import { useSettings, type Values } from "../theme/settings";
import { IBack, IForward } from "./icons";
import { makeScene, pickFor, SCENE_NAMES, type SceneId } from "./sceneArt";
import { Sheet, useMine, useSpeed, type BackId } from "./backdrop";
import { LIVE_NAMES } from "./liveArt";
import { isStill, STILL_NAMES } from "./stillArt";
import { PIXEL_NAMES } from "./pixelArt";
import { DRAWN_NAMES } from "./crayonArt";

export type ViewId = SceneId | BackId;
type NamedId = Exclude<ViewId, `own:${number}`>;
/** Everything that can be behind the lyrics: the scenes, and the app's backgrounds. */
export const VIEW_NAMES: Record<NamedId, string> = { ...SCENE_NAMES, ...LIVE_NAMES, ...STILL_NAMES, ...PIXEL_NAMES, ...DRAWN_NAMES };
const VIEW_IDS = Object.keys(VIEW_NAMES) as NamedId[];
const viewOf = (song: string): ViewId => pickFor(song, VIEW_IDS);
const nameOf = (id: ViewId) => (id in VIEW_NAMES ? VIEW_NAMES[id as NamedId] : "Your own");
const first = (names: object) => Object.keys(names)[0];
export const BACK_HEADS = { live: "Live wallpapers", still: "Still", pixels: "Pixel art", auto: "Crayon" };
export const VIEW_HEADS = { [first(SCENE_NAMES)]: "Scenes", [first(LIVE_NAMES)]: BACK_HEADS.live, [first(STILL_NAMES)]: BACK_HEADS.still, [first(PIXEL_NAMES)]: BACK_HEADS.pixels, [first(DRAWN_NAMES)]: BACK_HEADS.auto };
/** Those, and your own GIFs once you have some. */
export const useViews = () => {
  const own = useOwnPics((o) => o.list.length > 0);
  return [["auto", "By song"], ...(own ? [["mine", "Your GIFs"]] : []), ...Object.entries(VIEW_NAMES)] as [Values["scene"], string][];
};

const MOST = 1.6e6; // dots in one frame; past that a scene is drawn a little smaller and stretched
const FADE = 0.9;
const LEAST = 12; // ms between two frames

/** The scene picked in Settings, or the one that belongs to this song. */
export function useSceneOf(song: string): ViewId {
  const picked = useSettings((s) => s.scene);
  const mine = useMine(song);
  return picked === "auto" ? viewOf(song) : picked === "mine" ? mine ?? viewOf(song) : picked;
}

/** `behind`: words lie over it, so it is darker, and drawn in less detail. */
export function Scene({ id, idle, behind }: { id: ViewId; idle?: boolean; behind?: boolean }) {
  if (id in SCENE_NAMES) return <Drawing id={id as SceneId} idle={idle} behind={behind} />;
  return <div className="scene" role="img" aria-label={isStill(id) ? nameOf(id) : `${nameOf(id)}, moving with the music`}><Sheet id={id as BackId} view={behind ? "behind" : "watch"} idle={idle} /></div>;
}

function Drawing({ id, idle = false, behind = false }: { id: SceneId; idle?: boolean; behind?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const speed = useSpeed();
  // It goes with the music and rests with it. With nothing to play (`idle`) it goes on by itself.
  const going = usePlayer((s) => s.playing) || idle;
  const live = useRef({ id, going, speed, wake: () => {} });
  Object.assign(live.current, { id, going, speed });
  const moves = speed > 0;
  useEffect(() => live.current.wake(), [id, going, speed]);
  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d", { alpha: false })!;
    const now = live.current;
    const follow = follower("normal", "silky");
    let frame: ReturnType<typeof makeScene> | null = null;
    let made = "", t = 20, last = 0, asked = 0, pace = now.going ? 1 : 0, old: HTMLCanvasElement | null = null, left = 0;
    const stop = moves ? feel() : () => {};
    const draw = (at: number) => {
      asked = 0;
      if (last && at - last < LEAST) return wake(); // every second frame of a fast screen is plenty here, for half the work
      const dt = last ? Math.min(0.05, (at - last) / 1000) : 0.016;
      last = at;
      const { clientWidth: cw, clientHeight: ch } = el;
      if (!cw || !ch) return;
      const accent = (getComputedStyle(el).getPropertyValue("--scene") || getComputedStyle(document.documentElement).getPropertyValue("--accent-fill")).trim() || "240 177 60";
      const want = `${now.id}|${cw}x${ch}|${accent}`;
      if (want !== made) {
        // The next scene, or this one in the next song's colours, melts in over the last frame.
        if (made && now.speed) {
          old = document.createElement("canvas");
          (old.width = el.width), (old.height = el.height);
          old.getContext("2d")!.drawImage(el, 0, 0);
          left = made.split("|")[1] === `${cw}x${ch}` ? 1 : 0;
        }
        const scale = Math.min(devicePixelRatio || 1, Math.sqrt((behind ? MOST * 0.5 : MOST) / (cw * ch)));
        (el.width = Math.round(cw * scale)), (el.height = Math.round(ch * scale));
        frame = makeScene(now.id, el.width, el.height, accent.split(/\s+/).map(Number) as [number, number, number]);
        made = want;
      }
      pace += ((now.going ? 1 : 0) - pace) * (1 - Math.exp(-dt / 0.35));
      const step = dt * pace * now.speed;
      t += step;
      frame!(g, t, step, follow(now.going && now.speed ? pulse : STILL, dt));
      if (behind) {
        g.fillStyle = "rgb(8 6 16 / 0.46)";
        g.fillRect(0, 0, el.width, el.height);
      }
      if (old && left > 0) {
        g.globalAlpha = left;
        g.drawImage(old, 0, 0, el.width, el.height);
        g.globalAlpha = 1;
        left -= dt / FADE;
        if (left <= 0) old = null;
      }
      if (now.speed && (now.going || pace > 0.01 || old)) wake();
      else last = 0;
    };
    const wake = () => {
      if (!asked) asked = requestAnimationFrame(draw);
    };
    now.wake = wake;
    wake();
    const size = new ResizeObserver(wake);
    size.observe(el);
    const colours = new MutationObserver(wake); // useTheme writes them on <html>
    colours.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    return () => {
      cancelAnimationFrame(asked);
      now.wake = () => {};
      size.disconnect();
      colours.disconnect();
      stop();
    };
  }, [behind, moves]);
  return <canvas ref={canvas} className="scene" role="img" aria-label={`${SCENE_NAMES[id]}, moving with the music`} />;
}

/** The scene in the place of the lyrics. `children` lie over it: why there are no words, and what to do about it. */
export function SceneView({ song, menu, back, children }: { song: string; menu?: ReactNode; back?: () => void; children?: ReactNode }) {
  const set = useSettings((s) => s.set);
  const auto = useSettings((s) => s.scene === "auto");
  const own = viewOf(song);
  const id = useSceneOf(song);
  // The arrows look around without changing the setting; the next song has its own scene again.
  const [other, setOther] = useState<ViewId | null>(null);
  useEffect(() => setOther(null), [song]);
  const shown = (auto && other) || id;
  const go = (by: number) => {
    const next = VIEW_IDS[(VIEW_IDS.indexOf(shown as NamedId) + by + VIEW_IDS.length) % VIEW_IDS.length];
    if (auto) setOther(next === own ? null : next);
    else set({ scene: next });
  };
  return (
    <div className="lyr-wrap scene-wrap">
      {menu}
      <div className="scene-box">
        <Scene id={shown} />
        {children}
        <div className="scene-bar">
          <button className="icon-btn" title="Previous scene" aria-label="Previous scene" onClick={() => go(-1)}><IBack size={18} /></button>
          <span aria-live="polite">{nameOf(shown)}</span>
          <button className="icon-btn" title="Next scene" aria-label="Next scene" onClick={() => go(1)}><IForward size={18} /></button>
          {back && <button className="pill sm" onClick={back}>Show lyrics</button>}
        </div>
      </div>
    </div>
  );
}
