// The frame around the pages: sidebar, top bar, player bar and the Now Playing view.

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { isLocalId } from "../library/localFiles";
import { openUpdate, skipUpdate, useUpdate } from "../lib/updates";
import { useSound } from "../player/sound";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { usePlayer } from "../player/store";
import { audioElement, next, prev, seek, setSleep, setSpeed, setVideoMode, toggle, useSleep, useSpeed, useVideo, videoUrlFor } from "../player/engine";
import { useLibrary } from "../library/store";
import { useSettings, type SeekScene } from "../theme/settings";
import { useAsync } from "../lib/useAsync";
import { activeLine, lrclib, netease, parseLrc, toLrc, translateLines, type LyricLine, type Lyrics, type SourceId, type Word } from "../lib/lyrics";
import { hash, useLyricsPrefs } from "../lib/lyricsPrefs";
import { time } from "../lib/format";
import { yt } from "../yt/client";
import { plainLyrics, suggestions } from "../yt/music";
import type { Track } from "../yt/types";
import { useNav, type Route } from "./nav";
import { toast, useToasts } from "./toast";
import { Art, Artists, LikeButton, trackMenu, useMenu } from "./common";
import {
  IBack, IClock, IDownload, IDown, IExpand, IForward, IHeartFill, IHome, ILyrics, IMute, INext, IPause, IPlay,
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
      <button title="Stats" className={`nav-item ${on("stats") ? "on" : ""}`} onClick={() => go({ name: "stats" })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 20V10M12 20V4M18 20v-7" /></svg> <span className="lbl">Stats</span>
      </button>
      <div className="nav-label">Your library</div>
      <button title="Liked songs" className={`nav-item ${on("liked") ? "on" : ""}`} onClick={() => go({ name: "liked" })}>
        <IHeartFill /> <span className="lbl">Liked songs</span>
      </button>
      <button title="Recently played" className={`nav-item ${on("history") ? "on" : ""}`} onClick={() => go({ name: "history" })}>
        <IClock /> <span className="lbl">Recently played</span>
      </button>
      <button title="Downloads" className={`nav-item ${on("downloads") ? "on" : ""}`} onClick={() => go({ name: "downloads" })}>
        <IDownload size={22} /> <span className="lbl">Downloads</span>
      </button>
      <button title="Music on this PC" className={`nav-item ${on("localfiles") ? "on" : ""}`} onClick={() => go({ name: "localfiles" })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><circle cx="11" cy="15" r="2" /><path d="M13 15V9l3 1" /></svg> <span className="lbl">Music on this PC</span>
      </button>
      <div className="nav-label with-action">
        Playlists
        <button
          className="icon-btn"
          title="New playlist"
          onClick={() => {
            const name = window.prompt("Name for the new playlist", "My playlist");
            if (name != null) go({ name: "local", id: create(name) });
          }}
        >
          <IPlus size={16} />
        </button>
      </div>
      <div className="nav-playlists">
        {playlists.length === 0 && <p className="nav-empty">No playlists yet.</p>}
        {playlists.map((p) => (
          <button key={p.id} className={`nav-item small ${on("local", p.id) ? "on" : ""}`} onClick={() => go({ name: "local", id: p.id })}>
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

function SeekBar({ big = false }: { big?: boolean }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? position;
  const pct = duration ? Math.min(100, (shown / duration) * 100) : 0;
  return (
    <div className={`seek ${big ? "big" : ""}`}>
      <span className="time">{time(shown)}</span>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.1}
        value={shown}
        aria-label="Seek"
        style={{ ["--pct" as string]: `${pct}%` }}
        onChange={(e) => setDrag(Number(e.target.value))}
        onPointerUp={() => {
          if (drag != null) seek(drag);
          setDrag(null);
        }}
        onKeyUp={() => {
          if (drag != null) seek(drag);
          setDrag(null);
        }}
      />
      <span className="time">{time(duration)}</span>
    </div>
  );
}

// Stars and shooting stars for the Starry Horizon seek bar (Kairos's default scene).
const STARS = [6, 13, 21, 29, 37, 46, 53, 61, 69, 77, 84, 92].map((x, i) => ({ x, y: [22, 60, 34, 70, 18, 52, 28, 66, 40, 20, 58, 32][i], d: i * 0.37 }));
const STREAKS = [ [38, 18, 54], [58, 42, 40], [72, 12, 62], [86, 34, 38] ];
export const SEEK_SCENES: [SeekScene, string][] = [
  ["starry", "Starry Horizon"],
  ["waves", "Ocean Waves"],
  ["sunset", "Sunset Hills"],
  ["aurora", "Aurora"],
  ["rain", "Rainy Night"],
  ["pulse", "Neon Pulse"],
  ["classic", "Classic"],
];

/** The decorations of each seek bar scene; the colours and motion are in styles.css. */
export function SceneArt({ scene }: { scene: SeekScene }) {
  switch (scene) {
    case "starry":
      return (
        <>
          {STREAKS.map(([x, y, w], i) => (
            <i key={`s${i}`} className="streak" style={{ left: `${x}%`, top: `${y}%`, width: w }} />
          ))}
          {STARS.map((st, i) => (
            <i key={i} className="star" style={{ left: `${st.x}%`, top: `${st.y}%` }} />
          ))}
        </>
      );
    case "waves":
      return (
        <>
          <i className="wave w1" />
          <i className="wave w2" />
        </>
      );
    case "sunset":
      return (
        <>
          <i className="sun" />
          <i className="hill h1" />
          <i className="hill h2" />
        </>
      );
    case "pulse":
      return (
        <span className="bars">
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${(i * 0.13) % 1.1}s` }} />
          ))}
        </span>
      );
    case "rain":
      return (
        <>
          {STARS.map((st, i) => (
            <i key={i} className="drop" style={{ left: `${(st.x + 3) % 100}%`, animationDelay: `${st.d * 1.7}s` }} />
          ))}
        </>
      );
    case "aurora":
      return (
        <>
          <i className="band b1" />
          <i className="band b2" />
        </>
      );
    default:
      return null; // classic: just the fill
  }
}

/** The scene seek bar: drag, click or use the arrow keys to move through the song. */
function StarrySeek() {
  const scene = useSettings((s) => s.seekScene);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [drag, setDrag] = useState<number | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const shown = drag ?? position;
  const pct = duration ? Math.min(100, (shown / duration) * 100) : 0;
  const at = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (duration || 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
      seek(Math.min(duration, Math.max(0, position + (e.key === "ArrowRight" ? 5 : -5))));
    }
  };
  return (
    <div className="starry-wrap">
      <div
        ref={bar}
        className={`starry scene-${scene}`}
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${time(shown)} of ${time(duration)}`}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(at(e));
        }}
        onPointerMove={(e) => drag != null && setDrag(at(e))}
        onPointerUp={(e) => {
          seek(at(e));
          setDrag(null);
        }}
        style={{ ["--pct" as string]: `${pct}%` }}
      >
        <div className="starry-fill" />
        <SceneArt scene={scene} />
        <i className="knob" />
      </div>
      <div className="starry-times">
        <span>{time(shown)}</span>
        <span>-{time(Math.max(0, duration - shown))}</span>
      </div>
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
        <SeekBar />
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
  const update = useUpdate((s) => s.update);
  if (!update) return null;
  return (
    <div className="update-note" role="status">
      <b>Kairos {update.version} is out</b>
      <div className="update-actions">
        <button className="btn primary sm" onClick={openUpdate}>Get it</button>
        <button className="btn ghost sm" onClick={skipUpdate}>Not now</button>
      </div>
    </div>
  );
}

// ---- Now Playing -----------------------------------------------------------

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

async function loadLyrics(t: Track, source: SourceId, custom: string | undefined, words: boolean): Promise<Lyrics | null> {
  if (source === "custom") return custom ? fromText(custom, "your edit") : null;
  if (source === "lrclib") return lrclib(t);
  if (source === "netease") return netease(t);
  if (source === "youtube") return isLocalId(t.id) ? null : ytPlain(t);
  if (custom) return fromText(custom, "your edit");
  // Best match: both timed sources at once; word timing wins when it is wanted.
  const [lr, ne] = await Promise.all([lrclib(t).catch(() => null), netease(t).catch(() => null)]);
  const neWords = !!ne?.synced?.some((l) => l.words);
  if (words && neWords) return ne;
  if (lr?.synced) return lr;
  if (ne?.synced) return ne;
  return (isLocalId(t.id) ? null : await ytPlain(t)) ?? lr ?? ne;
}

function useExtraLines(key: string, texts: string[] | null) {
  const { extra, to } = useLyricsPrefs();
  return useAsync(extra !== "off" && texts?.length ? `tr:${key}:${to}` : null, () => translateLines(texts ?? [], to));
}

function LyricsView({ track, focus, tools }: { track: Track; focus: boolean; tools: boolean }) {
  const prefs = useLyricsPrefs();
  const pref = prefs.songs[track.id] ?? {};
  const source = pref.source ?? "auto";
  const offset = pref.offset ?? 0;
  const custom = prefs.custom[track.id];
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}`;
  const res = useAsync(`lyrics:${key}`, () => loadLyrics(track, source, custom, prefs.words));
  const size = useSettings((s) => s.lyricsSize);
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
    if (cur < 0 || Date.now() - userScrolled.current < 4000) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`);
    if (!el) return;
    // Start on the line; only glide between lines. Gliding from the top while the player opens dropped frames.
    el.scrollIntoView({ block: "center", behavior: placed.current ? "smooth" : "instant" });
    placed.current = true;
  }, [cur, focus]);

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
  const shift = (d: number) => prefs.setSong(track.id, { offset: Math.round((offset + d) * 10) / 10 });

  const bar = (
    <div className="lyr-bar">
      <button
        className="pill sm"
        onClick={(e) =>
          showMenu(e, SOURCES.filter(([id]) => id !== "custom" || custom).map(([id, label]) => ({
            label: `${id === source ? "✓ " : ""}${label}`,
            onClick: () => prefs.setSong(track.id, { source: id }),
          })))
        }
      >
        Source: {SOURCES.find(([id]) => id === source)?.[1]}
      </button>
      {lines && (
        <span className="lyr-timing" title="Lyrics early or late? Move them here.">
          <button className="pill sm" onClick={() => shift(-0.5)} aria-label="Show lyrics earlier">−</button>
          <span>{offset === 0 ? "In time" : `${offset > 0 ? "+" : ""}${offset.toFixed(1)} s`}</span>
          <button className="pill sm" onClick={() => shift(0.5)} aria-label="Show lyrics later">+</button>
        </span>
      )}
      <button className={`pill sm ${prefs.extra === "translate" ? "on" : ""}`} onClick={() => prefs.set({ extra: prefs.extra === "translate" ? "off" : "translate" })}>
        Translate
      </button>
      <button className={`pill sm ${prefs.extra === "romanize" ? "on" : ""}`} onClick={() => prefs.set({ extra: prefs.extra === "romanize" ? "off" : "romanize" })}>
        Romanize
      </button>
      {lines && (
        <button className={`pill sm ${prefs.style === "kinetic" ? "on" : ""}`} onClick={() => prefs.set({ style: prefs.style === "kinetic" ? "list" : "kinetic" })}>
          Kinetic
        </button>
      )}
      <button className="pill sm" onClick={() => setEditing(true)}>Edit</button>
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
        <div className={`lyrics plain size-${size}`} ref={box}>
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
  if (prefs.style === "kinetic") {
    return (
      <div className="lyr-wrap">
        {tools && bar}
        {extraNote && <div className="lyr-note">{extraNote}</div>}
        <Kinetic lines={lines} cur={cur} offset={offset} sub={cur >= 0 && lines[cur].text ? sub(cur) : undefined} />
      </div>
    );
  }
  return (
    <div className="lyr-wrap">
      {tools && bar}
      {extraNote && <div className="lyr-note">{extraNote}</div>}
      <div className={`lyrics synced size-${size}`} ref={box} onWheel={() => (userScrolled.current = Date.now())}>
        <div className="lyrics-pad" />
        {lines.map((l, i) => {
          const now = i === cur;
          const words = now && prefs.words && l.words;
          const s = l.text ? sub(i) : undefined;
          return (
            <Fragment key={i}>
            <button
              data-i={i}
              className={`lyric ${now ? "now" : ""} ${l.text ? "" : "gap"}`}
              onClick={() => seek(Math.max(0, l.time + offset))}
            >
              {words ? <SungWords words={words} offset={offset} /> : l.text || "♪"}
            </button>
            {s && <div className={`lyr-sub ${now ? "now" : ""}`}>{s}</div>}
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

/** How many of these words have started. Reads the audio clock every frame, but redraws only when a word starts. */
function useSung(words: Word[], offset: number): number {
  const [sung, setSung] = useState(0);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      const a = audioElement();
      const t = (a.paused ? usePlayer.getState().position : a.currentTime) + 0.05 - offset;
      setSung(words.filter((w) => w.time <= t).length);
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [words, offset]);
  return sung;
}

function SungWords({ words, offset }: { words: Word[]; offset: number }) {
  const sung = useSung(words, offset);
  return words.map((w, j) => (
    <span key={j} className={`w ${j < sung ? "on" : ""}`}>
      {w.text}
    </span>
  ));
}

/** Words with times: the source's own, or the line's time shared out evenly. */
function wordsOf(l: LyricLine, end: number): Word[] {
  if (l.words?.length) return l.words;
  const parts = l.text.split(/(?<=\s)/);
  const span = Math.min(end - l.time, Math.max(1, parts.length * 0.45));
  const step = span / Math.max(1, parts.length);
  return parts.map((text, i) => ({ time: l.time + i * step, end: l.time + (i + 1) * step, text }));
}

/** One line at a time, big, each word rising in as it is sung. */
function Kinetic({ lines, cur, offset, sub }: { lines: LyricLine[]; cur: number; offset: number; sub?: string }) {
  const i = Math.max(0, cur);
  const line = lines[i];
  const next = lines.slice(i + 1).find((l) => l.text);
  const words = useMemo(() => (line.text ? wordsOf(line, lines[i + 1]?.time ?? line.time + 5) : []), [lines, line, i]);
  const sung = useSung(words, offset);
  return (
    <div className="kinetic" onClick={() => seek(line.time)}>
      <div className="k-line" key={i}>
        {cur < 0 || !line.text ? (
          <span className="kw on">♪</span>
        ) : (
          words.map((w, j) => (
            <span key={j} className={`kw ${j < sung ? "on" : ""}`}>
              {w.text}
            </span>
          ))
        )}
      </div>
      {sub && <div className="lyr-sub now">{sub}</div>}
      {next && <div className="k-next">{next.text}</div>}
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

function QueueView() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const radio = usePlayer((s) => s.radio);
  const { playAt, removeAt } = usePlayer.getState();
  const showMenu = useMenu((s) => s.show);
  const curRef = useRef<HTMLDivElement>(null);
  // Braces matter: newer Chromium returns a Promise here, and React would call it as the cleanup.
  useEffect(() => {
    curRef.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <div className="queue">
      {queue.map((t, i) => (
        <div
          key={`${t.id}-${i}`}
          ref={i === index ? curRef : undefined}
          className={`qrow ${i === index ? "current" : ""} ${i < index ? "past" : ""}`}
          onDoubleClick={() => playAt(i)}
          onContextMenu={(e) =>
            showMenu(e, trackMenu(t, i === index ? [] : ["sep", { label: "Remove from queue", danger: true, onClick: () => removeAt(i) }]))
          }
        >
          <button className="qrow-play" onClick={() => (i === index ? toggle() : playAt(i))} title="Play">
            <Art src={t.thumb} />
          </button>
          <div className="t-text">
            <div className="t-title">{t.title}</div>
            <div className="t-artists">{t.artists.map((a) => a.name).join(", ")}</div>
          </div>
          <span className="t-dur">{time(t.duration)}</span>
        </div>
      ))}
      {radio && <p className="queue-note">Radio is on: similar songs are added as you listen.</p>}
    </div>
  );
}

/** The current line of the song's lyrics, as a subtitle over the video. */
function VideoSubtitle({ track }: { track: Track }) {
  const prefs = useLyricsPrefs();
  const pref = prefs.songs[track.id] ?? {};
  const source = pref.source ?? "auto";
  const custom = prefs.custom[track.id];
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}`;
  const res = useAsync(`lyrics:${key}`, () => loadLyrics(track, source, custom, prefs.words));
  const position = usePlayer((s) => s.position);
  const lines = res.data?.synced;
  if (!lines) return null;
  const i = activeLine(lines, position + 0.15 - (pref.offset ?? 0));
  const text = i >= 0 ? lines[i].text : "";
  return text ? <div className="video-sub">{text}</div> : null;
}

/** The music video, muted, following the audio element (which plays the sound). */
function VideoView({ track, theater, setTheater }: { track: Track; theater: boolean; setTheater: (b: boolean) => void }) {
  const vid = useVideo((s) => s.map[track.id]);
  const problem = useVideo((s) => s.error);
  const subs = useSettings((s) => s.videoSubs);
  const set = useSettings((s) => s.set);
  const el = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"wait" | "ready" | "error">("wait");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!vid) return;
    let live = true;
    setState("wait");
    videoUrlFor(vid)
      .then((url) => {
        if (live && el.current) el.current.src = url;
      })
      .catch((e: unknown) => {
        if (!live) return;
        console.warn("[kairos] video failed", e);
        setState("error");
        setMsg(/not a bot|sign in/i.test(String(e)) ? "YouTube wants this connection to prove it isn't a bot." : "This video couldn't load.");
      });
    return () => {
      live = false;
      const v = el.current;
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
    };
  }, [vid]);

  useEffect(() => {
    // Keep the picture on the sound: same play state, speed and time (within 0.35 s).
    const t = setInterval(() => {
      const v = el.current;
      const a = audioElement();
      if (!v || !v.currentSrc || v.readyState < 1) return;
      if (Math.abs(v.playbackRate - a.playbackRate) > 0.01) v.playbackRate = a.playbackRate;
      if (Math.abs(v.currentTime - a.currentTime) > 0.35) v.currentTime = a.currentTime;
      if (a.paused && !v.paused) v.pause();
      else if (!a.paused && v.paused && !v.ended) void v.play().catch(() => undefined);
    }, 200);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="np-video">
      <video ref={el} muted playsInline onLoadedData={() => setState("ready")} onError={() => (setState("error"), setMsg("The video didn't load."))} onDoubleClick={() => setTheater(!theater)} />
      {state === "wait" && !problem && <div className="video-msg">Loading the video…</div>}
      {(problem || state === "error") && <div className="video-msg">{problem ?? msg} The song keeps playing.</div>}
      {subs && state === "ready" && <VideoSubtitle track={track} />}
      <div className="video-tools">
        <button className={`pill sm ${subs ? "on" : ""}`} onClick={() => set({ videoSubs: !subs })} title="Lyrics as subtitles">
          CC
        </button>
        <button className="pill sm" onClick={() => setTheater(!theater)} title="Bigger video (double-click it too)">
          {theater ? "Smaller" : "Bigger"}
        </button>
      </div>
    </div>
  );
}

const bigArt = (t: Track) => t.thumb?.replace(/=w\d+-h\d+/, "=w1080-h1080");

/** Everything under the cover: title, seek bar, buttons, volume and tools. */
function Controls({ track }: { track: Track }) {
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
      <StarrySeek />
      <Transport big />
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
          onClick={() => {
            patch({ nowOpen: false });
            useNav.getState().go({ name: "settings" });
            setTimeout(() => document.getElementById("sound")?.scrollIntoView({ block: "start", behavior: "smooth" }), 80);
          }}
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
        <Art className="np-art" />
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
      <Art src={bigArt(track)} className="np-art" />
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
  if (!track) return null;
  const lyricsFocus = focus && panel === "lyrics";
  const video = videoOn && !isLocalId(track.id);
  const view = video && <VideoView track={track} theater={theater} setTheater={setTheater} />;
  return (
    <div className={`nowplaying ${split ? "beside" : ""} ${lyricsFocus ? "focus" : ""} ${video && theater && !lyricsFocus ? "theater" : ""}`} role="dialog" aria-label="Now Playing">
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
        <div className="seg" role="tablist" aria-label="Side panel">
          <button role="tab" aria-selected={panel === "lyrics"} className={panel === "lyrics" ? "on" : ""} onClick={() => patch({ panel: "lyrics" })}>
            Lyrics
          </button>
          <button role="tab" aria-selected={panel === "queue"} className={panel === "queue" ? "on" : ""} onClick={() => patch({ panel: "queue" })}>
            Up next
          </button>
        </div>
      </div>
      <div className="np-body">
        {split && view}
        {!split && !lyricsFocus && (
          <section className={`np-left ${video ? "with-video" : ""}`} aria-label="Player">
            {view || <Art src={bigArt(track)} className="np-art" />}
            <Controls track={track} />
          </section>
        )}
        <section className="np-right" aria-label={panel === "lyrics" ? "Lyrics" : "Up next"}>
          {panel === "lyrics" ? <LyricsView key={track.id} track={track} focus={lyricsFocus} tools={tools} /> : <QueueView />}
          {panel === "lyrics" && (
            <div className="np-right-foot">
              <button className="pill" onClick={() => setFocus(!focus)}>
                {!lyricsFocus ? "Focus lyrics" : split ? "Normal lyrics" : "Show cover"}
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
        </div>
      ))}
    </div>
  );
}
