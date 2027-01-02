// The panels: scenes, sound, lyrics, video, timer and look. Each opens from its own button, and has only what its name says.

import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { create } from "zustand";
import { setSleep, useSleep, useSpeed } from "../player/engine";
import { useSound } from "../player/sound";
import { hearing } from "../player/sounds";
import { BackPanel } from "./backPanel";
import { Part, Segs, type Choice } from "./controls";
import { IClock, IClose, ILyrics, IPalette, IPeople, IRain, ISettings, ISliders, IVideo } from "./icons";
import { LyricsFix, LyricsStylePanel } from "./lyrics";
import { LookExtras, LookPlayer, openSettings } from "./settings";
import { EffectPanel, EqPanel, MixPanel, MoodPanel } from "./sound";
import { DevicesPanel } from "./devices";
import { Face, FaceShade, ProfilePanel, useMe } from "./faces";
import { TogetherPanel, useAsked, useTogetherOn } from "./together";
import { useZen } from "../player/mood";
import { parseInvite } from "../lib/together";
import { VideoPanel } from "./video";

type Panel = { title: string; icon: typeof IClock; settings: Parameters<typeof openSettings>[0]; pages: Record<string, ComponentType> };
const PANELS = {
  moods: { title: "Scenes", icon: IRain, settings: "sound", pages: { Scenes: MoodPanel, "Mix your own": MixPanel } },
  sound: { title: "Sound", icon: ISliders, settings: "sound", pages: { Equaliser: EqPanel, Effects: EffectPanel } },
  lyrics: { title: "Lyrics", icon: ILyrics, settings: "lyrics", pages: { Style: LyricsStylePanel, "This song": LyricsFix } },
  video: { title: "Video", icon: IVideo, settings: "playback", pages: { Video: VideoPanel } },
  together: { title: "Listen together", icon: IPeople, settings: "online", pages: { "With friends": TogetherPanel, "My devices": DevicesPanel } },
  timer: { title: "Sleep timer", icon: IClock, settings: "playback", pages: { Timer: TimerPanel } },
  look: { title: "Look", icon: IPalette, settings: "look", pages: { Player: LookPlayer, Background: AppBack, Extras: LookExtras } },
} satisfies Record<string, Panel>;
export type BoardTab = keyof typeof PANELS;
export const useBoard = create<{ open: boolean; tab: BoardTab; from: Element | null; page: Partial<Record<BoardTab, string>> }>(() => ({ open: false, tab: "sound", from: null, page: {} }));
const inSight = (el: Element) => el.getClientRects().length > 0;
/** Opens a panel beside its button (`from`, or else the one in sight, which has its name in data-panel); if it's already up, it closes. */
export const showBoard = (tab: BoardTab, from?: Element) => useBoard.setState((d) => ({ open: !d.open || tab !== d.tab, tab, from: from ?? [...document.querySelectorAll(`[data-panel~="${tab}"]`)].find(inSight) ?? null }));

/** Shows a friend's invite, when a tapped link opened Kairos. */
export function openInvite(link: string) {
  if (!parseInvite(link)) return;
  useAsked.setState({ link });
  useZen.setState({ on: false });
  useBoard.setState({ open: false });
  showBoard("together");
  useBoard.setState((d) => ({ page: { ...d.page, together: "With friends" } }));
}

const EDGE = 10; // px it stays off the window's edges and its button
/** Puts the panel by its button: beside the strip the button is in, or else under or over it, wherever there's more room. */
function placeBy(el: HTMLElement, from: Element) {
  const { innerWidth: W, innerHeight: H } = window, top = parseFloat(getComputedStyle(el).getPropertyValue("--top-h")) + 4;
  const b = from.getBoundingClientRect(), strip = from.closest(".mq-tools, .mq-list")?.getBoundingClientRect();
  const within = (v: number, least: number, most: number) => Math.max(least, Math.min(v, most));
  el.style.maxHeight = "";
  const w = el.offsetWidth, x = b.left + b.width / 2;
  if (strip) {
    const right = strip.left < W / 2, most = H - top - EDGE;
    el.style.maxHeight = `${most}px`;
    Object.assign(el.style, { left: `${within(right ? strip.right + EDGE : strip.left - EDGE - w, EDGE, W - w - EDGE)}px`, top: `${within(b.top - 8, top, H - EDGE - Math.min(el.offsetHeight, most))}px`, bottom: "auto", transformOrigin: right ? "0 0" : "100% 20%" });
    return;
  }
  const under = H - b.bottom > b.top, left = within(x - w / 2, EDGE, W - w - EDGE);
  el.style.maxHeight = `${Math.min(680, (under ? H - b.bottom : b.top - top) - EDGE * 2)}px`;
  Object.assign(el.style, { left: `${left}px`, top: under ? `${b.bottom + EDGE}px` : "auto", bottom: under ? "auto" : `${H - b.top + EDGE}px`, transformOrigin: `${x - left}px ${under ? "0" : "100%"}` });
}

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

/** What each panel has on, in a word or two for under its button, or "". */
function useOn(tab: BoardTab): string {
  const s = useSound();
  const { rate } = useSpeed();
  const left = useSleepLeft();
  const friends = useTogetherOn();
  if (tab === "moods") return Object.keys(s.mix).length ? hearing(s).name ?? "Your mix" : "";
  if (tab === "sound") return rate !== 1 ? `${rate}×` : s.on ? s.preset : s.space !== "off" || s.tone !== "normal" ? "Effects" : "";
  return tab === "timer" ? left : tab === "together" ? friends : "";
}

const TIMES = [[15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 hour"], [90, "1½ hours"], ["end", "End of song"]] as const;

function TimerPanel() {
  const left = useSleepLeft();
  const { at, endOfSong } = useSleep();
  const [own, setOwn] = useState(20);
  const mins = at ? Math.max(1, Math.round((at - Date.now()) / 60_000)) : own;
  return (
    <div className="board-page">
      <div className={`timer ${left ? "on" : ""}`} role="status">
        <span className="dial" style={{ ["--part" as string]: endOfSong ? 1 : Math.min(1, mins / 180) }} aria-hidden="true"><span className="hm-disc"><i>{endOfSong ? <IClock size={26} /> : <><b>{mins}</b>min</>}</i></span></span>
        <div><b>{left || "No timer"}</b><span>{endOfSong ? "The music stops after this one" : left ? "until the music fades out" : "The music fades out and stops by itself"}</span></div>
        {left && <button className="btn" onClick={() => setSleep(null)}>Turn off</button>}
      </div>
      <div className="times"><Segs label="Stop the music after" list={TIMES as Choice<number | "end">} value={endOfSong ? "end" : null} set={setSleep} /></div>
      <Part title="Your own time">
        <div className="own-time">
          <label className="s-slide"><input type="range" min={5} max={180} step={5} value={own} aria-label="Minutes" style={{ ["--pct" as string]: `${((own - 5) / 175) * 100}%` }} onChange={(e) => setOwn(Number(e.target.value))} /><span>{own} min</span></label>
          <button className="btn" onClick={() => setSleep(own)}>Start</button>
        </div>
      </Part>
    </div>
  );
}

function AppBack() {
  return <div className="board-page"><BackPanel /></div>;
}

const PROFILE = "Your profile";
/** Your picture, in the header of the panel: opens your profile, and goes back. */
function MyFace({ open }: { open: boolean }) {
  const me = useMe();
  return <button className={`icon-btn my-face ${open ? "open" : ""}`} title={PROFILE} aria-label={PROFILE} aria-pressed={open} onClick={() => useBoard.setState((d) => ({ page: { ...d.page, together: open ? undefined : PROFILE } }))}><FaceShade /><Face who={me} size={30} /></button>;
}

export function Board() {
  const { open, tab, from, page } = useBoard();
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    // A click anywhere else closes it. Its own menus and questions don't count, and its button closes it by itself.
    const away = (e: PointerEvent) => !(e.target as Element).closest(".board, .menu, .toasts, dialog, [role=alertdialog], [data-panel]") && useBoard.setState({ open: false });
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    const place = () => (from?.isConnected && inSight(from) ? placeBy(el, from) : el.removeAttribute("style"));
    place();
    const seen = new ResizeObserver(place); // another page of it, or more opened up in it
    seen.observe(el);
    window.addEventListener("resize", place);
    return () => {
      seen.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [open, tab, from]);
  if (!open) return null;
  const { title, icon: Icon, settings, pages }: Panel = PANELS[tab];
  const profile = tab === "together" && page.together === PROFILE;
  const names = Object.keys(pages), now = profile ? PROFILE : names.find((n) => n === page[tab]) ?? names[0], Page = profile ? ProfilePanel : pages[now];
  const close = () => useBoard.setState({ open: false });
  return (
    <section ref={box} className={`board board-${tab}`} aria-label={title}>
      <header>
        <span className="hm-disc" aria-hidden="true"><i><Icon size={15} /></i></span>
        <h2>{title}</h2>
        {tab === "together" && <MyFace open={profile} />}
        <button className="icon-btn" title="All settings" aria-label="All settings" onClick={() => (close(), openSettings(settings))}><ISettings size={18} /></button>
        <button className="icon-btn" title="Close (Esc)" aria-label={`Close ${title}`} onClick={close}><IClose size={18} /></button>
      </header>
      {names.length > 1 && <nav className="board-pages"><Segs label={title} list={names.map((n) => [n, n] as const)} value={profile ? null : now} set={(n) => useBoard.setState({ page: { ...page, [tab]: n } })} /></nav>}
      <div className="board-body" key={tab + now}><Page /></div>
    </section>
  );
}

/** Opens one of the panels. It's lit while something in it is on, and with `label` it says what. */
export function PanelButton({ id, className, size, label }: { id: BoardTab; className: string; size: number; label?: boolean }) {
  const open = useBoard((d) => d.open && d.tab === id);
  const on = useOn(id);
  const { title, icon: Icon } = PANELS[id];
  return (
    <button className={`${className} ${open ? "open" : ""} ${on ? "on" : ""}`} title={on ? `${title}: ${on}` : title} aria-label={on ? `${title}: ${on}` : title} aria-expanded={open} data-panel={id} onClick={(e) => showBoard(id, e.currentTarget)}>
      <Icon size={size} />{label && <span>{on || (id === "timer" ? "Timer" : id === "together" ? "Together" : title)}</span>}
    </button>
  );
}
