// The frame around the pages: sidebar, top bar, player bar and the Now Playing view.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { usePlayer } from "../player/store";
import { next, prev, seek, setSleep, setSpeed, toggle, useSleep, useSpeed } from "../player/engine";
import { useLibrary } from "../library/store";
import { useSettings } from "../theme/settings";
import { useAsync } from "../lib/useAsync";
import { activeLine, lrclib, type Lyrics } from "../lib/lyrics";
import { time } from "../lib/format";
import { yt } from "../yt/client";
import { plainLyrics, suggestions } from "../yt/music";
import type { Track } from "../yt/types";
import { useNav } from "./nav";
import { toast, useToasts } from "./toast";
import { Art, Artists, LikeButton, trackMenu, useMenu } from "./common";
import {
  IBack, IClock, IDown, IExpand, IForward, IHeartFill, IHome, ILyrics, IMute, INext, IPause, IPlay,
  IPlus, IPrev, IQueue, IRadio, IRepeat, IRepeatOne, ISearch, ISettings, IShuffle, IVolume,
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
  const go = useNav((s) => s.go);
  const playlists = useLibrary((s) => s.playlists);
  const create = useLibrary((s) => s.createPlaylist);
  const on = (name: string, id?: string) => route.name === name && (!id || ("id" in route && route.id === id));
  return (
    <nav className="sidebar" aria-label="Main">
      <div className="brand">
        <img src="/icon.webp" alt="" />
        <span className="lbl">Kairos</span>
      </div>
      <button className={`nav-item ${on("home") ? "on" : ""}`} onClick={() => go({ name: "home" })}>
        <IHome /> <span className="lbl">Home</span>
      </button>
      <button className={`nav-item ${on("search") ? "on" : ""}`} onClick={() => document.getElementById("search")?.focus()}>
        <ISearch /> <span className="lbl">Search</span>
      </button>
      <button className={`nav-item ${on("library") ? "on" : ""}`} onClick={() => go({ name: "library" })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 4v16M9 4v16M14 4l5 16" /></svg> <span className="lbl">Library</span>
      </button>
      <button className={`nav-item ${on("stats") ? "on" : ""}`} onClick={() => go({ name: "stats" })}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 20V10M12 20V4M18 20v-7" /></svg> <span className="lbl">Stats</span>
      </button>
      <div className="nav-label lbl">Your library</div>
      <button className={`nav-item ${on("liked") ? "on" : ""}`} onClick={() => go({ name: "liked" })}>
        <IHeartFill /> <span className="lbl">Liked songs</span>
      </button>
      <button className={`nav-item ${on("history") ? "on" : ""}`} onClick={() => go({ name: "history" })}>
        <IClock /> <span className="lbl">Recently played</span>
      </button>
      <div className="nav-label with-action lbl">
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
      <div className="nav-playlists lbl">
        {playlists.length === 0 && <p className="nav-empty">No playlists yet.</p>}
        {playlists.map((p) => (
          <button key={p.id} className={`nav-item small ${on("local", p.id) ? "on" : ""}`} onClick={() => go({ name: "local", id: p.id })}>
            <span className="ellipsis">{p.name}</span>
          </button>
        ))}
      </div>
      <button className={`nav-item bottom ${on("settings") ? "on" : ""}`} onClick={() => go({ name: "settings" })}>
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

/** The Starry Horizon seek bar: drag, click or use the arrow keys to move through the song. */
function StarrySeek() {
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
        className="starry"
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
        {STREAKS.map(([x, y, w], i) => (
          <i key={`s${i}`} className="streak" style={{ left: `${x}%`, top: `${y}%`, width: w, animationDelay: `${i * 0.6}s` }} />
        ))}
        {STARS.map((st, i) => (
          <i key={i} className="star" style={{ left: `${st.x}%`, top: `${st.y}%`, animationDelay: `${st.d}s` }} />
        ))}
        <i className="cloud left" />
        <i className="cloud right" />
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

// ---- Now Playing -----------------------------------------------------------

async function loadLyrics(t: Track): Promise<Lyrics | null> {
  const synced = await lrclib(t);
  if (synced?.synced) return synced;
  const plain = await plainLyrics(await yt(), t.id);
  if (plain) return { synced: null, plain, source: "YouTube Music" };
  return synced;
}

function LyricsView({ track }: { track: Track }) {
  const res = useAsync(`lyrics:${track.id}`, () => loadLyrics(track));
  const position = usePlayer((s) => s.position);
  const size = useSettings((s) => s.lyricsSize);
  const box = useRef<HTMLDivElement>(null);
  const userScrolled = useRef(0);
  const lines = res.data?.synced ?? null;
  const cur = lines ? activeLine(lines, position + 0.15) : -1;

  useEffect(() => {
    // Keep the sung line in the middle, unless the user scrolled in the last 4 s.
    if (cur < 0 || Date.now() - userScrolled.current < 4000) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [cur]);

  if (res.loading && !res.data) return <div className="lyrics-msg">Looking for lyrics…</div>;
  if (!res.data) return <div className="lyrics-msg">No lyrics found for this song.</div>;
  if (!lines) {
    return (
      <div className={`lyrics plain size-${size}`} ref={box}>
        {res.data.plain?.split("\n").map((l, i) => <p key={i}>{l || "\u00a0"}</p>)}
        <div className="lyrics-source">Lyrics from {res.data.source}</div>
      </div>
    );
  }
  return (
    <div
      className={`lyrics synced size-${size}`}
      ref={box}
      onWheel={() => (userScrolled.current = Date.now())}
    >
      <div className="lyrics-pad" />
      {lines.map((l, i) => {
        const end = lines[i + 1]?.time ?? l.time + 5;
        const p = i === cur ? Math.min(1, Math.max(0, (position - l.time) / (end - l.time))) : i < cur ? 1 : 0;
        return (
          <button
            key={i}
            data-i={i}
            className={`lyric ${i === cur ? "now" : i < cur ? "past" : ""} ${l.text ? "" : "gap"}`}
            style={{ ["--p" as string]: p }}
            onClick={() => seek(l.time)}
          >
            {l.text || "♪"}
          </button>
        );
      })}
      <div className="lyrics-pad" />
      <div className="lyrics-source">Lyrics from {res.data.source} · click a line to jump there</div>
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
  useEffect(() => curRef.current?.scrollIntoView({ block: "start" }), []);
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

export function NowPlaying() {
  const track = usePlayer((s) => s.queue[s.index]);
  const panel = usePlayer((s) => s.panel);
  const patch = usePlayer((s) => s.patch);
  const error = usePlayer((s) => s.error);
  const [focus, setFocus] = useState(false);
  const showMenu = useMenu((s) => s.show);
  const sleep = useSleep();
  const rate = useSpeed((s) => s.rate);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!sleep.at) return;
    const t = setInterval(() => tick((n) => n + 1), 15_000); // keeps "12 min" current
    return () => clearInterval(t);
  }, [sleep.at]);
  if (!track) return null;
  const sleepLabel = sleep.endOfSong ? "End of song" : sleep.at ? `${Math.max(1, Math.round((sleep.at - Date.now()) / 60_000))} min` : "Timer";
  const bigArt = track.thumb?.replace(/=w\d+-h\d+/, "=w1080-h1080");
  const lyricsFocus = focus && panel === "lyrics";
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`https://music.youtube.com/watch?v=${track.id}`);
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link");
    }
  };
  return (
    <div className={`nowplaying ${lyricsFocus ? "focus" : ""}`} role="dialog" aria-label="Now Playing">
      <div className="wash" aria-hidden="true" />
      <div className="np-head">
        <button className="icon-btn round big" title="Close (Esc)" aria-label="Close Now Playing" onClick={() => patch({ nowOpen: false })}>
          <IDown />
        </button>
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
        {!lyricsFocus && (
          <section className="np-left" aria-label="Player">
            <Art src={bigArt} className="np-art" />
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
            <Volume />
            <div className="np-tools">
              <button className="tool" onClick={() => (patch({ radio: true }), toast("Radio is on: similar songs will follow"))}>
                <IRadio size={20} /> Radio
              </button>
              <button className="tool" onClick={share}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5" /></svg> Share
              </button>
              <button
                className={`tool ${sleep.at || sleep.endOfSong ? "on" : ""}`}
                onClick={(e) =>
                  showMenu(e, [
                    ...[15, 30, 45, 60, 90].map((m) => ({ label: `${m} minutes`, onClick: () => setSleep(m) })),
                    { label: "End of this song", onClick: () => setSleep("end") },
                    ...(sleep.at || sleep.endOfSong ? ["sep" as const, { label: "Turn off", onClick: () => setSleep(null) }] : []),
                  ])
                }
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z" /></svg> {sleepLabel}
              </button>
              <button
                className={`tool ${rate !== 1 ? "on" : ""}`}
                onClick={(e) => showMenu(e, [0.75, 0.9, 1, 1.1, 1.25, 1.5].map((r) => ({ label: `${r}×${r === rate ? "  ✓" : ""}`, onClick: () => setSpeed(r) })))}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 13l4-4M4.9 19a9 9 0 1114.2 0" /></svg> {rate === 1 ? "Speed" : `${rate}×`}
              </button>
              {track.album?.id && (
                <button className="tool" onClick={() => useNav.getState().go({ name: "album", id: track.album!.id! })}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" /></svg> Album
                </button>
              )}
            </div>
          </section>
        )}
        <section className="np-right" aria-label={panel === "lyrics" ? "Lyrics" : "Up next"}>
          {panel === "lyrics" ? <LyricsView key={track.id} track={track} /> : <QueueView />}
          {panel === "lyrics" && (
            <div className="np-right-foot">
              <button className="pill" onClick={() => setFocus(!focus)}>
                {lyricsFocus ? "Show cover" : "Focus lyrics"}
              </button>
              {lyricsFocus && (
                <div className="mini-np">
                  <Art src={track.thumb} className="mini-art" />
                  <div className="t-text">
                    <div className="t-title">{track.title}</div>
                    <div className="t-artists">{track.artists.map((a) => a.name).join(", ")}</div>
                  </div>
                  <Transport />
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** The soft album-colour wash behind every page. Drawn with gradients, not a blurred photo, so it costs almost nothing. */
export function Backdrop() {
  const blur = useSettings((s) => s.blur);
  return <div className={`backdrop wash-${blur}`} aria-hidden="true"><div className="wash" /></div>;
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
