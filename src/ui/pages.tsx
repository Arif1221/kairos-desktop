// The screens that appear in the main area.

import { useState, type ReactNode } from "react";
import { yt } from "../yt/client";
import * as music from "../yt/music";
import type { Collection as CollectionData, Track } from "../yt/types";
import { useAsync } from "../lib/useAsync";
import { totalTime } from "../lib/format";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { useSettings, type Theme } from "../theme/settings";
import { useNav } from "./nav";
import { toast } from "./toast";
import { Art, Artists, CardTile, Carousel, ErrorBox, QuickPicks, Spinner, TrackList } from "./common";
import { IEdit, IPlay, IRadio, IShuffle, ITrash } from "./icons";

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

export function Search({ q }: { q: string }) {
  const [tab, setTab] = useState<Tab>("top");
  const res = useAsync(q ? `search:${q}` : null, async () => music.search(await yt(), q));
  if (!q) return <div className="page center-msg">Search for songs, albums, artists and playlists.</div>;
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <ErrorBox message={res.error} retry={res.reload} />;
  const r = res.data!;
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
  const { renamePlaylist, deletePlaylist, removeFromPlaylist } = useLibrary.getState();
  const go = useNav((s) => s.go);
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

export function Settings() {
  const s = useSettings();
  const themes: [Theme, string][] = [
    ["dark", "Dark"],
    ["light", "Light"],
    ["black", "Pure black"],
  ];
  return (
    <div className="page settings">
      <h1 className="greeting">Make it <b>yours</b></h1>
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
        <h2>Colour from album art</h2>
        <label className="switch">
          <input type="checkbox" checked={s.followArt} onChange={(e) => s.set({ followArt: e.target.checked })} />
          <span>Match the accent colour to the song that's playing</span>
        </label>
      </section>
      <section className="setting">
        <h2>Album-colour background</h2>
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
