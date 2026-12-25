// The small player on the desktop. It shows what the app tells it and sends clicks back.

import { emitTo, listen } from "@tauri-apps/api/event";
import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { inTauri } from "../lib/inTauri";
import { BREATHS, breathAt, focusAt, PLANS } from "../player/zenTime";
import { time } from "../lib/format";
import { IClose, IExpand, IForward, IHeart, IHeartFill, IMusic, INext, IPalette, IPause, IPlay, IPrev } from "../ui/icons";
import { PetArt } from "../ui/petArt";
import { act, dance, puff, stand, TRICKS } from "../ui/petMoves";
import { BEAT, COMMAND, PLACE, SIZES, STATE, type Command, type Design, type Sung, type WidgetState } from "./messages";
import "@fontsource-variable/urbanist";
import "../pets.css";
import "./widget.css";

const send = (c: Command) => void (inTauri && emitTo("main", COMMAND, c).catch(() => undefined));
const START: WidgetState = { song: null, playing: false, position: 0, duration: 0, rate: 1, lyrics: null, zen: { mood: "Deep forest", pic: "falls", going: false, breath: "calm", plan: "usual" }, top: true, design: "card", pet: "off", still: false, look: { cover: "none", shade: "0", fill: "255 255 255" } };

/** Where the song is by now: the app only tells it now and then. */
function useNow(s: WidgetState) {
  const [now, setNow] = useState(s.position);
  useEffect(() => {
    setNow(s.position);
    if (!s.playing) return;
    const from = performance.now();
    const t = setInterval(() => !document.hidden && setNow(s.position + ((performance.now() - from) / 1000) * s.rate), 500);
    return () => clearInterval(t);
  }, [s.position, s.playing, s.rate, s.song?.title]);
  return [now, setNow] as const;
}

function Bar({ s }: { s: WidgetState }) {
  const [now, setNow] = useNow(s);
  const [drag, setDrag] = useState<number | null>(null);
  const at = Math.min(drag ?? now, s.duration || 0);
  const point = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * s.duration;
  };
  const jump = (to: number) => {
    setNow(to);
    send({ do: "seek", to });
  };
  return (
    <div className="w-seek">
      <span>{time(at)}</span>
      <div
        className="w-line" role="slider" tabIndex={0} aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(s.duration)} aria-valuenow={Math.round(at)} aria-valuetext={time(at)}
        style={{ ["--done" as string]: s.duration ? at / s.duration : 0 }}
        onPointerDown={(e) => s.duration && (e.currentTarget.setPointerCapture(e.pointerId), setDrag(point(e)))}
        onPointerMove={(e) => drag !== null && setDrag(point(e))}
        onPointerUp={(e) => drag !== null && (jump(point(e)), setDrag(null))}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 5 : e.key === "ArrowLeft" ? -5 : 0;
          if (by) jump(Math.min(s.duration, Math.max(0, now + by)));
        }}
      />
      <span>{time(s.duration)}</span>
    </div>
  );
}

function Pet({ s }: { s: WidgetState }) {
  const body = useRef<HTMLButtonElement>(null);
  const { pet, playing, still } = s;
  useEffect(() => {
    if (!playing || still || pet === "off") return;
    let [n, last] = [0, 0];
    const step = () => {
      if (!body.current || document.hidden) return;
      last = performance.now();
      dance(body.current, ++n, pet);
      if (n % 4 === 0) puff(body.current, "♪");
    };
    const heard = inTauri ? listen(BEAT, step) : undefined;
    const t = setInterval(() => performance.now() - last > 600 && step(), 640);
    const el = body.current;
    return () => {
      clearInterval(t);
      stand(el, 500);
      void heard?.then((off) => off());
    };
  }, [playing, still, pet]);
  if (pet === "off") return null;
  return (
    <span className={`pet ${playing ? "listening" : ""}`}>
      <button ref={body} className="pet-body" aria-label="Your pet" onClick={() => !still && act(body.current, TRICKS[Math.floor(Math.random() * TRICKS.length)])}>
        <PetArt pet={pet} />
      </button>
    </span>
  );
}

const Pic = ({ s }: { s: WidgetState }) => (s.song?.thumb ? <img key={s.song.thumb} src={s.song.thumb} alt="" draggable={false} referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} /> : <IMusic size={30} />);
const Cover = ({ s }: { s: WidgetState }) => <button className="w-cover" title="Open Kairos" onClick={() => send({ do: "open" })}><Pic s={s} /></button>;
const Words = ({ s }: { s: WidgetState }) => (
  <div className="w-words" data-tauri-drag-region>
    <div className="w-title" data-tauri-drag-region title={s.song?.title}>{s.song?.title ?? "Nothing playing"}</div>
    <div className="w-artists" data-tauri-drag-region>{s.song?.artists ?? "Pick a song in Kairos"}</div>
  </div>
);
const Buttons = ({ s: { song, playing } }: { s: WidgetState }) => (
  <div className="w-buttons" data-tauri-drag-region>
    <button title="Previous" disabled={!song} onClick={() => send({ do: "prev" })}><IPrev size={18} /></button>
    <button className="w-play" title={playing ? "Pause" : "Play"} disabled={!song} onClick={() => send({ do: "toggle" })}>{playing ? <IPause size={18} /> : <IPlay size={18} />}</button>
    <button title="Next" disabled={!song} onClick={() => send({ do: "next" })}><INext size={18} /></button>
    <button className="w-like" title={song?.liked ? "Remove from Liked songs" : "Add to Liked songs"} aria-pressed={!!song?.liked} disabled={!song} onClick={() => send({ do: "like" })}>{song?.liked ? <IHeartFill size={16} /> : <IHeart size={16} />}</button>
  </div>
);

/** The title runs round the label, and how far the song is round the edge. */
function RecordWidget({ s }: { s: WidgetState }) {
  const [now] = useNow(s);
  const { song } = s;
  const words = song ? `${song.title}  ·  ${song.artists}` : "Nothing playing";
  return (
    <>
      <svg className="disc" viewBox="0 0 240 240" aria-hidden="true">
        <circle className="edge" cx="120" cy="120" r="116" /><circle className="done" cx="120" cy="120" r="116" pathLength={1} style={{ strokeDashoffset: 1 - (s.duration ? Math.min(1, now / s.duration) : 0) }} />
      </svg>
      <div className="plate" data-tauri-drag-region title={words}>
        <svg viewBox="0 0 240 240" role="img" aria-label={words}><path id="round" d="M120 36a84 84 0 1 1-.1 0" fill="none" /><text><textPath href="#round">{words.length > 54 ? `${words.slice(0, 53)}…` : words}</textPath></text></svg>
        <span className="label"><Pic s={s} /></span>
      </div>
      <Buttons s={s} />
    </>
  );
}

/** The tape goes from one reel to the other as the song plays. */
function TapeWidget({ s }: { s: WidgetState }) {
  const [now] = useNow(s);
  const share = s.duration ? Math.min(1, now / s.duration) : 0;
  return (
    <>
      <div className="slip" data-tauri-drag-region><b>A</b><Words s={s} /></div>
      <div className="reels" data-tauri-drag-region>
        {[1 - share, share].map((left, i) => <span key={i} style={{ ["--tape" as string]: 0.62 + left * 0.38 }}><i /><svg viewBox="-20 -20 40 40" aria-hidden="true"><circle r="17" />{[0, 60, 120, 180, 240, 300].map((a) => <rect key={a} x="-2" y="-17" width="4" height="8" transform={`rotate(${a})`} />)}</svg></span>)}
      </div>
      <Buttons s={s} />
    </>
  );
}

/** How many of these times the song is past. It sleeps until the next one. `heard`: when the app last told the position. */
function usePassed(times: number[], s: WidgetState, heard: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let t = 0;
    const look = () => {
      const now = s.position + 0.15 + (s.playing ? ((performance.now() - heard) / 1000) * s.rate : 0);
      const next = times.findIndex((x) => x > now);
      setN(next < 0 ? times.length : next);
      if (s.playing && next >= 0) t = window.setTimeout(look, Math.max(15, ((times[next] - now) * 1000) / s.rate));
    };
    look();
    return () => clearTimeout(t);
  }, [times, heard, s.position, s.playing, s.rate]);
  return n;
}

/** A line whose words light up over the time they're sung. */
function SungLine({ line, s, heard }: { line: Sung[number]; s: WidgetState; heard: number }) {
  const times = useMemo(() => line.words?.map((w) => w.time) ?? [], [line]);
  const sung = usePassed(times, s, heard);
  if (!line.words) return line.text || "\u266a";
  return line.words.map((w, i) => <span key={i} className={`word ${i < sung ? "sung" : ""}`} style={{ ["--long" as string]: `${Math.min(2, Math.max(0.12, (w.end - w.time) / s.rate))}s` }}>{w.text}</span>);
}

const NONE: Sung = [];
/** The lines, which one is being sung (-1 before the first), and what to say when there are none. */
function useSung(s: WidgetState, heard: number) {
  const lines = Array.isArray(s.lyrics) ? s.lyrics : NONE;
  const times = useMemo(() => lines.map((l) => l.time), [lines]);
  const at = usePassed(times, s, heard) - 1;
  return { lines, at, note: !s.song ? "Nothing playing" : s.lyrics === "wait" ? "Finding the words\u2026" : !lines.length ? "No timed lyrics for this song" : "" };
}

function LyricsWidget({ s, heard }: { s: WidgetState; heard: number }) {
  const { lines, at, note } = useSung(s, heard);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = list.current?.children[Math.max(0, at)] as HTMLElement | undefined;
    if (el) list.current!.style.transform = `translateY(${-el.offsetTop - el.offsetHeight / 2}px)`;
  }, [at, lines]);
  return (
    <>
      <div className="verse" data-tauri-drag-region>
        {note ? <p className="w-note">{note}</p> : <div key={s.song?.title} ref={list}>{lines.map((l, i) => <p key={i} className={i === at ? "now" : i < at ? "past" : ""}>{i === at ? <SungLine line={l} s={s} heard={heard} /> : l.text || "\u266a"}</p>)}</div>}
      </div>
      <div className="foot" data-tauri-drag-region><Words s={s} /><Buttons s={s} /></div>
    </>
  );
}

/** Words over your desktop, with nothing behind them. A long line gets smaller letters. */
function LineWidget({ s, heard }: { s: WidgetState; heard: number }) {
  const { lines, at, note } = useSung(s, heard);
  const line = lines[Math.max(0, at)];
  const title = s.song ? `${s.song.title} \u00b7 ${s.song.artists}` : "Pick a song in Kairos";
  const wide = [...(line?.text ?? "")].reduce((n, c) => n + (c > "\u2e80" ? 1.9 : 1), 0);
  return (
    <>
      {note || !line ? <p className="w-note big">{note}</p>
        : <p key={at} className="big" style={{ fontSize: Math.max(17, Math.min(31, 1120 / wide)) }}>{at < 0 ? line.text || "\u266a" : <SungLine line={line} s={s} heard={heard} />}</p>}
      <p className="after">{note ? title : lines[Math.max(0, at) + 1]?.text}</p>
      <Buttons s={s} />
    </>
  );
}

/** The time, looked at every `every` ms while `on`. */
function useClock(on: boolean, every: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [on, every]);
  return now;
}
const View = ({ s }: { s: WidgetState }) => <img key={s.zen.pic} className="view" src={`/pics/${s.zen.pic}.webp`} alt="" draggable={false} />;

/** Zen mode's scene, the time, and its sounds without the music. */
function SceneWidget({ s: { zen }, s }: { s: WidgetState }) {
  const now = new Date(useClock(true, 1000));
  return (
    <>
      <View s={s} />
      <div className="hour" data-tauri-drag-region>
        <time>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[ap]m$/i, "")}</time>
        <span>{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>
      <div className="foot" data-tauri-drag-region>
        <button className="w-play" title={zen.going ? "Stop the sounds" : "Play the sounds (your music pauses)"} onClick={() => send({ do: "sounds" })}>{zen.going ? <IPause size={18} /> : <IPlay size={18} />}</button>
        <span className="mood">{zen.mood}</span>
        <button className="next" title="Next scene" onClick={() => send({ do: "mood" })}><IForward size={18} /></button>
      </div>
    </>
  );
}

const SAY = ["Breathe in", "Hold", "Breathe out", "Hold"];
function BreatheWidget({ s }: { s: WidgetState }) {
  const [since, setSince] = useState(0);
  const now = useClock(!!since, 200);
  const at = since ? breathAt(BREATHS[s.zen.breath], Math.max(0, now - since) / 1000) : null;
  return (
    <>
      <View s={s} />
      <div className="orb" style={{ ["--size" as string]: !at ? 0.6 : at.step < 2 ? 1 : 0.5, ["--long" as string]: `${at ? Math.max(1, at.long) : 1.5}s` }}><i /><i /><i /></div>
      <button className="heart" title={at ? "Stop" : "Start"} onClick={() => setSince(at ? 0 : Date.now())}><b key={at?.step}>{at ? SAY[at.step] : "Breathe"}</b><span aria-hidden="true">{at ? Math.ceil(at.left) : "Click to start"}</span></button>
    </>
  );
}

/** Rounds of work and rest. The app rings the bell between them. */
function FocusWidget({ s }: { s: WidgetState }) {
  const [{ since, gone }, set] = useState({ since: 0, gone: 0 }); // since: when it last went on, or 0
  const now = useClock(!!since, 500);
  const ms = gone + (since ? Math.max(0, now - since) : 0);
  const at = focusAt(PLANS[s.zen.plan], ms / 1000);
  const part = `${at.round}${at.working}`, was = useRef(part);
  useEffect(() => {
    if (since && was.current !== part) send({ do: "bell" });
    was.current = part;
  }, [part, since]);
  const left = Math.ceil(at.left);
  return (
    <>
      <View s={s} />
      <svg className="disc" viewBox="0 0 240 240" aria-hidden="true"><circle className="edge" cx="120" cy="120" r="114" /><circle className="done" cx="120" cy="120" r="114" pathLength={1} style={{ strokeDashoffset: 1 - at.left / at.long }} /></svg>
      <button className="heart" title={since ? "Pause" : "Start"} onClick={() => set(since ? { since: 0, gone: gone + Date.now() - since } : { since: Date.now(), gone })}>
        <time>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</time>
        <span>{!since ? (ms ? "Paused" : "Click to focus") : at.working ? `Focus, round ${at.round}` : "Rest your eyes"}</span>
      </button>
      {!since && ms > 0 && <button className="again" onClick={() => set({ since: 0, gone: 0 })}>Start over</button>}
    </>
  );
}

const DESIGNS: Record<Design, (p: { s: WidgetState; heard: number }) => ReactNode> = {
  card: ({ s }) => <><Cover s={s} /><div className="w-main" data-tauri-drag-region><Words s={s} /><Buttons s={s} /><Bar s={s} /></div><Pet s={s} /></>,
  slim: ({ s }) => <><Cover s={s} /><Words s={s} /><Buttons s={s} /><Bar s={s} /></>,
  cover: ({ s }) => <><div className="full" data-tauri-drag-region><Pic s={s} /></div><div className="under" data-tauri-drag-region><Words s={s} /><Buttons s={s} /><Bar s={s} /></div></>,
  record: RecordWidget,
  poster: ({ s }) => <><Cover s={s} /><Words s={s} /><Bar s={s} /><Buttons s={s} /></>,
  tape: TapeWidget,
  lyrics: LyricsWidget,
  line: LineWidget,
  scene: SceneWidget,
  breathe: BreatheWidget,
  focus: FocusWidget,
};

/** The design from the app's settings, so the first picture is already the right one. */
const firstDesign = (): Design => {
  try {
    const d = JSON.parse(localStorage.getItem("kairos.settings.v2") ?? "").state.widgetLook as Design;
    return d in SIZES ? d : "card";
  } catch {
    return "card";
  }
};

export function Widget({ first = { ...START, design: firstDesign() } }: { first?: WidgetState }) {
  const [s, setS] = useState(first);
  const [heard, setHeard] = useState(() => performance.now()); // when the position last came
  useEffect(() => {
    if (!inTauri) return;
    const offs = [
      listen<Partial<WidgetState>>(STATE, ({ payload }) => {
        setS((old) => ({ ...old, ...payload }));
        if (payload.position !== undefined) setHeard(performance.now());
      }),
      listen<{ x: number; y: number }>("tauri://move", ({ payload: { x, y } }) => localStorage.setItem(PLACE, JSON.stringify([x, y]))),
    ];
    void offs[0].then(() => send({ do: "hello" }));
    return () => offs.forEach((o) => void o.then((off) => off()));
  }, []);
  const { look, design } = s;
  const Design = DESIGNS[design];
  return (
    <main className={`w ${design} ${s.playing && !s.still ? "going" : ""}`} style={{ ["--cover" as string]: look.cover || "none", ["--shade" as string]: look.shade || 0, ["--accent-fill" as string]: look.fill || "255 255 255" }} data-tauri-drag-region onContextMenu={(e) => e.preventDefault()}>
      <Design s={s} heard={heard} />
      <div className="w-tools">
        <button title={s.top ? "Stop keeping on top" : "Keep on top"} aria-pressed={s.top} onClick={() => send({ do: "top" })}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill={s.top ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8l-1 7 4 4H5l4-4zM12 14v7" /></svg>
        </button>
        <button title="Next design" onClick={() => send({ do: "design" })}><IPalette size={13} /></button>
        <button title="Open Kairos" onClick={() => send({ do: "open" })}><IExpand size={12} /></button>
        <button title="Close the widget" onClick={() => send({ do: "close" })}><IClose size={12} /></button>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Widget /></StrictMode>);
