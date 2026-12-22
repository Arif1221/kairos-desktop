// The frame around the pages: sidebar, top bar, player bar and the Now Playing view.

import { useEffect, useState } from "react";
import { isLocalId } from "../library/localFiles";
import { skipUpdate, useUpdate } from "../lib/updates";
import { useSound } from "../player/sound";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { usePlayer } from "../player/store";
import { next, prev, setSleep, setSpeed, setVideoMode, toggle, useSleep, useSpeed, useVideo } from "../player/engine";
import { useOffline } from "../library/offline";
import { useLibrary } from "../library/store";
import { CHOICES, useSettings, type Values } from "../theme/settings";
import { yt } from "../yt/client";
import { suggestions } from "../yt/music";
import type { Track } from "../yt/types";
import { useFull, useNav, type Route } from "./nav";
import { toast, useToasts } from "./toast";
import { Art, Artists, askText, LikeButton, trackMenu, useMenu, type MenuItem } from "./common";
import { Cover, Visualiser } from "./effects";
import { inOrder, playlistMenu } from "./lists";
import { LyricsView } from "./lyrics";
import { PET_NAMES } from "./pets";
import { QueueView } from "./queue";
import { Seek, SEEK_SCENES, SIMPLE_SEEKS } from "./seek";
import { BEATS, COVERS, openSettings, UpdateSteps, VISUALS } from "./settings";
import { VideoView } from "./video";
import {
  IBack, IClock, IClose, IDownload, IDown, IExpand, IForward, IHeartFill, IHome, ILyrics, IMute, INext, IPause, IPlay, IShrink,
  IPlus, IPrev, IQueue, IMore, IRepeat, IRepeatOne, ISearch, ISettings, IShuffle, IVolume,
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
  return (
    <div className="titlebar" data-tauri-drag-region onDoubleClick={() => win()?.toggleMaximize()}>
      <span className="titlebar-name" data-tauri-drag-region>
        Kairos Music
      </span>
      <button className="wbtn" aria-label="Minimise" onClick={() => win()?.minimize()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6h10" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
      <button className="wbtn" aria-label="Maximise" onClick={() => win()?.toggleMaximize()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
      <button className="wbtn close" aria-label="Close" onClick={() => win()?.close()}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" strokeWidth="1.2" /></svg>
      </button>
    </div>
  );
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
  const show = (name: string) => !hidden.includes(name);
  const on = (name: string, id?: string) => route.name === name && (!id || ("id" in route && route.id === id));
  return (
    <nav className="sidebar" aria-label="Main">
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
      {show("stats") && (<button title="Stats" className={`nav-item ${on("stats") ? "on" : ""}`} onClick={() => go({ name: "stats" })}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 20V10M12 20V4M18 20v-7" /></svg> <span className="lbl">Stats</span>
        </button>)}
      <div className="nav-label">Your library</div>
      {show("liked") && (<button title="Liked songs" className={`nav-item ${on("liked") ? "on" : ""}`} onClick={() => go({ name: "liked" })}>
          <IHeartFill /> <span className="lbl">Liked songs</span>
        </button>)}
      {show("history") && (<button title="Recently played" className={`nav-item ${on("history") ? "on" : ""}`} onClick={() => go({ name: "history" })}>
          <IClock /> <span className="lbl">Recently played</span>
        </button>)}
      {show("downloads") && (<button title="Downloads" className={`nav-item ${on("downloads") ? "on" : ""}`} onClick={() => go({ name: "downloads" })}>
          <IDownload size={22} /> <span className="lbl">Downloads</span>
          {downloading > 0 && <span className="nav-count" aria-label={`${downloading} downloading`}>{downloading}</span>}
        </button>)}
      {show("localfiles") && (<button title="Music on this PC" className={`nav-item ${on("localfiles") ? "on" : ""}`} onClick={() => go({ name: "localfiles" })}>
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
  const open = (p: "lyrics" | "queue") => patch(nowOpen && panel === p ? { nowOpen: false } : { nowOpen: true, panel: p });
  return (
    <footer className="playerbar">
      <div className="pb-left">
        {track ? (
          <>
            <button className="pb-art" title="Open Now Playing" onClick={() => patch({ nowOpen: !nowOpen })}>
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
        <button className="icon-btn" title={nowOpen ? "Close Now Playing" : "Now Playing"} onClick={() => patch({ nowOpen: !nowOpen })}>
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
    { label: "Cover", sub: pick("coverShape", COVERS) },
    { label: "Seek bar", sub: [...pick("seekScene", SIMPLE_SEEKS), "sep", ...pick("seekScene", SEEK_SCENES)] },
    { label: "Beat effects", sub: [...pick("beat", BEATS), "sep", ...pick("visual", VISUALS)] },
    { label: "Pet", sub: pick("pet", CHOICES.pet.map((p) => [p, PET_NAMES[p]] as const)) },
    { label: "All settings", onClick: () => openSettings("player") },
  ];
}

// ---- Now Playing -----------------------------------------------------------

/** Everything under the cover: title, seek bar, buttons, volume and tools. */
function Controls({ track, video = false }: { track: Track; video?: boolean }) {
  const patch = usePlayer((s) => s.patch);
  const error = usePlayer((s) => s.error);
  const showMenu = useMenu((s) => s.show);
  const sleep = useSleep();
  const rate = useSpeed((s) => s.rate);
  const soundOn = useSound((s) => s.on);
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
  return (
    <>
      <div className="np-meta">
        <div className="t-text">
          <h1 title={track.title}>{track.title}</h1>
          <Artists list={track.artists} className="np-artists" />
        </div>
        <LikeButton track={track} />
      </div>
      {error && <div className="np-error">{error}</div>}
      {/* The video has its own seek bar and play button. */}
      {!video && <><Seek big /><Transport big /></>}
      <div className="np-tools">
        <Volume />
        <button
          className={`tool ${sleep.at || sleep.endOfSong ? "on" : ""}`}
          title="Sleep timer"
          aria-label="Sleep timer"
          onClick={(e) =>
            showMenu(e, [
              ...[15, 30, 45, 60, 90].map((m) => ({ label: `${m} minutes`, onClick: () => setSleep(m) })),
              { label: "End of this song", onClick: () => setSleep("end") },
              ...(sleep.at || sleep.endOfSong ? ["sep" as const, { label: "Turn off", onClick: () => setSleep(null) }] : []),
            ])
          }
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z" /></svg>{sleepLabel}
        </button>
        <button
          className={`tool ${rate !== 1 ? "on" : ""}`}
          title="Speed"
          aria-label="Speed"
          onClick={(e) => showMenu(e, [0.75, 0.9, 1, 1.1, 1.25, 1.5].map((r) => ({ label: `${r}×${r === rate ? "  ✓" : ""}`, onClick: () => setSpeed(r) })))}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 13l4-4M4.9 19a9 9 0 1114.2 0" /></svg>{rate === 1 ? "" : `${rate}×`}
        </button>
        <button
          className={`tool ${soundOn ? "on" : ""}`}
          title="Sound and equaliser"
          aria-label="Sound and equaliser"
          onClick={() => openSettings("sound")}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 20v-6M5 10V4M12 20v-9M12 7V4M19 20v-4M19 12V4M3 14h4M10 7h4M17 16h4" /></svg>
        </button>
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
              ...lookMenu(),
            ])
          }
        >
          <IMore size={20} />
        </button>
      </div>
    </>
  );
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
  const tab = (id: "lyrics" | "queue", label: string) => {
    const on = nowOpen && panel === id;
    return (
      <button className={on ? "on" : ""} aria-pressed={on} onClick={() => patch(on ? { nowOpen: false } : { nowOpen: true, panel: id })}>
        {label}
      </button>
    );
  };
  return (
    <aside className="sleeve" aria-label="Player" onContextMenu={(e) => useMenu.getState().show(e, trackMenu(track))}>
      <Cover track={track} />
      <Controls track={track} />
      <div className="seg">
        {tab("lyrics", "Lyrics")}
        {tab("queue", "Up next")}
      </div>
    </aside>
  );
}

/** Lyrics, the queue and the video. With split (Sleeve) the cover and controls are already in the side panel. */
export function NowPlaying({ split }: { split: boolean }) {
  const track = usePlayer((s) => s.queue[s.index]);
  const panel = usePlayer((s) => s.panel);
  const [tools, setTools] = useState(false);
  const patch = usePlayer((s) => s.patch);
  const [focus, setFocus] = useState(false);
  const videoOn = useVideo((s) => s.on);
  const [theater, setTheater] = useState(false);
  const full = useFull((f) => f.on);
  if (!track) return null;
  const lyricsFocus = focus && panel === "lyrics";
  const video = videoOn && !isLocalId(track.id);
  return (
    <div className={`nowplaying ${split ? "beside" : ""} ${lyricsFocus ? "focus" : video ? "watch" : ""} ${video && theater && !lyricsFocus ? "theater" : ""}`} role="dialog" aria-label="Now Playing">
      <Visualiser />
      <div className="np-head">
        <button className="icon-btn round big" title="Close (Esc)" aria-label="Close Now Playing" onClick={() => patch({ nowOpen: false })}>
          <IDown />
        </button>
        {!isLocalId(track.id) && (
              <div className="seg small mode-switch" role="tablist" aria-label="Song or video">
                <button role="tab" aria-selected={!videoOn} className={!videoOn ? "on" : ""} onClick={() => void setVideoMode(false)}>
                  Song
                </button>
                <button role="tab" aria-selected={videoOn} className={videoOn ? "on" : ""} onClick={() => void setVideoMode(true)}>
                  Video
                </button>
              </div>
            )}
        <div className="seg panels" role="tablist" aria-label="Side panel">
          <button role="tab" aria-selected={panel === "lyrics"} className={panel === "lyrics" ? "on" : ""} onClick={() => patch({ panel: "lyrics" })}>
            Lyrics
          </button>
          <button role="tab" aria-selected={panel === "queue"} className={panel === "queue" ? "on" : ""} onClick={() => patch({ panel: "queue" })}>
            Up next
          </button>
        </div>
        {!video && (
          <button className="icon-btn np-full" title={full ? "Leave full screen (F)" : "Full screen (F)"} onClick={() => useFull.setState({ on: !full })}>
            {full ? <IShrink size={18} /> : <IExpand size={18} />}
          </button>
        )}
      </div>
      <div className="np-body">
        {!split && !lyricsFocus && (
          <section className="np-left" aria-label="Player">
            {video ? <VideoView track={track} theater={theater} setTheater={setTheater} /> : <Cover track={track} />}
            {video ? <div className="watch-info"><Controls track={track} video /></div> : <Controls track={track} />}
          </section>
        )}
        <section className="np-right" aria-label={panel === "lyrics" ? "Lyrics" : "Up next"}>
          {panel === "lyrics" ? <LyricsView key={track.id} track={track} focus={lyricsFocus} tools={tools} /> : <QueueView />}
          {panel === "lyrics" && (
            <div className="np-right-foot">
              <button className="pill" onClick={() => setFocus(!focus)}>
                {!lyricsFocus ? "Focus lyrics" : split ? "Normal lyrics" : video ? "Show video" : "Show cover"}
              </button>
              <button className="pill" aria-pressed={tools} onClick={() => setTools(!tools)}>
                {tools ? "Hide options" : "Lyrics options"}
              </button>
            </div>
          )}
        </section>
      </div>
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
