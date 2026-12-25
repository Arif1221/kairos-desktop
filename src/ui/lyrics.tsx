// Lyrics: where they come from, the scrolling list, the one-line styles and the editor.

import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePlayer } from "../player/store";
import { audioElement, seek, shownVideo, toggle, useVideo } from "../player/engine";
import { useSettings } from "../theme/settings";
import { useAsync } from "../lib/useAsync";
import { activeLine, toLrc, translateLines, type LyricLine, type SourceId, type Word } from "../lib/lyrics";
import { lyricsPlan } from "../lib/lyricsLoad";
import { LANGUAGES, useLyricsPrefs, type LyricsStyle } from "../lib/lyricsPrefs";
import type { Track } from "../yt/types";
import { toast } from "./toast";
import { create } from "zustand";
import { showBoard, useBoard } from "./board";
import { useMenu, type MenuItem } from "./common";
import { usePanel } from "./nav";
import { useBeat } from "./effects";
import { isKinetic, KINETIC, KineticStage } from "./kinetic";
import { Scene, SceneView, useSceneOf, VIEW_NAMES } from "./scene";
import { ALIGNS, named, Part, Pick, scenePic, Segs, SIZES, Slider, Switch, Toggle } from "./controls";
import { IClock, IEdit, IExpand, IScene, IShrink, ITranslate } from "./icons";
import { LyricsEmpty, LyricsWait } from "./states";

export const MODES: [LyricsStyle, string][] = [
  ["list", "Scroll"],
  ["kinetic", "Big words"],
  ["karaoke", "Karaoke"],
  ...(Object.entries(KINETIC) as [LyricsStyle, string][]),
];
export const NOW_SIZES = { same: "Same", bit: "A bit bigger", big: "Bigger", huge: "Huge" } as const;
export const WORD_MOTIONS = { rise: "Rise", sweep: "Sweep", pop: "Pop", glow: "Glow", fade: "Fade" } as const;
export const DIMS = { bright: "Bright", soft: "Soft", faint: "Faint", blur: "Blurred" } as const;
/** The class names that carry the lyrics look, for the player and the sample in Settings. */
export const useLyricsLook = () =>
  useSettings((s) => `size-${s.lyricsSize} al-${s.lyricsAlign} sp-${s.lyricsSpacing} now-${s.lyricsNow} word-${s.lyricsWord} dim-${s.lyricsDim}`);
export const MOTIONS = { grow: "Grow", wave: "Wave", slide: "Slide", glow: "Glow", fade: "Fade" } as const;


const SOURCES: [SourceId, string][] = [
  ["auto", "Best match"],
  ["lrclib", "LRCLIB"],
  ["kugou", "KuGou"],
  ["youtube", "YouTube Music"],
  ["netease", "NetEase"],
  ["custom", "Your lyrics"],
];

/** The song whose words are being edited. An edit you leave open is still there when you come back. */
const useEditing = create<{ song: string | null }>(() => ({ song: null }));

/** Moves the words earlier or later for one song. */
function Nudge({ song }: { song: string }) {
  const offset = useLyricsPrefs((s) => s.songs[song]?.offset ?? 0);
  const shift = (d: number) => useLyricsPrefs.getState().setSong(song, { offset: Math.round((offset + d) * 10) / 10 });
  return (
    <>
      <button className="pill sm" onClick={() => shift(-0.5)}>Earlier</button>
      <button className="lyr-shift" title="Back to in time" onClick={() => shift(-offset)}>{offset === 0 ? "In time" : `${offset > 0 ? "+" : ""}${offset.toFixed(1)} s`}</button>
      <button className="pill sm" onClick={() => shift(0.5)}>Later</button>
    </>
  );
}

/** The control panel's Lyrics page: this song's words, then how all lyrics look. */
export function LyricsPanel() {
  const { style, extra, to, words, custom, set } = useLyricsPrefs();
  const song = usePlayer((s) => s.queue[s.index]?.id);
  const inSight = usePlayer((s) => s.nowOpen && s.panel === "lyrics");
  const aside = useBoard((b) => b.aside);
  const edit = () => {
    useEditing.setState({ song });
    usePanel.setState({ shown: true });
    usePlayer.getState().patch({ nowOpen: true, panel: "lyrics" });
    useBoard.setState({ open: false });
  };
  return (
    <div className="board-page">
      {!(inSight && aside) && <LyricsPreview />}
      {song && (
        <>
          <Part title="Too early or too late?"><div className="nudge-row"><Nudge song={song} /><span className="grow" /><button className="chip" onClick={edit}><IEdit size={15} /> Edit the words</button></div></Part>
          <SourcePick song={song} custom={!!custom[song]} />
        </>
      )}
      <Part title="Style"><Segs label="Style" list={MODES} value={style} set={(v) => set({ style: v })} /></Part>
      <Part title="Size"><Pick of="lyricsSize" label="Size" list={SIZES} /></Part>
      <Part title="Align"><Pick of="lyricsAlign" label="Align" list={ALIGNS} /></Part>
      <Part title="Second line"><Segs label="Second line" list={[["off", "None"], ["translate", "Translation"], ["romanize", "Latin letters"]]} value={extra} set={(v) => set({ extra: v })} /></Part>
      {extra === "translate" && (
        <label className="s-row"><span className="s-text"><b>Translate into</b></span>
          <select className="select" value={to} onChange={(e) => set({ to: e.target.value })}>{LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select>
        </label>
      )}
      <Toggle title="Word by word" on={words} onChange={(v) => set({ words: v })} />
      {style === "list" && (
        <>
          {words && <Part title="Word animation"><Pick of="lyricsWord" label="Word animation" list={named(WORD_MOTIONS)} /></Part>}
          <Part title="The sung line"><Pick of="lyricsMotion" label="The sung line" list={named(MOTIONS)} /></Part>
          <Part title="Size of the sung line"><Pick of="lyricsNow" label="Size of the sung line" list={named(NOW_SIZES)} /></Part>
          <Part title="The other lines"><Pick of="lyricsDim" label="The other lines" list={named(DIMS)} /></Part>
          <Part title="Space between lines"><Pick of="lyricsSpacing" label="Space between lines" list={[["tight", "Tight"], ["normal", "Normal"], ["airy", "Airy"]]} /></Part>
          <Switch of="lyricsFollow" title="Follow the song" />
        </>
      )}
      <ScenePanel />
    </div>
  );
}

function SourcePick({ song, custom }: { song: string; custom: boolean }) {
  const { songs, setSong } = useLyricsPrefs();
  return <Part title="Wrong words? Take them from"><Segs label="Lyrics from" list={SOURCES.filter(([id]) => id !== "custom" || custom)} value={songs[song]?.source ?? (custom ? "custom" : "auto")} set={(source) => setSong(song, { source })} /></Part>;
}

/** What is behind the lyrics, or in their place. */
const ScenePanel = () => (
  <>
    <Part title="Show"><Pick of="watch" label="Show" list={[["off", "Lyrics"], ["behind", "Lyrics on a scene"], ["only", "Scene"]]} /></Part>
    {/* Picking a scene is asking to see it. */}
    <Part title="Scene"><Pick of="scene" label="Scene" list={[["auto", "By song"], ...named(VIEW_NAMES)]} pic={scenePic} also={() => (useSettings.getState().watch === "off" ? { watch: "behind" } : {})} /></Part>
    <Slider of="backSpeed" title="Speed" min={0} max={300} unit="%" />
    <Switch of="scenes" title="Also where there are no lyrics" />
  </>
);

// A spring that never overshoots, as in the Android app.
const SPRING = `linear(${Array.from({ length: 25 }, (_, i) => (1 - (1 + (i / 24) * 10.5) * Math.exp((-i / 24) * 10.5)).toFixed(4))})`;

/** Where the list has to scroll to for this line to sit in the middle. */
const middle = (list: HTMLElement, line: HTMLElement) => line.offsetTop - list.offsetTop - (list.clientHeight - line.offsetHeight) / 2;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The list jumps to the line at once, and every line glides over from where it was. With a gap, each starts a little after the one above it. */
function glideTo(list: HTMLElement, line: HTMLElement, cur: number, gap: number) {
  const from = list.scrollTop;
  list.scrollTop = middle(list, line);
  const moved = list.scrollTop - from;
  if (Math.abs(moved) < 1 || still() || document.hidden) return;
  const top = list.scrollTop - Math.abs(moved) - 100;
  const bottom = list.scrollTop + list.clientHeight + Math.abs(moved) + 100;
  let i = 0;
  for (const el of list.children as HTMLCollectionOf<HTMLElement>) {
    if (el.dataset.i) i = Number(el.dataset.i);
    const y = el.offsetTop - list.offsetTop;
    if (y + el.offsetHeight < top || y > bottom) continue;
    const behind = moved > 0 ? i - cur : cur - i;
    // "add": a new line while the last wave still moves carries on from where each line is.
    el.animate([{ translate: `0 ${moved}px` }, { translate: "0 0" }], { duration: 1000, delay: Math.min(10, Math.max(0, behind)) * gap, easing: SPRING, fill: "backwards", composite: "add" });
  }
}

function useExtraLines(key: string, texts: string[] | null) {
  const { extra, to } = useLyricsPrefs();
  return useAsync(extra !== "off" && texts?.length ? `tr:${key}:${to}` : null, () => translateLines(texts ?? [], to));
}

/** `page` switches between the cover and full-page lyrics; `settings` opens Settings, Lyrics. */
type ViewProps = { track: Track; focus: boolean; page: { label: string; onClick: () => void }; settings: () => void };
export function LyricsView({ track, focus, page, settings }: ViewProps) {
  const prefs = useLyricsPrefs();
  const pref = prefs.songs[track.id] ?? {};
  const offset = pref.offset ?? 0;
  const follow = useSettings((s) => s.lyricsFollow);
  const { res, key, source, custom } = useLyricsOf(track);
  const size = useSettings((s) => s.lyricsSize);
  const align = useSettings((s) => s.lyricsAlign);
  const motion = useSettings((s) => s.lyricsMotion);
  const nowSize = useSettings((s) => s.lyricsNow);
  const dim = useSettings((s) => s.lyricsDim);
  const shape = useLyricsLook();
  const beatOn = useSettings((s) => s.beatLyrics);
  const showMenu = useMenu((s) => s.show);
  const editing = useEditing((s) => s.song === track.id);
  const setEditing = (on: boolean) => useEditing.setState({ song: on ? track.id : null });
  const [timing, setTiming] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const userScrolled = useRef(0);
  const placed = useRef(false);
  const lines = res.data?.synced ?? null;
  const plainLines = !lines && res.data?.plain ? res.data.plain.split("\n") : null;
  const texts = lines ? lines.map((l) => l.text) : plainLines;
  const extra = useExtraLines(key, texts);
  // The line being sung. Selecting the line, not the clock, redraws the list only when the line changes.
  const cur = usePlayer((s) => (lines ? activeLine(lines, s.position + 0.15 - offset) : -1));

  useEffect(() => {
    // Keep the sung line in the middle, unless the user scrolled in the last 4 s.
    if (!follow && placed.current) return;
    if (cur < 0 || Date.now() - userScrolled.current < 4000) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`);
    if (!el) return;
    // Start on the line; only glide between lines. Gliding from the top while the player opens dropped frames.
    if (placed.current) glideTo(box.current!, el, cur, motion === "wave" ? 45 : 0);
    else box.current!.scrollTop = middle(box.current!, el);
    placed.current = true;
  }, [cur, focus, timing, size, nowSize, motion, follow]);

  // The sung line grows without taking more room, so the lines above and below step aside by what it gains.
  useLayoutEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`);
    if (el) box.current!.style.setProperty("--room", `${((Number(getComputedStyle(el).getPropertyValue("--big")) || 1) - 1) * el.offsetHeight * 0.42}px`);
  }, [cur, focus, size, nowSize, align]);

  // Words wait until the player has slid open; animating both at once dropped frames.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 500);
    return () => clearTimeout(t);
  }, []);

  useBeat(".lyrics .lyric.now", beatOn, 0.018);

  const sub = (i: number): string | undefined => {
    if (prefs.extra === "translate") return lines?.[i]?.tr ?? extra.data?.tr[i];
    if (prefs.extra === "romanize") return extra.data?.rm[i];
  };
  const sameLang = prefs.extra === "translate" && extra.data && extra.data.from.split("-")[0] === prefs.to.split("-")[0];
  const extraNote =
    prefs.extra === "off" ? null
    : extra.loading ? "Translating…"
    : !extra.data ? "Couldn't reach the translator just now."
    : sameLang ? "These lyrics are already in that language."
    : prefs.extra === "romanize" && !extra.data.rm.some(Boolean) ? "These lyrics are already in Latin letters."
    : null;
  const anySource = useSettings((s) => s.fromLrclib || s.fromKugou || s.fromNetease || s.fromYoutube);
  const reading = useRef(0);
  const read = () => {
    // Reading ahead: the list stops following, and blurred lines turn sharp, for 4 s.
    userScrolled.current = Date.now();
    box.current!.dataset.reading = "";
    clearTimeout(reading.current);
    reading.current = window.setTimeout(() => delete box.current?.dataset.reading, 4000);
  };
  const set = useSettings.getState().set;
  const sources: MenuItem = { node: <SourcePick song={track.id} custom={!!custom} /> };
  const watch = useSettings((s) => s.watch);
  const scene = useSceneOf(track.id);
  // First in every version of this view, so it runs on while the lyrics arrive.
  const scenery = watch === "behind" && <div key="scene" className="scene-back" aria-hidden="true"><Scene id={scene} behind /></div>;
  const wrap = `lyr-wrap ${scenery ? "on-scene" : ""}`;
  const button = (
    <div className="lyr-tools">
      <button className={`icon-btn ${watch === "off" ? "" : "on"}`} title="Scenes" aria-label="Scenes" onClick={(e) => showMenu(e, [{ node: <ScenePanel /> }])}><IScene size={20} /></button>
      {texts && <button className={`icon-btn ${prefs.extra === "off" ? "" : "on"}`} title={prefs.extra === "off" ? "Translate" : "Hide the second line"} aria-label="Translate" aria-pressed={prefs.extra !== "off"} onClick={() => prefs.set({ extra: prefs.extra === "off" ? "translate" : "off" })}><ITranslate size={20} /></button>}
      {lines && <button className={`icon-btn ${timing ? "on" : ""}`} title="Early or late? Fix the timing" aria-label="Fix the timing" aria-pressed={timing} onClick={() => setTiming(!timing)}><IClock size={20} /></button>}
      <button className="icon-btn" title={page.label} aria-label={page.label} onClick={page.onClick}>{focus ? <IShrink size={20} /> : <IExpand size={20} />}</button>
      <button className="icon-btn lyr-menu" title="Lyrics options" aria-label="Lyrics options" onClick={() => showBoard("lyrics", true)}>Aa</button>
    </div>
  );
  const nudge = timing && lines && (
    <div className="lyr-nudge" role="group" aria-label="Lyrics timing">
      <Nudge song={track.id} />
      <button className="pill sm on" onClick={() => setTiming(false)}>Done</button>
    </div>
  );

  if (editing) {
    return (
      <LyricsEditor
        track={track}
        start={custom ?? (lines ? toLrc(lines) : res.data?.plain ?? "")}
        hasCustom={!!custom}
        close={() => setEditing(false)}
      />
    );
  }
  if (watch === "only") return <SceneView song={track.id} menu={button} back={() => set({ watch: "behind" })} />;
  if (res.loading && !res.data) return scenery ? <div className={wrap}>{scenery}{button}<LyricsWait /></div> : <LyricsWait />;
  // Services mark a song without words in their own ways: one word, or timed lines with nothing in them.
  const wordless = lines ? !lines.some((l) => /[\p{L}\p{N}]/u.test(l.text)) : !!res.data?.plain && /^\W*instrumental\W*$/i.test(res.data.plain);
  if (!res.data || wordless) {
    const why = wordless ? "instrumental" : !anySource && source === "auto" ? "off" : res.error ? "failed" : "none";
    const from = source === "auto" ? undefined : SOURCES.find(([id]) => id === source)?.[1];
    return <LyricsEmpty song={track.id} menu={button} why={why} from={from} again={res.reload} write={() => setEditing(true)} source={(e) => showMenu(e, [sources])} settings={settings} />;
  }
  if (!lines) {
    return (
      <div className={wrap}>
        {scenery}
        {button}
        {extraNote && <div className="lyr-note">{extraNote}</div>}
        <div className={`lyrics plain ${shape}`} ref={box}>
          {plainLines?.map((l, i) => (
            <p key={i}>
              {l || "\u00a0"}
              {l && sub(i) && <span className="lyr-sub">{sub(i)}</span>}
            </p>
          ))}
          <div className="lyrics-source">Lyrics from {res.data.source}. They have no times, so they don't move along.</div>
        </div>
      </div>
    );
  }
  if (prefs.style !== "list") {
    return (
      <div className={wrap}>
        {scenery}
        {button}
        {nudge}
        {extraNote && <div className="lyr-note">{extraNote}</div>}
        <Stage mode={prefs.style} shape={shape} lines={lines} cur={cur} offset={offset} sub={cur >= 0 && lines[cur].text ? sub(cur) : undefined} />
      </div>
    );
  }
  return (
    <div className={wrap}>
      {scenery}
      {button}
      {nudge}
      {extraNote && <div className="lyr-note">{extraNote}</div>}
      <div className={`lyrics synced mo-${motion} ${shape} ${settled ? "" : "opening"}`} ref={box} onWheel={read}>
        <div className="lyrics-pad">{lines[0].time > 3 && cur < 0 && <Dots start={0} end={lines[0].time + offset} />}</div>
        {lines.map((l, i) => {
          const now = i === cur;
          const extraLine = l.text ? sub(i) : undefined;
          const side = cur < 0 ? 0 : Math.sign(i - cur);
          return (
            <Fragment key={i}>
            <button
              data-i={i}
              style={{ "--side": side } as CSSProperties}
              className={`lyric ${now ? "now" : ""} ${l.text ? "" : "gap"} ${dim === "blur" ? `far-${Math.min(4, Math.abs(i - cur))}` : ""} ${cur >= 0 ? `away-${Math.min(4, Math.abs(i - cur))}` : ""}`}
              onClick={() => seek(Math.max(0, l.time + offset))}
            >
              {now && prefs.words && l.text ? <SungWords line={l} end={lines[i + 1]?.time ?? l.time + 5} offset={offset} /> : l.text || (now ? <Dots start={l.time + offset} end={(lines[i + 1]?.time ?? l.time + 5) + offset} /> : "♪")}
            </button>
            {extraLine && <div style={{ "--side": side || 1 } as CSSProperties} className={`lyr-sub ${now ? "now" : ""} ${cur >= 0 ? `away-${Math.min(4, Math.abs(i - cur))}` : ""}`}>{extraLine}</div>}
            </Fragment>
          );
        })}
        <div className="lyrics-pad" />
        <div className="lyrics-source">
          Lyrics from {res.data.source}
        </div>
      </div>
    </div>
  );
}

/** Three dots that light up one by one over a break without words, and leave just before the singing comes back. */
function Dots({ start, end }: { start: number; end: number }) {
  const playing = usePlayer((s) => s.playing);
  const [gone] = useState(() => usePlayer.getState().position - start);
  const long = Math.max(0.5, end - start);
  return (
    <span className={`lyr-dots ${playing ? "" : "held"}`} role="img" aria-label="Music" style={{ "--long": `${long}s`, "--gone": `${-gone}s` } as CSSProperties}>
      {[0, 1, 2].map((k) => <i key={k} style={{ animationDelay: `${(k * long) / 3 - gone}s` }} />)}
    </span>
  );
}

const songClock = () => {
  const a = audioElement();
  return a.paused ? usePlayer.getState().position : a.currentTime;
};
/** The time the words follow: the song, or the preview's own clock in Settings. */
const Clock = createContext(songClock);

/** A song's lyrics under the user's choices. While its video plays, lyrics timed to the video, when there are any. */
function useLyricsOf(track: Track) {
  const prefs = useLyricsPrefs();
  useSettings((s) => [s.fromLrclib, s.fromKugou, s.fromNetease, s.fromYoutube].map(Number).join("")); // part of the key
  const vid = useVideo(shownVideo(track.id));
  const plan = lyricsPlan(track, prefs);
  const other = vid && vid !== track.id && plan.source === "auto" && !plan.custom ? vid : null;
  // The video can have an intro the song hasn't, so its own lyrics are looked for, by its own length.
  const length = usePlayer((s) => (other ? Math.round(s.duration) : 0));
  const film = useAsync(other && length ? `lyrics:${other}:${length}:${prefs.words}` : null, () => lyricsPlan({ ...track, id: other!, album: undefined, duration: length }, prefs).load());
  const song = useAsync(`lyrics:${plan.key}`, plan.load);
  const res = other && film.data?.synced ? film : song;
  return { ...plan, res, key: res === film ? `${other}:${length}` : plan.key };
}

/** The song's timed lines and the one being sung, for things outside the lyrics view. */
export function useSungLine(track: Track) {
  const offset = useLyricsPrefs((p) => p.songs[track.id]?.offset ?? 0);
  const lines = useLyricsOf(track).res.data?.synced;
  const i = usePlayer((s) => (lines ? activeLine(lines, s.position + 0.15 - offset) : -1));
  return { lines, i, offset };
}

/** How many of these words have started. Sleeps until the next one is near, and never long, as the song can jump. */
export function useSung(words: Word[], offset: number): number {
  const [sung, setSung] = useState(0);
  const clock = useContext(Clock);
  useEffect(() => {
    let nap = 0;
    const look = () => {
      const t = clock() + 0.05 - offset;
      setSung(words.filter((w) => w.time <= t).length);
      const next = words.find((w) => w.time > t);
      // Half the way each time, so it is on time at a faster speed too.
      nap = window.setTimeout(look, next ? Math.min(50, Math.max(4, (next.time - t) * 500)) : 50);
    };
    look();
    return () => clearTimeout(nap);
  }, [words, offset, clock]);
  return sung;
}

/** Each word brightens and rises over the time it's sung, so a held word lights up slowly. */
function SungWords({ line, end, offset }: { line: LyricLine; end: number; offset: number }) {
  const words = useMemo(() => wordsOf(line, end), [line, end]);
  const sung = useSung(words, offset);
  return <TimedWords words={words} sung={sung} />;
}

/** Words that light up over the time they're sung. A word held for long also swells. */
function TimedWords({ words, sung }: { words: Word[]; sung: number }) {
  return words.map((w, j) => {
    const text = w.text.trimEnd();
    const long = w.end - w.time;
    // The space stays outside the moving word, so the line wraps exactly as it does when it isn't sung.
    return (
      <Fragment key={j}>
        <span className={`w ${j < sung ? "on" : ""} ${j === sung - 1 ? "at" : ""} ${long >= 0.9 ? "held" : ""}`} style={{ "--d": `${Math.min(2.5, Math.max(0.18, long)).toFixed(2)}s` } as CSSProperties}>{text}</span>
        {w.text.slice(text.length)}
      </Fragment>
    );
  });
}

/** Shows its content, and for a moment the content it replaced, so one leaves while the other arrives. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const shown = useRef({ id, children });
  const [last, setLast] = useState<{ id: string; children: ReactNode } | null>(null);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { id, children };
    if (before.id !== id) setLast(before);
  });
  useEffect(() => {
    if (!last) return;
    const t = setTimeout(() => setLast(null), 380);
    return () => clearTimeout(t);
  }, [last]);
  return (
    <div className="swap">
      {last && last.id !== id && <div key={last.id} className="swap-out" aria-hidden="true">{last.children}</div>}
      <div key={id} className="swap-in">{children}</div>
    </div>
  );
}

/** Words with times: the source's own, or the line's time shared out by word length. */
export function wordsOf(l: LyricLine, end: number): Word[] {
  if (l.words?.length) return l.words;
  // Chinese and Japanese have no spaces, so there each character counts as a word.
  const parts = l.text.split(/(?<=\s|[\u3040-\u30ff\u3400-\u9fff])/);
  const span = Math.min(end - l.time, Math.max(1, parts.length * 0.45));
  const share = span / parts.reduce((n, p) => n + p.length + 2, 0);
  let time = l.time;
  return parts.map((text) => ({ text, time, end: (time += (text.length + 2) * share) }));
}

/** Timed pieces joined into whole words: some sources time each syllable. Chinese and Japanese stay as they are. */
export function spaced(words: Word[]): Word[] {
  const out: Word[] = [];
  for (const w of words) {
    const last = out[out.length - 1];
    if (last && !/\s$/.test(last.text) && !/^\s|[\u3040-\u30ff\u3400-\u9fff]/.test(w.text)) out[out.length - 1] = { ...last, text: last.text + w.text, end: w.end };
    else if (w.text.trim()) out.push(w);
  }
  return out;
}

const DEMO: LyricLine[] = ["We were young and wild", "Running through the city lights", "Chasing every little sound", "Never coming down"].map((text, i) => ({ text, time: i * 2.6 }));
const DEMO_LOOP = DEMO.length * 2.6 + 0.4;

/** A short line or two, sung over and over in the style and look you picked. The words are drawn by the player's own code. */
export function LyricsPreview() {
  const style = useLyricsPrefs((p) => p.style);
  const words = useLyricsPrefs((p) => p.words);
  const { lyricsMotion: motion, lyricsDim: dim } = useSettings();
  const shape = useLyricsLook();
  const box = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [clock] = useState(() => {
    const began = performance.now();
    return () => ((performance.now() - began) / 1000) % DEMO_LOOP;
  });
  useEffect(() => {
    const t = setInterval(() => setCur(activeLine(DEMO, clock() + 0.15)), 50);
    return () => clearInterval(t);
  }, [clock]);
  useEffect(() => {
    const line = box.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`);
    if (!line) return;
    glideTo(box.current!, line, cur, motion === "wave" ? 45 : 0);
  }, [cur, style, motion, shape]);
  return (
    <Clock.Provider value={clock}>
      <div className="lyr-preview" aria-hidden="true">
        {style !== "list" ? (
          <Stage mode={style} shape={shape} lines={DEMO} cur={cur} offset={0} />
        ) : (
          <div className={`lyrics synced mo-${motion} ${shape}`} ref={box}>
            <div className="lyrics-pad" />
            {DEMO.map((l, i) => (
              <div key={i} data-i={i} className={`lyric ${i === cur ? "now" : ""} ${dim === "blur" ? `far-${Math.min(4, Math.abs(i - cur))}` : ""}`}>
                {i === cur && words ? <SungWords line={l} end={l.time + 2.6} offset={0} /> : l.text}
              </div>
            ))}
            <div className="lyrics-pad" />
          </div>
        )}
      </div>
    </Clock.Provider>
  );
}

type StageProps = { mode: Exclude<LyricsStyle, "list">; shape: string; lines: LyricLine[]; cur: number; offset: number; sub?: string };

/** The styles that show a line or two at a time instead of the scrolling list. */
function Stage({ mode, shape, lines, cur, offset, sub }: StageProps) {
  const i = Math.max(0, cur);
  const line = lines[i];
  const next = lines.slice(i + 1).find((l) => l.text);
  const kinetic = isKinetic(mode);
  // A break: kinetic styles already show the next line, faintly.
  const at = kinetic && (cur < 0 || !line.text) ? lines.findIndex((l, k) => k >= i && l.text) : i;
  const words = useMemo(() => {
    if (kinetic) return at < 0 ? [] : spaced(wordsOf(lines[at], lines[at + 1]?.time ?? lines[at].time + 5));
    return line.text ? wordsOf(line, lines[i + 1]?.time ?? line.time + 5) : [];
  }, [lines, line, i, at, kinetic]);
  const sung = useSung(words, offset);
  const beatOn = useSettings((s) => s.beatLyrics);
  useBeat(".stage .st-now", beatOn, 0.03);
  const silent = cur < 0 || !line.text;
  let body: ReactNode;
  if (mode === "karaoke") {
    // Two lines share the screen; when both are sung, the next two take their place.
    const top = i - (i % 2);
    body = (
      <Swap id={`${top}`}>
        {[top, top + 1].filter((k) => lines[k]).map((k) => (
          <div key={k} className={`k-line ${k === i ? "st-now" : k < i ? "past" : ""}`}>
            {k === i && !silent ? <TimedWords words={words} sung={sung} /> : lines[k].text || "♪"}
          </div>
        ))}
      </Swap>
    );
  } else if (isKinetic(mode)) {
    body = <KineticStage key={mode} look={mode} id={`${at}${silent ? "w" : ""}`} words={words} sung={sung} waiting={silent} />;
  } else {
    body = (
      <Swap id={`${i}`}>
        <div className="k-line st-now">{silent ? "♪" : <TimedWords words={words} sung={sung} />}</div>
        {sub && <div className="lyr-sub now">{sub}</div>}
        {next && <div className="k-next">{next.text}</div>}
      </Swap>
    );
  }
  return (
    <div className={`stage st-${mode} ${shape}`} onClick={() => seek(Math.max(0, line.time + offset))}>
      {body}
      {mode !== "kinetic" && sub && <div className="lyr-sub now">{sub}</div>}
    </div>
  );
}

/** Write or fix lyrics. Ctrl+Enter stamps the line under the cursor with the playing time. */
function LyricsEditor({ track, start, hasCustom, close }: { track: Track; start: string; hasCustom: boolean; close: () => void }) {
  const [text, setText] = useState(start);
  const area = useRef<HTMLTextAreaElement>(null);
  const setCustom = useLyricsPrefs((s) => s.setCustom);
  const setSong = useLyricsPrefs((s) => s.setSong);
  const stamp = () => {
    const el = area.current;
    if (!el) return;
    const pos = usePlayer.getState().position;
    const v = el.value;
    const ls = v.lastIndexOf("\n", el.selectionStart - 1) + 1;
    let le = v.indexOf("\n", ls);
    if (le < 0) le = v.length;
    const line = v.slice(ls, le).replace(/^(\[\d+:\d+(?:[.:]\d+)?\])+/, "");
    const m = Math.floor(pos / 60);
    const ts = `[${String(m).padStart(2, "0")}:${(pos - m * 60).toFixed(2).padStart(5, "0")}]`;
    const next = v.slice(0, ls) + ts + line + v.slice(le);
    setText(next);
    // Move to the start of the next line, ready for the next stamp.
    const after = next.indexOf("\n", ls) + 1 || next.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(after, after);
    });
  };
  const save = () => {
    setCustom(track.id, text);
    setSong(track.id, { source: "custom", offset: 0 });
    toast("Your lyrics are saved");
    close();
  };
  return (
    <div className="lyr-wrap lyr-edit">
      <p className="lyr-note">
        Put each line on its own row. To time a line, play the song, click into the line and press Ctrl+Enter when it starts.
      </p>
      <textarea
        ref={area}
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            stamp();
          }
          if (e.key === "Escape") e.stopPropagation();
        }}
      />
      <div className="lyr-bar">
        <button className="btn" onClick={stamp}>Time this line</button>
        <button className="btn" onClick={() => toggle()}>Play / pause</button>
        <span style={{ flex: 1 }} />
        {hasCustom && (
          <button
            className="btn ghost"
            onClick={() => {
              setCustom(track.id, null);
              setSong(track.id, { source: "auto" });
              close();
            }}
          >
            Remove my version
          </button>
        )}
        <button className="btn ghost" onClick={close}>Cancel</button>
        <button className="btn primary" onClick={save}>Save</button>
      </div>
    </div>
  );
}
