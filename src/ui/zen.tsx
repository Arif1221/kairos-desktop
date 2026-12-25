// Zen mode: the whole app gives way to a scene, a clock and its sounds. The switch is beside the window's buttons.

import { useEffect, useRef, useState } from "react";
import { pauseNow, toggle } from "../player/engine";
import { useZen } from "../player/mood";
import { MOODS } from "../player/sounds";
import { usePlayer } from "../player/store";
import type { BackId } from "./backdrop";
import { useBoard } from "./board";
import { useMenu } from "./common";
import { photo, Segs } from "./controls";
import { IClock, IPause, IPlay, ISliders, IVolume, IZen } from "./icons";
import { useFull } from "./nav";
import { Scene } from "./scene";
import type { SceneId } from "./sceneArt";
import { Mixer } from "./sound";

const VIEWS: Record<string, SceneId | BackId> = { "Rainy day": "glass", Lofi: "room", Study: "town", Fireside: "fire", Seaside: "ocean", "Night camp": "aurora", "Night train": "train", "Deep forest": "falls", Storm: "rain", Riverside: "hills", "Winter cabin": "snow" };
const NAMES = Object.keys(VIEWS);
const LAST = 20_000; // ms over which the sounds fade out at the end of the timer
const REST = 3500; // ms without a move until only the scene and the clock are left

let paused = false; // the music was playing, and goes on afterwards
export function setZen(on: boolean) {
  if (on === useZen.getState().on) return;
  if (on) {
    paused = usePlayer.getState().playing;
    if (paused) pauseNow();
    useMenu.getState().close();
    useBoard.setState({ open: false });
  } else if (paused && !usePlayer.getState().playing) toggle();
  useZen.setState({ on, going: true, until: 0, fade: 1 });
}

export function ZenSwitch() {
  const on = useZen((z) => z.on);
  return (
    <button className="zen-switch" role="switch" aria-checked={on} aria-label="Zen mode" title={on ? "Leave Zen mode (Esc)" : "Zen mode: only a scene and its sounds"} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => (e.currentTarget.blur(), setZen(!on))}>
      <i><IZen size={15} /></i>
    </button>
  );
}

const pick = (mood: string) => useZen.setState({ mood, mix: MOODS[mood].mix, going: true });
const sound = (volume: number) => useZen.setState({ volume: Math.max(0, Math.min(1, volume)) });
const play = () => useZen.setState((z) => ({ going: !z.going, fade: 1, until: 0 }));

/** The scene; the next one comes in over the last. */
function View({ mood, going }: { mood: string; going: boolean }) {
  const id = VIEWS[mood] ?? "glass";
  const [ids, setIds] = useState([id]);
  if (ids.at(-1) !== id) setIds([ids.at(-1)!, id]);
  useEffect(() => {
    const t = setTimeout(setIds, 1600, [id]);
    return () => clearTimeout(t);
  }, [id]);
  return <>{ids.map((x) => <div key={x} className="zen-view"><Scene id={x} idle={going} /></div>)}</>;
}

export function Zen() {
  const { going, mood, mix, volume, until } = useZen();
  const [now, setNow] = useState(Date.now);
  const [quiet, setQuiet] = useState(false);
  const [mixing, setMixing] = useState(false);
  const [length, setLength] = useState(0); // of the timer, in minutes
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const t = setInterval(() => {
      const left = useZen.getState().until - Date.now();
      setNow(Date.now());
      if (!useZen.getState().until) return;
      if (left <= 0) useZen.setState({ going: false, until: 0, fade: 1 });
      else if (left < LAST) useZen.setState({ fade: left / LAST });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let t = 0;
    const stir = () => {
      setQuiet(false);
      clearTimeout(t);
      t = window.setTimeout(setQuiet, REST, true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F11") return;
      e.stopImmediatePropagation(); // the app's own keys rest
      stir();
      const at = e.target as HTMLElement, z = useZen.getState();
      if (e.key === "Escape") return setZen(false);
      if (e.key === " " && !at.closest("button")) play();
      else if (at.tagName === "INPUT") return;
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") sound(z.volume + (e.key === "ArrowUp" ? 0.05 : -0.05));
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") pick(NAMES[(NAMES.indexOf(z.mood) + (e.key === "ArrowRight" ? 1 : -1) + NAMES.length) % NAMES.length]);
      else return;
      if (!at.closest("button") || e.key !== " ") e.preventDefault();
    };
    stir();
    window.addEventListener("pointermove", stir);
    window.addEventListener("pointerdown", stir);
    window.addEventListener("keydown", onKey, true);
    // The app underneath can't be reached with Tab.
    const under = [...box.current!.parentElement!.children].filter((x) => !x.matches(".zen, .titlebar, .toasts, [inert]"));
    under.forEach((x) => x.toggleAttribute("inert", true));
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", stir);
      window.removeEventListener("pointerdown", stir);
      window.removeEventListener("keydown", onKey, true);
      under.forEach((x) => x.removeAttribute("inert"));
    };
  }, []);

  useEffect(() => {
    box.current!.querySelector(".zen-moods .on")?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [mood]);

  const own = JSON.stringify(Object.entries(mix).sort()) !== JSON.stringify(Object.entries(MOODS[mood]?.mix ?? {}).sort());
  const left = until ? Math.max(1, Math.ceil((until - now) / 60_000)) : 0;
  const time = new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <section ref={box} className={`zen ${mixing ? "mixing" : quiet ? "quiet" : ""}`} aria-label="Zen mode">
      <View mood={mood} going={going} />
      <div className="zen-mid">
        <time>{time.replace(/\s?[ap]m$/i, "")}</time>
        <p>{own ? "Your mix" : mood}{!going ? " · Paused" : left ? ` · ${left} min left` : ""}</p>
      </div>
      <div className="zen-dock">
        {mixing && <div className="zen-mix"><Mixer mix={mix} set={(mix) => useZen.setState({ mix })} /></div>}
        <div className="zen-moods" onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}><Segs label="Scenes" list={NAMES.map((k) => [k, k] as const)} value={mood} set={pick} pic={(k) => photo(VIEWS[k])} /></div>
        <div className="zen-bar">
          <button className="zen-play" aria-label={going ? "Pause" : "Play"} title={going ? "Pause (Space)" : "Play (Space)"} onClick={play}>{going ? <IPause size={24} /> : <IPlay size={24} />}</button>
          <label className="s-slide"><IVolume size={19} /><input type="range" min={0} max={100} value={Math.round(volume * 100)} aria-label="Volume" style={{ ["--pct" as string]: `${volume * 100}%` }} onChange={(e) => sound(Number(e.target.value) / 100)} /></label>
          <div className="zen-timer"><IClock size={19} />
            {[0, 15, 30, 60].map((m) => <button key={m} aria-pressed={m === (until ? length : 0)} title={m ? `Fade out after ${m} minutes` : "No timer"} onClick={() => (setLength(m), useZen.setState({ until: m ? Date.now() + m * 60_000 : 0, fade: 1, going: true }))}>{m ? `${m} min` : "Off"}</button>)}
          </div>
          <button className="zen-more" aria-pressed={mixing} onClick={() => setMixing(!mixing)}><ISliders size={19} /> Mix</button>
          <button className="zen-more" onClick={() => useFull.setState((f) => ({ on: !f.on }))}>Full screen</button>
        </div>
      </div>
    </section>
  );
}
