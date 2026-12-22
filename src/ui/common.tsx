// Shared pieces: artwork, artist links, the right-click menu, track lists and carousels.

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { isLocalId } from "../library/localFiles";
import { download, isDownloaded, removeSaved, useOffline } from "../library/offline";
import { create } from "zustand";
import type { ArtistRef, Card, Track } from "../yt/types";
import { usePlayer } from "../player/store";
import { toggle } from "../player/engine";
import { useLibrary } from "../library/store";
import { useNav } from "./nav";
import { toast } from "./toast";
import { useReorder } from "./reorder";
import { time } from "../lib/format";
import { IHeart, IHeartFill, IMore, IMusic, IPause, IPlay, IDownload } from "./icons";

export function Art({ src, alt = "", className = "", round = false }: { src?: string; alt?: string; className?: string; round?: boolean }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return (
    <div className={`art ${round ? "round" : ""} ${className}`}>
      {src && !broken ? (
        <img src={src} alt={alt} loading="lazy" draggable={false} referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <IMusic size={28} />
      )}
    </div>
  );
}

export function Artists({ list, className = "" }: { list: ArtistRef[]; className?: string }) {
  const go = useNav((s) => s.go);
  if (!list.length) return <span className={className}>Unknown artist</span>;
  return (
    <span className={`artists ${className}`}>
      {list.map((a, i) => (
        <span key={`${a.name}-${i}`}>
          {i > 0 && ", "}
          {a.id ? (
            <button
              className="link"
              onClick={(e) => {
                e.stopPropagation();
                go({ name: "artist", id: a.id! });
              }}
            >
              {a.name}
            </button>
          ) : (
            a.name
          )}
        </span>
      ))}
    </span>
  );
}

/** Grey placeholder shapes in the page's own layout while it loads, so nothing jumps when it arrives. */
export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="page skeleton-page" role="status" aria-label={label}>
      <div className="skel skel-title" />
      <div className="skel skel-line" />
      <div className="skel-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skel-tile">
            <div className="skel skel-sq" />
            <div className="skel-lines">
              <div className="skel skel-line" />
              <div className="skel skel-line short" />
            </div>
          </div>
        ))}
      </div>
      <div className="skel-row">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="skel skel-card" />
        ))}
      </div>
    </div>
  );
}

/** A friendly error card with Retry, and the technical message behind Details. */
export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  const [open, setOpen] = useState(false);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <div className="page">
      <div className="error-card" role="alert">
        <div className="error-head">
          <span className="error-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 8v5M12 16.5v.5M12 3l10 18H2z" /></svg>
          </span>
          <div>
            <h2>{offline ? "You're offline" : "Couldn't load this page"}</h2>
            <p className="muted">{offline ? "Kairos will work again once you're back online." : "YouTube Music didn't answer. Check your internet and try again."}</p>
          </div>
        </div>
        <div className="error-actions">
          {retry && (
            <button className="btn dark" onClick={retry}>
              Retry
            </button>
          )}
          <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
            Details
          </button>
        </div>
        {open && <pre className="error-detail">{message}</pre>}
      </div>
    </div>
  );
}

// ---- right-click menu -----------------------------------------------------

export type MenuItem = { label: string; onClick?: () => void; sub?: MenuItem[]; danger?: boolean } | "sep";

type MenuState = { open: { x: number; y: number; items: MenuItem[] } | null; show: (e: MouseEvent, items: MenuItem[]) => void; close: () => void };

export const useMenu = create<MenuState>((set) => ({
  open: null,
  show: (e, items) => {
    e.preventDefault();
    e.stopPropagation();
    set({ open: { x: e.clientX, y: e.clientY, items } });
  },
  close: () => set({ open: null }),
}));

export function MenuLayer() {
  const { open, close } = useMenu();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!open) return;
    // Keep the menu inside the window.
    const el = ref.current;
    const w = el?.offsetWidth ?? 220;
    const h = el?.offsetHeight ?? 200;
    setPos({ x: Math.min(open.x, window.innerWidth - w - 8), y: Math.min(open.y, window.innerHeight - h - 8) });
    const off = () => close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("click", off);
    window.addEventListener("blur", off);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("click", off);
      window.removeEventListener("blur", off);
      window.removeEventListener("keydown", key);
    };
  }, [open, close]);
  if (!open) return null;
  return (
    <div ref={ref} className="menu" style={{ left: pos.x, top: pos.y }} role="menu" onContextMenu={(e) => e.preventDefault()}>
      <MenuList items={open.items} />
    </div>
  );
}

function MenuList({ items }: { items: MenuItem[] }) {
  return (
    <>
      {items.map((it, i) =>
        it === "sep" ? (
          <div key={i} className="menu-sep" />
        ) : it.sub ? (
          <div key={i} className="menu-item has-sub" role="menuitem" tabIndex={0}>
            {it.label}
            <span className="menu-arrow">›</span>
            <div className="menu sub">
              <MenuList items={it.sub} />
            </div>
          </div>
        ) : (
          <button key={i} className={`menu-item ${it.danger ? "danger" : ""}`} role="menuitem" onClick={it.onClick}>
            {it.label}
          </button>
        ),
      )}
    </>
  );
}

// ---- questions ---------------------------------------------------------------

type Question = { title: string; text?: string; value?: string; ok: string; no: string; done: (answer: string | null) => void };
const useAsk = create<{ q: Question | null }>(() => ({ q: null }));
const ask = (q: Omit<Question, "done">) =>
  new Promise<string | null>((done) => {
    useAsk.getState().q?.done(null);
    useAsk.setState({ q: { ...q, done } });
  });

/** Asks for a short text; null when cancelled. */
export const askText = (title: string, value: string, ok: string) => ask({ title, value, ok, no: "Cancel" }).then((a) => a && a.trim().slice(0, 100));
export const confirmed = (title: string, text: string, ok: string, no = "Cancel") => ask({ title, text, ok, no }).then((a) => a !== null);

export function AskLayer() {
  const q = useAsk((s) => s.q);
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!q) return;
    box.current?.showModal();
    input.current?.select();
  }, [q]);
  if (!q) return null;
  const answer = (a: string | null) => {
    useAsk.setState({ q: null });
    q.done(a);
  };
  return (
    <dialog
      ref={box}
      className="ask"
      aria-labelledby="ask-title"
      onCancel={(e) => (e.preventDefault(), answer(null))}
      onKeyDown={(e) => e.stopPropagation()} // keys typed here must not control the music
      onClick={(e) => e.target === box.current && answer(null)}
    >
      <form onSubmit={(e) => (e.preventDefault(), answer(input.current?.value ?? ""))}>
        <h2 id="ask-title">{q.title}</h2>
        {q.text && <p className="muted">{q.text}</p>}
        {q.value !== undefined && <input ref={input} className="text-input" defaultValue={q.value} maxLength={100} aria-labelledby="ask-title" />}
        <div className="ask-row">
          <button type="button" className="btn" onClick={() => answer(null)}>{q.no}</button>
          <button className="btn dark">{q.ok}</button>
        </div>
      </form>
    </dialog>
  );
}

/** The standard menu for any song. */
export function trackMenu(t: Track, extra: MenuItem[] = []): MenuItem[] {
  const p = usePlayer.getState();
  const lib = useLibrary.getState();
  const nav = useNav.getState();
  const liked = lib.isLiked(t.id);
  const local = isLocalId(t.id);
  return [
    { label: "Play next", onClick: () => (p.playNext(t), toast("Playing next")) },
    { label: "Add to queue", onClick: () => (p.addToQueue(t), toast("Added to queue")) },
    ...(local ? [] : [{ label: "Start radio", onClick: () => p.playTrack(t) }]),
    "sep",
    { label: liked ? "Remove from Liked songs" : "Add to Liked songs", onClick: () => lib.toggleLike(t) },
    {
      label: "Add to playlist",
      sub: [
        {
          label: "New playlist…",
          onClick: async () => {
            const name = await askText("New playlist", "My playlist", "Create");
            if (name != null) {
              lib.createPlaylist(name, t);
              toast(`Added to ${name || "New playlist"}`);
            }
          },
        },
        ...(lib.playlists.length ? (["sep"] as MenuItem[]) : []),
        ...lib.playlists.map((pl) => ({
          label: pl.name,
          onClick: () => toast(lib.addToPlaylist(pl.id, t) ? `Added to ${pl.name}` : `Already in ${pl.name}`),
        })),
      ],
    },
    ...(local ? [] : [isDownloaded(t.id)
      ? { label: "Remove download", onClick: () => void removeSaved([t.id]).then(() => toast("Download removed")) }
      : { label: "Download", onClick: () => download([t]) }]),
    "sep",
    ...(t.album?.id ? [{ label: "Go to album", onClick: () => nav.go({ name: "album", id: t.album!.id! }) }] : []),
    ...t.artists.filter((a) => a.id).map((a) => ({ label: `Go to ${a.name}`, onClick: () => nav.go({ name: "artist", id: a.id! }) })),
    ...extra,
  ];
}

// ---- track list -------------------------------------------------------------

/** A small arrow before a downloaded song's title, or its progress while it downloads. */
function SavedMark({ id }: { id: string }) {
  const kind = useOffline((s) => s.saved[id]?.kind);
  const p = useOffline((s) => s.progress[id]);
  if (p !== undefined) return <span className="dl-mark busy" title="Downloading" style={{ ["--p" as string]: p }} />;
  if (kind !== "download") return null;
  return (
    <span className="dl-mark" title="Downloaded">
      <IDownload size={11} />
    </span>
  );
}

export function LikeButton({ track, size = 18 }: { track: Track; size?: number }) {
  const liked = useLibrary((s) => s.liked.some((x) => x.id === track.id));
  const toggleLike = useLibrary((s) => s.toggleLike);
  return (
    <button
      className={`icon-btn like ${liked ? "on" : ""}`}
      title={liked ? "Remove from Liked songs" : "Add to Liked songs"}
      aria-pressed={liked}
      onClick={(e) => {
        e.stopPropagation();
        toggleLike(track);
      }}
    >
      {liked ? <IHeartFill size={size} /> : <IHeart size={size} />}
    </button>
  );
}

/** The handle you drag a row by. */
export const Grip = (props: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button className="icon-btn grip" onDoubleClick={(e) => e.stopPropagation()} {...props}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">{[3, 8, 13].map((y) => <g key={y}><circle cx="5.5" cy={y} r="1.4" /><circle cx="10.5" cy={y} r="1.4" /></g>)}</svg>
  </button>
);

type ListProps = {
  tracks: Track[];
  showAlbum?: boolean;
  showArt?: boolean;
  numbered?: boolean;
  extraMenu?: (t: Track, i: number) => MenuItem[];
  note?: (t: Track) => string; // a word before the length
  onPlay?: (i: number) => void;
  onMove?: (from: number, to: number) => void; // rows get a handle
  picked?: (i: number) => boolean; // rows get a tick box instead of a play button
  onPick?: (i: number, range: boolean) => void;
};

export function TrackList({ tracks, showAlbum = true, showArt = true, numbered = true, extraMenu, note, onPlay, onMove, picked, onPick }: ListProps) {
  const playList = usePlayer((s) => s.playList);
  const current = usePlayer((s) => s.queue[s.index]?.id);
  const playing = usePlayer((s) => s.playing);
  const showMenu = useMenu((s) => s.show);
  const go = useNav((s) => s.go);
  const { handle, mark } = useReorder((a, b) => onMove?.(a, b));
  const play = (i: number) => (onPlay ? onPlay(i) : playList(tracks, i));

  return (
    <div className={`tracklist ${showAlbum ? "with-album" : ""}`} role="list" data-list>
      {tracks.map((t, i) => {
        const isCur = t.id === current;
        return (
          <div
            key={`${t.id}-${i}`}
            className={`track ${isCur ? "current" : ""} ${picked?.(i) ? "picked" : ""} ${mark(i)}`}
            role="listitem"
            data-row={i}
            onClick={picked && ((e) => !(e.target as HTMLElement).closest("button, input") && onPick?.(i, e.shiftKey))}
            onDoubleClick={() => !picked && play(i)}
            onContextMenu={(e) => showMenu(e, trackMenu(t, extraMenu?.(t, i)))}
          >
            <div className="t-num">
              {picked ? (
                <input type="checkbox" className="row-pick" aria-label={`Select ${t.title}`} checked={picked(i)} onChange={(e) => onPick?.(i, (e.nativeEvent as unknown as globalThis.MouseEvent).shiftKey)} />
              ) : (
                <>
              <span className="num">{isCur && playing ? <span className="eq" aria-label="Playing"><i /><i /><i /></span> : numbered ? i + 1 : ""}</span>
              <button
                className="row-play"
                title={isCur && playing ? "Pause" : "Play"}
                onClick={() => (isCur ? toggle() : play(i))}
              >
                {isCur && playing ? <IPause size={16} /> : <IPlay size={16} />}
              </button>
                </>
              )}
            </div>
            <div className="t-main">
              {showArt && <Art src={t.thumb} className="t-art" />}
              <div className="t-text">
                <div className="t-title" title={t.title}>
                  <SavedMark id={t.id} />
                  {t.title}
                </div>
                <Artists list={t.artists} className="t-artists" />
              </div>
            </div>
            {showAlbum && (
              <div className="t-album">
                {t.album?.id ? (
                  <button className="link" onClick={() => go({ name: "album", id: t.album!.id! })}>
                    {t.album.name}
                  </button>
                ) : (
                  t.album?.name ?? ""
                )}
              </div>
            )}
            <div className="t-end">
              <LikeButton track={t} size={16} />
              {note && <span className="t-note">{note(t)}</span>}
              <span className="t-dur">{time(t.duration)}</span>
              <button className="icon-btn more" title="More" onClick={(e) => showMenu(e, trackMenu(t, extraMenu?.(t, i)))}>
                <IMore size={18} />
              </button>
              {onMove && <Grip {...handle(i)} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- cards and shelves ----------------------------------------------------

export function CardTile({ card }: { card: Card }) {
  const go = useNav((s) => s.go);
  const playTrack = usePlayer((s) => s.playTrack);
  const showMenu = useMenu((s) => s.show);
  const open = () => {
    if (card.track) playTrack(card.track);
    else if (card.kind === "album") go({ name: "album", id: card.id });
    else if (card.kind === "artist") go({ name: "artist", id: card.id });
    else go({ name: "playlist", id: card.id });
  };
  return (
    <div
      className={`card ${card.kind}`}
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === "Enter" && open()}
      onContextMenu={(e) => card.track && showMenu(e, trackMenu(card.track))}
      title={card.title}
    >
      <div className="card-art">
        <Art src={card.thumb} round={card.kind === "artist"} />
        {card.kind !== "artist" && (
          <span className="card-play" aria-hidden="true">
            <IPlay size={20} />
          </span>
        )}
      </div>
      <div className="card-title">{card.title}</div>
      <div className="card-sub">{card.subtitle}</div>
    </div>
  );
}

export function Carousel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="shelf">
      <div className="shelf-head">
        <h2>{title}</h2>
        <div className="shelf-nav">
          {action}
          <button className="icon-btn" aria-label="Scroll left" onClick={() => scroll(-1)}>
            ‹
          </button>
          <button className="icon-btn" aria-label="Scroll right" onClick={() => scroll(1)}>
            ›
          </button>
        </div>
      </div>
      <div className="carousel" ref={row}>
        {children}
      </div>
    </section>
  );
}

/** A grid of small song rows, like YouTube Music's "Quick picks". */
export function QuickPicks({ title, tracks }: { title: string; tracks: Track[] }) {
  const playList = usePlayer((s) => s.playList);
  const current = usePlayer((s) => s.queue[s.index]?.id);
  const showMenu = useMenu((s) => s.show);
  return (
    <section className="shelf">
      <div className="shelf-head">
        <h2>{title}</h2>
      </div>
      <div className="quickpicks">
        {tracks.map((t, i) => (
          <div
            key={`${t.id}-${i}`}
            className={`qp ${t.id === current ? "current" : ""}`}
            role="button"
            tabIndex={0}
            onClick={() => playList(tracks, i, { radio: true })}
            onKeyDown={(e) => e.key === "Enter" && playList(tracks, i, { radio: true })}
            onContextMenu={(e) => showMenu(e, trackMenu(t))}
          >
            <Art src={t.thumb} className="qp-art" />
            <div className="t-text">
              <div className="t-title">{t.title}</div>
              <Artists list={t.artists} className="t-artists" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
