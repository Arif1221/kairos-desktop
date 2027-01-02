// Everything about how it sounds: moods, the equaliser, and the effects. The control panel (board.tsx) and Settings show these.

import { useEffect, useRef, type ReactNode } from "react";
import { setPitch, setSpeed, useSpeed } from "../player/engine";
import { BANDS, listen, pickMood, PRESETS, setFeel, useSound } from "../player/sound";
import { AIRS, heard, hearing, KINDS, likest, MOODS, savedAside, SOUNDS, SPACES, TONES, TUNES, type Air, type Mix, type Saved, type SoundId, type Space } from "../player/sounds";
import { usePlayer } from "../player/store";
import { useSettings } from "../theme/settings";
import type { BackId } from "./backdrop";
import { askText } from "./common";
import { draw, named, Part, photo, Segs, Switch, Toggle } from "./controls";
import { IEdit, IPlus, ITrash } from "./icons";
import type { SceneId } from "./sceneArt";
import { SOUND_ICONS } from "./soundIcons";
import { toast } from "./toast";

const pct = (v: number) => ({ ["--pct" as string]: `${v}%` });

/** A slider with its name and value. `rest` is where a double-click puts it. */
function Slide({ name, value, min, max, step = 1, rest, say, set }: { name: string; value: number; min: number; max: number; step?: number; rest: number; say: string; set: (v: number) => void }) {
  return (
    <label className="s-slide knob">
      <b>{name}</b>
      <input type="range" min={min} max={max} step={step} value={value} style={pct(((value - min) / (max - min)) * 100)} onChange={(e) => set(Number(e.target.value))} onDoubleClick={() => set(rest)} />
      <span>{say}</span>
    </label>
  );
}

// ---- moods ----

/** The picture of each mood, here and in Zen mode. */
export const VIEWS: Record<string, SceneId | BackId> = { "Rainy day": "glass", Study: "study", "Late café": "cafe", Lofi: "loft", "Night train": "rails", "Deep forest": "camp", Storm: "thunder", "Golden wood": "grove", Riverside: "cascade", Hilltop: "meadow", "Story hill": "ribbon", "Farm at dusk": "farm", "Cliff house": "cliff", "Above the clouds": "above", Seaside: "ocean", "Deep sea": "reef", "River of lanterns": "lanterns", "Night camp": "aurora", "Dandelion night": "dandelion", Fireside: "hearth", "Winter cabin": "snow" };

/** All the sounds, each with its own level. Press one to turn it on, or just slide it up. `name`: what this mix is called, if anything; `pick` takes a saved one; `tunes`: the ones that are music too. */
export function Mixer({ mix, name, saved, scene, set, pick, tunes }: { mix: Mix; name: string | null; saved: Saved; scene: () => string; set: (mix: Mix) => void; pick: (name: string) => void; tunes?: boolean }) {
  const { mixes, set: keep } = useSound();
  const put = (id: SoundId, v: number) => {
    const { [id]: _, ...others } = mix;
    set(v ? { ...others, [id]: v } : others);
  };
  const count = Object.keys(mix).length, mine = name !== null && Object.hasOwn(saved, name) ? name : null;
  const ask = async (title: string, value: string) => {
    const to = await askText(title, value, "Save");
    if (to && (Object.hasOwn(MOODS, to) || to === "Your mix")) return void toast("That name is taken. Pick another one.");
    return to;
  };
  const save = async () => {
    const to = await ask("Save this mix", mine ?? "My mix");
    if (!to) return;
    const was = useSound.getState().mixes;
    keep({ mixes: { ...was, [to]: { mix, scene: scene() } } });
    toast(Object.hasOwn(was, to) ? `Changed ${to}` : `Saved ${to}. It's with the scenes.`, Object.hasOwn(was, to) ? { label: "Undo", run: () => keep({ mixes: { ...useSound.getState().mixes, [to]: was[to] } }) } : undefined);
  };
  const rename = async () => {
    const to = await ask("Rename this mix", mine!);
    if (!to || to === mine) return;
    if (Object.hasOwn(mixes, to)) return toast("That name is taken. Pick another one.");
    keep({ mixes: Object.fromEntries(Object.entries(mixes).map(([k, m]) => [k === mine ? to : k, m])) });
  };
  const forget = () => {
    const { [mine!]: gone, ...rest } = mixes;
    keep({ mixes: rest });
    toast(`Removed ${mine}`, { label: "Undo", run: () => keep({ mixes: { ...useSound.getState().mixes, [mine!]: gone } }) });
  };
  return (
    <div className="mixer">
      <div className="mix-head">
        <div><b>{count ? name ?? "Your mix" : "Silent"}</b><small>{count ? `${count} ${count === 1 ? "sound" : "sounds"}` : "Press a sound, or slide it up"}</small></div>
        {mine && <button className="icon-btn" title="Rename" aria-label={`Rename ${mine}`} onClick={() => void rename()}><IEdit size={17} /></button>}
        {mine && <button className="icon-btn" title="Remove" aria-label={`Remove ${mine}`} onClick={forget}><ITrash size={17} /></button>}
        {count > 0 && <button className="btn sm ghost" onClick={() => set({})}>Clear</button>}
        {count > 0 && !name && <button className="btn sm primary" onClick={() => void save()}><IPlus size={16} /> Save</button>}
      </div>
      {Object.keys(saved).length > 0 && (
        <div className="mix-saved" role="group" aria-label="Your mixes">
          {Object.entries(saved).map(([k, m]) => <button key={k} aria-pressed={k === name} onClick={() => pick(k)}>{photo(VIEWS[m.scene])}<span>{k}</span></button>)}
        </div>
      )}
      {KINDS.filter(([, ids]) => tunes || ids !== TUNES).map(([kind, ids]) => (
        <div key={kind} className="mix-kind" role="group" aria-label={kind}>
          <small>{kind}</small>
          <div>
            {ids.map((id) => {
              const Icon = SOUND_ICONS[id], v = mix[id] ?? 0;
              return (
                <div key={id} className={`snd ${v ? "on" : ""}`}>
                  <button aria-pressed={!!v} onClick={() => put(id, v ? 0 : 50)}><Icon size={24} /><span>{SOUNDS[id]}</span></button>
                  <input type="range" min={0} max={100} step={5} value={v} aria-label={`${SOUNDS[id]}, level`} style={pct(v)} onChange={(e) => put(id, Number(e.target.value))} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The mixer beside a song. */
export function MixPanel() {
  const s = useSound();
  return <div className="board-page"><Mixer mix={s.mix} name={Object.keys(s.mix).length ? hearing(s).name : null} saved={savedAside(s.mixes)} scene={() => likest(s.mix)} set={(mix) => s.set({ mix })} pick={pickMood} /></div>;
}

const airName = ({ tone, space, wet }: Air) => [tone !== "normal" && TONES[tone], space !== "off" && `${SPACES[space].name} ${wet}%`].filter(Boolean).join(", ");

/** Each over the first of its row. */
export const MOOD_HEADS = { "Rainy day": "Rain", "Golden wood": "Forest and fields", Seaside: "Water and night" };

export function MoodPanel() {
  const s = useSound(), { mix, blend, feel, set } = s;
  const { name, scene } = hearing(s), view = scene && VIEWS[scene];
  const mine = savedAside(s.mixes), own = Object.keys(mine);
  const on = Object.keys(mix).length > 0;
  const playing = usePlayer((s) => s.playing);
  return (
    <div className="board-page">
      {on ? (
        <div className="scene-now">
          {view ? photo(view) : <span className="tile-cover" />}
          <div>
            <b>{name ?? "Your mix"}</b>
            <small>{playing ? heard(mix) : "Plays with your next song"}</small>
          </div>
          <button className="btn sm" onClick={() => pickMood("Off")}>Turn off</button>
        </div>
      ) : <p className="fine">Pick a place, and its sounds play under your music.</p>}
      {on && <Slide name="Loudness" value={blend} min={10} max={100} step={5} rest={50} say={blend === 50 ? "Even" : blend < 50 ? "Softer" : "Louder"} set={(blend) => set({ blend })} />}
      <div className="scene-grid"><Segs label="Scenes" heads={own.length ? { [own[0]]: "Your mixes", ...MOOD_HEADS } : MOOD_HEADS} list={[...own, ...Object.keys(VIEWS)].map((k) => [k, k] as const)} value={name} set={pickMood} pic={(k) => photo(VIEWS[mine[k]?.scene ?? k])} /></div>
      <Switch of="sceneBack" title="Show it behind the player" note="The picture of the scene you hear" />
      <Toggle title="Change the song too" note={feel && scene && AIRS[scene] ? `${name}: ${airName(AIRS[scene])}` : "As if it played in that place. Off keeps it clear and untouched."} on={feel} onChange={setFeel} />
    </div>
  );
}

// ---- equaliser ----

const TALL = 184;
const EDGE = 11; // half a handle: how far from the edge a band at its end is
const yOf = (g: number, h: number, edge: number) => edge + ((12 - g) / 24) * (h - edge * 2);

/** A soft line through the bands, across a picture 1000 wide. */
function curve(gains: number[], h: number, edge: number) {
  const step = 1000 / gains.length;
  const at = gains.map((g, i) => [(i + 0.5) * step, yOf(g, h, edge)]);
  return at.reduce((d, [x, y], i) => (i ? `${d}C${x - step / 2} ${at[i - 1][1]} ${x - step / 2} ${y} ${x} ${y}` : `M0 ${y}H${x}`), "") + "H1000";
}

const curvePic = (gains: number[]) => <svg className="eq-mini" viewBox="0 0 1000 540" preserveAspectRatio="none"><path d={curve(gains, 540, 110)} /></svg>;

/** What is playing, as bars behind the curve. */
function Spectrum() {
  const ref = useRef<HTMLCanvasElement>(null);
  const playing = usePlayer((s) => s.playing);
  useEffect(() => {
    const el = ref.current!;
    const g = el.getContext("2d")!;
    if (!playing) return g.clearRect(0, 0, el.width, el.height);
    const ear = listen();
    const data = new Uint8Array(ear.frequencyBinCount);
    const bars = 50;
    let raf = 0, last = 0;
    const paint = (at: number) => {
      raf = requestAnimationFrame(paint);
      if (at - last < 30) return; // some 30 a second, whatever the screen has
      last = at;
      ear.getByteFrequencyData(data);
      g.clearRect(0, 0, el.width, el.height);
      g.fillStyle = getComputedStyle(el).color;
      for (let i = 0; i < bars; i++) {
        // The same scale as the bands: each is an octave above the last, the first around 31 Hz.
        const hz = 22 * 2 ** ((i / bars) * 10);
        const bin = (hz / (ear.context.sampleRate / 2)) * data.length;
        const a = data[Math.floor(bin)], b = data[Math.min(data.length - 1, Math.floor(bin) + 1)];
        const tall = ((a + (b - a) * (bin % 1)) / 255) ** 1.4 * el.height;
        g.fillRect((i / bars) * el.width + 1, el.height - tall, el.width / bars - 2, tall);
      }
    };
    paint(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return <canvas ref={ref} className="eq-live" width={500} height={TALL} aria-hidden="true" />;
}

export function EqPanel() {
  const { on, preset, gains, bass, level, mine, set } = useSound();
  const all: Record<string, number[]> = { ...PRESETS, ...mine };
  const line = curve(gains, TALL, EDGE);
  // Moving anything turns it on: nobody drags a band to hear nothing.
  const band = (i: number, v: number) => set({ on: true, preset: "Custom", gains: gains.map((g, n) => (n === i ? v : g)) });
  const save = async () => {
    const name = await askText("Save this curve", "My curve", "Save");
    if (!name) return;
    if (Object.hasOwn(PRESETS, name) || name === "Custom") return toast("That name is taken. Pick another one.");
    set({ on: true, preset: name, mine: { ...mine, [name]: gains } });
  };
  const forget = () => {
    const { [preset]: gone, ...rest } = mine;
    set({ mine: rest, preset: "Custom" });
    toast(`Removed ${preset}`, { label: "Undo", run: () => set({ mine: { ...useSound.getState().mine, [preset]: gone }, preset }) });
  };
  return (
    <div className="board-page">
      <Toggle title="Use the equaliser" on={on} onChange={(on) => set({ on })} />
      <div className={`eq-all ${on ? "" : "off"}`}>
        <div className="eq-graph" style={{ height: TALL }}>
          {on && <Spectrum />}
          <svg viewBox={`0 0 1000 ${TALL}`} preserveAspectRatio="none" aria-hidden="true">
            {[-6, 0, 6].map((g) => <path key={g} className="grid" d={`M0 ${yOf(g, TALL, EDGE)}H1000`} />)}
            <path className="fill" d={`${line}V${yOf(0, TALL, EDGE)}H0Z`} />
            <path className="line" d={line} />
          </svg>
          <div className="eq-dots">
            {BANDS.map((f, i) => (
              <input key={f} type="range" min={-12} max={12} step={0.5} value={gains[i]} title="Drag. Double-click puts it back to 0." aria-label={f < 1000 ? `${f} hertz` : `${f / 1000} kilohertz`} aria-valuetext={`${gains[i]} decibels`} onChange={(e) => band(i, Number(e.target.value))} onDoubleClick={() => band(i, 0)} />
            ))}
          </div>
        </div>
        <div className="eq-names">{BANDS.map((f, i) => <span key={f}><b>{gains[i] > 0 ? "+" : ""}{gains[i]}</b>{f < 1000 ? f : `${f / 1000}k`}</span>)}</div>
      </div>
      <Slide name="Bass boost" value={bass} min={0} max={12} rest={0} say={bass ? `+${bass} dB` : "Off"} set={(bass) => set({ on: true, bass })} />
      <Toggle title="Even out loud and quiet songs" on={on && level} onChange={(level) => set({ on: true, level })} />
      <div className="part">
        <div className="part-head">
          <b>Curves</b>
          {preset === "Custom" && <button className="chip" onClick={() => void save()}><IPlus size={15} /> Save mine</button>}
          {Object.hasOwn(mine, preset) && <button className="chip" onClick={forget}><ITrash size={15} /> Remove {preset}</button>}
        </div>
        <div className="eq-presets"><Segs label="Curves" list={Object.keys(all).map((k) => [k, k] as const)} value={on ? preset : null} set={(k) => set({ on: true, preset: k, gains: all[k] })} pic={(k) => curvePic(all[k])} /></div>
      </div>
    </div>
  );
}

// ---- effects ----

const SPACE_PICS: Record<Space, ReactNode> = {
  off: <path d="M34 27h28" />,
  room: <><path d="M30 12h36v30H30z" /><path d="M30 12l10 8h16l10-8M40 20v14h16V20M30 42l10-8M66 42l-10-8" opacity="0.5" /></>,
  plate: <><path d="M22 13h52v28H22z" /><path d="M30 27q4.500-9 9 0t9 0 9 0 9 0" /></>,
  hall: <><path d="M20 42a28 28 0 0 1 56 0" /><path d="M29 42a19 19 0 0 1 38 0M38 42a10 10 0 0 1 20 0" opacity="0.6" /></>,
  church: <><path d="M34 45V25q0-9 14-17q14 8 14 17v20z" /><path d="M42 45V31q0-5 6-8q6 3 6 8v14" opacity="0.6" /></>,
  woods: <path d="M34 44V34M34 10l-9 14h5l-7 10h22l-7-10h5zM62 44V36M62 16l-7 11h4l-6 9h18l-6-9h4z" />,
  valley: <><path d="M16 43l18-27 13 19 10-14 23 22" /><path d="M28 43q20-9 40 0" opacity="0.6" /></>,
  stadium: <><ellipse cx="48" cy="28" rx="34" ry="17" /><ellipse cx="48" cy="29" rx="23" ry="10" opacity="0.7" /><ellipse cx="48" cy="30" rx="12" ry="4.500" opacity="0.5" /></>,
};
const SPACE_LIST = [["off", "Off"], ...Object.entries(SPACES).map(([k, s]) => [k as Space, s.name] as const)] as (readonly [Space, string])[];

export function EffectPanel() {
  const { space, wet, tone, soft, set } = useSound();
  const fade = useSettings((s) => s.fade);
  const { rate, pitch } = useSpeed();
  return (
    <div className="board-page">
      <Slide name="Crossfade" value={fade} min={0} max={12} rest={0} say={fade ? `${fade} s` : "Off"} set={(fade) => useSettings.getState().set({ fade })} />
      <p className="fine">The next song starts while this one fades. Songs of the same album, and videos, are left alone.</p>
      <Toggle title="Softer vocals" note="Turns the singer down, so you can sing" on={soft} onChange={(soft) => set({ soft })} />
      <Part title="Reverb">
        <div className="spaces"><Segs label="Reverb" list={SPACE_LIST} value={space} set={(space) => set({ space })} pic={(k) => <span className="line-pic">{draw(SPACE_PICS[k])}</span>} /></div>
        <Slide name="Amount" value={wet} min={5} max={100} step={5} rest={40} say={space === "off" ? "Off" : `${wet}%`} set={(wet) => set({ wet, ...(space === "off" && { space: "hall" }) })} />
      </Part>
      <Part title="Tone" wide><Segs label="Sound of the song" list={named(TONES)} value={tone} set={(tone) => set({ tone })} /></Part>
      <Slide name="Speed" value={rate} min={0.5} max={2} step={0.05} rest={1} say={`${rate}×`} set={setSpeed} />
      <Toggle title="Pitch follows the speed" note="Deeper when slowed, higher when sped up, like a record" on={pitch} onChange={setPitch} />
    </div>
  );
}
