// Zen mode: the whole app gives way to a scene and its sounds, to rest, breathe or work with. The switch is beside the window's buttons.

import { useEffect, useRef, useState, type RefObject } from "react";
import { useSeen } from "../lib/seen";
import { pickOwnPics, useOwnPics } from "../library/ownPics";
import { pauseNow, toggle } from "../player/engine";
import { bell, useZen } from "../player/mood";
import { MOODS, zenTurn } from "../player/sounds";
import { usePlayer } from "../player/store";
import { BREATHS, breathAt, focusAt, PLANS, type Breath, type Plan } from "../player/zenTime";
import { useBoard } from "./board";
import { useMenu } from "./common";
import { photo, Segs } from "./controls";
import { IClock, IExpand, IPause, IPlay, IPlus, IShrink, ISliders, IVolume, IZen } from "./icons";
import { useFull } from "./nav";
import { Scene, type ViewId } from "./scene";
import { Mixer, VIEWS } from "./sound";

export const NAMES = Object.keys(VIEWS);
const LAST = 20_000; // ms over which the sounds fade out at the end of the timer
const REST = 3500; // ms without a move until only the scene and the clock are left

const SETTLE = 3000; // ms to get comfortable in before the first breath
/** Starts a way of being here from its beginning. */
const begin = (mode: Mode) => ({ mode, going: true, until: 0, kept: 0, fade: 1, gone: 0, since: Date.now() + (mode === "breathe" ? SETTLE : 0) });
type Mode = "rest" | "breathe" | "focus";
const WAYS = [["rest", "Rest"], ["breathe", "Breathe"], ["focus", "Focus"]] as const;

let paused = false; // the music was playing, and goes on afterwards
export function setZen(on: boolean) {
  if (on === useZen.getState().on) return;
  if (on) {
    paused = usePlayer.getState().playing;
    if (paused) pauseNow();
    useMenu.getState().close();
    useBoard.setState({ open: false });
  } else if (paused && !usePlayer.getState().playing) toggle();
  useZen.setState((z) => ({ on, out: false, ...begin(z.mode) }));
}

export function ZenSwitch() {
  const on = useZen((z) => z.on);
  return (
    <button className="zen-switch" role="switch" aria-checked={on} aria-label="Zen mode" title={on ? "Leave Zen mode (Esc)" : "Zen mode: only a scene and its sounds"} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => (e.currentTarget.blur(), setZen(!on))}>
      <i><IZen size={15} /></i>
    </button>
  );
}

type Turning = Parameters<typeof zenTurn>[0] & { gone: number; since: number };
const turn = (z: Turning, now = Date.now()) => ({ ...zenTurn(z, now), ...(z.going ? { gone: z.gone + now - z.since } : { since: now }) });
export const pick = (mood: string) => useZen.setState((z) => ({ mood, view: 0, mix: MOODS[mood].mix, ...(!z.going && turn(z)) }));
const sound = (volume: number) => useZen.setState({ volume: Math.max(0, Math.min(1, volume)) });
export const play = () => useZen.setState((z) => turn(z));

/** A scene over the whole window; the next one comes in over the last. */
export function View({ id, going }: { id: ViewId; going: boolean }) {
  const [ids, setIds] = useState([id]);
  if (ids.at(-1) !== id) setIds([ids.at(-1)!, id]);
  useEffect(() => {
    const t = setTimeout(setIds, 1600, [id]);
    return () => clearTimeout(t);
  }, [id]);
  return <>{ids.map((x) => <div key={x} className="zen-view" style={x.startsWith("own:") ? undefined : { backgroundImage: `url(/pics/${x}.webp)` }}><Scene id={x} idle={going} /></div>)}</>;
}

/** The ms that breathing or focus has been going, looked at every `every` ms. */
function useGone(every: number) {
  const { going, gone, since } = useZen();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!going) return;
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [going, since, every]);
  return going ? gone + Math.max(now, since - SETTLE) - since : gone;
}

const SAY = ["Breathe in", "Hold", "Breathe out", "Hold"];
/** A ring of light that grows and shrinks at the pace of a calm breath. */
function Breathing() {
  const { going, breath } = useZen();
  const gone = useGone(200);
  const at = going && gone >= 0 ? breathAt(BREATHS[breath], gone / 1000) : null;
  return (
    <div className="zen-mid">
      <div className="zen-orb" style={{ ["--size" as string]: !at ? 0.5 : at.step < 2 ? 1 : 0.42, ["--long" as string]: `${at ? Math.max(1, at.long) : 1.5}s` }}><i /><i /><i /></div>
      <div className="zen-say" aria-live="polite"><b key={at?.step}>{!going ? "Paused" : at ? SAY[at.step] : "Get comfortable"}</b><span aria-hidden="true">{at ? Math.ceil(at.left) : ""}</span></div>
    </div>
  );
}

/** Rounds of work and rest, with a bell between them. */
function Focus({ clock }: { clock: string }) {
  const { going, plan } = useZen();
  const at = focusAt(PLANS[plan], Math.max(0, useGone(1000)) / 1000);
  const part = `${plan}${at.round}${at.working}`, was = useRef({ plan, part });
  useEffect(() => {
    if (was.current.plan === plan && was.current.part !== part) bell();
    was.current = { plan, part };
  }, [plan, part]);
  const left = Math.ceil(at.left);
  return (
    <div className="zen-mid">
      <div className="zen-ring">
        <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="96" /><circle className="done" cx="100" cy="100" r="96" pathLength={1} style={{ strokeDashoffset: 1 - at.left / at.long }} /></svg>
        <time>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</time>
        <p>{!going ? "Paused" : at.working ? `Focus, round ${at.round}` : "Rest your eyes"}</p>
        <small>{clock}</small>
      </div>
    </div>
  );
}

const HELLO: [Mode, string, string][] = [["rest", "Rest", "A clock, a view and the sound of rain. Set a timer and drift off."], ["breathe", "Breathe", "Follow the light in and out. Two minutes is plenty."], ["focus", "Focus", "Work, then rest, in rounds. A bell tells you when."]];
/** The first time: what this is, and the three ways to use it. */
function Hello() {
  const start = (mode: Mode) => (useSeen.setState({ zen: true }), useZen.setState(begin(mode)));
  return (
    <div className="zen-hello">
      <h1>{"Everything else can wait.".split(" ").map((w, i) => <span key={i} style={{ ["--i" as string]: i }}>{w} </span>)}</h1>
      <p>This is Zen mode. Your music pauses, and picks up where it was when you leave.</p>
      <div className="zen-ways">
        {HELLO.map(([mode, name, about], i) => (
          <button key={mode} style={{ ["--i" as string]: i }} onClick={() => start(mode)}><span className={`way way-${mode}`} aria-hidden="true"><i /><i /><i /></span><b>{name}</b><span>{about}</span></button>
        ))}
      </div>
      <small>Move the mouse for the controls. Esc brings you back.</small>
    </div>
  );
}

/** Nothing under a layer over the whole window can be reached with Tab. */
export function useAlone(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const under = [...box.current!.parentElement!.children].filter((x) => x !== box.current && !x.matches(".titlebar, .toasts, [inert]"));
    under.forEach((x) => x.toggleAttribute("inert", true));
    return () => under.forEach((x) => x.removeAttribute("inert"));
  }, [box]);
}

const BREATH_NAMES: Record<Breath, string> = { calm: "Calm", box: "Box", sleep: "Sleep" };
const say = (n: readonly number[]) => n.filter(Boolean).join(" · ");

export function Zen() {
  const { going, mood, mix, volume, until, kept, mode, breath, plan, view } = useZen();
  const hello = !useSeen((s) => s.zen);
  const own = useOwnPics((o) => o.list);
  const full = useFull((f) => f.on);
  const [now, setNow] = useState(Date.now);
  const [quiet, setQuiet] = useState(false);
  const [mixing, setMixing] = useState(false);
  const [length, setLength] = useState(0); // of the timer, in minutes
  const box = useRef<HTMLElement>(null);
  useAlone(box);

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
      if (!useSeen.getState().zen) return;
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
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", stir);
      window.removeEventListener("pointerdown", stir);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  useEffect(() => {
    box.current!.querySelector(".zen-moods .on")?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [mood, view, hello]);

  const mixed = JSON.stringify(Object.entries(mix).sort()) !== JSON.stringify(Object.entries(MOODS[mood]?.mix ?? {}).sort());
  const left = until ? Math.max(1, Math.ceil((until - now) / 60_000)) : 0;
  const time = new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const mine = own.find((p) => p.id === view);
  const go = (to: string) => (to.startsWith("own:") ? useZen.setState({ view: Number(to.slice(4)) }) : pick(to));
  const names = Object.fromEntries(own.map((p) => [`own:${p.id}`, p]));
  return (
    <section ref={box} className={`zen ${hello ? "hello" : mixing ? "mixing" : quiet ? "quiet" : ""}`} aria-label="Zen mode">
      <View id={mine ? `own:${mine.id}` : VIEWS[mood] ?? "glass"} going={going} />
      {hello ? <Hello /> : (
        <>
          {mode === "breathe" ? <Breathing key={breath} /> : mode === "focus" ? <Focus clock={time} /> : (
            <div className="zen-mid">
              <small>{new Date(now).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</small>
              <time>{time.replace(/\s?[ap]m$/i, "")}</time>
              <p>{mixed ? "Your mix" : mood}{!going ? " · Paused" : left ? ` · ${left} min left` : ""}</p>
            </div>
          )}
          <div className="zen-dock">
            {mixing && <div className="zen-mix"><Mixer mix={mix} set={(mix) => useZen.setState({ mix })} /></div>}
            <div className="zen-moods" onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}>
              <Segs label="Scenes" list={[...own.map((p) => [`own:${p.id}`, p.name] as const), ...NAMES.map((k) => [k, k] as const)]} value={mine ? `own:${view}` : mood} set={go} pic={(k) => (names[k] ? <img src={names[k].still} alt="" draggable={false} /> : photo(VIEWS[k]))} />
              <button className="zen-add" title="Your own GIF or picture as the scene. The sounds stay." onClick={() => void pickOwnPics().then((p) => p && useZen.setState({ view: p.id }))}><span><IPlus size={24} /></span>Your own</button>
            </div>
            <div className="zen-bar">
              <button className="zen-play" aria-label={going ? "Pause" : "Play"} title={going ? "Pause (Space)" : "Play (Space)"} onClick={play}>{going ? <IPause size={24} /> : <IPlay size={24} />}</button>
              <Segs label="What you're here for" list={WAYS} value={mode} set={(m) => useZen.setState(begin(m))} />
              <div className="zen-timer">
                {mode === "rest" ? <><IClock size={19} />{[0, 15, 30, 60].map((m) => <button key={m} aria-pressed={m === (until || kept ? length : 0)} title={m ? `Fade out after ${m} minutes` : "No timer"} onClick={() => (setLength(m), useZen.setState({ until: m ? Date.now() + m * 60_000 : 0, kept: 0, fade: 1, going: true }))}>{m ? `${m} min` : "Off"}</button>)}</>
                : mode === "breathe" ? (Object.keys(BREATHS) as Breath[]).map((b) => <button key={b} aria-pressed={b === breath} title={`Seconds: ${say(BREATHS[b])}`} onClick={() => useZen.setState({ breath: b, ...begin(mode) })}>{BREATH_NAMES[b]}</button>)
                : (Object.keys(PLANS) as Plan[]).map((p) => <button key={p} aria-pressed={p === plan} title={`${PLANS[p][0]} minutes of work, ${PLANS[p][1]} of rest`} onClick={() => useZen.setState({ plan: p, ...begin(mode) })}>{PLANS[p].join(" / ")}</button>)}
              </div>
              <label className="s-slide"><IVolume size={19} /><input type="range" min={0} max={100} value={Math.round(volume * 100)} aria-label="Volume" style={{ ["--pct" as string]: `${volume * 100}%` }} onChange={(e) => sound(Number(e.target.value) / 100)} /></label>
              <button className="zen-more" aria-pressed={mixing} onClick={() => setMixing(!mixing)}><ISliders size={19} /> Mix</button>
              <button className="zen-more" aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen (F11)" : "Full screen (F11)"} onClick={() => useFull.setState({ on: !full })}>{full ? <IShrink size={19} /> : <IExpand size={19} />}</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
