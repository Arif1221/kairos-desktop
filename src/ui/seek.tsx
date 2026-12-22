// The seek bar, in both players. The simple styles are a pattern drawn twice, dim and bright;
// the scenes are small pictures (big player only, the bottom bar shows a line instead).

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { seek } from "../player/engine";
import { usePlayer } from "../player/store";
import { useSettings, type SeekScene } from "../theme/settings";
import { time } from "../lib/format";
import { hash } from "../lib/lyricsPrefs";
import { SeekPet } from "./pets";

export const SIMPLE_SEEKS: [SeekScene, string][] = [
  ["classic", "Line"],
  ["thick", "Thick"],
  ["hair", "Hairline"],
  ["dashes", "Dashes"],
  ["dots", "Dots"],
  ["squiggle", "Squiggle"],
  ["bars", "Song bars"],
  ["glow", "Glow"],
];
export const SEEK_SCENES: [SeekScene, string][] = [
  ["starry", "Starry Horizon"],
  ["waves", "Ocean Waves"],
  ["sunset", "Sunset Hills"],
  ["aurora", "Aurora"],
  ["rain", "Rainy Night"],
  ["pulse", "Neon Pulse"],
];
const simple = (s: SeekScene) => SIMPLE_SEEKS.some(([id]) => id === s);

const STARS = [6, 13, 21, 29, 37, 46, 53, 61, 69, 77, 84, 92].map((x, i) => ({ x, y: [22, 60, 34, 70, 18, 52, 28, 66, 40, 20, 58, 32][i], d: i * 0.37 }));
const STREAKS = [[38, 18, 54], [58, 42, 40], [72, 12, 62], [86, 34, 38]];

/** The decorations of each scene; the colours and motion are in styles.css. */
function SceneArt({ scene }: { scene: SeekScene }) {
  switch (scene) {
    case "starry":
      return (
        <>
          {STREAKS.map(([x, y, w], i) => <i key={`s${i}`} className="streak" style={{ left: `${x}%`, top: `${y}%`, width: w }} />)}
          {STARS.map((st, i) => <i key={i} className="star" style={{ left: `${st.x}%`, top: `${st.y}%` }} />)}
        </>
      );
    case "waves":
      return <><i className="wave w1" /><i className="wave w2" /></>;
    case "sunset":
      return <><i className="sun" /><i className="hill h1" /><i className="hill h2" /></>;
    case "pulse":
      return <span className="bars">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 0.13) % 1.1}s` }} />)}</span>;
    case "rain":
      return <>{STARS.map((st, i) => <i key={i} className="drop" style={{ left: `${(st.x + 3) % 100}%`, animationDelay: `${st.d * 1.7}s` }} />)}</>;
    case "aurora":
      return <><i className="band b1" /><i className="band b2" /></>;
    default:
      return null;
  }
}

/** Bars whose heights come from the song's id: each song gets its own pattern. It isn't its real waveform. */
function songBars(id: string): string {
  let n = parseInt(hash(id || "kairos"), 36);
  const rand = () => ((n = (Math.imul(n, 1103515245) + 12345) >>> 0) >>> 8) / 0xffffff;
  let h = 0.5;
  const rects = Array.from({ length: 64 }, (_, i) => {
    h = Math.min(1, Math.max(0.18, h + (rand() - 0.5) * 0.7));
    return `<rect x='${i * 5 + 1}' y='${16 - h * 15}' width='3' height='${h * 30}' rx='1.5'/>`;
  }).join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 32' preserveAspectRatio='none'>${rects}</svg>`)}")`;
}

/** What a seek bar looks like, at --pct. Also used for the previews in Settings. */
export function SeekArt({ scene, id }: { scene: SeekScene; id: string }) {
  const bars = useMemo(() => (scene === "bars" ? { maskImage: songBars(id) } : undefined), [scene, id]);
  if (simple(scene)) return <><i className="sk-rest" style={bars} /><i className="sk-done" style={bars} /></>;
  return <><SceneArt scene={scene} /><i className="sk-shade" /></>;
}

export function Seek({ big = false }: { big?: boolean }) {
  const chosen = useSettings((s) => s.seekScene);
  const timeLeft = useSettings((s) => s.timeLeft);
  const set = useSettings((s) => s.set);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const playing = usePlayer((s) => s.playing);
  const id = usePlayer((s) => s.queue[s.index]?.id ?? "");
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null); // 0..1 under the pointer
  const bar = useRef<HTMLDivElement>(null);
  const scene = big || simple(chosen) ? chosen : "classic";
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
      <span className="sk-clip"><SeekArt scene={scene} id={id} /></span>
      <i className="sk-knob" />
      <SeekPet big={big} />
      {hover != null && duration > 0 && <span className="sk-tip" style={{ left: `${hover * 100}%` }}>{time(hover * duration)}</span>}
    </div>
  );
  if (!big) return <div className="seek"><span className="time">{time(shown)}</span>{track}{end}</div>;
  return <div className="seek-big">{track}<div className="seek-times"><span className="time">{time(shown)}</span>{end}</div></div>;
}
