// The frame around the pages: sidebar, top bar, player bar and the Now Playing view.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { isLocalId } from "../library/localFiles";
import { useCutOff } from "../lib/online";
import { skipUpdate, useUpdate } from "../lib/updates";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { usePlayer } from "../player/store";
import { next, prev, retryVideo, setVideoMode, shownVideo, toggle, useVideo } from "../player/engine";
import { useLibrary } from "../library/store";
import { lite, motionOf, layoutOf, useSettings } from "../theme/settings";
import { time } from "../lib/format";
import { picture } from "../lib/picture";
import { yt } from "../yt/client";
import { suggestions } from "../yt/music";
import type { Track } from "../yt/types";
import { openPanel, toggleSide } from "./aside";
import { useFull, useNav, usePanel, useSide } from "./nav";
import { toast, useToasts } from "./toast";
import { AddButton, Art, Artists, LikeButton, trackMenu, useMenu } from "./common";
import { Cover, Visualiser } from "./effects";
import { nameSize, Soft } from "./marquee";
import { LyricsView, spaced, useSung, useSungLine, wordsOf } from "./lyrics";
import { QueueView } from "./queue";
import { Seek } from "./seek";
import { miniPlayer } from "../widget/host";
import { NetPill, NextUp, SongTrouble } from "./states";
import { ZenSwitch } from "./zen";
import { PanelButton as Panel, showBoard } from "./board";
import { openSettings, UpdateSteps } from "./settings";
import { drawnOf } from "./backdrop";
import { isPic } from "./picArt";
import { pickVideo } from "./sheets";
import { VideoView } from "./video";
import {
  IInfo, IMini, IBack, IClose, IDown, IExpand, IForward, ILyrics, IMute, INext, IPause, IPlay,
  IMusic, IPrev, IQueue, IMore, IRepeat, IRepeatOne, ISearch, IShuffle, IVideo, IVideoOff, IVolume,
} from "./icons";

const win = () => {
  try {
    return getCurrentWindow();
  } catch {
    return null; // running in a plain browser during development
  }
};
/**
 * For empty parts of the header: they move the window, and a double click makes it big or small again (Tauri does both).
 * In full screen there is nothing to move, and a double click leaves it.
 */
export function useGrip() {
  const full = useFull((f) => f.on);
  return full ? { onDoubleClick: (e: MouseEvent) => e.target === e.currentTarget && useFull.setState({ on: false }) } : { "data-tauri-drag-region": true };
}
const Drag = () => <div className="drag" {...useGrip()} />;

/** The window's buttons (it has no Windows frame), at the end of the header row. In full screen, a bar at the top edge. */
let night: "dark" | "black" = "dark"; // the dark one you came from
function turnTheme() {
  const now = document.documentElement.dataset.theme;
  if (now === "dark" || now === "black") night = now;
  useSettings.getState().set({ theme: now === "light" ? night : "light" });
}

/** While a song plays and nothing moves for a few seconds, the player keeps only what you look at. nowplaying.css hides the rest by `data-rest`. */
function useRest() {
  const playing = usePlayer((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    const root = document.documentElement;
    let timer = 0;
    const wake = () => {
      delete root.dataset.rest;
      clearTimeout(timer);
      timer = window.setTimeout(rest, 3000);
    };
    // Not while you're on one of them, by pointer or keyboard, or have a panel or menu open.
    const rest = () => (document.querySelector(".board, .menu, dialog[open], :is(.mq-tools, .mq-tabs, .lyr-tools, .np-head, .np-dock, .mq-row-play, .titlebar):hover, .app.now :focus-visible") ? wake() : (root.dataset.rest = ""));
    const seen = ["pointermove", "pointerdown", "wheel", "keydown"];
    wake();
    for (const e of seen) window.addEventListener(e, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      delete root.dataset.rest;
      for (const e of seen) window.removeEventListener(e, wake);
    };
  }, [playing]);
}

export function TitleBar() {
  const full = useFull((f) => f.on);
  const album = useSettings((s) => s.albumBack);
  const back = useSettings((s) => s.backOn);
  const black = useSettings((s) => s.theme === "black");
  const silk = useSettings((s) => s.backOn && s.theme !== "black" && s.back !== "cover" && s.back !== "mine");
  const easy = useSettings(lite);
  return (
    <div className="titlebar">
      <span className="titlebar-name" {...useGrip()}>
        Kairos Music
      </span>
      <ZenSwitch />
      <button className="wbtn theme-btn" aria-label="Light or dark" title="Light or dark" onDoubleClick={(e) => e.stopPropagation()} onClick={turnTheme}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="moon" d="M20.500 14.200A8.700 8.700 0 1 1 9.800 3.500a7 7 0 0 0 10.700 10.700z" /><g className="sun"><circle cx="12" cy="12" r="4.200" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" /></g></svg>
      </button>
      <button className={`wbtn dye ${back && !black ? "on" : ""}`} aria-label="Background" aria-pressed={back} disabled={black} title={black ? "The Pure black theme has no background" : back ? "Turn the background off" : "Turn the background on"} onDoubleClick={(e) => e.stopPropagation()} onClick={() => useSettings.getState().set({ backOn: !back })}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4.500" width="18" height="15" rx="3" /><path d="m3.500 16.500 5-5 4.500 4.500 2.500-2.500 5 4.500" />{!back && <path d="M3 2.500 21 21.500" />}</svg>
      </button>
      <button className={`wbtn dye ${album && silk ? "on" : ""}`} aria-label="Album colours in the background" aria-pressed={album} disabled={!silk} title={!back ? "Turn the background on first" : !silk ? "Album colours are for the Silk backgrounds" : album ? "The background has the album's colours" : "The background has its own colours"} onDoubleClick={(e) => e.stopPropagation()} onClick={() => useSettings.getState().set({ albumBack: !album })}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 2.500c3.800 4.500 6.500 7.900 6.500 11.700a6.500 6.500 0 0 1-13 0c0-3.800 2.700-7.200 6.500-11.700z" /></svg>
      </button>
      <button className={`wbtn dye ${easy ? "on" : ""}`} aria-label="Performance mode" aria-pressed={easy} title={easy ? "Performance mode is on: nothing moves by itself" : "Performance mode: a lighter app, with nothing moving by itself"} onDoubleClick={(e) => e.stopPropagation()} onClick={() => useSettings.getState().set({ perf: easy ? "off" : "on" })}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z" /></svg>
      </button>
      <button className="wbtn" aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen (F11)" : "Full screen (F11)"} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => (e.currentTarget.blur(), useFull.setState({ on: !full }))}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
          <path d={full ? "M4.5 1v3.5H1M7.5 1v3.5H11M4.5 11V7.5H1M7.5 11V7.5H11" : "M1 4V1h3M8 1h3v3M11 8v3H8M4 11H1V8"} />
        </svg>
      </button>
      <button className="wbtn" aria-label="Minimise" onClick={(e) => (e.currentTarget.blur(), win()?.minimize())}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6h10" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
      {!full && <button className="wbtn" aria-label="Maximise" onClick={(e) => (e.currentTarget.blur(), win()?.toggleMaximize())}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>}
      <button className="wbtn close" aria-label="Close" onClick={() => win()?.close()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
    </div>
  );
}

export function TopBar() {
  const grip = useGrip();
  const { back, forward, go, index, stack } = useNav();
  const route = stack[index];
  const [q, setQ] = useState(route.name === "search" ? route.q : "");
  const [hints, setHints] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setQ(route.name === "search" ? route.q : "");
  }, [route]);
  useEffect(() => {
    // Ask for suggestions once typing pauses for a moment.
    const text = q.trim();
    if (!open || text.length < 2) return setHints([]);
    let live = true;
    const t = setTimeout(async () => {
      try {
        const list = await suggestions(await yt(), text);
        if (live) setHints(list);
      } catch {
        if (live) setHints([]);
      }
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, open]);
  const run = (text: string) => {
    setOpen(false);
    setQ(text);
    if (text.trim()) go({ name: "search", q: text.trim() });
  };
  return (
    <div className="topbar" {...grip}>
      <button className="icon-btn round" aria-label="Back" disabled={index === 0} onClick={back}>
        <IBack />
      </button>
      <button className="icon-btn round" aria-label="Forward" disabled={index >= stack.length - 1} onClick={forward}>
        <IForward />
      </button>
      <form
        className="search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          run(q);
        }}
      >
        <ISearch size={18} />
        <input
          id="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search songs, albums, artists"
          autoComplete="off"
          spellCheck={false}
          aria-controls="search-hints"
          aria-expanded={open && hints.length > 0}
        />
        <kbd>Ctrl K</kbd>
        {open && hints.length > 0 && (
          <div className="search-hints" id="search-hints" role="listbox" aria-label="Suggestions">
            {hints.map((h) => (
              <button key={h} type="button" role="option" aria-selected={false} className="hint" onMouseDown={(e) => e.preventDefault()} onClick={() => run(h)}>
                <ISearch size={16} /> {h}
              </button>
            ))}
          </div>
        )}
      </form>
      <NetPill />
    </div>
  );
}

function Transport({ big = false }: { big?: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const { toggleShuffle, cycleRepeat } = usePlayer.getState();
  const none = usePlayer((s) => !s.queue.length);
  const finding = usePlayer((s) => s.finding);
  const cut = useCutOff();
  const goesOn = useSettings((s) => s.autoplay) && !cut;
  const last = usePlayer((s) => s.index >= s.queue.length - 1 && s.repeat !== "all" && !s.radio) && !goesOn;
  return (
    <div className={`transport ${big ? "big" : ""}`}>
      <button className={`icon-btn ${shuffle ? "on" : ""}`} title="Shuffle" aria-pressed={shuffle} disabled={none} onClick={toggleShuffle}>
        <IShuffle size={18} />
      </button>
      <button className="icon-btn" title="Previous (Shift+←)" disabled={none} onClick={prev}>
        <IPrev size={big ? 26 : 22} />
      </button>
      <button className={`play-btn ${buffering || finding ? "busy" : ""}`} title={playing ? "Pause (Space)" : "Play (Space)"} onClick={toggle}>
        {playing ? <IPause size={big ? 30 : 22} /> : <IPlay size={big ? 30 : 22} />}
      </button>
      <button className={`icon-btn ${last ? "last" : ""}`} title={last ? "This is the last song" : "Next (Shift+→)"} disabled={none} onClick={next}>
        <INext size={big ? 26 : 22} />
      </button>
      <button
        className={`icon-btn ${repeat !== "off" ? "on" : ""}`}
        title={repeat === "off" ? "Repeat off" : repeat === "all" ? "Repeat all" : "Repeat one"}
        disabled={none}
        onClick={cycleRepeat}
      >
        {repeat === "one" ? <IRepeatOne size={18} /> : <IRepeat size={18} />}
      </button>
    </div>
  );
}

function Volume() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const { setVolume, toggleMute } = usePlayer.getState();
  const v = muted ? 0 : volume;
  return (
    <div className="volume">
      <button className="icon-btn" title={muted ? "Unmute (M)" : "Mute (M)"} onClick={toggleMute}>
        {v === 0 ? <IMute size={18} /> : <IVolume size={18} />}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={v}
        aria-label="Volume"
        style={{ ["--pct" as string]: `${v * 100}%` }}
        onChange={(e) => setVolume(Number(e.target.value))}
      />
    </div>
  );
}

export function PlayerBar() {
  const track = usePlayer((s) => s.queue[s.index]);
  const nowOpen = usePlayer((s) => s.nowOpen);
  const panel = usePlayer((s) => s.panel);
  const patch = usePlayer((s) => s.patch);
  const showMenu = useMenu((s) => s.show);
  const heard = useLibrary((s) => s.history.length + s.liked.length > 0);
  const grip = useGrip();
  const top = useSettings((s) => s.template === "studio"); // it is the window's header there
  const side = useSide((s) => s.open);
  const lit = (id: "lyrics" | "queue") => (nowOpen ? panel === id : side === id);
  const toggleNow = () => {
    usePanel.setState({ shown: false });
    patch({ nowOpen: !nowOpen });
  };
  return (
    <footer className="playerbar" {...(top && grip)}>
      <div className="pb-left">
        {track ? (
          <>
            <button className="pb-art" title="Open Now Playing" onClick={toggleNow}>
              <Art src={track.thumb} />
            </button>
            <div className="t-text" onContextMenu={(e) => showMenu(e, trackMenu(track))}>
              <div className="t-title" title={track.title}>
                {track.title}
              </div>
              <Artists list={track.artists} className="t-artists" />
            </div>
            <LikeButton track={track} />
            <AddButton track={track} className="icon-btn pb-add" size={18} />
          </>
        ) : (
          <>
            <span className="pb-art"><span className="art"><IMusic size={24} /></span></span>
            <div className="t-text"><div className="t-title">Nothing playing</div><div className="t-artists">{heard ? "Press play to carry on" : "Pick a song to start"}</div></div>
          </>
        )}
      </div>
      <div className="pb-center">
        <Transport />
        <Seek />
      </div>
      <div className="pb-right">
        <button className={`icon-btn ${lit("lyrics") ? "on" : ""}`} title="Lyrics (L)" disabled={!track} onClick={() => openPanel("lyrics")}>
          <ILyrics size={18} />
        </button>
        <button className={`icon-btn ${lit("queue") ? "on" : ""}`} title="Queue" disabled={!track} onClick={() => openPanel("queue")}>
          <IQueue size={18} />
        </button>
        {!nowOpen && <button className={`icon-btn ${side === "info" ? "on" : ""}`} title="Song info" aria-label="Song info" disabled={!track} onClick={() => toggleSide("info")}><IInfo size={18} /></button>}
        <Panel id="moods" className="icon-btn" size={18} />
        <Panel id="sound" className="icon-btn" size={18} />
        <Panel id="together" className="icon-btn" size={18} />
        <Panel id="timer" className="icon-btn pb-timer" size={18} />
        <Volume />
        <button className="icon-btn pb-mini" title="Mini player" aria-label="Mini player" disabled={!track} onClick={() => void miniPlayer()}><IMini size={18} /></button>
        <button className="icon-btn" title={nowOpen ? "Close Now Playing" : "Now Playing"} disabled={!track} onClick={toggleNow}>
          {nowOpen ? <IDown size={18} /> : <IExpand size={18} />}
        </button>
      </div>
    </footer>
  );
}

/** A small card in the sidebar when a newer Kairos is out. */
export function UpdateNote() {
  const { update, hidden } = useUpdate();
  if (!update || hidden) return null;
  return (
    <div className="update-note" role="status">
      <b>Kairos {update.version} is out</b>
      <UpdateSteps />
      <button className="icon-btn update-close" title="Not now" onClick={skipUpdate}><IClose size={14} /></button>
    </div>
  );
}

// ---- Now Playing -----------------------------------------------------------

/** One button at the top of the cover: it names what it switches to, or says that this song has no video. */
function ModeSwitch({ track }: { track: Track }) {
  const on = useVideo((s) => s.on);
  const showing = useVideo((s) => !!shownVideo(track.id)(s));
  const looking = useVideo((s) => s.on && s.looking === track.id);
  const showMenu = useMenu((s) => s.show);
  if (isLocalId(track.id)) return null;
  const none = on && !showing && !looking;
  const label = looking ? "Looking…" : none ? "No video" : showing ? "Audio" : "Video";
  const click = (e: MouseEvent) => {
    if (none)
      return showMenu(e, [
        { label: "Pick a video", onClick: () => pickVideo(track) },
        { label: "Look again", onClick: () => retryVideo(track) },
        { label: "Turn video off", onClick: () => void setVideoMode(false) },
      ]);
    if (!on) usePlayer.getState().patch({ nowOpen: true }); // Sleeve shows the cover while the player is closed too
    void setVideoMode(!on);
  };
  return (
    <button className={`mode-switch ${looking ? "looking" : ""}`} title={looking ? "Looking for the video. Click to stay on the sound." : none ? "This song has no video" : on ? "Back to audio only" : "Play the video"} aria-label={label} onClick={click}>
      {showing ? <IMusic size={16} /> : none ? <IVideoOff size={17} /> : <IVideo size={17} />}<span>{label}</span>
    </button>
  );
}

const CoverBox = ({ track, vinyl }: { track: Track; vinyl?: boolean }) => (
  <div className="cover-box">
    {vinyl && <Vinyl track={track} />}
    <Cover track={track} />
    <ModeSwitch track={track} />
  </div>
);

/** The record half out of its sleeve. The needle rides inwards as the song goes on, and rests beside the record when it's paused. */
function Vinyl({ track }: { track: Track }) {
  const on = useSettings((s) => s.coverShape === "sleeve");
  const moves = useSettings((s) => motionOf(s) !== "off");
  const playing = usePlayer((s) => s.playing);
  const at = usePlayer((s) => Math.round(Math.min(1, s.position / (s.duration || 1)) * 200) / 200);
  if (!on) return null;
  return (
    <div className="np-vinyl" aria-hidden="true">
      <div key={track.id} className={`hm-out ${playing && moves ? "on" : ""}`}><span className="hm-disc"><Art round src={track.thumb} size={300} /></span></div>
      <i className="np-arm" style={{ rotate: `${playing ? 9 + at * 19 : 0}deg` }} />
    </div>
  );
}

function Meta({ track, like = true }: { track: Track; like?: boolean }) {
  return (
    <div className="np-meta">
      <div className="t-text">
        <h1 className={track.title.length > 24 ? "long" : ""} title={track.title}>{track.title}</h1>
        <Artists list={track.artists} className="np-artists" />
      </div>
      {like && <><LikeButton track={track} size={20} /><AddButton track={track} className="icon-btn np-add" size={20} /></>}
    </div>
  );
}

/** Everything under the cover: title, seek bar, buttons, volume and tools. */
function Controls({ track }: { track: Track }) {
  return (
    <>
      <Meta track={track} />
      <SongTrouble />
      <Seek big />
      <Transport big />
      <Tools track={track}><Volume /></Tools>
    </>
  );
}

/** Opens or closes the lyrics or the queue. */
const PanelButton = ({ id, on, onClick }: { id: "lyrics" | "queue"; on: boolean; onClick: () => void }) => (
  <button className={`tool ${on ? "on" : ""}`} title={id === "lyrics" ? "Lyrics" : "Up next"} aria-label={id === "lyrics" ? "Lyrics" : "Up next"} aria-pressed={on} onClick={onClick}>
    {id === "lyrics" ? <ILyrics size={20} /> : <IQueue size={20} />}
  </button>
);

/** What it's given, a button for each panel, then the ⋯ menu. `label`: with their names. */
function Tools({ track, children, label }: { track: Track; children?: ReactNode; label?: boolean }) {
  const patch = usePlayer((s) => s.patch);
  const showMenu = useMenu((s) => s.show);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`https://music.youtube.com/watch?v=${track.id}`);
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link");
    }
  };
  return (
      <div className="np-tools">
        {children}
        {(["moods", "sound", "together", "timer"] as const).map((id) => <Panel key={id} id={id} className="tool" size={20} label={label} />)}
        {label && <Panel id="look" className="tool" size={20} label />}
        <button
          className="tool"
          title="More"
          aria-label="More"
          data-panel={label ? undefined : "look"}
          onClick={(e) =>
            showMenu(e, [
              ...(isLocalId(track.id)
                ? []
                : [
                    { label: "Keep playing similar songs", onClick: () => (patch({ radio: true }), toast("Radio is on: similar songs will follow")) },
                    { label: "Copy link", onClick: () => void share() },
                    "sep" as const,
                  ]),
              ...trackMenu(track),
              "sep" as const,
              ...(label ? [] : [{ label: "Player look…", onClick: () => setTimeout(showBoard, 0, "look") }]),
              { label: "Mini player", onClick: () => void miniPlayer() },
            ])
          }
        >
          <IMore size={20} />{label && <span>More</span>}
        </button>
      </div>
  );
}

/**
 * The video, laid over the `.video-slot` of whichever arrangement is up. It is the same element in all of
 * them, so changing the layout, the size or the panel never loads it again.
 */
function Film({ track, bare, chip, subs }: { track: Track; bare: boolean; chip: boolean; subs: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const shape = useSettings((s) => s.coverShape);
  useLayoutEffect(() => {
    const el = box.current!;
    const root = el.parentElement!;
    const slot = root.querySelector<HTMLElement>(".video-slot");
    const place = () => {
      el.style.visibility = slot ? "" : "hidden";
      if (!slot) return;
      let [x, y] = [0, 0];
      for (let n: HTMLElement | null = slot; n && n !== root; n = n.offsetParent as HTMLElement | null) [x, y] = [x + n.offsetLeft, y + n.offsetTop];
      Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${slot.offsetWidth}px`, height: `${slot.offsetHeight}px` });
    };
    place();
    const seen = new ResizeObserver(place);
    for (const n of [root, slot, slot?.parentElement]) if (n) seen.observe(n);
    return () => seen.disconnect();
  }); // on every draw, as the slot moves with the layout
  return (
    <div ref={box} className={`film-box shape-${shape}`}>
      <VideoView track={track} bare={bare} subs={subs} chip={chip && <ModeSwitch track={track} />} />
    </div>
  );
}

/** The covers around the playing one. Pick one to jump to it. */
function Deck({ track, film }: { track: Track; film: boolean }) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const from = Math.max(0, index - 2);
  return (
    <div className="deck">
      {queue.slice(from, index + 3).map((t, n) => {
        const i = from + n;
        const d = i - index;
        return (
          // The same element moves over when the song changes, so the covers slide.
          <div key={`${t.id}-${i}`} className={`deck-item ${d ? "" : "cover"}`} data-d={d}>
            {!d && film ? <div className="video-slot" /> : <Art src={t.thumb} size={d ? 320 : 900} />}
            {!d && film ? null : d ? <button className="deck-go" title={`Play ${t.title}`} onClick={() => usePlayer.getState().playAt(i)} /> : <ModeSwitch track={track} />}
          </div>
        );
      })}
    </div>
  );
}

/** The words or what's next, for beside the cover. */
function Tabs() {
  const panel = usePlayer((s) => s.panel);
  return (
    <div className="seg np-tabs" role="tablist" aria-label="Beside the cover">
      {([["lyrics", "Lyrics"], ["queue", "Up next"]] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={panel === id} className={panel === id ? "on" : ""} onClick={() => usePlayer.getState().patch({ panel: id })}>{label}</button>)}
    </div>
  );
}

/** Sleeve's own: the name as large as on its Home, with the song's facts over it. */
function Words({ track }: { track: Track }) {
  const plays = useLibrary((s) => s.plays.reduce((n, p) => n + +(p.id === track.id), 0));
  return (
    <div className="nr-words">
      <p className="rc-facts">{!!track.duration && <span>{time(track.duration)}</span>}{!!plays && <span>{plays} {plays === 1 ? "play" : "plays"}</span>}{track.album && <span className="ellipsis">{track.album.name}</span>}</p>
      <h1 key={track.id} className={nameSize(track.title)} title={track.title}>{track.title}</h1>
      <Artists list={track.artists} className="np-artists" />
    </div>
  );
}

/** Just the line being sung, word by word. */
function LineNow({ track }: { track: Track }) {
  const { lines, i, offset } = useSungLine(track);
  const line = lines?.[i];
  const words = useMemo(() => (line?.text ? spaced(wordsOf(line, lines?.[i + 1]?.time ?? line.time + 5)) : []), [line, lines, i]);
  const sung = useSung(words, offset);
  return <p className="line-now" aria-hidden="true">{words.map((w, k) => <span key={k} className={k < sung ? "on" : ""}>{w.text}</span>)}</p>;
}

/** Lyrics, the queue and the video. */
export function NowPlaying({ wide }: { wide: boolean }) {
  const track = usePlayer((s) => s.queue[s.index]);
  const panel = usePlayer((s) => s.panel);
  const patch = usePlayer((s) => s.patch);
  const [focus, setFocus] = useState(false);
  const video = useVideo((s) => !!shownVideo(track?.id)(s));
  const theater = useVideo((s) => s.theater) && video;
  const picked = useSettings(layoutOf);
  const look = useSettings((s) => s.template);
  const pic = useSettings((s) => s.backOn && s.theme !== "black" && isPic(drawnOf(s.back, track?.id, null) ?? "")); // seen as it is, without the cover over it
  const shown = usePanel((s) => s.shown);
  useRest();
  if (!track) return null;
  const lyricsFocus = focus && panel === "lyrics";
  // A video over everything and full-page lyrics have arrangements of their own. Small windows only fit Stage.
  const watch = theater && !lyricsFocus;
  const layout = watch || lyricsFocus ? null : !wide ? "stage" : picked;
  const deck = layout === "centre" && !shown;
  const beside = look === "studio" && wide && layout === "stage"; // the controls stand under the cover, and the words get the whole height
  const record = look === "sleeve" && wide && layout === "stage"; // the record on top, its name and a ruler of the song along the bottom
  // Lyrics are what you see; one button swaps them for the queue. Centre shows its covers until you pick one of the two.
  const tab = (id: "lyrics" | "queue") => {
    const on = !deck && panel === id;
    const pick = () => {
      if (layout === "centre") {
        usePanel.setState({ shown: !on });
        patch({ panel: id });
      } else patch({ panel: on ? "lyrics" : id });
    };
    return <PanelButton id={id} on={on} onClick={pick} />;
  };
  const panels = <>{layout === "centre" && tab("lyrics")}{tab("queue")}</>;
  const side = (
    <section className="np-right" aria-label={panel === "lyrics" ? "Lyrics" : "Up next"}>
      {(beside || record) && <Tabs />}
      {panel === "lyrics" ? <LyricsView key={track.id} track={track} focus={lyricsFocus} page={{ label: !lyricsFocus ? "Full-page lyrics" : video ? "Show the video" : "Show the cover", onClick: () => setFocus(!focus) }} settings={() => openSettings("lyrics")} /> : <QueueView />}
    </section>
  );
  const dock = (
    <div className="np-dock">
      <SongTrouble />
      <Seek big />
      <div className="dock-row">
        {layout === "stage" ? <Meta track={track} /> : <div className="dock-left">{layout === "cover" && <LikeButton track={track} size={20} />}<Volume /></div>}
        <Transport big />
        <Tools track={track}>{layout === "stage" && <Volume />}{panels}</Tools>
      </div>
    </div>
  );
  if (layout === "split")
    return (
      <div className={`nowplaying lay-split ${video ? "film" : ""}`} role="dialog" aria-label="Now Playing">
        <Drag />
        <Visualiser />
        {video && <Film track={track} bare subs={panel === "queue"} chip />}
        <section className="mq-list">
          <div className="mq-tabs">
            <button className="icon-btn round big" title="Close (Esc)" aria-label="Close Now Playing" onClick={() => patch({ nowOpen: false })}><IDown /></button>
            <div role="tablist" aria-label="Beside the cover">
              {([["queue", "Up next"], ["lyrics", "Lyrics"]] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={panel === id} className={`pill ${panel === id ? "on" : ""}`} onClick={() => patch({ panel: id })}>{label}</button>)}
            </div>
          </div>
          {side}
        </section>
        <section className="mq-now" aria-label="Player">
          <div className={`mq-deck ${video ? "film" : ""}`}>
            {video ? <div className="video-slot" /> : <CoverBox track={track} vinyl />}
            <div className="mq-desk">
              <Meta track={track} />
              <SongTrouble />
              <Seek big />
              <div className="mq-keys">
                <NextUp onClick={() => patch({ panel: "queue" })} />
                <Transport big />
                <Volume />
              </div>
            </div>
          </div>
        </section>
        <aside className="mq-tools" aria-label="Song tools"><Tools track={track} label /></aside>
      </div>
    );
  return (
    <div className={`nowplaying ${pic && !watch ? "on-pic" : ""} ${lyricsFocus ? "focus" : watch ? "watch" : video ? "film" : ""} ${beside ? "lay-side" : record ? "lay-record" : layout ? `lay-${layout}` : ""} ${deck ? "decked" : ""}`} role="dialog" aria-label="Now Playing">
      {layout && layout !== "cover" && !pic && track.thumb && <Soft key={track.thumb} src={picture(track.thumb, 96, undefined, 1)!} />}
      <Visualiser />
      {video && <Film track={track} bare={!watch} subs={watch || (panel === "queue" && !deck)} chip={layout !== "cover"} />}
      <Drag />
      <div className="np-head">
        <button className="icon-btn round big" title={lyricsFocus ? "Back" : "Close (Esc)"} aria-label={lyricsFocus ? "Leave full-page lyrics" : "Close Now Playing"} onClick={() => (lyricsFocus ? setFocus(false) : patch({ nowOpen: false }))}>
          <IDown />
        </button>
        {layout === "cover" && <ModeSwitch track={track} />}
        <span className="grow" />
      </div>
      {layout === "cover" ? (
        <>
          <div className={`np-bleed ${video ? "video-slot" : ""}`} aria-hidden="true">{!video && <Art src={track.thumb} size={900} />}</div>
          <div className={`np-title ${track.title.length > 44 ? "xs" : track.title.length > 18 ? "sm" : ""}`}><Meta track={track} like={false} /></div>
          <div className="np-col">{side}{dock}</div>
        </>
      ) : (
        <>
          {deck ? (
            <div className="np-centre">
              <Deck track={track} film={video} />
              <Meta track={track} />
              <LineNow track={track} />
            </div>
          ) : (
            <div className="np-body">
              {!lyricsFocus && (
                <section className="np-left" aria-label="Player">
                  {video ? <div className="video-slot" /> : <CoverBox track={track} vinyl={layout === "stage" && !beside} />}
                  {layout === "centre" && <Meta track={track} />}
                  {beside && <Controls track={track} />}
                </section>
              )}
              {!watch && side}
            </div>
          )}
          {record ? (
            <div className="nr-base">
              <SongTrouble />
              <div className="nr-top">
                <Words track={track} />
                <Tools track={track}><LikeButton track={track} size={20} /><AddButton track={track} className="icon-btn np-add" size={20} /><Volume /></Tools>
              </div>
              <div className="nr-keys"><Transport big /><Seek big /></div>
            </div>
          ) : layout && !beside && dock}
        </>
      )}
    </div>
  );
}

export function Toasts() {
  const list = useToasts((s) => s.list);
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="toast">
          {t.text}
          {t.action && <button onClick={() => (t.action!.run(), useToasts.getState().hide(t.id))}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}
