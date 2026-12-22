// Lyrics: where they come from, the scrolling list, the one-line styles and the editor.

import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { isLocalId } from "../library/localFiles";
import { usePlayer } from "../player/store";
import { audioElement, seek, toggle } from "../player/engine";
import { CHOICES, useSettings } from "../theme/settings";
import { useAsync } from "../lib/useAsync";
import { activeLine, lrclib, netease, parseLrc, toLrc, translateLines, type LyricLine, type Lyrics, type SourceId, type Word } from "../lib/lyrics";
import { hash, useLyricsPrefs, type LyricsStyle } from "../lib/lyricsPrefs";
import { yt } from "../yt/client";
import { plainLyrics } from "../yt/music";
import type { Track } from "../yt/types";
import { toast } from "./toast";
import { useMenu } from "./common";
import { useBeat } from "./effects";
import { isKinetic, KINETIC, KineticStage } from "./kinetic";
import { CLUSTERS } from "./lyricsWords";

export const MODES: [LyricsStyle, string][] = [
  ["list", "Scroll"],
  ["kinetic", "Big words"],
  ["karaoke", "Karaoke"],
  ["spotlight", "Spotlight"],
  ["word", "One word"],
  ["type", "Typewriter"],
  ["bounce", "Bounce"],
  ...(Object.entries(KINETIC) as [LyricsStyle, string][]),
];
export const NOW_SIZES = { same: "Same", bit: "A bit bigger", big: "Bigger", huge: "Huge" } as const;
export const WORD_MOTIONS = { rise: "Rise", sweep: "Sweep", pop: "Pop", glow: "Glow", fade: "Fade" } as const;
export const DIMS = { bright: "Bright", soft: "Soft", faint: "Faint", blur: "Blurred" } as const;
/** The class names that carry the lyrics look, for the player and the sample in Settings. */
export const useLyricsLook = () =>
  useSettings((s) => `size-${s.lyricsSize} al-${s.lyricsAlign} sp-${s.lyricsSpacing} now-${s.lyricsNow} word-${s.lyricsWord} dim-${s.lyricsDim}`);
export const MOTIONS = { grow: "Grow", wave: "Wave", slide: "Slide", glow: "Glow", fade: "Fade" } as const;

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="lyr-row"><span className="lyr-label">{label}</span>{children}</div>
);

const SOURCES: [SourceId, string][] = [
  ["auto", "Best match"],
  ["lrclib", "LRCLIB"],
  ["netease", "NetEase"],
  ["youtube", "YouTube Music"],
  ["custom", "Your lyrics"],
];

function fromText(text: string, source: string): Lyrics {
  const synced = parseLrc(text);
  return synced.length ? { synced, plain: null, source } : { synced: null, plain: text, source };
}

async function ytPlain(t: Track): Promise<Lyrics | null> {
  const plain = await plainLyrics(await yt(), t.id);
  return plain ? { synced: null, plain, source: "YouTube Music" } : null;
}

export async function loadLyrics(t: Track, source: SourceId, custom: string | undefined, words: boolean): Promise<Lyrics | null> {
  if (source === "custom") return custom ? fromText(custom, "your edit") : null;
  if (source === "lrclib") return lrclib(t);
  if (source === "netease") return netease(t);
  if (source === "youtube") return isLocalId(t.id) ? null : ytPlain(t);
  if (custom) return fromText(custom, "your edit");
  // Best match: both timed sources at once; word timing wins when it is wanted.
  // Some networks can't reach NetEase and only find out after 20 s, so it gets a limit.
  const { fromLrclib, fromNetease, fromYoutube } = useSettings.getState();
  const late = fromNetease ? netease(t).catch(() => null) : null;
  const lr = fromLrclib ? await lrclib(t).catch(() => null) : null;
  if (lr?.synced && !words) return lr;
  const ne = await Promise.race([late, new Promise<null>((done) => setTimeout(done, lr?.synced ? 1500 : 5000, null))]);
  const neWords = !!ne?.synced?.some((l) => l.words);
  if (words && neWords) return ne;
  if (lr?.synced) return lr;
  if (ne?.synced) return ne;
  return (isLocalId(t.id) || !fromYoutube ? null : await ytPlain(t)) ?? lr ?? ne;
}

// A spring that never overshoots, as in the Android app.
const SPRING = `linear(${Array.from({ length: 25 }, (_, i) => (1 - (1 + (i / 24) * 10.5) * Math.exp((-i / 24) * 10.5)).toFixed(4))})`;

/** Where the list has to scroll to for this line to sit in the middle. */
const middle = (list: HTMLElement, line: HTMLElement) => line.offsetTop - list.offsetTop - (list.clientHeight - line.offsetHeight) / 2;

/** The list jumps to the line at once, and every line glides over from where it was, each a little after the one above it. */
function waveTo(list: HTMLElement, line: HTMLElement, cur: number) {
  const from = list.scrollTop;
  list.scrollTop = middle(list, line);
  const moved = list.scrollTop - from;
  if (Math.abs(moved) < 1) return;
  const top = list.scrollTop - Math.abs(moved) - 100;
  const bottom = list.scrollTop + list.clientHeight + Math.abs(moved) + 100;
  let i = 0;
  for (const el of list.children as HTMLCollectionOf<HTMLElement>) {
    if (el.dataset.i) i = Number(el.dataset.i);
    const y = el.offsetTop - list.offsetTop;
    if (y + el.offsetHeight < top || y > bottom) continue;
    const behind = moved > 0 ? i - cur : cur - i;
    // "add": a new line while the last wave still moves carries on from where each line is.
    el.animate([{ translate: `0 ${moved}px` }, { translate: "0 0" }], { duration: 1000, delay: Math.min(10, Math.max(0, behind)) * 45, easing: SPRING, fill: "backwards", composite: "add" });
  }
}

function useExtraLines(key: string, texts: string[] | null) {
  const { extra, to } = useLyricsPrefs();
  return useAsync(extra !== "off" && texts?.length ? `tr:${key}:${to}` : null, () => translateLines(texts ?? [], to));
}

export function LyricsView({ track, focus, tools }: { track: Track; focus: boolean; tools: boolean }) {
  const prefs = useLyricsPrefs();
  const pref = prefs.songs[track.id] ?? {};
  const source = pref.source ?? "auto";
  const offset = pref.offset ?? 0;
  const custom = prefs.custom[track.id];
  const from = useSettings((s) => [s.fromLrclib, s.fromNetease, s.fromYoutube].map(Number).join(""));
  const follow = useSettings((s) => s.lyricsFollow);
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}${from}`;
  const res = useAsync(`lyrics:${key}`, () => loadLyrics(track, source, custom, prefs.words));
  const size = useSettings((s) => s.lyricsSize);
  const align = useSettings((s) => s.lyricsAlign);
  const motion = useSettings((s) => s.lyricsMotion);
  const nowSize = useSettings((s) => s.lyricsNow);
  const wordMotion = useSettings((s) => s.lyricsWord);
  const dim = useSettings((s) => s.lyricsDim);
  const shape = useLyricsLook();
  const beatOn = useSettings((s) => s.beatLyrics);
  const showMenu = useMenu((s) => s.show);
  const [editing, setEditing] = useState(false);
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
    if (placed.current && motion === "wave") waveTo(box.current!, el, cur);
    else el.scrollIntoView({ block: "center", behavior: placed.current ? "smooth" : "instant" });
    placed.current = true;
  }, [cur, focus, tools, size, nowSize, motion, follow]);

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
  const reading = useRef(0);
  const read = () => {
    // Reading ahead: the list stops following, and blurred lines turn sharp, for 4 s.
    userScrolled.current = Date.now();
    box.current!.dataset.reading = "";
    clearTimeout(reading.current);
    reading.current = window.setTimeout(() => delete box.current?.dataset.reading, 4000);
  };
  const shift = (d: number) => prefs.setSong(track.id, { offset: Math.round((offset + d) * 10) / 10 });

  const s = useSettings.getState();
  const bar = (
    <div className="lyr-panel">
      <Row label="Style">
        {MODES.map(([id, label]) => (
          <button key={id} className={`pill sm ${prefs.style === id ? "on" : ""}`} aria-pressed={prefs.style === id} disabled={!lines && id !== "list"} onClick={() => prefs.set({ style: id })}>
            {label}
          </button>
        ))}
      </Row>
      <Row label="Look">
        <span className="seg small" role="group" aria-label="Alignment">
          {(["left", "center", "right"] as const).map((a) => (
            <button key={a} className={align === a ? "on" : ""} aria-pressed={align === a} title={a === "left" ? "Align left" : a === "center" ? "Centre" : "Align right"} onClick={() => s.set({ lyricsAlign: a })}>
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={a === "left" ? "M2 3h12M2 8h7M2 13h10" : a === "center" ? "M2 3h12M4.5 8h7M3 13h10" : "M2 3h12M7 8h7M4 13h10"} /></svg>
            </button>
          ))}
        </span>
        <span className="seg small" role="group" aria-label="Size">
          {CHOICES.lyricsSize.map((z) => (
            <button key={z} className={size === z ? "on" : ""} aria-pressed={size === z} onClick={() => s.set({ lyricsSize: z })}>{z.toUpperCase()}</button>
          ))}
        </span>
        {lines && prefs.style === "list" && (
          <span className="seg small" role="group" aria-label="Animation">
            {CHOICES.lyricsMotion.map((m) => (
              <button key={m} className={motion === m ? "on" : ""} aria-pressed={motion === m} onClick={() => s.set({ lyricsMotion: m })}>{MOTIONS[m]}</button>
            ))}
          </span>
        )}
      </Row>
      {lines && prefs.style === "list" && (
        <Row label="Sung line">
          <span className="seg small" role="group" aria-label="Size of the sung line">
            {CHOICES.lyricsNow.map((n) => (
              <button key={n} className={nowSize === n ? "on" : ""} aria-pressed={nowSize === n} onClick={() => s.set({ lyricsNow: n })}>{NOW_SIZES[n]}</button>
            ))}
          </span>
          {prefs.words && (
            <span className="seg small" role="group" aria-label="Word animation">
              {CHOICES.lyricsWord.map((w) => (
                <button key={w} className={wordMotion === w ? "on" : ""} aria-pressed={wordMotion === w} onClick={() => s.set({ lyricsWord: w })}>{WORD_MOTIONS[w]}</button>
              ))}
            </span>
          )}
          <button className={`pill sm ${prefs.words ? "on" : ""}`} aria-pressed={prefs.words} onClick={() => prefs.set({ words: !prefs.words })}>Word by word</button>
        </Row>
      )}
      <Row label="Words">
        <button
          className="pill sm"
          onClick={(e) =>
            showMenu(e, SOURCES.filter(([id]) => id !== "custom" || custom).map(([id, label]) => ({
              label: `${id === source ? "✓ " : ""}${label}`,
              onClick: () => prefs.setSong(track.id, { source: id }),
            })))
          }
        >
          From: {SOURCES.find(([id]) => id === source)?.[1]}
        </button>
        {lines && (
          <span className="lyr-timing" title="Lyrics early or late? Move them here.">
            <button className="pill sm" onClick={() => shift(-0.5)} aria-label="Show lyrics earlier">−</button>
            <button className="lyr-shift" title="Back to in time" onClick={() => shift(-offset)}>{offset === 0 ? "In time" : `${offset > 0 ? "+" : ""}${offset.toFixed(1)} s`}</button>
            <button className="pill sm" onClick={() => shift(0.5)} aria-label="Show lyrics later">+</button>
          </span>
        )}
        <button className={`pill sm ${prefs.extra === "translate" ? "on" : ""}`} onClick={() => prefs.set({ extra: prefs.extra === "translate" ? "off" : "translate" })}>Translate</button>
        <button className={`pill sm ${prefs.extra === "romanize" ? "on" : ""}`} onClick={() => prefs.set({ extra: prefs.extra === "romanize" ? "off" : "romanize" })}>Romanize</button>
        <button className="pill sm" onClick={() => setEditing(true)}>Edit</button>
      </Row>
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
  if (res.loading && !res.data) return <div className="lyr-wrap">{tools && bar}<div className="lyrics-msg">Looking for lyrics…</div></div>;
  if (!res.data) {
    return (
      <div className="lyr-wrap">
        {bar}
        <div className="lyrics-msg">
          No lyrics found{source === "auto" ? "" : ` on ${SOURCES.find(([id]) => id === source)?.[1]}`}. Try another source, or add them with Edit.
        </div>
      </div>
    );
  }
  if (!lines) {
    return (
      <div className="lyr-wrap">
        {tools && bar}
        {extraNote && <div className="lyr-note">{extraNote}</div>}
        <div className={`lyrics plain ${shape}`} ref={box}>
          {plainLines?.map((l, i) => (
            <p key={i}>
              {l || "\u00a0"}
              {l && sub(i) && <span className="lyr-sub">{sub(i)}</span>}
            </p>
          ))}
          <div className="lyrics-source">Lyrics from {res.data.source}</div>
        </div>
      </div>
    );
  }
  if (prefs.style !== "list") {
    return (
      <div className="lyr-wrap">
        {tools && bar}
        {extraNote && <div className="lyr-note">{extraNote}</div>}
        <Stage mode={prefs.style} shape={shape} lines={lines} cur={cur} offset={offset} sub={cur >= 0 && lines[cur].text ? sub(cur) : undefined} />
      </div>
    );
  }
  return (
    <div className="lyr-wrap">
      {tools && bar}
      {extraNote && <div className="lyr-note">{extraNote}</div>}
      <div className={`lyrics synced mo-${motion} ${shape} ${settled ? "" : "opening"}`} ref={box} onWheel={read}>
        <div className="lyrics-pad">{lines[0].time > 3 && cur < 0 && <Dots start={0} end={lines[0].time + offset} />}</div>
        {lines.map((l, i) => {
          const now = i === cur;
          const extraLine = l.text ? sub(i) : undefined;
          return (
            <Fragment key={i}>
            <button
              data-i={i}
              className={`lyric ${now ? "now" : ""} ${l.text ? "" : "gap"} ${dim === "blur" ? `far-${Math.min(4, Math.abs(i - cur))}` : ""}`}
              onClick={() => seek(Math.max(0, l.time + offset))}
            >
              {now && prefs.words && l.text ? <SungWords line={l} end={lines[i + 1]?.time ?? l.time + 5} offset={offset} /> : l.text || (now ? <Dots start={l.time + offset} end={(lines[i + 1]?.time ?? l.time + 5) + offset} /> : "♪")}
            </button>
            {extraLine && <div className={`lyr-sub ${now ? "now" : ""}`}>{extraLine}</div>}
            </Fragment>
          );
        })}
        <div className="lyrics-pad" />
        <div className="lyrics-source">
          Lyrics from {res.data.source}
          {lines.some((l) => l.words) ? " · word by word" : ""} · click a line to jump there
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

/** The song's timed lines and the one being sung, for things outside the lyrics view. */
export function useSungLine(track: Track) {
  const prefs = useLyricsPrefs();
  const pref = prefs.songs[track.id] ?? {};
  const source = pref.source ?? "auto";
  const custom = prefs.custom[track.id];
  const offset = pref.offset ?? 0;
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}`;
  const lines = useAsync(`lyrics:${key}`, () => loadLyrics(track, source, custom, prefs.words)).data?.synced;
  const i = usePlayer((s) => (lines ? activeLine(lines, s.position + 0.15 - offset) : -1));
  return { lines, i, offset };
}

/** How many of these words have started. Reads the clock every frame, but redraws only when a word starts. */
export function useSung(words: Word[], offset: number): number {
  const [sung, setSung] = useState(0);
  const clock = useContext(Clock);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      const t = clock() + 0.05 - offset;
      setSung(words.filter((w) => w.time <= t).length);
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [words, offset, clock]);
  return sung;
}

/** Each word brightens and rises over the time it's sung, so a held word lights up slowly. */
function SungWords({ line, end, offset }: { line: LyricLine; end: number; offset: number }) {
  const words = useMemo(() => wordsOf(line, end), [line, end]);
  const sung = useSung(words, offset);
  return words.map((w, j) => {
    const text = w.text.trimEnd();
    // The space stays outside the moving word, so the line wraps exactly as it does when it isn't sung.
    return (
      <Fragment key={j}>
        <span className={`w ${j < sung ? "on" : ""} ${j === sung - 1 ? "at" : ""}`} style={{ "--d": `${Math.min(1.2, Math.max(0.18, w.end - w.time)).toFixed(2)}s` } as CSSProperties}>{text}</span>
        {w.text.slice(text.length)}
      </Fragment>
    );
  });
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

/** The words split into letters, each with its share of the word's time. Keeps joined letters (Hindi, emoji) whole. */
function lettersOf(words: Word[]): Word[] {
  return words.flatMap((w) => {
    const parts = [...CLUSTERS.segment(w.text)];
    const step = Math.min(0.5, Math.max(0, w.end - w.time)) / Math.max(1, parts.length);
    return parts.map((p, i) => ({ time: w.time + i * step, end: w.time + (i + 1) * step, text: p.segment }));
  });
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
    if (motion === "wave") waveTo(box.current!, line, cur);
    else box.current!.scrollTo({ top: middle(box.current!, line), behavior: "smooth" });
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
    const w = line.text ? wordsOf(line, lines[i + 1]?.time ?? line.time + 5) : [];
    return mode === "type" ? lettersOf(w) : w;
  }, [lines, line, i, mode, at, kinetic]);
  const sung = useSung(words, offset);
  const beatOn = useSettings((s) => s.beatLyrics);
  useBeat(".stage .st-now", beatOn, 0.03);
  const silent = cur < 0 || !line.text;
  const note = <span className="kw on">♪</span>;
  const each = (cls: string) => words.map((w, j) => <span key={j} className={`${cls} ${j < sung ? "on" : ""}`}>{w.text}</span>);

  let body: ReactNode;
  if (mode === "karaoke") {
    // Two lines share the screen; when both are sung, the next two take their place.
    const top = i - (i % 2);
    body = (
      <div key={top} className="st-pair">
        {[top, top + 1].filter((k) => lines[k]).map((k) => (
          <div key={k} className={`k-line ${k === i ? "st-now" : ""}`}>
            {k === i && !silent ? each("sing") : <span className={`sing ${k < i ? "on" : ""}`}>{lines[k].text || "♪"}</span>}
          </div>
        ))}
      </div>
    );
  } else if (mode === "spotlight") {
    body = (
      <>
        <div className="st-side">{lines[i - 1]?.text || "\u00a0"}</div>
        <div key={i} className="k-line st-now st-rise">{silent ? "♪" : line.text}</div>
        {sub && <div className="lyr-sub now">{sub}</div>}
        <div className="st-side">{lines[i + 1]?.text || "\u00a0"}</div>
      </>
    );
  } else if (mode === "word") {
    const at = Math.max(0, sung - 1);
    body = <div key={`${i}:${at}`} className="k-line st-one st-now">{silent || !sung ? "♪" : words[at]?.text}</div>;
  } else if (mode === "type") {
    body = <div className="k-line st-type st-now">{silent ? note : words.slice(0, sung).map((w) => w.text).join("")}<i className="caret" /></div>;
  } else if (isKinetic(mode)) {
    body = <KineticStage key={mode} look={mode} id={`${at}${silent ? "w" : ""}`} words={words} sung={sung} waiting={silent} />;
  } else if (mode === "bounce") {
    let n = 0;
    body = (
      <div key={i} className="k-line st-now">
        {silent ? note : line.text.split(/(?<=\s)/).map((word, j) => (
          <span key={j} className="st-word">
            {[...CLUSTERS.segment(word)].map((c) => <span key={c.index} className="st-letter" style={{ animationDelay: `${Math.min(n++, 40) * 16}ms` }}>{c.segment}</span>)}
          </span>
        ))}
      </div>
    );
  } else {
    body = <div key={i} className="k-line st-now st-enter">{silent ? note : each("kw")}</div>;
  }
  return (
    <div className={`stage st-${mode} ${shape}`} onClick={() => seek(Math.max(0, line.time + offset))}>
      {body}
      {mode !== "spotlight" && sub && <div className="lyr-sub now">{sub}</div>}
      {(mode === "kinetic" || mode === "type" || mode === "bounce") && next && <div className="k-next">{next.text}</div>}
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
