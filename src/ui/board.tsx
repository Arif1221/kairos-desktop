// The control panel: sound, timer and look in one place, a click away from the bottom bar and the player.

import { useEffect, useState } from "react";
import { create } from "zustand";
import { setSleep, useSleep, useSpeed } from "../player/engine";
import { useSound } from "../player/sound";
import { type Values } from "../theme/settings";
import { Part, Pick, Segs, type Choice } from "./controls";
import { IClock, IClose, ILyrics, IPalette, IRain, ISettings, ISliders, IVideo, IWave } from "./icons";
import { LyricsPanel } from "./lyrics";
import { LookPanel, openSettings, THEMES } from "./settings";
import { EffectPanel, EqPanel, MoodPanel } from "./sound";
import { VideoPanel } from "./video";

const TABS = { moods: ["Moods", IRain, MoodPanel], eq: ["Equaliser", ISliders, EqPanel], effects: ["Effects", IWave, EffectPanel], lyrics: ["Lyrics", ILyrics, LyricsPanel], video: ["Video", IVideo, VideoPanel], timer: ["Timer", IClock, TimerPanel], look: ["Look", IPalette, Looks] } as const;
export type BoardTab = keyof typeof TABS;
export const useBoard = create<{ open: boolean; tab: BoardTab; aside: boolean }>(() => ({ open: false, tab: "moods", aside: false }));
/** Opens it at a page; the page that's already up closes it. Without one: where you left it. `aside` keeps it off the lyrics. */
export const showBoard = (tab?: BoardTab, aside = false) => useBoard.setState((d) => ({ open: !d.open || (!!tab && (tab !== d.tab || aside !== d.aside)), tab: tab ?? d.tab, aside }));

/** How long the sleep timer has left, in words, or "" when it's off. */
export function useSleepLeft(): string {
  const { at, endOfSong } = useSleep();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!at) return;
    const t = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, [at]);
  return endOfSong ? "End of song" : at ? `${Math.max(1, Math.round((at - Date.now()) / 60_000))} min` : "";
}

/** Which pages have something switched on. */
function useBusy(): Partial<Record<BoardTab, boolean>> {
  const s = useSound();
  const sleep = useSleep();
  const speed = useSpeed();
  return { moods: Object.keys(s.mix).length > 0, eq: s.on, effects: s.space !== "off" || s.tone !== "normal" || speed.rate !== 1, timer: !!sleep.at || sleep.endOfSong };
}

const TIMES = [[15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 hour"], [90, "1½ hours"], ["end", "End of song"]] as const;

function TimerPanel() {
  const left = useSleepLeft();
  const { endOfSong } = useSleep();
  const [own, setOwn] = useState(20);
  return (
    <div className="board-page">
      <div className={`timer ${left ? "on" : ""}`} role="status">
        <IClock size={30} />
        <div><b>{left || "No timer"}</b><span>{endOfSong ? "The music stops after this one" : left ? "until the music fades out" : "The music fades out and stops by itself"}</span></div>
        {left && <button className="btn" onClick={() => setSleep(null)}>Turn off</button>}
      </div>
      <Part title="Stop the music after"><div className="times"><Segs label="Stop the music after" list={TIMES as Choice<number | "end">} value={endOfSong ? "end" : null} set={setSleep} /></div></Part>
      <Part title="Your own time">
        <div className="own-time">
          <label className="s-slide"><input type="range" min={5} max={180} step={5} value={own} aria-label="Minutes" style={{ ["--pct" as string]: `${((own - 5) / 175) * 100}%` }} onChange={(e) => setOwn(Number(e.target.value))} /><span>{own} min</span></label>
          <button className="btn" onClick={() => setSleep(own)}>Start</button>
        </div>
      </Part>
    </div>
  );
}

function Looks() {
  return (
    <div className="board-page look-page">
      <Part title="Theme"><Pick of="theme" label="Theme" list={THEMES as [Values["theme"], string][]} /></Part>
      <LookPanel />
    </div>
  );
}

export function Board() {
  const { open, tab, aside } = useBoard();
  const busy = useBusy();
  useEffect(() => {
    if (!open) return;
    // A click on the page closes it. The player stays usable beside it, and its own menus and questions don't count.
    const away = (e: PointerEvent) => !(e.target as Element).closest(".board, .menu, .playerbar, .nowplaying, .sleeve, .titlebar, .toasts, [role=dialog], [role=alertdialog]") && useBoard.setState({ open: false });
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);
  if (!open) return null;
  const [, , Page] = TABS[tab];
  return (
    <section className={`board ${aside ? "aside" : ""}`} aria-label="Control panel">
      <header>
        <div className="board-tabs" role="tablist" aria-label="Control panel">
          {(Object.keys(TABS) as BoardTab[]).map((id) => {
            const [name, Icon] = TABS[id];
            return <button key={id} role="tab" aria-selected={id === tab} className={`${id === tab ? "on" : ""} ${busy[id] ? "busy" : ""}`} onClick={() => useBoard.setState({ tab: id })}><Icon size={19} /><span>{name}</span></button>;
          })}
        </div>
        <button className="icon-btn" title="All settings" aria-label="All settings" onClick={() => (useBoard.setState({ open: false }), openSettings(tab === "look" || tab === "lyrics" ? tab : tab === "timer" || tab === "video" ? "playback" : "sound"))}><ISettings size={18} /></button>
        <button className="icon-btn" title="Close (Esc)" aria-label="Close the control panel" onClick={() => useBoard.setState({ open: false })}><IClose size={18} /></button>
      </header>
      <div className="board-body" key={tab}><Page /></div>
    </section>
  );
}

/** Opens the control panel. It's lit while one of its pages has something on. */
export function BoardButton({ className, size }: { className: string; size: number }) {
  const open = useBoard((d) => d.open);
  const busy = useBusy();
  const left = useSleepLeft();
  const on = open || Object.values(busy).some(Boolean);
  return <button className={`${className} ${on ? "on" : ""}`} title={`Sound, lyrics, video, timer and look (E)${left ? `. Sleep timer: ${left}` : ""}`} aria-label="Control panel" aria-expanded={open} onClick={() => showBoard()}><ISliders size={size} /></button>;
}
