// Zen mode: the whole app gives way to a scene and its sounds, to rest, breathe or work with. The switch is beside the window's buttons.

import { useEffect, useRef, useState, type RefObject } from "react";
import { useSeen } from "../lib/seen";
import { pickOwnPics, useOwnPics } from "../library/ownPics";
import { pauseNow, toggle } from "../player/engine";
import { bell, useZen } from "../player/mood";
import { useSound } from "../player/sound";
import { heard, MOODS, zenTurn, type Mix } from "../player/sounds";
import { usePlayer } from "../player/store";
import { lite, motionOf, useSettings } from "../theme/settings";
import { BREATHS, breathAt, focusAt, PLANS, type Breath, type Plan } from "../player/zenTime";
import { useBoard } from "./board";
import { useMenu } from "./common";
import { photo, Segs } from "./controls";
import { IClock, INext, IPause, IPlay, IPlus, IPrev, ISliders, IVolume, IZen } from "./icons";
import { Scene, type ViewId } from "./scene";
import { Mixer, MOOD_HEADS, VIEWS } from "./sound";

export const NAMES = Object.keys(VIEWS);
const LAST = 20_000; // ms over which the sounds fade out at the end of the timer
const REST = 3500; // ms without a move until only the scene and the clock are left

const ARRIVE = [600, 1500, 3500]; // ms on the way in: the app is covered; the clock and controls come up; all is still, and the scene comes alive (it stalls the graphics for a moment)
const SETTLE = 3000; // ms to get comfortable in before the first breath
/** Starts a way of being here from its beginning. */
const begin = (mode: Mode) => ({ mode, going: true, until: 0, kept: 0, fade: 1, gone: 0, since: Date.now() + (mode === "breathe" ? SETTLE : 0) });
type Mode = "rest" | "breathe" | "focus";
const WAYS = [["rest", "Rest"], ["breathe", "Breathe"], ["focus", "Focus"]] as const;

/** Unpacks the scene's picture beforehand, so it doesn't hold up the way in. */
export const ready = () => (Object.assign(new Image(), { src: `/pics/zen/${VIEWS[useZen.getState().mood] ?? "glass"}.webp` })).decode().catch(() => {});
let paused = false; // the music was playing, and goes on afterwards
export function setZen(on: boolean) {
  if (on === useZen.getState().on) return;
  if (on) {
    void ready();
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
    <button className="zen-switch" role="switch" aria-checked={on} aria-label="Zen mode" onPointerEnter={() => void ready()} title={on ? "Leave Zen mode (Esc)" : "Zen mode: only a scene and its sounds"} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => (e.currentTarget.blur(), setZen(!on))}>
      <i><IZen size={15} /></i>
    </button>
  );
}

type Turning = Parameters<typeof zenTurn>[0] & { gone: number; since: number };
const turn = (z: Turning, now = Date.now()) => ({ ...zenTurn(z, now), ...(z.going ? { gone: z.gone + now - z.since } : { since: now }) });
/** One of the scenes, or a mix you saved. */
export const pick = (name: string) => useZen.setState((z) => ({ view: 0, ...(Object.hasOwn(MOODS, name) ? { mood: name, mix: MOODS[name].mix } : { mood: useSound.getState().mixes[name].scene, mix: useSound.getState().mixes[name].mix }), ...(!z.going && turn(z)) }));
/** The next scene, or the one before. */
const step = (by: number) => pick(NAMES[(NAMES.indexOf(useZen.getState().mood) + by + NAMES.length) % NAMES.length]);
const sound = (volume: number) => useZen.setState({ volume: Math.max(0, Math.min(1, volume)) });
export const play = () => useZen.setState((z) => turn(z));

/** A scene over the whole window; the next one comes in over the last. */
export function View({ id, going, title, still }: { id: ViewId; going: boolean; title?: string; still?: boolean }) {
  const easy = useSettings(lite); // the picture is the scene, standing still
  const [ids, setIds] = useState([id]);
  if (ids.at(-1) !== id) setIds([ids.at(-1)!, id]);
  useEffect(() => {
    const t = setTimeout(setIds, 1600, [id]);
    return () => clearTimeout(t);
  }, [id]);
  return <>{ids.map((x) => <div key={x} className="zen-view" style={x.startsWith("own:") ? undefined : { backgroundImage: `url(/pics/zen/${x}.webp)` }}>{!((still || easy) && !x.startsWith("own:")) && <Scene id={x} idle={going} />}{title && x === id && <div className="zen-load" role="status"><p>{title}</p><i /></div>}</div>)}</>;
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
/** A flower that opens and closes at the pace of a calm breath. The light and the sounds go with it, so it works with your eyes closed too. */
function Breathing() {
  const { going, breath } = useZen();
  const gone = useGone(200);
  const at = going && gone >= 0 ? breathAt(BREATHS[breath], gone / 1000) : null;
  const step = at?.step, open = step === undefined ? 0.5 : step < 2 ? 1 : 0;
  const done = Math.floor(Math.max(0, gone) / 1000 / BREATHS[breath].reduce<number>((a, b) => a + b, 0));
  useEffect(() => {
    if (step !== undefined) useZen.setState({ fade: step < 2 ? 1 : 0.45 });
  }, [step]);
  const pace = { ["--open" as string]: open, ["--long" as string]: `${at ? Math.max(1, at.long) : 1.5}s` };
  return (
    <>
      <div className="zen-air" style={pace} />
      <div className="zen-mid">
        <div className="zen-flower" style={pace} aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div>
        <div className="zen-say" aria-live="polite"><b key={step}>{!going ? "Paused" : at ? SAY[at.step] : "Get comfortable"}</b><span aria-hidden="true">{at ? Math.ceil(at.left) : ""}</span></div>
        <small className="zen-count">{done ? `${done} ${done === 1 ? "breath" : "breaths"}` : ""}</small>
      </div>
    </>
  );
}

/** Rounds of work and rest, with a bell between them. */
function Focus({ clock }: { clock: string }) {
  const { going, plan, task } = useZen();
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
        <svg viewBox="0 0 200 200" aria-hidden="true">{Array.from({ length: 60 }, (_, i) => <line key={i} x1="100" x2="100" y1="2" y2={i % 5 ? 8 : 12} transform={`rotate(${i * 6} 100 100)`} className={i < (at.left / at.long) * 60 ? "" : "done"} />)}</svg>
        <small>{clock}</small>
        <time>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</time>
        <p>{!going ? "Paused" : at.working ? "Focus" : "Rest your eyes"}</p>
        <div className="zen-rounds" role="img" aria-label={`Round ${at.round}`}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < (at.round - 1) % 4 ? "past" : i === (at.round - 1) % 4 ? "now" : ""} />)}</div>
      </div>
      <input type="text" className={`zen-task ${task ? "set" : ""}`} value={task} maxLength={60} placeholder="What are you working on?" aria-label="What are you working on?" spellCheck={false} onChange={(e) => useZen.setState({ task: e.target.value })} />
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
  const { on, going, mood, mix, volume, until, kept, mode, breath, plan, view } = useZen();
  const [here, setHere] = useState(0); // how many of ARRIVE have passed
  useEffect(() => {
    if (!on) return setHere(0);
    const plain = motionOf(useSettings.getState()) === "off";
    const all = ARRIVE.map((ms, i) => setTimeout(setHere, plain ? 0 : ms, i + 1));
    return () => all.forEach(clearTimeout);
  }, [on]);
  const hello = !useSeen((s) => s.zen);
  const own = useOwnPics((o) => o.list);
  const [now, setNow] = useState(Date.now);
  const [quiet, setQuiet] = useState(false);
  const [tray, setTray] = useState<"" | "scenes" | "mix">(""); // what is open over the bar
  const [asleep, setAsleep] = useState(false); // the timer ran out: the scene goes dark until you stir
  const trayNow = useRef(tray);
  trayNow.current = tray;
  const [length, setLength] = useState(0); // of the timer, in minutes
  const box = useRef<HTMLElement>(null);
  useAlone(box);

  useEffect(() => {
    const t = setInterval(() => {
      const left = useZen.getState().until - Date.now();
      setNow(Date.now());
      if (!useZen.getState().until) return;
      if (left <= 0) (useZen.setState({ going: false, until: 0, fade: 1 }), setTray(""), setAsleep(true));
      else if (left < LAST) useZen.setState({ fade: left / LAST });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Zen covers the app, which then needn't be drawn. Not by :has(), see the test about it.
  const over = on && here > 0;
  useEffect(() => {
    document.documentElement.classList.toggle("zen-over", over);
    return () => document.documentElement.classList.remove("zen-over");
  }, [over]);

  useEffect(() => {
    let t = 0;
    const stir = () => {
      setQuiet(false);
      setAsleep(false);
      clearTimeout(t);
      t = window.setTimeout(() => setQuiet(!box.current?.querySelector(":is(.zen-top, .zen-dock) :focus-visible")), REST); // not while the keyboard is on one of them
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F11") return;
      e.stopImmediatePropagation(); // the app's own keys rest
      stir();
      const at = e.target as HTMLElement, z = useZen.getState();
      if (!z.on) return; // on the way out
      if (at.matches("input[type=text]")) return void ((e.key === "Escape" || e.key === "Enter") && at.blur());
      if (e.key === "Escape") return trayNow.current ? setTray("") : setZen(false);
      if (!useSeen.getState().zen) return;
      if (e.key === " " && !at.closest("button")) play();
      else if (at.tagName === "INPUT") return;
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") sound(z.volume + (e.key === "ArrowUp" ? 0.05 : -0.05));
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === "ArrowRight" ? 1 : -1);
      else return;
      if (!at.closest("button") || e.key !== " ") e.preventDefault();
    };
    stir();
    window.addEventListener("pointermove", stir);
    const onDown = (e: PointerEvent) => (stir(), (e.target as HTMLElement).closest(".zen-tray, .zen-bar") || setTray(""));
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", stir);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  useEffect(() => {
    if (tray === "scenes") box.current!.querySelector(".zen-tray .on")?.scrollIntoView({ block: "nearest" });
  }, [tray, mood, view]);

  const mixes = useSound((s) => s.mixes), yours = Object.keys(mixes);
  const same = (m: Mix = {}) => JSON.stringify(Object.entries(m).sort()) === JSON.stringify(Object.entries(mix).sort());
  const named = same(MOODS[mood]?.mix) ? mood : Object.keys(mixes).find((k) => same(mixes[k].mix)) ?? null;
  const left = until ? Math.max(1, Math.ceil((until - now) / 60_000)) : 0;
  const time = new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const mine = own.find((p) => p.id === view);
  const go = (to: string) => (to.startsWith("own:") ? useZen.setState({ view: Number(to.slice(4)) }) : pick(to));
  const title = mine?.name ?? named ?? "Your mix";
  const names = Object.fromEntries(own.map((p) => [`own:${p.id}`, p]));
  return (
    <section ref={box} className={`zen ${hello ? "hello" : tray ? "open" : quiet ? "quiet" : ""} ${asleep ? "asleep" : ""} ${on ? `${here > 1 ? "here" : ""}` : "bye"}`} aria-label="Zen mode">
      <View id={mine ? `own:${mine.id}` : VIEWS[mood] ?? "glass"} going={going && on} still={here < 3 && on} title={hello ? undefined : (mine?.name ?? mood)} />
      <div className="zen-mist" aria-hidden="true"><i /><i /></div>
      {!hello && mode === "rest" && <p key={title} className="zen-title" aria-hidden="true">{title}</p>}
      {hello ? <Hello /> : (
        <>
          {mode === "breathe" ? <Breathing key={breath} /> : mode === "focus" ? <Focus clock={time} /> : (
            <div className="zen-mid zen-clock">
              <small>{new Date(now).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</small>
              <time>{time.replace(/\s?[ap]m$/i, "")}</time>
              <p>{!going ? "Paused" : left ? `${left} min left` : quiet ? title : "\u00a0"}</p>
            </div>
          )}
          <div className="zen-top">
            <div className="zen-bar">
              <Segs label="What you're here for" list={WAYS} value={mode} set={(m) => (setTray(""), useZen.setState(begin(m)))} />
              <div className="zen-timer">
                {mode === "rest" ? <><IClock size={18} />{[0, 15, 30, 60].map((m) => <button key={m} aria-pressed={m === (until || kept ? length : 0)} aria-label={m ? `${m} minutes` : "No timer"} title={m ? `Fade out after ${m} minutes` : "No timer"} onClick={() => (setLength(m), useZen.setState({ until: m ? Date.now() + m * 60_000 : 0, kept: 0, fade: 1, going: true }))}>{m || "No timer"}</button>)}<span>min</span></>
                : mode === "breathe" ? (Object.keys(BREATHS) as Breath[]).map((b) => <button key={b} aria-pressed={b === breath} title={`Seconds: ${say(BREATHS[b])}`} onClick={() => useZen.setState({ breath: b, ...begin(mode) })}>{BREATH_NAMES[b]}</button>)
                : (Object.keys(PLANS) as Plan[]).map((p) => <button key={p} aria-pressed={p === plan} title={`${PLANS[p][0]} minutes of work, ${PLANS[p][1]} of rest`} onClick={() => useZen.setState({ plan: p, ...begin(mode) })}>{PLANS[p].join(" / ")}</button>)}
              </div>
            </div>
          </div>
          <div className="zen-dock">
            {tray === "mix" && <div className="zen-tray right"><Mixer tunes mix={mix} name={Object.keys(mix).length ? named : null} saved={mixes} scene={() => mood} set={(mix) => useZen.setState({ mix })} pick={pick} /></div>}
            {tray === "scenes" && (
              <div className="zen-tray">
                <Segs label="Scenes" heads={{ ...(own.length && { [`own:${own[0].id}`]: "Yours" }), ...(yours.length && { [yours[0]]: "Your mixes" }), ...MOOD_HEADS }} list={[...own.map((p) => [`own:${p.id}`, p.name] as const), ...[...yours, ...NAMES].map((k) => [k, <>{k}<small>{heard((mixes[k] ?? MOODS[k]).mix)}</small></>] as const)]} value={mine ? `own:${view}` : named ?? mood} set={go} pic={(k) => (names[k] ? <img src={names[k].still} alt="" draggable={false} /> : photo(VIEWS[mixes[k]?.scene ?? k]))} />
                <button className="zen-more" title="The sounds stay" onClick={() => void pickOwnPics().then((p) => p && useZen.setState({ view: p.id }))}><IPlus size={19} /> Your own GIF or picture</button>
              </div>
            )}
            <div className="zen-bar">
              <button className="zen-scene" aria-expanded={tray === "scenes"} title="Change the scene" onClick={() => setTray(tray === "scenes" ? "" : "scenes")}><img src={mine ? mine.still : `/pics/${VIEWS[mood] ?? "glass"}.webp`} alt="" /><span><b>{title}</b><small>{heard(mix) || "Silent"}</small></span></button>
            </div>
            <div className="zen-bar">
              <button className="zen-step" aria-label="Scene before" title="Scene before (left arrow)" onClick={() => step(-1)}><IPrev size={20} /></button>
              <button className="zen-play" aria-label={going ? "Pause" : "Play"} title={going ? "Pause (Space)" : "Play (Space)"} onClick={play}>{going ? <IPause size={24} /> : <IPlay size={24} />}</button>
              <button className="zen-step" aria-label="Next scene" title="Next scene (right arrow)" onClick={() => step(1)}><INext size={20} /></button>
            </div>
            <div className="zen-bar">
              <label className="s-slide"><IVolume size={19} /><input type="range" min={0} max={100} value={Math.round(volume * 100)} aria-label="Volume" style={{ ["--pct" as string]: `${volume * 100}%` }} onChange={(e) => sound(Number(e.target.value) / 100)} /></label>
              <button className="zen-more" title="Mix the sounds" aria-expanded={tray === "mix"} onClick={() => setTray(tray === "mix" ? "" : "mix")}><ISliders size={19} /> Mix</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
