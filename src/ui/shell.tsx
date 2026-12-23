// The frame around the pages: sidebar, top bar, player bar and the Now Playing view.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { isLocalId } from "../library/localFiles";
import { skipUpdate, useUpdate } from "../lib/updates";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { usePlayer } from "../player/store";
import { next, prev, setSleep, setSpeed, retryVideo, setVideoMode, shownVideo, toggle, useSleep, useSpeed, useVideo } from "../player/engine";
import { useOffline } from "../library/offline";
import { useLibrary } from "../library/store";
import { CHOICES, useSettings, type Values } from "../theme/settings";
import { yt } from "../yt/client";
import { suggestions } from "../yt/music";
import type { Track } from "../yt/types";
import { useFull, useNav, usePanel, type Route } from "./nav";
import { toast, useToasts } from "./toast";
import { Art, Artists, askText, LikeButton, trackMenu, useMenu, type MenuItem } from "./common";
import { Cover, Visualiser } from "./effects";
import { inOrder, playlistMenu } from "./lists";
import { LyricsView, spaced, useSung, useSungLine, wordsOf } from "./lyrics";
import { PET_NAMES } from "./pets";
import { QueueView } from "./queue";
import { Seek, SEEK_SCENES, SIMPLE_SEEKS } from "./seek";
import { BEATS, COVERS, LAYOUTS, openSettings, UpdateSteps, VISUALS } from "./settings";
import { pickVideo } from "./sheets";
import { VideoView } from "./video";
import {
  IBack, IClock, IClose, IDownload, IDown, IExpand, IForward, IHeartFill, IHome, ILyrics, IMute, INext, IPause, IPlay,
  IMusic, IPlus, IPrev, IQueue, IMore, IRepeat, IRepeatOne, ISearch, ISettings, IShuffle, IVideo, IVideoOff, IVolume,
} from "./icons";

/** Our own window title bar (the window has no Windows frame), so it matches the app. */
export function TitleBar() {
  const win = () => {
    try {
      return getCurrentWindow();
    } catch {
      return null; // running in a plain browser during development
    }
  };
  const full = useFull((f) => f.on);
  return (
    <div className="titlebar" data-tauri-drag-region onDoubleClick={() => (full ? useFull.setState({ on: false }) : win()?.toggleMaximize())}>
      <span className="titlebar-name" data-tauri-drag-region>
        Kairos Music
      </span>
      <button className="wbtn" aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen (F11)" : "Full screen (F11)"} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => (e.currentTarget.blur(), useFull.setState({ on: !full }))}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
          <path d={full ? "M4.5 1v3.5H1M7.5 1v3.5H11M4.5 11V7.5H1M7.5 11V7.5H11" : "M1 4V1h3M8 1h3v3M11 8v3H8M4 11H1V8"} />
        </svg>
      </button>
      <button className="wbtn" aria-label="Minimise" onClick={() => win()?.minimize()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6h10" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
      {!full && <button className="wbtn" aria-label="Maximise" onClick={() => win()?.toggleMaximize()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>}
      <button className="wbtn close" aria-label="Close" onClick={() => win()?.close()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
    </div>
  );
}

/** The highlight behind the open page's menu item. It slides from one to the next. */
function NavPill({ at }: { at: string }) {
  const pill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = pill.current!;
    const bar = el.parentElement!;
    let first = !el.dataset.set;
    const place = () => {
      const on = bar.querySelector<HTMLElement>(":scope > .nav-item.on"); // playlists scroll, so they keep their own
      el.style.opacity = on ? "1" : "0";
      if (!on) return void delete el.dataset.set;
      el.style.transition = first ? "none" : "";
      Object.assign(el.style, { translate: `${on.offsetLeft}px ${on.offsetTop}px`, width: `${on.offsetWidth}px`, height: `${on.offsetHeight}px` });
      if (first) void el.offsetWidth; // so the next move glides again
      el.style.transition = "";
      el.dataset.set = "1";
      first = false;
    };
    place();
    const seen = new ResizeObserver(place); // another layout, or a smaller window
    seen.observe(bar);
    return () => seen.disconnect();
  }, [at]);
  return <span ref={pill} className="nav-pill" aria-hidden="true" />;
}

export function Sidebar() {
  const route = useNav((s) => s.stack[s.index]);
  const nav = useNav((s) => s.go);
  const go = (r: Route) => {
    usePlayer.getState().patch({ nowOpen: false }); // also when you're already on that page
    nav(r);
  };
  const playlists = useLibrary((s) => s.playlists);
  const create = useLibrary((s) => s.createPlaylist);
  const downloading = useOffline((s) => s.queue.length);
  const hidden = useSettings((s) => s.hidden);
  const template = useSettings((s) => s.template);
  const show = (name: string) => !hidden.includes(name);
  const on = (name: string, id?: string) => route.name === name && (!id || ("id" in route && route.id === id));
  return (
    <nav className="sidebar" aria-label="Main">
      <NavPill at={`${JSON.stringify(route)}${hidden}${template}`} />
      <div className="brand">
        <img src="/icon.webp" alt="" />
        <span className="lbl">Kairos</span>
      </div>
      <button title="Home" className={`nav-item ${on("home") ? "on" : ""}`} onClick={() => go({ name: "home" })}>
        <IHome /> <span className="lbl">Home</span>
      </button>
      <button title="Search" className={`nav-item nav-search ${on("search") ? "on" : ""}`} onClick={() => document.getElementById("search")?.focus()}>
        <ISearch /> <span className="lbl">Search</span>
      </button>
      <button title="Library" className={`nav-item ${on("library") ? "on" : ""}`} onClick={() => go({ name: "library" })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 4v16M9 4v16M14 4l5 16" /></svg> <span className="lbl">Library</span>
      </button>
      {show("stats") && (<button title="Stats" className={`nav-item extra ${on("stats") ? "on" : ""}`} onClick={() => go({ name: "stats" })}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 20V10M12 20V4M18 20v-7" /></svg> <span className="lbl">Stats</span>
        </button>)}
      <div className="nav-label">Your library</div>
      {show("liked") && (<button title="Liked songs" className={`nav-item ${on("liked") ? "on" : ""}`} onClick={() => go({ name: "liked" })}>
          <IHeartFill /> <span className="lbl">Liked songs</span>
        </button>)}
      {show("history") && (<button title="Recently played" className={`nav-item extra ${on("history") ? "on" : ""}`} onClick={() => go({ name: "history" })}>
          <IClock /> <span className="lbl">Recently played</span>
        </button>)}
      {show("downloads") && (<button title="Downloads" className={`nav-item extra ${on("downloads") ? "on" : ""}`} onClick={() => go({ name: "downloads" })}>
          <IDownload size={22} /> <span className="lbl">Downloads</span>
          {downloading > 0 && <span className="nav-count" aria-label={`${downloading} downloading`}>{downloading}</span>}
        </button>)}
      {show("localfiles") && (<button title="Music on this PC" className={`nav-item extra ${on("localfiles") ? "on" : ""}`} onClick={() => go({ name: "localfiles" })}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><circle cx="11" cy="15" r="2" /><path d="M13 15V9l3 1" /></svg> <span className="lbl">Music on this PC</span>
        </button>)}
      <div className="nav-label with-action">
        Playlists
        <button
          className="icon-btn"
          title="Add a playlist"
          onClick={(e) =>
            useMenu.getState().show(e, [
              {
                label: "New playlist…",
                onClick: async () => {
                  const name = await askText("New playlist", "My playlist", "Create");
                  if (name != null) go({ name: "local", id: create(name) });
                },
              },
              { label: "Import from Spotify, Apple Music…", onClick: () => go({ name: "import" }) },
            ])
          }
        >
          <IPlus size={16} />
        </button>
      </div>
      <div className="nav-playlists">
        {playlists.length === 0 && <p className="nav-empty">No playlists yet.</p>}
        {inOrder(playlists).map((p) => (
          <button key={p.id} className={`nav-item small ${on("local", p.id) ? "on" : ""}`} onClick={() => go({ name: "local", id: p.id })} onContextMenu={(e) => playlistMenu(e, p)}>
            <span className="ellipsis">{p.name}</span>
          </button>
        ))}
      </div>
      <UpdateNote />
      <button title="Settings" className={`nav-item bottom ${on("settings") ? "on" : ""}`} onClick={() => go({ name: "settings" })}>
        <ISettings /> <span className="lbl">Settings</span>
      </button>
    </nav>
  );
}

export function TopBar() {
  const { back, forward, go, index, stack } = useNav();
  const route = stack[index];
  const [q, setQ] = useState(route.name === "search" ? route.q : "");
  const [hints, setHints] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (route.name === "search") setQ(route.q);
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
    <div className="topbar">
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
    </div>
  );
}

function Transport({ big = false }: { big?: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const { toggleShuffle, cycleRepeat } = usePlayer.getState();
  return (
    <div className={`transport ${big ? "big" : ""}`}>
      <button className={`icon-btn ${shuffle ? "on" : ""}`} title="Shuffle" aria-pressed={shuffle} onClick={toggleShuffle}>
        <IShuffle size={18} />
      </button>
      <button className="icon-btn" title="Previous (Shift+←)" onClick={prev}>
        <IPrev size={big ? 26 : 22} />
      </button>
      <button className={`play-btn ${buffering ? "busy" : ""}`} title={playing ? "Pause (Space)" : "Play (Space)"} onClick={toggle}>
        {playing ? <IPause size={big ? 30 : 22} /> : <IPlay size={big ? 30 : 22} />}
      </button>
      <button className="icon-btn" title="Next (Shift+→)" onClick={next}>
        <INext size={big ? 26 : 22} />
      </button>
      <button
        className={`icon-btn ${repeat !== "off" ? "on" : ""}`}
        title={repeat === "off" ? "Repeat off" : repeat === "all" ? "Repeat all" : "Repeat one"}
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
  const open = (p: "lyrics" | "queue") => {
    usePanel.setState({ shown: true });
    patch(nowOpen && panel === p ? { nowOpen: false } : { nowOpen: true, panel: p });
  };
  const toggleNow = () => {
    usePanel.setState({ shown: false });
    patch({ nowOpen: !nowOpen });
  };
  return (
    <footer className="playerbar">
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
          </>
        ) : (
          <span className="muted">Pick something to play</span>
        )}
      </div>
      <div className="pb-center">
        <Transport />
        <Seek />
      </div>
      <div className="pb-right">
        <button className={`icon-btn ${nowOpen && panel === "lyrics" ? "on" : ""}`} title="Lyrics (L)" onClick={() => open("lyrics")}>
          <ILyrics size={18} />
        </button>
        <button className={`icon-btn ${nowOpen && panel === "queue" ? "on" : ""}`} title="Queue" onClick={() => open("queue")}>
          <IQueue size={18} />
        </button>
        <Volume />
        <button className="icon-btn" title={nowOpen ? "Close Now Playing" : "Now Playing"} onClick={toggleNow}>
          {nowOpen ? <IDown size={18} /> : <IExpand size={18} />}
        </button>
      </div>
    </footer>
  );
}

/** A small card in the sidebar when a newer Kairos is out. */
function UpdateNote() {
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

/** Quick picks for how the player looks, inside its ⋯ menu. Everything is also in Settings. */
function lookMenu(): MenuItem[] {
  const s = useSettings.getState();
  const pick = <K extends keyof Values>(key: K, list: readonly (readonly [Values[K], string])[]): MenuItem[] =>
    list.map(([v, label]) => ({ label: `${s[key] === v ? "✓ " : ""}${label}`, onClick: () => s.set({ [key]: v } as Partial<Values>) }));
  return [
    { label: "Player layout", sub: pick("playerLayout", LAYOUTS) },
    { label: "Cover", sub: pick("coverShape", COVERS) },
    { label: "Seek bar", sub: [...pick("seekScene", SIMPLE_SEEKS), "sep", ...pick("seekScene", SEEK_SCENES)] },
    { label: "Beat effects", sub: [...pick("beat", BEATS), "sep", ...pick("visual", VISUALS)] },
    { label: "Pet", sub: pick("pet", CHOICES.pet.map((p) => [p, PET_NAMES[p]] as const)) },
    { label: s.widget ? "Close the desktop widget" : "Open the desktop widget", onClick: () => s.set({ widget: !s.widget }) },
    { label: "All settings", onClick: () => openSettings("player") },
  ];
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

const CoverBox = ({ track }: { track: Track }) => (
  <div className="cover-box">
    <Cover track={track} />
    <ModeSwitch track={track} />
  </div>
);

function Meta({ track, like = true }: { track: Track; like?: boolean }) {
  return (
    <div className="np-meta">
      <div className="t-text">
        <h1 title={track.title}>{track.title}</h1>
        <Artists list={track.artists} className="np-artists" />
      </div>
      {like && <LikeButton track={track} size={20} />}
    </div>
  );
}

/** Everything under the cover: title, seek bar, buttons, volume and tools. */
function Controls({ track, panels }: { track: Track; panels: ReactNode }) {
  const error = usePlayer((s) => s.error);
  return (
    <>
      <Meta track={track} />
      {error && <div className="np-error">{error}</div>}
      <Seek big />
      <Transport big />
      <Tools track={track}><Volume />{panels}</Tools>
    </>
  );
}

/** Opens or closes the lyrics or the queue. */
const PanelButton = ({ id, on, onClick }: { id: "lyrics" | "queue"; on: boolean; onClick: () => void }) => (
  <button className={`tool ${on ? "on" : ""}`} title={id === "lyrics" ? "Lyrics" : "Up next"} aria-label={id === "lyrics" ? "Lyrics" : "Up next"} aria-pressed={on} onClick={onClick}>
    {id === "lyrics" ? <ILyrics size={20} /> : <IQueue size={20} />}
  </button>
);

/** What it's given, then the ⋯ menu. The timer and the speed only get a place of their own while they're in use. */
function Tools({ track, children }: { track: Track; children?: ReactNode }) {
  const patch = usePlayer((s) => s.patch);
  const showMenu = useMenu((s) => s.show);
  const sleep = useSleep();
  const rate = useSpeed((s) => s.rate);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!sleep.at) return;
    const t = setInterval(() => tick((n) => n + 1), 15_000); // keeps "12 min" current
    return () => clearInterval(t);
  }, [sleep.at]);
  const sleepLabel = sleep.endOfSong ? "End of song" : sleep.at ? `${Math.max(1, Math.round((sleep.at - Date.now()) / 60_000))} min` : "";
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`https://music.youtube.com/watch?v=${track.id}`);
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link");
    }
  };
  const sleeping = !!(sleep.at || sleep.endOfSong);
  const sleepMenu = (): MenuItem[] => [
    ...[15, 30, 45, 60, 90].map((m) => ({ label: `${m} minutes`, onClick: () => setSleep(m) })),
    { label: "End of this song", onClick: () => setSleep("end") },
    ...(sleeping ? ["sep" as const, { label: "Turn off", onClick: () => setSleep(null) }] : []),
  ];
  const speedMenu = (): MenuItem[] => [0.75, 0.9, 1, 1.1, 1.25, 1.5].map((r) => ({ label: `${r === rate ? "✓ " : ""}${r}×`, onClick: () => setSpeed(r) }));
  return (
      <div className="np-tools">
        {children}
        {sleeping && (
          <button className="tool on" title="Sleep timer" aria-label="Sleep timer" onClick={(e) => showMenu(e, sleepMenu())}>
            <IClock size={18} />{sleepLabel}
          </button>
        )}
        {rate !== 1 && <button className="tool on" title="Speed" aria-label="Speed" onClick={(e) => showMenu(e, speedMenu())}>{rate}×</button>}
        <button
          className="tool"
          title="More"
          aria-label="More"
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
              "sep",
              { label: "Sleep timer", sub: sleepMenu() },
              { label: "Speed", sub: speedMenu() },
              { label: "Sound and equaliser", onClick: () => openSettings("sound") },
              { label: "Look", sub: lookMenu() },
            ])
          }
        >
          <IMore size={20} />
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
            {!d && film ? <div className="video-slot" /> : <Art src={d ? t.thumb : t.thumb?.replace(/=w\d+-h\d+/, "=w1080-h1080")} />}
            {!d && film ? null : d ? <button className="deck-go" title={`Play ${t.title}`} onClick={() => usePlayer.getState().playAt(i)} /> : <ModeSwitch track={track} />}
          </div>
        );
      })}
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

/** Sleeve's left side: the playing album and its controls, always there. */
export function SleevePanel() {
  const track = usePlayer((s) => s.queue[s.index]);
  const nowOpen = usePlayer((s) => s.nowOpen);
  const panel = usePlayer((s) => s.panel);
  const patch = usePlayer((s) => s.patch);
  if (!track) {
    return (
      <aside className="sleeve" aria-label="Player">
        <Cover />
        <p className="muted">Pick something to play</p>
      </aside>
    );
  }
  const tab = (id: "lyrics" | "queue") => {
    const on = nowOpen && panel === id;
    return <PanelButton id={id} on={on} onClick={() => patch(on ? { nowOpen: false } : { nowOpen: true, panel: id })} />;
  };
  return (
    <aside className="sleeve" aria-label="Player" onContextMenu={(e) => useMenu.getState().show(e, trackMenu(track))}>
      <CoverBox track={track} />
      <Controls track={track} panels={<>{tab("lyrics")}{tab("queue")}</>} />
    </aside>
  );
}

/** Lyrics, the queue and the video. With split (Sleeve) the cover and controls are already in the side panel. */
export function NowPlaying({ split, wide }: { split: boolean; wide: boolean }) {
  const track = usePlayer((s) => s.queue[s.index]);
  const panel = usePlayer((s) => s.panel);
  const patch = usePlayer((s) => s.patch);
  const [focus, setFocus] = useState(false);
  const video = useVideo((s) => !!shownVideo(track?.id)(s));
  const theater = useVideo((s) => s.theater) && video;
  const error = usePlayer((s) => s.error);
  const picked = useSettings((s) => s.playerLayout);
  const shown = usePanel((s) => s.shown);
  if (!track) return null;
  const lyricsFocus = focus && panel === "lyrics";
  // Sleeve, a video over everything and full-page lyrics have arrangements of their own. Small windows only fit Stage.
  const watch = theater && !lyricsFocus;
  const layout = split || watch || lyricsFocus ? null : wide ? picked : "stage";
  const deck = layout === "centre" && !shown;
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
      {panel === "lyrics" ? <LyricsView key={track.id} track={track} focus={lyricsFocus} page={{ label: !lyricsFocus ? "Full-page lyrics" : split ? "Normal lyrics" : video ? "Show the video" : "Show the cover", onClick: () => setFocus(!focus) }} settings={() => openSettings("lyrics")} /> : <QueueView />}
    </section>
  );
  const dock = (
    <div className="np-dock">
      {error && <div className="np-error">{error}</div>}
      <Seek big />
      <div className="dock-row">
        {layout === "stage" ? <Meta track={track} /> : <div className="dock-left">{layout === "cover" && <LikeButton track={track} size={20} />}<Volume /></div>}
        <Transport big />
        <Tools track={track}>{layout === "stage" && <Volume />}{panels}</Tools>
      </div>
    </div>
  );
  return (
    <div className={`nowplaying ${split ? "beside" : ""} ${lyricsFocus ? "focus" : watch ? "watch" : video ? "film" : ""} ${layout ? `lay-${layout}` : ""} ${deck ? "decked" : ""}`} role="dialog" aria-label="Now Playing">
      <Visualiser />
      {video && <Film track={track} bare={!watch} subs={watch || (panel === "queue" && !deck)} chip={!split && layout !== "cover"} />}
      <div className="np-head">
        <button className="icon-btn round big" title={lyricsFocus ? "Back" : "Close (Esc)"} aria-label={lyricsFocus ? "Leave full-page lyrics" : "Close Now Playing"} onClick={() => (lyricsFocus ? setFocus(false) : patch({ nowOpen: false }))}>
          <IDown />
        </button>
        {layout === "cover" && <ModeSwitch track={track} />}
        <span className="grow" />
      </div>
      {layout === "cover" ? (
        <>
          <div className={`np-bleed ${video ? "video-slot" : ""}`} aria-hidden="true">{!video && <Art src={track.thumb?.replace(/=w\d+-h\d+/, "=w1080-h1080")} />}</div>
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
          ) : split && video && !lyricsFocus && panel === "lyrics" ? (
            // Sleeve keeps its panel; the video takes the page beside it, with the line being sung under it.
            <div className="np-film">
              <div className="video-slot" />
              <LineNow track={track} />
            </div>
          ) : (
            <div className="np-body">
              {!split && !lyricsFocus && (
                <section className="np-left" aria-label="Player">
                  {video ? <div className="video-slot" /> : <CoverBox track={track} />}
                  {layout === "centre" && <Meta track={track} />}
                </section>
              )}
              {!watch && side}
            </div>
          )}
          {layout && dock}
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
