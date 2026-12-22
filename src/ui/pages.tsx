// The screens that appear in the main area.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { addFolder, removeFolder, scan, useLocalFiles } from "../library/localFiles";
import { getVersion } from "@tauri-apps/api/app";
import { checkForUpdate } from "../lib/updates";
import { BANDS, PRESETS, useSound } from "../player/sound";
import { clearCache, download, removeSaved, sizeText, useOffline } from "../library/offline";
import { LANGUAGES, useLyricsPrefs } from "../lib/lyricsPrefs";
import { yt } from "../yt/client";
import * as music from "../yt/music";
import type { Card, Collection as CollectionData, Track } from "../yt/types";
import { useAsync } from "../lib/useAsync";
import { totalTime } from "../lib/format";
import { usePlayer } from "../player/store";
import { useLibrary, type SavedItem, type SortBy } from "../library/store";
import { backUp, restore } from "../library/backup";
import { AUTO_LISTS, autoPlaylist, stats, type AutoId } from "../library/insights";
import { LOOKS, useSettings, type Template, type Theme } from "../theme/settings";
import { SEEK_SCENES, SceneArt } from "./shell";
import { useNav } from "./nav";
import { toast } from "./toast";
import { Art, Artists, CardTile, Carousel, ErrorBox, QuickPicks, Spinner, TrackList, useMenu } from "./common";
import { IDownload, IEdit, IPlus, IHeart, IHeartFill, IMore, IPlay, IRadio, IShuffle, ITrash } from "./icons";

/** Long album and artist texts start folded to four lines. */
function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="description-box">
      <p className={`description ${open ? "" : "folded"}`}>{text}</p>
      {text.length > 320 && (
        <button className="link more-link" onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

export function Home() {
  const res = useAsync("home", async () => music.home(await yt()));
  const history = useLibrary((s) => s.history);
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <ErrorBox message={res.error} retry={res.reload} />;
  const hour = new Date().getHours();
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  return (
    <div className="page">
      <div className="greeting-box">
        <h1 className="greeting">
          Good <b>{part}</b>
        </h1>
        <p className="muted">Your music from YouTube Music</p>
      </div>
      {history.length > 0 && (
        <Carousel title="Jump back in">
          {history.slice(0, 20).map((t) => (
            <CardTile key={t.id} card={{ kind: "song", id: t.id, title: t.title, subtitle: t.artists.map((a) => a.name).join(", "), thumb: t.thumb, track: t }} />
          ))}
        </Carousel>
      )}
      {res.data?.map((s, i) =>
        s.tracks.length ? (
          <QuickPicks key={i} title={s.title} tracks={s.tracks} />
        ) : (
          <Carousel key={i} title={s.title}>
            {s.cards.map((c) => (
              <CardTile key={`${c.kind}-${c.id}`} card={c} />
            ))}
          </Carousel>
        ),
      )}
    </div>
  );
}

type Tab = "top" | "songs" | "videos" | "albums" | "artists" | "playlists";

/** Calls onMore when it scrolls into view; the list grows until onMore says there is no more. */
function LoadMore({ onMore }: { onMore: () => Promise<boolean> }) {
  const el = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const busy = useRef(false);
  useEffect(() => {
    const node = el.current;
    if (!node || state === "done" || state === "error") return;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting || busy.current) return;
        busy.current = true;
        setState("loading");
        try {
          setState((await onMore()) ? "idle" : "done");
        } catch {
          setState("error");
        } finally {
          busy.current = false;
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [onMore, state]);
  return (
    <div ref={el} className="load-more">
      {state === "loading" && "Loading more…"}
      {state === "error" && (
        <button className="btn ghost" onClick={() => setState("idle")}>Couldn't load more. Try again</button>
      )}
    </div>
  );
}

export function Search({ q }: { q: string }) {
  return <SearchResultsPage key={q} q={q} />;
}

function SearchResultsPage({ q }: { q: string }) {
  const [tab, setTab] = useState<Tab>("top");
  const [extra, setExtra] = useState<Record<string, (Track | Card)[]>>({});
  const res = useAsync(q ? `search:${q}` : null, async () => music.search(await yt(), q));
  const kindOf: Record<string, "song" | "video" | "album" | "artist" | "playlist"> = {
    songs: "song", videos: "video", albums: "album", artists: "artist", playlists: "playlist",
  };
  const more = useCallback(async () => {
    const kind = kindOf[tab];
    if (!kind) return false;
    const got = await music.searchMore(q, kind);
    if (!got?.length) return false;
    setExtra((e) => ({ ...e, [tab]: [...(e[tab] ?? []), ...got] }));
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab]);
  if (!q) return <div className="page center-msg">Search for songs, albums, artists and playlists.</div>;
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <ErrorBox message={res.error} retry={res.reload} />;
  const base = res.data!;
  const r = {
    songs: [...base.songs, ...((extra.songs ?? []) as Track[])],
    videos: [...base.videos, ...((extra.videos ?? []) as Track[])],
    albums: [...base.albums, ...((extra.albums ?? []) as Card[])],
    artists: [...base.artists, ...((extra.artists ?? []) as Card[])],
    playlists: [...base.playlists, ...((extra.playlists ?? []) as Card[])],
  };
  const nothing = !r.songs.length && !r.videos.length && !r.albums.length && !r.artists.length && !r.playlists.length;
  if (nothing) return <div className="page center-msg">No results for “{q}”. Try other words.</div>;
  const tabs: [Tab, string, number][] = [
    ["top", "Top results", 1],
    ["songs", "Songs", r.songs.length],
    ["videos", "Videos", r.videos.length],
    ["albums", "Albums", r.albums.length],
    ["artists", "Artists", r.artists.length],
    ["playlists", "Playlists", r.playlists.length],
  ];
  const grid = (cards: typeof r.albums) => (
    <div className="card-grid">
      {cards.map((c) => (
        <CardTile key={c.id} card={c} />
      ))}
    </div>
  );
  return (
    <div className="page">
      <h1>Results for “{q}”</h1>
      <div className="tabs" role="tablist">
        {tabs
          .filter(([, , n]) => n > 0)
          .map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`chip ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
      </div>
      {tab === "top" && (
        <>
          {r.songs.length > 0 && (
            <section className="shelf">
              <h2>Songs</h2>
              <TrackList tracks={r.songs.slice(0, 6)} onPlay={(i) => usePlayer.getState().playList(r.songs, i, { radio: true })} />
            </section>
          )}
          {r.artists.length > 0 && (
            <Carousel title="Artists">
              {r.artists.map((c) => (
                <CardTile key={c.id} card={c} />
              ))}
            </Carousel>
          )}
          {r.albums.length > 0 && (
            <Carousel title="Albums">
              {r.albums.map((c) => (
                <CardTile key={c.id} card={c} />
              ))}
            </Carousel>
          )}
          {r.playlists.length > 0 && (
            <Carousel title="Playlists">
              {r.playlists.map((c) => (
                <CardTile key={c.id} card={c} />
              ))}
            </Carousel>
          )}
        </>
      )}
      {tab === "songs" && <TrackList tracks={r.songs} />}
      {tab === "videos" && <TrackList tracks={r.videos} showAlbum={false} />}
      {tab === "albums" && grid(r.albums)}
      {tab === "artists" && grid(r.artists)}
      {tab === "playlists" && grid(r.playlists)}
      {tab !== "top" && <LoadMore key={tab} onMore={more} />}
    </div>
  );
}

function Hero({ thumb, kind, title, meta, children, round }: { thumb?: string; kind: string; title: string; meta: ReactNode; children?: ReactNode; round?: boolean }) {
  return (
    <header className="hero">
      <Art src={thumb} className="hero-art" round={round} />
      <div className="hero-text">
        <div className="eyebrow">{kind}</div>
        <h1 title={title}>{title}</h1>
        <div className="hero-meta">{meta}</div>
        <div className="hero-actions">{children}</div>
      </div>
    </header>
  );
}

/** Downloads every song of a list, or shows how far it got. */
function DownloadButton({ tracks }: { tracks: Track[] }) {
  const saved = useOffline((s) => s.saved);
  const queue = useOffline((s) => s.queue);
  if (!tracks.length) return null;
  const done = tracks.filter((t) => saved[t.id]?.kind === "download").length;
  const busy = tracks.some((t) => queue.includes(t.id));
  const all = done === tracks.length;
  const label = busy ? `Downloading ${done}/${tracks.length}` : all ? "Downloaded" : "Download";
  return (
    <button
      className={`btn ${all ? "on" : ""}`}
      disabled={busy}
      title={all ? "Remove these downloads" : "Keep these songs on this PC"}
      onClick={() => {
        if (!all) return download(tracks);
        if (window.confirm(`Remove ${tracks.length} downloaded songs from this PC?`)) {
          void removeSaved(tracks.map((t) => t.id)).then(() => toast("Downloads removed"));
        }
      }}
    >
      <IDownload size={16} /> {label}
    </button>
  );
}

export function LocalFiles() {
  const { folders, songs, scanning } = useLocalFiles();
  const [q, setQ] = useState("");
  const shown = q.trim()
    ? songs.filter((t) => `${t.title} ${t.artists.map((a) => a.name).join(" ")} ${t.album?.name ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))
    : songs;
  return (
    <div className="page">
      <Hero thumb={songs.find((t) => t.thumb)?.thumb} kind="On this PC" title="Music on this PC" meta={<span>{songs.length === 1 ? "1 song" : `${songs.length} songs`} in {folders.length === 1 ? "1 folder" : `${folders.length} folders`}</span>}>
        <PlayButtons tracks={shown} />
        <button className="btn" onClick={() => void addFolder().catch((e) => toast(`Couldn't read that folder: ${e}`))}>
          <IPlus size={16} /> Add a folder
        </button>
        {folders.length > 0 && (
          <button className="btn ghost" disabled={scanning} onClick={() => void scan().then((n) => toast(`Found ${n} songs`))}>
            {scanning ? "Scanning…" : "Scan again"}
          </button>
        )}
      </Hero>
      {folders.length > 0 && (
        <div className="chips-wrap folder-chips">
          {folders.map((f) => (
            <span key={f} className="chip on folder-chip" title={f}>
              {f.split(/[\\/]/).filter(Boolean).pop() ?? f}
              <button aria-label={`Remove ${f}`} title="Stop using this folder (files stay on your PC)" onClick={() => void removeFolder(f)}>×</button>
            </span>
          ))}
        </div>
      )}
      {songs.length > 8 && <input className="text-input local-filter" placeholder="Filter your songs" value={q} onChange={(e) => setQ(e.target.value)} />}
      {shown.length ? (
        <TrackList tracks={shown} />
      ) : (
        <p className="center-msg">
          {folders.length ? (scanning ? "Looking for music…" : "No music files found in these folders.") : "Add a folder with MP3, M4A, FLAC, OGG or WAV files to play them here."}
        </p>
      )}
    </div>
  );
}

export function Downloads() {
  const saved = useOffline((s) => s.saved);
  const [showCache, setShowCache] = useState(false);
  const all = Object.values(saved).sort((a, b) => b.at - a.at);
  const downloads = all.filter((x) => x.kind === "download");
  const cached = all.filter((x) => x.kind === "cache");
  const list = (showCache ? cached : downloads).map((x) => x.track);
  const size = (xs: typeof all) => sizeText(xs.reduce((n, x) => n + x.size, 0));
  return (
    <div className="page">
      <Hero
        thumb={downloads[0]?.track.thumb}
        kind="On this PC"
        title="Downloads"
        meta={<span>{downloads.length === 1 ? "1 song" : `${downloads.length} songs`} · {size(downloads)}{cached.length ? ` · ${cached.length} more in the cache (${size(cached)})` : ""}</span>}
      >
        <PlayButtons tracks={list} />
        {cached.length > 0 && (
          <button className={`btn ${showCache ? "on" : ""}`} onClick={() => setShowCache(!showCache)}>
            {showCache ? "Show downloads" : "Show cached songs"}
          </button>
        )}
      </Hero>
      {list.length ? (
        <TrackList
          tracks={list}
          extraMenu={(t) => ["sep", { label: "Remove from this PC", danger: true, onClick: () => void removeSaved([t.id]) }]}
        />
      ) : (
        <p className="center-msg">
          {showCache ? "Songs you play are kept here for offline listening." : "Songs you download play without the internet. Right-click a song, or use Download on an album or playlist."}
        </p>
      )}
    </div>
  );
}

/** Saves an album, online playlist or artist to your Library (the heart on its page). */
function SaveButton({ item }: { item: Omit<SavedItem, "at"> }) {
  const saved = useLibrary((s) => s.saved.some((x) => x.kind === item.kind && x.id === item.id));
  const toggle = useLibrary((s) => s.toggleSaved);
  const label = item.kind === "artist" ? (saved ? "Following" : "Follow") : saved ? "Saved" : "Save";
  return (
    <button className={`btn ${saved ? "on" : ""}`} aria-pressed={saved} onClick={() => toast(toggle(item) ? `Saved to your Library` : `Removed from your Library`)}>
      {saved ? <IHeartFill size={18} /> : <IHeart size={18} />} {label}
    </button>
  );
}

function PlayButtons({ tracks }: { tracks: Track[] }) {
  const playList = usePlayer((s) => s.playList);
  if (!tracks.length) return null;
  return (
    <>
      <button className="btn primary" onClick={() => playList(tracks, 0)}>
        <IPlay size={18} /> Play
      </button>
      <button className="btn" onClick={() => playList(tracks, Math.floor(Math.random() * tracks.length), { shuffle: true })}>
        <IShuffle size={18} /> Shuffle
      </button>
    </>
  );
}

export function Collection({ kind, id }: { kind: "album" | "playlist"; id: string }) {
  const res = useAsync<CollectionData>(`${kind}:${id}`, async () => (kind === "album" ? music.album(await yt(), id) : music.playlist(await yt(), id)));
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <ErrorBox message={res.error} retry={res.reload} />;
  const c = res.data!;
  return (
    <div className="page">
      <Hero
        thumb={c.thumb}
        kind={kind === "album" ? "Album" : "Playlist"}
        title={c.title}
        meta={
          <>
            {c.artists.length > 0 && <Artists list={c.artists} className="strong" />}
            <span>{c.subtitle}</span>
            <span>
              {c.tracks.length} songs · {totalTime(c.tracks.map((t) => t.duration))}
            </span>
          </>
        }
      >
        <PlayButtons tracks={c.tracks} />
        <DownloadButton tracks={c.tracks} />
        <SaveButton item={{ kind, id, title: c.title, subtitle: c.artists.map((a) => a.name).join(", ") || c.subtitle, thumb: c.thumb }} />
        <button
          className="icon-btn"
          title="Copy to your playlists"
          aria-label="Copy to your playlists"
          onClick={() => {
            const newId = useLibrary.getState().saveAsPlaylist(c.title, c.tracks);
            toast(`Copied to your playlists`);
            useNav.getState().go({ name: "local", id: newId });
          }}
        >
          <IPlus size={18} />
        </button>
      </Hero>
      {c.description && <Description text={c.description} />}
      <TrackList tracks={c.tracks} showAlbum={kind === "playlist"} showArt={kind === "playlist"} />
    </div>
  );
}

export function Artist({ id }: { id: string }) {
  const res = useAsync(`artist:${id}`, async () => music.artist(await yt(), id));
  const playList = usePlayer((s) => s.playList);
  const playTrack = usePlayer((s) => s.playTrack);
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <ErrorBox message={res.error} retry={res.reload} />;
  const a = res.data!;
  return (
    <div className="page">
      <header className="artist-hero" style={a.thumb ? { backgroundImage: `url("${a.thumb}")` } : undefined}>
        <div className="artist-hero-fade" />
        <div className="artist-hero-text">
          <div className="eyebrow">Artist</div>
          <h1>{a.name}</h1>
          <div className="hero-actions">
            {a.topSongs.length > 0 && (
              <>
                <button className="btn primary" onClick={() => playList(a.topSongs, 0, { radio: true })}>
                  <IPlay size={18} /> Play
                </button>
                <button className="btn" onClick={() => playTrack(a.topSongs[0])}>
                  <IRadio size={18} /> Radio
                </button>
              </>
            )}
            <SaveButton item={{ kind: "artist", id, title: a.name, thumb: a.thumb }} />
          </div>
        </div>
      </header>
      {a.topSongs.length > 0 && (
        <section className="shelf">
          <h2>Top songs</h2>
          <TrackList tracks={a.topSongs} onPlay={(i) => playList(a.topSongs, i, { radio: true })} />
        </section>
      )}
      {a.shelves.map((s, i) =>
        s.tracks.length ? (
          <QuickPicks key={i} title={s.title} tracks={s.tracks} />
        ) : (
          <Carousel key={i} title={s.title}>
            {s.cards.map((c) => (
              <CardTile key={`${c.kind}-${c.id}`} card={c} />
            ))}
          </Carousel>
        ),
      )}
      {a.description && (
        <section className="shelf">
          <h2>About</h2>
          <Description text={a.description} />
        </section>
      )}
    </div>
  );
}

export function Liked() {
  const liked = useLibrary((s) => s.liked);
  return (
    <div className="page">
      <Hero kind="Your library" title="Liked songs" meta={<span>{liked.length} songs · {totalTime(liked.map((t) => t.duration))}</span>}>
        <PlayButtons tracks={liked} />
        <DownloadButton tracks={liked} />
      </Hero>
      {liked.length ? <TrackList tracks={liked} /> : <p className="center-msg">Songs you like (♥) show up here.</p>}
    </div>
  );
}

export function History() {
  const history = useLibrary((s) => s.history);
  const clear = useLibrary((s) => s.clearHistory);
  return (
    <div className="page">
      <Hero kind="Your library" title="Recently played" meta={<span>{history.length} songs</span>}>
        <PlayButtons tracks={history} />
        {history.length > 0 && (
          <button className="btn ghost" onClick={() => window.confirm("Clear your listening history?") && clear()}>
            Clear history
          </button>
        )}
      </Hero>
      {history.length ? <TrackList tracks={history} numbered={false} /> : <p className="center-msg">Nothing played yet.</p>}
    </div>
  );
}

export function LocalPlaylist({ id }: { id: string }) {
  const pl = useLibrary((s) => s.playlists.find((p) => p.id === id));
  const { renamePlaylist, deletePlaylist, removeFromPlaylist, sortPlaylist, removeDuplicates, duplicatePlaylist, setTracks } = useLibrary.getState();
  const go = useNav((s) => s.go);
  const showMenu = useMenu((s) => s.show);
  const [undo, setUndo] = useState<{ label: string; tracks: Track[] } | null>(null);
  if (!pl) return <div className="page center-msg">This playlist was deleted.</div>;
  return (
    <div className="page">
      <Hero
        thumb={pl.tracks[0]?.thumb}
        kind="Your playlist"
        title={pl.name}
        meta={<span>{pl.tracks.length} songs · {totalTime(pl.tracks.map((t) => t.duration))}</span>}
      >
        <PlayButtons tracks={pl.tracks} />
        <DownloadButton tracks={pl.tracks} />
        <button
          className="icon-btn"
          title="Rename"
          onClick={() => {
            const name = window.prompt("Rename playlist", pl.name);
            if (name != null) renamePlaylist(pl.id, name);
          }}
        >
          <IEdit size={18} />
        </button>
        <button
          className="icon-btn"
          title="Delete playlist"
          onClick={() => {
            if (window.confirm(`Delete “${pl.name}”? This can't be undone.`)) {
              deletePlaylist(pl.id);
              go({ name: "home" });
              toast("Playlist deleted");
            }
          }}
        >
          <ITrash size={18} />
        </button>
        <button
          className="icon-btn"
          title="More"
          aria-label="Playlist tools"
          onClick={(e) => {
            const sortBy = (by: SortBy, label: string) => () => {
              const old = sortPlaylist(pl.id, by);
              if (old) setUndo({ label, tracks: old });
            };
            showMenu(e, [
              {
                label: "Sort by",
                sub: [
                  { label: "Title", onClick: sortBy("title", "Sorted by title") },
                  { label: "Artist", onClick: sortBy("artist", "Sorted by artist") },
                  { label: "Album", onClick: sortBy("album", "Sorted by album") },
                  { label: "Reverse order", onClick: sortBy("reverse", "Order reversed") },
                  { label: "Shuffle order", onClick: sortBy("shuffle", "Order shuffled") },
                ],
              },
              {
                label: "Remove duplicate songs",
                onClick: () => {
                  const old = pl.tracks;
                  const n = removeDuplicates(pl.id);
                  if (n) setUndo({ label: `Removed ${n} duplicate${n > 1 ? "s" : ""}`, tracks: old });
                  else toast("No duplicates in this playlist");
                },
              },
              {
                label: "Duplicate playlist",
                onClick: () => {
                  const id2 = duplicatePlaylist(pl.id);
                  if (id2) go({ name: "local", id: id2 });
                },
              },
            ]);
          }}
        >
          <IMore size={18} />
        </button>
        {undo && (
          <span className="undo">
            {undo.label}
            <button
              className="link strong"
              onClick={() => {
                setTracks(pl.id, undo.tracks);
                setUndo(null);
              }}
            >
              Undo
            </button>
          </span>
        )}
      </Hero>
      {pl.tracks.length ? (
        <TrackList
          tracks={pl.tracks}
          extraMenu={(_, i) => ["sep", { label: "Remove from this playlist", danger: true, onClick: () => removeFromPlaylist(pl.id, i) }]}
        />
      ) : (
        <p className="center-msg">Right-click any song and choose “Add to playlist”.</p>
      )}
    </div>
  );
}

/** Your Library: liked songs, auto playlists, what you saved and your own playlists. */
export function Library() {
  const { liked, history, saved, playlists, plays, known } = useLibrary();
  const downloadCount = useOffline((s) => Object.values(s.saved).filter((x) => x.kind === "download").length);
  const go = useNav((s) => s.go);
  const tile = (title: string, sub: string, onClick: () => void, thumb?: string) => (
    <button className="lib-tile" onClick={onClick} key={title + sub}>
      <Art src={thumb} />
      <span className="t-text">
        <span className="t-title">{title}</span>
        <span className="t-artists">{sub}</span>
      </span>
    </button>
  );
  const kinds: [SavedItem["kind"], string][] = [
    ["album", "Saved albums"],
    ["playlist", "Saved playlists"],
    ["artist", "Artists you follow"],
  ];
  return (
    <div className="page">
      <h1 className="greeting">
        Your <b>library</b>
      </h1>
      <div className="tabs lib-actions">
        <button className="btn" onClick={() => go({ name: "import" })}>
          <IPlus size={16} /> Import a playlist
        </button>
      </div>
      <div className="lib-grid">
        {tile("Liked songs", `${liked.length} songs`, () => go({ name: "liked" }), liked[0]?.thumb)}
        {tile("Recently played", `${history.length} songs`, () => go({ name: "history" }), history[0]?.thumb)}
        {tile("Downloads", `${downloadCount === 1 ? "1 song" : `${downloadCount} songs`} on this PC`, () => go({ name: "downloads" }))}
        {AUTO_LISTS.map((a) => {
          const list = autoPlaylist(a.id, plays, known, liked);
          return tile(a.title, list.length ? `${list.length} songs` : "Fills up as you listen", () => go({ name: "auto", id: a.id }), list[0]?.thumb);
        })}
      </div>
      {playlists.length > 0 && (
        <Carousel title="Your playlists">
          {playlists.map((p) => (
            <div key={p.id} className="card" role="button" tabIndex={0} onClick={() => go({ name: "local", id: p.id })} onKeyDown={(e) => e.key === "Enter" && go({ name: "local", id: p.id })}>
              <div className="card-art">
                <Art src={p.tracks[0]?.thumb} />
              </div>
              <div className="card-title">{p.name}</div>
              <div className="card-sub">{p.tracks.length} songs</div>
            </div>
          ))}
        </Carousel>
      )}
      {kinds.map(([k, title]) => {
        const items = saved.filter((x) => x.kind === k);
        if (!items.length) return null;
        return (
          <Carousel key={k} title={title}>
            {items.map((x) => (
              <CardTile key={x.id} card={{ kind: x.kind, id: x.id, title: x.title, subtitle: x.subtitle ?? "", thumb: x.thumb }} />
            ))}
          </Carousel>
        );
      })}
      {!saved.length && <p className="muted">Albums, playlists and artists you save with the heart on their page show up here.</p>}
    </div>
  );
}

/** An auto playlist (Most played, On repeat, Forgotten gems, Recently liked). */
export function AutoList({ id }: { id: AutoId }) {
  const { plays, known, liked } = useLibrary();
  const meta = AUTO_LISTS.find((a) => a.id === id)!;
  const tracks = autoPlaylist(id, plays, known, liked);
  return (
    <div className="page">
      <Hero thumb={tracks[0]?.thumb} kind="Made from your listening" title={meta.title} meta={<span>{meta.about} · {tracks.length} songs</span>}>
        <PlayButtons tracks={tracks} />
        {tracks.length > 0 && (
          <button className="btn" onClick={() => (useLibrary.getState().saveAsPlaylist(meta.title, tracks), toast("Saved as one of your playlists"))}>
            Save as playlist
          </button>
        )}
      </Hero>
      {tracks.length ? <TrackList tracks={tracks} showArt /> : <p className="center-msg">Keep listening: this fills up as Kairos learns what you play.</p>}
    </div>
  );
}

/** Listening stats from the plays on this PC. */
export function Stats() {
  const { plays, known } = useLibrary();
  const go = useNav((s) => s.go);
  const st = stats(plays, known);
  const max = Math.max(1, ...st.week.map((d) => d.minutes));
  const hours = Math.floor(st.minutes / 60);
  return (
    <div className="page">
      <h1 className="greeting">
        Your <b>stats</b>
      </h1>
      <div className="stat-row">
        <div className="stat"><b>{hours ? `${hours} h ${st.minutes % 60} min` : `${st.minutes} min`}</b><span>listened</span></div>
        <div className="stat"><b>{st.plays}</b><span>plays</span></div>
        <div className="stat"><b>{st.songs}</b><span>different songs</span></div>
        <div className="stat"><b>{st.streak} {st.streak === 1 ? "day" : "days"}</b><span>listening streak</span></div>
      </div>
      <section className="shelf">
        <h2>The last 7 days</h2>
        <div className="week" role="img" aria-label={st.week.map((d) => `${d.label} ${d.minutes} minutes`).join(", ")}>
          {st.week.map((d, i) => (
            <div key={i} className="week-day">
              <div className="week-bar" style={{ height: `${Math.max(3, (d.minutes / max) * 100)}%` }} title={`${d.minutes} min`} />
              <span>{d.label}</span>
            </div>
          ))}
        </div>
      </section>
      {st.topSongs.length > 0 && (
        <section className="shelf">
          <h2>Top songs</h2>
          <TrackList tracks={st.topSongs.map((x) => x.track)} showArt />
        </section>
      )}
      {st.topArtists.length > 0 && (
        <section className="shelf">
          <h2>Top artists</h2>
          <div className="chips-wrap">
            {st.topArtists.map((a) => (
              <button key={a.name} className="chip" disabled={!a.id} onClick={() => a.id && go({ name: "artist", id: a.id })}>
                {a.name} · {a.plays}
              </button>
            ))}
          </div>
        </section>
      )}
      {!st.plays && <p className="muted">Play some music and your stats start here. Everything stays on this PC.</p>}
    </div>
  );
}

function Equalizer() {
  const s = useSound();
  const setBand = (i: number, v: number) => {
    const gains = [...s.gains];
    gains[i] = v;
    s.set({ gains, preset: "Custom" });
  };
  return (
    <section className="setting" id="sound">
      <h2>Sound</h2>
      <label className="switch">
        <input type="checkbox" checked={s.on} onChange={(e) => s.set({ on: e.target.checked })} />
        <span>Use the equaliser and sound effects</span>
      </label>
      <div className={`eq-box ${s.on ? "" : "off"}`} aria-disabled={!s.on}>
        <div className="tabs">
          {Object.keys(PRESETS).map((name) => (
            <button key={name} className={`chip ${s.preset === name ? "on" : ""}`} disabled={!s.on} onClick={() => s.set({ preset: name, gains: PRESETS[name] })}>
              {name}
            </button>
          ))}
          {s.preset === "Custom" && <span className="chip on">Custom</span>}
        </div>
        <div className="eq-bands">
          {BANDS.map((f, i) => (
            <label key={f} className="eq-band">
              <span className="eq-db">{s.gains[i] > 0 ? "+" : ""}{s.gains[i]}</span>
              <span className="eq-slot">
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={s.gains[i]}
                style={{ ["--pct" as string]: `${((s.gains[i] + 12) / 24) * 100}%` }}
                disabled={!s.on}
                aria-label={`${f < 1000 ? f : f / 1000 + "k"} Hz`}
                onChange={(e) => setBand(i, Number(e.target.value))}
                onDoubleClick={() => setBand(i, 0)}
              />
              </span>
              <span className="eq-hz">{f < 1000 ? f : `${f / 1000}k`}</span>
            </label>
          ))}
        </div>
        <label className="eq-row">
          <span>Bass boost</span>
          <input type="range" min={0} max={12} step={1} value={s.bass} style={{ ["--pct" as string]: `${(s.bass / 12) * 100}%` }} disabled={!s.on} onChange={(e) => s.set({ bass: Number(e.target.value) })} />
          <span className="eq-db">{s.bass ? `+${s.bass} dB` : "Off"}</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={s.level} disabled={!s.on} onChange={(e) => s.set({ level: e.target.checked })} />
          <span>Even out loud and quiet songs</span>
        </label>
        <p className="setting-note">Double-click a slider to reset it. Changes are instant.</p>
      </div>
    </section>
  );
}

// Each look: name, what it's like, and the theme it starts with.
const LOOK_INFO: Record<Template, { label: string; about: string; theme?: Theme }> = {
  sleeve: { label: "Sleeve", about: "The album you're playing stays on the left" },
  studio: { label: "Studio", about: "Compact, with a sidebar and lists", theme: "dark" },
  gallery: { label: "Gallery", about: "Menu on top, big square covers", theme: "light" },
};

export function Settings() {
  const s = useSettings();
  const ly = useLyricsPrefs();
  const [version, setVersion] = useState("");
  useEffect(() => {
    void getVersion().then(setVersion).catch(() => undefined);
  }, []);
  const cacheBytes = useOffline((x) => Object.values(x.saved).filter((v) => v.kind === "cache").reduce((n, v) => n + v.size, 0));
  const themes: [Theme, string][] = [
    ["dark", "Dark"],
    ["light", "Light"],
    ["black", "Pure black"],
  ];
  return (
    <div className="page settings">
      <h1 className="greeting">Make it <b>yours</b></h1>
      <section className="setting">
        <h2>Look</h2>
        <div className="looks">
          {LOOKS.map((id) => (
            <button key={id} className={`look ${s.template === id ? "on" : ""}`} aria-pressed={s.template === id} onClick={() => s.set({ template: id, theme: LOOK_INFO[id].theme ?? s.theme })}>
              <span className={`sw sw-${id}`} aria-hidden="true"><i /><i /><i /></span>
              <b>{LOOK_INFO[id].label}</b>
              <span className="fine">{LOOK_INFO[id].about}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="setting">
        <h2>Theme</h2>
        <div className="tabs">
          {themes.map(([id, label]) => (
            <button key={id} className={`chip ${s.theme === id ? "on" : ""}`} onClick={() => s.set({ theme: id })}>
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="setting">
        <h2>Seek bar scene</h2>
        <div className="scene-pick">
          {SEEK_SCENES.map(([id, label]) => (
            <button key={id} className={s.seekScene === id ? "on" : ""} aria-pressed={s.seekScene === id} onClick={() => s.set({ seekScene: id })}>
              <span className={`starry scene-${id}`}>
                <span className="starry-fill" />
                <SceneArt scene={id} />
              </span>
              {label}
            </button>
          ))}
        </div>
        <div className="tabs" style={{ marginTop: 10 }}>
          {(["off", "slow", "normal", "fast"] as const).map((m) => (
            <button key={m} className={`chip ${s.motion === m ? "on" : ""}`} onClick={() => s.set({ motion: m })}>
              {m === "off" ? "No motion" : m === "slow" ? "Slow" : m === "normal" ? "Normal" : "Fast"}
            </button>
          ))}
        </div>
      </section>
      <section className="setting">
        <h2>Colour from album art</h2>
        <label className="switch">
          <input type="checkbox" checked={s.followArt} onChange={(e) => s.set({ followArt: e.target.checked })} />
          <span>Match the accent colour to the song that's playing</span>
        </label>
      </section>
      <section className="setting">
        <h2>Blurred cover background</h2>
        <div className="tabs">
          {(["soft", "strong", "off"] as const).map((b) => (
            <button key={b} className={`chip ${s.blur === b ? "on" : ""}`} onClick={() => s.set({ blur: b })}>
              {b === "soft" ? "Soft" : b === "strong" ? "Strong" : "Off"}
            </button>
          ))}
        </div>
      </section>
      <section className="setting">
        <h2>Lyrics size</h2>
        <div className="tabs">
          {(["s", "m", "l"] as const).map((z) => (
            <button key={z} className={`chip ${s.lyricsSize === z ? "on" : ""}`} onClick={() => s.set({ lyricsSize: z })}>
              {z === "s" ? "Small" : z === "m" ? "Medium" : "Large"}
            </button>
          ))}
        </div>
      </section>
      <Equalizer />
      <section className="setting">
        <h2>Playback</h2>
        <label className="switch">
          <input type="checkbox" checked={s.smartShuffle} onChange={(e) => s.set({ smartShuffle: e.target.checked })} />
          <span>Smart shuffle: spread out songs by the same artist and album</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={s.gapless} onChange={(e) => s.set({ gapless: e.target.checked })} />
          <span>Gapless: get the next song ready so it starts the moment this one ends</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={s.videoSubs} onChange={(e) => s.set({ videoSubs: e.target.checked })} />
          <span>Show lyrics as subtitles over videos</span>
        </label>
        <div className="tabs" style={{ marginTop: 8 }}>
          {[480, 720, 1080].map((h) => (
            <button key={h} className={`chip ${s.videoHeight === h ? "on" : ""}`} onClick={() => s.set({ videoHeight: h })}>
              Video up to {h}p
            </button>
          ))}
        </div>
      </section>
      <section className="setting">
        <h2>Audio quality</h2>
        <div className="tabs">
          {(["high", "normal", "low"] as const).map((q) => (
            <button key={q} className={`chip ${s.quality === q ? "on" : ""}`} onClick={() => s.set({ quality: q })}>
              {q === "high" ? "High (160 kbps)" : q === "normal" ? "Normal (128 kbps)" : "Data saver (~50 kbps)"}
            </button>
          ))}
        </div>
        <p className="setting-note">Applies from the next song. Downloads use this quality too.</p>
      </section>
      <section className="setting">
        <h2>Keep songs you play</h2>
        <div className="tabs">
          {[0, 512, 1024, 2048, 5120].map((mb) => (
            <button key={mb} className={`chip ${s.cacheMb === mb ? "on" : ""}`} onClick={() => s.set({ cacheMb: mb })}>
              {mb === 0 ? "Off" : mb < 1024 ? `${mb} MB` : `${mb / 1024} GB`}
            </button>
          ))}
        </div>
        <p className="setting-note">
          Songs you play are saved on this PC up to this size, so they start instantly and play offline. Now using {sizeText(cacheBytes)}.{" "}
          <button className="link" onClick={() => void clearCache().then(() => toast("Cache cleared"))}>Clear it</button>
        </p>
      </section>
      <section className="setting">
        <h2>Word-by-word lyrics</h2>
        <label className="switch">
          <input type="checkbox" checked={ly.words} onChange={(e) => ly.set({ words: e.target.checked })} />
          <span>Light up each word as it's sung, when the lyrics have word timing</span>
        </label>
      </section>
      <section className="setting">
        <h2>Translate lyrics into</h2>
        <select className="select" value={ly.to} onChange={(e) => ly.set({ to: e.target.value })}>
          {LANGUAGES.map(([code, name]) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </select>
      </section>
      <section className="setting">
        <h2>Updates</h2>
        <p className="setting-note">You have Kairos {version || "…"}.</p>
        <div className="tabs">
          <button
            className="btn"
            onClick={async () => {
              const u = await checkForUpdate(true);
              toast(u ? `Kairos ${u.version} is out. Use the note on screen to get it.` : "You have the newest version");
            }}
          >
            Check for updates
          </button>
        </div>
      </section>
      <section className="setting">
        <h2>Backup</h2>
        <p className="fine">One file with your liked songs, playlists, saved albums and artists, listening history, lyrics you edited and settings. Restoring only adds; it never removes anything.</p>
        <div className="tabs">
          <button
            className="btn"
            onClick={() =>
              backUp()
                .then((p) => p && toast("Backup saved"))
                .catch((e) => toast(`Couldn't save the backup: ${e}`))
            }
          >
            Back up to a file
          </button>
          <button
            className="btn"
            onClick={() =>
              restore(() => window.confirm("Also restore the settings from this backup (theme, colours, lyrics size)?"))
                .then((r) => r && toast(`Restored ${r.liked} liked songs, ${r.playlists} playlists, ${r.saved} saved items and ${r.plays} plays`))
                .catch((e) => toast(e instanceof Error ? e.message : `Couldn't restore: ${e}`))
            }
          >
            Restore from a file
          </button>
        </div>
      </section>
      <section className="setting">
        <h2>Keyboard shortcuts</h2>
        <dl className="keys">
          {[
            ["Space", "Play or pause"],
            ["← / →", "Back or forward 5 seconds"],
            ["Shift + ← / →", "Previous or next song"],
            ["↑ / ↓", "Volume up or down"],
            ["M", "Mute"],
            ["L", "Lyrics"],
            ["Ctrl + K", "Search"],
            ["Esc", "Close Now Playing"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="fine">
        Kairos Music reads YouTube Music anonymously from your own PC. Your likes, playlists and history are stored only on this PC.
      </p>
    </div>
  );
}
