// What you played last, as records sweeping through the page over a ruler of days: Home's Jump back in, and in Sleeve all of
// Home's first screen. One press, key or notch is one record, and the records, the ruler and the words move as one.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { time } from "../lib/format";
import { picture } from "../lib/picture";
import { clock } from "../lib/rest";
import { dayline } from "../library/insights";
import { useLibrary } from "../library/store";
import { usePlayer } from "../player/store";
import { motionOf, useSettings } from "../theme/settings";
import type { Track } from "../yt/types";
import { Art, Artists, TrackList, trackMenu, useMenu } from "./common";
import { IBack, IDown, IForward, IPlay } from "./icons";
import { nameSize, Soft } from "./marquee";

/** Writes a length counted in records: in px on the way, as the browser only leaves such movements to the graphics side, and in
 * something that follows the window where it stays. */
type Unit = (n: number) => string;
const rests: Unit = (n) => `calc(var(--c) * ${n})`;

/** Where a record stands when it is `d` places from the one in front, older ones to the right. In between counts too: that makes it one movement. */
function stand(d: number, u: Unit) {
  const r = Math.min(1, Math.abs(d)), k = r * r * (3 - 2 * r), o = Math.max(0, Math.abs(d) - 1);
  const [x, y, z, turn, tilt] = d > 0 ? [98 * k + 40 * o, 9 * k + 3.5 * o, 0.17 - 0.34 * k - 0.27 * o, -10 - 46 * k, -2 + 6 * k] : [-86 * k - 46 * o, k - o, 0.17 - 0.22 * k - 0.04 * o, -10 - 42 * k - 3 * o, -2 - 2 * k];
  return `translate3d(${u(x / 100)}, ${u(y / 100)}, ${u(z)}) rotateZ(${tilt}deg) rotateX(4deg) rotateY(${turn}deg)`;
}

/**
 * Turns through the records to `on`, with weight. The ruler goes along. The whole movement is worked out when it begins and handed
 * to the browser as animations of transform and opacity, which the graphics side plays by itself: it stays smooth when the page, or
 * the PC, is busy. Setting styles every frame took the page longer than a frame has.
 */
function useSweep(on: number, tracks: Track[], spots: number[], up: boolean) {
  const view = useRef<HTMLDivElement>(null), dial = useRef<HTMLDivElement>(null);
  const at = useRef({ path: [[Math.min(6, tracks.length - 1), 0]], been: 0, first: true, was: tracks, disc: null as Element | null, out: (_: number) => 0 }); // it begins further back and comes to the newest
  const still = useSettings((s) => motionOf(s) === "off") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  useLayoutEffect(() => {
    const s = at.current, box = view.current;
    if (!box) return; // the list is up
    const all = [...box.children] as HTMLElement[], c = all[0].offsetWidth, stage = !!box.closest(".rc-stage");
    const [before, after] = stage ? [4, 6.5] : [5, 9]; // how many show: large ones, slanted, are what a built-in graphics chip is slowest at
    // It goes on from exactly where the screen shows it, between two steps too: anything else is a jump on every notch.
    const been = Math.min(s.path.length - 1, s.been), a = s.path[Math.floor(been)], b = s.path[Math.ceil(been)];
    let [p, v] = a.map((n, i) => n + (b[i] - n) * (been % 1));
    // A song you play goes to the front of the list: whatever stood in front stays there, and the row moves on from it.
    if (s.was !== tracks) {
      const from = Math.round(p), now = tracks.indexOf(tracks.find((t) => t.id === s.was[from]?.id) ?? tracks[from]);
      if (now >= 0) p += now - from;
      s.was = tracks;
    }
    /** Every place it passes, one each STEP_MS. */
    const path = [[p, v]];
    while (!still && path.length < 120 && (Math.abs(on - p) > 0.002 || Math.abs(v) > 0.02)) {
      for (let k = 0; k < STEP_MS / 2; k++) p += (v += ((on - p) * 90 - v * 17) * 0.002) * 0.002;
      path.push([p, v]);
    }
    path.push([on, 0]);
    // The disc comes out once the row has stopped at its record, not from each one that passes; the one that was out goes in at once.
    const front = all[on].children[0], had = s.disc, left = s.out(been), stop = path.findLastIndex(([p]) => Math.abs(on - p) > 0.03) + 1;
    const ease = (k: number, steps: number) => 1 - (1 - Math.max(0, Math.min(1, k / steps))) ** 3;
    const out = (disc: Element, k: number) => (disc === front ? (still ? 1 : had === disc ? left + (1 - left) * ease(k - stop, OUT) : ease(k - stop, OUT)) : disc === had ? left * (1 - ease(k, 8)) : 0);
    while (!still && path.length <= stop + OUT) path.push([on, 0]);
    Object.assign(s, { disc: front, out: (k: number) => out(front, k) });
    const ps = path.map(([p]) => p), low = Math.min(...ps), high = Math.max(...ps);
    const moves: Animation[] = [];
    /** Where it ends, and the way there unless it stands still. */
    const go = (el: HTMLElement, look: (p: number, u: Unit, k: number) => { transform?: string; opacity?: number }) => {
      const way = ps.map((p, k) => look(p, (n) => `${n * c}px`, k)), end = way[way.length - 1];
      Object.assign(el.style, look(on, rests, ps.length));
      if (way.some((w) => w.transform !== end.transform || w.opacity !== end.opacity)) moves.push(el.animate(way as Keyframe[], { duration: (ps.length - 1) * STEP_MS, fill: "backwards" }));
    };
    const show = (el: HTMLElement, yes: boolean) => (el.style.visibility = yes ? "" : "hidden");
    const order = (p: number) => all.forEach((one, i) => (one.style.zIndex = `${100 - Math.round((i - p) * 2)}`));
    all.forEach((one, i) => {
      const [disc, edge, art] = one.children as unknown as HTMLElement[];
      const near = disc === front || disc === had, seen = i > low - before && i < high + after;
      show(one, seen);
      show(disc, near);
      if (!seen) return;
      // The far ones fade by their cover and edge: fading a whole record has it painted on its own first, all of them every frame.
      const far = (p: number) => Math.max(0, Math.min(1, before + i - p, after - i + p));
      go(one, (p, u) => ({ transform: stand(i - p, u) }));
      go(art, (p) => ({ opacity: far(p) }));
      go(edge, (p, _, k) => ({ opacity: far(p) * (1 - out(disc, k)) })); // not while the disc comes through it
      go(disc, (_, u, k) => ({ opacity: +(out(disc, k) > 0), transform: `translate3d(${u(0.494 * out(disc, k))}, 0px, ${u(-0.014)})` }));
    });
    // Nothing is newer than the first, so in Sleeve the row makes room for the older ones.
    const wide = box.offsetWidth / c;
    const room = (p: number, u: Unit) => {
      const by = stage ? 0.22 * (Math.max(0, Math.min(1, p / 3)) - 1) : 0;
      return { transform: `translateX(${u === rests ? `${by * 100}cqi` : u(by * wide)})` };
    };
    go(box, room);
    go(dial.current!.parentElement!, room);
    go(dial.current!, (at) => {
      const p = Math.max(0, Math.min(tracks.length - 1, at)), i = Math.floor(p), a = spots[i];
      return { transform: `rotate(${(a + ((spots[i + 1] ?? a) - a) * (p - i)) * STEP}deg)` };
    });
    // The fade at the words is for records that have gone by. Without one it only costs, on every step of scrolling.
    box.toggleAttribute("data-past", high > 0.02);
    // Which lies over which changes on the way too, halfway between two records.
    order(ps[0]);
    const wait = s.first && !still ? 260 : 0;
    Object.assign(s, { path, been: path.length });
    for (const m of moves) {
      if (wait) m.effect!.updateTiming({ delay: wait });
      m.startTime = document.timeline.currentTime; // the frame that's on the screen now: left to itself it starts a few later, and the row stops for those
    }
    const timers = ps.flatMap((p, k) => (k && Math.round(p) !== Math.round(ps[k - 1]) ? [setTimeout(order, wait + k * STEP_MS, Math.round(p))] : []));
    timers.push(setTimeout(() => (s.first = false), wait), setTimeout(() => box.toggleAttribute("data-past", on > 0), wait + ps.length * STEP_MS));
    return () => {
      if (moves[0]) s.been = Math.max(0, (Number(moves[0].currentTime) - wait) / STEP_MS);
      timers.forEach(clearTimeout);
      moves.forEach((m) => m.cancel());
    };
  }, [on, tracks, spots, still, up]);
  return { view, dial };
}

const STEP_MS = 20, OUT = 22; // steps a disc takes to come out

/* The ruler is a slice of a huge circle, turned around its middle. A day is STEP degrees. */
const R = 10000, STEP = 0.75;
const point = (a: number, r: number) => `${Math.sin((a * Math.PI) / 180) * r} ${Math.cos((a * Math.PI) / 180) * r - R}`;
const ticks = (days: number) => `M${point(-7, R)}A${R} ${R} 0 0 0 ${point(days * STEP + 7, R)}` + Array.from({ length: days * 6 }, (_, i) => `M${point((i / 6) * STEP, R)}L${point((i / 6) * STEP, R - (i % 6 ? 7 : 14))}`).join("");

const DAY = 86_400_000;
function dayName(day: number) {
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - day) / DAY); // rounded, as the day the clocks change is an hour off
  if (ago < 2) return ago < 1 ? "Today" : "Yesterday";
  return new Date(day).toLocaleDateString(undefined, ago < 28 ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short" });
}

/** One of them. Turning on by one draws two again, not all. */
const One = memo(function One({ t, i, front, spins, size, press }: { t: Track; i: number; front: boolean; spins: boolean; size: number; press: (i: number) => void }) {
  return (
    <button className="rc-one" tabIndex={front ? 0 : -1} title={front ? `Play ${t.title}` : t.title} aria-label={`${front ? "Play " : ""}${t.title}, ${t.artists.map((a) => a.name).join(", ")}`} onClick={() => press(i)}>
      <span className="rc-disc"><span className={`hm-disc ${spins ? "on" : ""}`}><Art small round src={t.thumb} size={120} /></span></span>
      <i />
      <Art src={t.thumb} size={size} />
    </button>
  );
});

let listed = false; // Sleeve's list instead of its records, as long as the app is open

/** `stage`: as tall as the window, with a list to swap it for. */
export function Records({ tracks, stage = false }: { tracks: Track[]; stage?: boolean }) {
  const [id, pick] = useState<string>(); // none: the newest, whichever that is
  const [list, setList] = useState(stage && listed);
  const plays = useLibrary((s) => s.plays);
  const on = Math.max(0, tracks.findIndex((t) => t.id === id)), now = tracks[on];
  const { days, spots, last, count } = useMemo(() => dayline(tracks, plays), [tracks, plays]);
  const ruler = useMemo(() => ticks(days.length), [days]);
  const { view, dial } = useSweep(on, tracks, spots, !list);
  const sounding = usePlayer((s) => (s.playing ? s.queue[s.index]?.id : undefined));
  const moves = useSettings((s) => motionOf(s) !== "off");
  useEffect(() => {
    if (on === 0) pick(undefined);
  }, [on]);
  const to = (i: number) => pick(tracks[Math.max(0, Math.min(tracks.length - 1, i))].id);
  const play = () => usePlayer.getState().playTrack(now);
  const turn = useRef({ on, to, play });
  turn.current = { on, to, play };
  const press = useCallback((i: number) => (i === turn.current.on ? turn.current.play() : turn.current.to(i)), []);
  const [wash, setWash] = useState(now.thumb); // follows once you stop turning
  useEffect(() => {
    const t = setTimeout(setWash, 320, now.thumb);
    return () => clearTimeout(t);
  }, [now.thumb]);
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    let sum = 0, at = 0;
    // Sideways always turns the records. In Sleeve they are the page, so up and down does too, until the last one.
    const wheel = (e: WheelEvent) => {
      const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : stage && !e.ctrlKey ? e.deltaY : 0;
      const next = turn.current.on + Math.sign(by);
      if (!by || next < 0 || next >= tracks.length) return;
      e.preventDefault();
      if (e.timeStamp - at > 250 || Math.sign(by) !== Math.sign(sum)) sum = 0;
      at = e.timeStamp;
      sum += by;
      if (Math.abs(sum) < 50) return; // a touchpad sends many small ones
      sum = 0;
      turn.current.to(next);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [stage, list, tracks.length, view]);
  const held = useRef<{ x: number; on: number }>(undefined);
  const drag = (e: PointerEvent) => {
    const from = held.current;
    if (!from || !(e.buttons & 1)) return void (held.current = undefined);
    const by = e.clientX - from.x;
    if (Math.abs(by) < 14) return;
    if (!view.current!.hasPointerCapture(e.pointerId)) view.current!.setPointerCapture(e.pointerId); // so letting go presses no record
    to(from.on - Math.round(by / 90));
  };
  const key = (e: KeyboardEvent) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by || e.shiftKey || e.altKey || !view.current) return;
    e.preventDefault();
    e.stopPropagation(); // not the song's 5 seconds
    const next = Math.max(0, Math.min(tracks.length - 1, on + by));
    to(next);
    if (view.current.contains(e.target as Node)) (view.current.children[next] as HTMLElement).focus({ preventScroll: true });
  };
  const swap = stage && (
    <div className="seg rc-swap" role="group" aria-label="Show as">
      {["Records", "List"].map((name, i) => <button key={name} className={list === !!i ? "on" : ""} aria-pressed={list === !!i} onClick={() => setList((listed = !!i))}>{name}</button>)}
    </div>
  );
  if (list) return <section className="rc-list" aria-label="Played last"><div><h1>Played last</h1>{swap}</div><TrackList tracks={tracks} /></section>;
  const Title = stage ? "h1" : "h3", when = last.get(now.id);
  return (
    <section className={`rc ${stage ? "rc-stage" : ""}`} aria-label="Played last" onKeyDown={key}>
      {stage && wash && <Soft key={wash} src={picture(wash, 96, undefined, 1)!} fade />}
      {swap}
      <div className="rc-view" ref={view} onContextMenu={(e) => useMenu.getState().show(e, trackMenu(now))} onPointerDown={(e) => e.button === 0 && (held.current = { x: e.clientX, on })} onPointerMove={drag}>
        {tracks.map((t, i) => <One key={t.id} t={t} i={i} front={i === on} spins={moves && i === on && sounding === t.id} size={stage ? 420 : 240} press={press} />)}
      </div>
      <div className="rc-dial" aria-hidden="true">
        <div>
          <i />
          <div ref={dial} style={{ transformOrigin: `0 ${-R}px` }}>{/* a box to turn: a drawing itself the graphics side does not take */}
            <svg>
              <path d={ruler} />
              {days.map((day, i) => <text key={day} y="-24" transform={`rotate(${-i * STEP} 0 ${-R})`} className={Math.floor(spots[on]) === i ? "on" : ""}>{dayName(day)}</text>)}
            </svg>
          </div>
        </div>
      </div>
      <div className="rc-words">
        <p className="rc-facts"><b>{String(on + 1).padStart(2, "0")} / {tracks.length}</b>{!!now.duration && <span>{time(now.duration)}</span>}{!!count.get(now.id) && <span>{count.get(now.id)} {count.get(now.id) === 1 ? "play" : "plays"}</span>}{when && <span>{dayName(new Date(when).setHours(0, 0, 0, 0))}, {clock(when)}</span>}</p>
        <Title key={now.id} className={nameSize(now.title)} title={now.title}>{now.title}</Title>
        <Artists list={now.artists} />
      </div>
      <div className="rc-go">
        {stage && <button className="icon-btn round" title="More of Home" aria-label="More of Home" onClick={(e) => e.currentTarget.closest(".main")!.scrollTo({ top: e.currentTarget.closest("section")!.offsetHeight, behavior: moves ? "smooth" : "auto" })}><IDown size={20} /></button>}
        <button className="icon-btn round" title="Newer" aria-label="Newer" disabled={!on} onClick={() => to(on - 1)}><IBack size={20} /></button>
        <button className="hm-go" title={`Play ${now.title}`} aria-label={`Play ${now.title}`} onClick={play}><IPlay size={20} /></button>
        <button className="icon-btn round" title="Older" aria-label="Older" disabled={on === tracks.length - 1} onClick={() => to(on + 1)}><IForward size={20} /></button>
      </div>
    </section>
  );
}
