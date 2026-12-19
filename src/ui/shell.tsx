// The frame around the pages: sidebar, top bar, player bar and the Now Playing view.

import { useEffect, useRef, useState } from "react";
import { usePlayer } from "../player/store";
import { next, prev, seek, toggle } from "../player/engine";
import { useLibrary } from "../library/store";
import { useSettings } from "../theme/settings";
import { useAsync } from "../lib/useAsync";
import { activeLine, lrclib, type Lyrics } from "../lib/lyrics";
import { time } from "../lib/format";
import { yt } from "../yt/client";
import { plainLyrics } from "../yt/music";
import type { Track } from "../yt/types";
import { useNav } from "./nav";
import { useToasts } from "./toast";
import { Art, Artists, LikeButton, trackMenu, useMenu } from "./common";
import {
  IBack, IClock, IDown, IExpand, IForward, IHeartFill, IHome, ILyrics, IMute, INext, IPause, IPlay,
  IPlus, IPrev, IQueue, IRepeat, IRepeatOne, ISearch, ISettings, IShuffle, IVolume,
} from "./icons";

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
        <span>Kairos</span>
      </div>
      <button className={`nav-item ${on("home") ? "on" : ""}`} onClick={() => go({ name: "home" })}>
        <IHome /> Home
      </button>
      <button className={`nav-item ${on("search") ? "on" : ""}`} onClick={() => document.getElementById("search")?.focus()}>
        <ISearch /> Search
      </button>
      <div className="nav-label">Your library</div>
      <button className={`nav-item ${on("liked") ? "on" : ""}`} onClick={() => go({ name: "liked" })}>
        <IHeartFill /> Liked songs
      </button>
      <button className={`nav-item ${on("history") ? "on" : ""}`} onClick={() => go({ name: "history" })}>
        <IClock /> Recently played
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
      <button className={`nav-item bottom ${on("settings") ? "on" : ""}`} onClick={() => go({ name: "settings" })}>
        <ISettings /> Settings
      </button>
    </nav>
  );
}

export function TopBar() {
  const { back, forward, go, index, stack } = useNav();
  const route = stack[index];
  const [q, setQ] = useState(route.name === "search" ? route.q : "");
  useEffect(() => {
    if (route.name === "search") setQ(route.q);
  }, [route]);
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
          if (q.trim()) go({ name: "search", q: q.trim() });
        }}
      >
        <ISearch size={18} />
        <input id="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs, albums, artists" autoComplete="off" spellCheck={false} />
        <kbd>Ctrl K</kbd>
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
  if (!track) return null;
  return (
    <div className="nowplaying" role="dialog" aria-label="Now Playing">
      {track.thumb && <img className="np-bg" src={track.thumb} alt="" referrerPolicy="no-referrer" />}
      <div className="np-left">
        <Art src={track.thumb?.replace(/=w544-h544/, "=w1080-h1080")} className="np-art" />
        <div className="np-meta">
          <h1 title={track.title}>{track.title}</h1>
          <Artists list={track.artists} className="np-artists" />
          {track.album && <div className="np-album">{track.album.name}</div>}
          {error && <div className="np-error">{error}</div>}
        </div>
        <SeekBar big />
        <Transport big />
      </div>
      <div className="np-right">
        <div className="tabs">
          <button className={`chip ${panel === "lyrics" ? "on" : ""}`} onClick={() => patch({ panel: "lyrics" })}>
            Lyrics
          </button>
          <button className={`chip ${panel === "queue" ? "on" : ""}`} onClick={() => patch({ panel: "queue" })}>
            Up next
          </button>
          <button className="icon-btn np-close" title="Close (Esc)" onClick={() => patch({ nowOpen: false })}>
            <IDown />
          </button>
        </div>
        {panel === "lyrics" ? <LyricsView key={track.id} track={track} /> : <QueueView />}
      </div>
    </div>
  );
}

export function Backdrop() {
  const thumb = usePlayer((s) => s.queue[s.index]?.thumb);
  const blur = useSettings((s) => s.blur);
  if (!thumb || blur === "off") return <div className="backdrop" />;
  return (
    <div className={`backdrop blur-${blur}`}>
      <img key={thumb} src={thumb} alt="" referrerPolicy="no-referrer" />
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
