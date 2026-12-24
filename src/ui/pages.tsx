// The screens that appear in the main area.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { addFolder, isLocalId, removeFolder, scan, useLocalFiles } from "../library/localFiles";
import { removeSaved, useOffline } from "../library/offline";
import { askDownload } from "./sheets";
import { yt } from "../yt/client";
import * as music from "../yt/music";
import type { ArtistPage, Card, Collection as CollectionData, Track } from "../yt/types";
import { remembered, useAsync } from "../lib/useAsync";
import { useCutOff } from "../lib/online";
import { totalTime } from "../lib/format";
import { usePlayer } from "../player/store";
import { useLibrary, type SavedItem, type SortBy } from "../library/store";
import { AUTO_LISTS, autoPlaylist, blend, dailyMixes, stats, taste, type AutoId, type MixId } from "../library/insights";
import { useNav } from "./nav";
import { toast } from "./toast";
import { deleteList, inOrder, ManagedList, playlistMenu, renameList } from "./lists";
import { Art, Artists, confirmed, CardTile, Carousel, QuickPicks, Spinner, TrackList, useMenu } from "./common";
import { FACE, StarHero, useColoursOf, useMarquee, Wide, type Star } from "./marquee";
import { AddSongs, Empty, Unreachable } from "./states";
import { IClock, IDownload, IEdit, IPlus, IHeart, IHeartFill, IMore, IPlay, IRadio, ISearch, IShuffle, ITrash, IWave } from "./icons";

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

const thisHour = () => Math.floor(Date.now() / 3_600_000);

/** Shelves built from your own listening. YouTube can't do this part: Kairos reads it without an account. */
function useForYou() {
  const plays = useLibrary((s) => s.plays);
  const known = useLibrary((s) => s.known);
  const liked = useLibrary((s) => s.liked);
  // Picked again each time Home opens and every hour, not at every song: the page would move under your eyes.
  const hour = thisHour();
  const some = plays.length + liked.length > 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => taste(plays, known, liked, (id) => !isLocalId(id)), [hour, some]);
  const { last } = t;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const auto = useMemo(() => AUTO_LISTS.map((a) => ({ ...a, tracks: autoPlaylist(a.id, plays, known, liked) })).filter((a) => a.tracks.length >= 4), [hour, some]);
  const mixes = useMixes();
  const marquee = useMarquee();
  const [fan, other, ...more] = t.artists;
  // The keys change with your taste, so each shelf loads again when that moves. The old one stays up until then.
  const mix = useAsync(t.songs.length ? `mix:${t.songs.map((s) => s.id)}` : null, async () => {
    const client = await yt();
    const lists = await Promise.allSettled(t.songs.map((s) => music.upNext(client, s.id)));
    return blend(lists.flatMap((l) => (l.status === "fulfilled" ? [l.value] : [])), t.heard, 24);
  });
  const because = useAsync(last ? `because:${last.id}` : null, async () => ({
    title: last!.title,
    tracks: (await music.upNext(await yt(), last!.id)).filter((x) => x.id !== last!.id),
  }));
  const artist = (a: { id: string }) => remembered(`artist:${a.id}`, async () => music.artist(await yt(), a.id));
  const one = useAsync(fan ? `fan:${fan.id}` : null, () => artist(fan));
  const two = useAsync(other ? `fan:${other.id}` : null, () => artist(other));
  // Marquee's slideshow has room for a few more.
  const rest = useAsync(marquee && more.length ? `fans:${more.map((a) => a.id)}` : null, async () => (await Promise.allSettled(more.map(artist))).map((p) => (p.status === "fulfilled" ? p.value : undefined)));
  const pages = [one.data, two.data, ...(rest.data ?? [])];
  const inMix = new Set(mix.data?.map((x) => x.id));
  return {
    any: t.songs.length > 0,
    auto,
    mixes,
    mix: mix.data ?? [],
    because: because.data && { ...because.data, tracks: because.data.tracks.filter((x) => !inMix.has(x.id)).slice(0, 20) },
    // While a new favourite loads, both can be the same artist for a moment.
    artists: [one.data, two.data].filter((a, i, all) => !!a && all.findIndex((x) => x?.id === a.id) === i).filter((a) => !!a),
    stars: t.artists.map((a): Star => ({ ...a, page: pages.find((p) => p?.id === a.id), songs: [...plays].reverse().map((p) => known[p.id]).concat(liked).filter((x, i, all) => !!x?.artists.some((y) => y.id === a.id) && all.findIndex((y) => y?.id === x.id) === i).slice(0, 20) })),
    repeat: useMemo(() => autoPlaylist("on-repeat", plays, known, liked), [plays, known, liked]),
  };
}

/** Today's mixes. They only change with the day, so not at every song. */
function useMixes() {
  const { plays, known, liked } = useLibrary();
  const day = new Date().toDateString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => dailyMixes(plays, known, liked, (id) => !isLocalId(id)), [day, plays.length + liked.length > 0]);
}

const songCard = (t: Track): Card => ({ kind: "song", id: t.id, title: t.title, subtitle: t.artists.map((a) => a.name).join(", "), thumb: t.thumb, track: t });
const cards = (list: Card[]) => list.map((c) => <CardTile key={`${c.kind}-${c.id}`} card={c} />);

type HomeTab = "you" | "artists" | "explore";
let lastTab: HomeTab = "you"; // Home opens where you left it, until the app closes
const SHELVES = 4;

export function Home() {
  const res = useAsync(`home:${thisHour()}`, async () => music.home(await yt()));
  const history = useLibrary((s) => s.history);
  const you = useForYou();
  const nav = useNav((s) => s.go);
  const [picked, setPicked] = useState(lastTab);
  const [shelves, setShelves] = useState(SHELVES);
  const top = useRef<HTMLDivElement>(null);
  const marquee = useMarquee();
  const cut = useCutOff();
  const kept = useOffline((s) => s.saved);
  const here = useMemo(() => Object.values(kept).sort((a, b) => Number(b.kind === "download") - Number(a.kind === "download") || b.at - a.at).map((x) => x.track), [kept]);
  if (!you.any && !history.length) {
    if (res.loading && !res.data) return <Spinner />;
    if (res.error) return <Unreachable message={res.error} retry={res.reload} />;
  }
  const hour = new Date().getHours();
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const once = (list: Card[]) => list.filter((c, i) => list.findIndex((x) => x.id === c.id) === i);
  const byArtist = you.artists.map((a) => ({ ...a, albums: once(a.shelves.flatMap((s) => s.cards.filter((c) => c.kind === "album"))) })).filter((a) => a.albums.length);
  const similar = once(you.artists.flatMap((a) => a.shelves.flatMap((s) => s.cards.filter((c) => c.kind === "artist"))));
  const tabs: [HomeTab, string, boolean][] = [
    ["you", "For you", you.any || history.length > 0],
    ["artists", "Artists", byArtist.length + similar.length > 0],
    ["explore", "Explore", true],
  ];
  const open = tabs.filter(([, , filled]) => filled);
  const tab = open.some(([id]) => id === picked) ? picked : open[0][0];
  const go = (id: HomeTab) => {
    lastTab = id;
    setPicked(id);
    setShelves(SHELVES);
    top.current?.closest(".main")?.scrollTo(0, 0);
  };
  return (
    <div className={`page ${marquee ? "mq-home" : ""}`} ref={top}>
      {marquee && <StarHero stars={you.stars} greeting={<h1>Good {part}</h1>} />}
      <div className="home-head">
        {marquee ? <h2>{tab === "explore" ? "From YouTube Music" : tab === "artists" ? "From the artists you play most" : "Jump back in"}</h2> : (
        <div className="greeting-box">
          <h1 className="greeting">
            Good <b>{part}</b>
          </h1>
          <p className="muted">{tab === "explore" ? "From YouTube Music" : tab === "artists" ? "From the artists you play most" : "Picked from what you play"}</p>
        </div>
        )}
        {open.length > 1 && (
          <div className="seg" role="tablist" aria-label="Home">
            {open.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => go(id)}>{label}</button>
            ))}
          </div>
        )}
      </div>
      {tab === "you" && (
        <>
          {marquee && history.length > 0 && <Carousel title="">{cards(history.slice(0, 12).map(songCard))}</Carousel>}
          {cut && here.length > 0 && <QuickPicks title="On this PC" tracks={here} short={8} />}
          {!marquee && history.length > 0 && <div className="recent"><QuickPicks title="Jump back in" tracks={history.slice(0, 8)} /></div>}
          {you.mixes.length + you.auto.length > 0 && (
            <Carousel title="Your auto playlists">
              {you.mixes.map((m) => <CardTile key={m.id} card={{ kind: "playlist", id: m.id, title: m.title, subtitle: `${m.artist} and more`, thumb: m.seed.thumb }} onOpen={() => nav({ name: "mix", id: m.id })} />)}
              {you.auto.map((a) => <CardTile key={a.id} card={{ kind: "playlist", id: a.id, title: a.title, subtitle: `${a.tracks.length} songs`, thumb: a.tracks[0].thumb }} onOpen={() => nav({ name: "auto", id: a.id })} />)}
            </Carousel>
          )}
          <div className="home-pair">
            {you.mix.length > 0 && <QuickPicks title="Made for you" tracks={you.mix} short={5} />}
            {you.repeat.length >= 4 && <QuickPicks title="On repeat" tracks={you.repeat} short={5} />}
          </div>
          {!!you.because?.tracks.length && <Carousel title={`Because you played ${you.because.title}`}>{cards(you.because.tracks.map(songCard))}</Carousel>}
        </>
      )}
      {tab === "artists" && (
        <>
          {byArtist.map((a) => <Carousel key={a.id} title={`More from ${a.name}`}>{cards(a.albums)}</Carousel>)}
          {similar.length > 0 && <Carousel title="Artists you might like">{cards(similar)}</Carousel>}
        </>
      )}
      {tab === "explore" && (
        <>
          {res.loading && !res.data && <Spinner />}
          {res.error && (
            <p className="muted">
              Couldn't load this from YouTube Music. <button className="link more-link" onClick={res.reload}>Try again</button>
            </p>
          )}
          {res.data?.slice(0, shelves).map((s, i) => (s.tracks.length ? <QuickPicks key={i} title={s.title} tracks={s.tracks} short={8} /> : <Carousel key={i} title={s.title}>{cards(s.cards)}</Carousel>))}
          {(res.data?.length ?? 0) > shelves && <button className="btn home-more" onClick={() => setShelves(shelves + SHELVES)}>Show more</button>}
        </>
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
    if (!got) return false;
    setExtra((e) => ({ ...e, [tab]: [...(e[tab] ?? []), ...got] }));
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab]);
  if (!q) return <div className="page"><Empty icon={ISearch} title="Search YouTube Music" text="Songs, albums, artists and playlists." /></div>;
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <Unreachable message={res.error} retry={res.reload} />;
  const base = res.data!;
  const r = {
    songs: [...base.songs, ...((extra.songs ?? []) as Track[])],
    videos: [...new Map([...base.videos, ...((extra.videos ?? []) as Track[])].map((t) => [t.id, t])).values()],
    albums: [...base.albums, ...((extra.albums ?? []) as Card[])],
    artists: [...base.artists, ...((extra.artists ?? []) as Card[])],
    playlists: [...base.playlists, ...((extra.playlists ?? []) as Card[])],
  };
  const nothing = !r.songs.length && !r.videos.length && !r.albums.length && !r.artists.length && !r.playlists.length;
  if (nothing && base.missing) return <Unreachable message="Part of this search didn't load." retry={res.reload} />;
  if (nothing) return <div className="page"><Empty icon={ISearch} title={`Nothing found for “${q}”`} text="Check the spelling, or try just the artist or the song's name." /></div>;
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
      {base.missing && <p className="muted">Some results didn't load. <button className="link more-link" onClick={res.reload}>Try again</button></p>}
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
          {r.videos.length > 0 && (
            <section className="shelf">
              <h2>Videos</h2>
              <TrackList tracks={r.videos.slice(0, 5)} showAlbum={false} onPlay={(i) => usePlayer.getState().playList(r.videos, i, { radio: true })} />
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

export function Hero({ thumb, kind, title, meta, children, round }: { thumb?: string; kind: string; title: string; meta: ReactNode; children?: ReactNode; round?: boolean }) {
  useColoursOf(thumb);
  return (
    <header className="hero">
      <Art src={thumb} size={300} className="hero-art" round={round} />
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
  const busy = tracks.some((t) => queue.some((x) => x.key === t.id));
  const all = done === tracks.length;
  const label = busy ? `Downloading ${done}/${tracks.length}` : all ? "Downloaded" : "Download";
  return (
    <button
      className={`btn ${all ? "on" : ""}`}
      disabled={busy}
      title={all ? "Remove these downloads" : "Keep these songs on this PC"}
      onClick={async () => {
        if (!all) return askDownload(tracks);
        if (await confirmed("Remove these downloads?", `${tracks.length} downloaded songs will be deleted from this PC. You can download them again.`, "Remove")) {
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
        <Empty
          title={q.trim() ? `Nothing matches “${q.trim()}”` : scanning ? "Looking for music…" : folders.length ? "No music in these folders" : "Play the music on this PC"}
          text={q.trim() || scanning ? undefined : folders.length ? "Kairos reads MP3, M4A, FLAC, OGG and WAV files." : "Pick a folder with MP3, M4A, FLAC, OGG or WAV files."}
        />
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

export function PlayButtons({ tracks }: { tracks: Track[] }) {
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
  if (res.error) return <Unreachable message={res.error} retry={res.reload} />;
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
      {!c.tracks.length && <Empty title="No songs to show" text={kind === "album" ? "This album isn't out yet, or YouTube Music doesn't offer it here." : "This playlist is empty or private."} />}
      <TrackList tracks={c.tracks} showAlbum={kind === "playlist"} showArt={kind === "playlist"} />
    </div>
  );
}

export function Artist({ id }: { id: string }) {
  const res = useAsync(`artist:${id}`, async () => music.artist(await yt(), id));
  const playList = usePlayer((s) => s.playList);
  const playTrack = usePlayer((s) => s.playTrack);
  const marquee = useMarquee();
  useColoursOf(res.data?.thumb);
  if (res.loading && !res.data) return <Spinner />;
  if (res.error) return <Unreachable message={res.error} retry={res.reload} />;
  const a = res.data!;
  if (marquee) return <MarqueeArtist a={a} />;
  return (
    <div className="page">
      <header className="artist-hero" style={a.thumb ? ({ "--pic": `url("${a.thumb}")` } as CSSProperties) : undefined}>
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
      <ArtistRest a={a} />
      {a.description && (
        <section className="shelf">
          <h2>About</h2>
          <Description text={a.description} />
        </section>
      )}
    </div>
  );
}

function ArtistRest({ a }: { a: ArtistPage }) {
  return (
    <>
      {!a.topSongs.length && !a.shelves.length && <Empty title="Nothing here yet" text={`YouTube Music has no songs by ${a.name} to show.`} />}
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
    </>
  );
}

/** Marquee's artist page: a big portrait with the name across it, and the songs beside it. */
function MarqueeArtist({ a }: { a: ArtistPage }) {
  const { playList, playTrack } = usePlayer.getState();
  const plays = useLibrary((s) => s.plays.reduce((n, p) => n + Number(!!s.known[p.id]?.artists.some((x) => x.id === a.id)), 0));
  // As big as fits: long names go over two lines, but no word is broken.
  const n = Math.max(5, ...a.name.split(/\s+/).map((w) => w.length), a.name.length <= 13 ? a.name.length : Math.ceil(a.name.length / 2) + 1);
  return (
    <div className="page mq-artist">
      <header className="mq-top">
        <div className="mq-face"><Wide src={a.thumb} of={FACE} /></div>
        <h1 style={{ "--n": n } as CSSProperties}>{a.name}</h1>
        <div className="mq-side">
          <p className="mq-about">{plays > 1 ? `You've played them ${plays} times. ` : ""}{a.description}</p>
          <div className="mq-row">
            {a.topSongs.length > 0 && (
              <>
                <button className="btn primary" onClick={() => playList(a.topSongs, 0, { radio: true })}><IPlay size={18} /> Play</button>
                <button className="btn" onClick={() => playList(a.topSongs, Math.floor(Math.random() * a.topSongs.length), { shuffle: true })}><IShuffle size={18} /> Shuffle</button>
                <button className="btn" onClick={() => playTrack(a.topSongs[0])}><IRadio size={18} /> Radio</button>
              </>
            )}
            <SaveButton item={{ kind: "artist", id: a.id, title: a.name, thumb: a.thumb }} />
          </div>
          {a.topSongs.length > 0 && (
            <section>
              <h2>Top songs</h2>
              <TrackList tracks={a.topSongs.slice(0, 5)} showAlbum={false} onPlay={(i) => playList(a.topSongs, i, { radio: true })} />
            </section>
          )}
        </div>
      </header>
      <ArtistRest a={a} />
      {(a.description?.length ?? 0) > 180 && <section className="shelf"><h2>About</h2><Description text={a.description!} /></section>}
    </div>
  );
}

export function Liked() {
  const liked = useLibrary((s) => s.liked);
  return (
    <div className="page">
      <Hero thumb={liked[0]?.thumb} kind="Your library" title="Liked songs" meta={<span>{liked.length} songs · {totalTime(liked.map((t) => t.duration))}</span>}>
        <PlayButtons tracks={liked} />
        <DownloadButton tracks={liked} />
      </Hero>
      {liked.length ? <ManagedList tracks={liked} save={useLibrary.getState().setLiked} removeLabel="Remove from Liked songs" /> : <Empty icon={IHeart} title="No liked songs yet" text="Press the heart on any song to keep it here."><button className="btn primary" onClick={() => useNav.getState().go({ name: "home" })}>Find songs</button></Empty>}
    </div>
  );
}

export function History() {
  const history = useLibrary((s) => s.history);
  const clear = useLibrary((s) => s.clearHistory);
  return (
    <div className="page">
      <Hero thumb={history[0]?.thumb} kind="Your library" title="Recently played" meta={<span>{history.length} songs</span>}>
        <PlayButtons tracks={history} />
        {history.length > 0 && (
          <button className="btn ghost" onClick={async () => (await confirmed("Clear your listening history?", "This empties Recently played. Your stats stay.", "Clear")) && clear()}>
            Clear history
          </button>
        )}
      </Hero>
      {history.length ? <TrackList tracks={history} numbered={false} /> : <Empty icon={IClock} title="Nothing played yet" text="Songs you listen to line up here, the newest first."><button className="btn primary" onClick={() => useNav.getState().go({ name: "home" })}>Find something to play</button></Empty>}
    </div>
  );
}

export function LocalPlaylist({ id }: { id: string }) {
  const pl = useLibrary((s) => s.playlists.find((p) => p.id === id));
  const { sortPlaylist, removeDuplicates, duplicatePlaylist, setTracks, pinPlaylist } = useLibrary.getState();
  const go = useNav((s) => s.go);
  const showMenu = useMenu((s) => s.show);
  if (!pl) return <div className="page"><Empty title="This playlist is gone" text="It was deleted."><button className="btn primary" onClick={() => go({ name: "library" })}>Your library</button></Empty></div>;
  const undo = (label: string, tracks: Track[]) => toast(label, { label: "Undo", run: () => setTracks(pl.id, tracks) });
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
          onClick={() => void renameList(pl)}
        >
          <IEdit size={18} />
        </button>
        <button
          className="icon-btn"
          title="Delete playlist"
          onClick={async () => (await deleteList(pl)) && go({ name: "library" })}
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
              if (old) undo(label, old);
            };
            showMenu(e, [
              { label: pl.pinned ? "Unpin" : "Pin to the top", onClick: () => pinPlaylist(pl.id) },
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
                  if (n) undo(`Removed ${n} duplicate${n > 1 ? "s" : ""}`, old);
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
      </Hero>
      {pl.tracks.length ? (
        <ManagedList key={pl.id} tracks={pl.tracks} save={(t) => setTracks(pl.id, t)} removeLabel="Remove from this playlist" />
      ) : (
        <Empty title="This playlist is empty" text="Add songs below, or right-click any song and choose “Add to playlist”."><button className="btn" onClick={() => go({ name: "import" })}>Import a playlist</button></Empty>
      )}
      {pl.tracks.length < 5 && <AddSongs id={pl.id} />}
    </div>
  );
}

/** Your Library: liked songs, auto playlists, what you saved and your own playlists. */
export function Library() {
  const { liked, history, saved, playlists, plays, known } = useLibrary();
  const downloadCount = useOffline((s) => Object.values(s.saved).filter((x) => x.kind === "download").length);
  const go = useNav((s) => s.go);
  const [find, setFind] = useState("");
  const [sort, setSort] = useState<"added" | "name" | "size">("added");
  const has = (text: string) => text.toLocaleLowerCase().includes(find.trim().toLocaleLowerCase());
  const mixes = useMixes();
  const byName = (a: string, b: string) => a.localeCompare(b);
  const mine = inOrder(
    playlists.filter((p) => has(p.name)).sort((a, b) => (sort === "name" ? byName(a.name, b.name) : sort === "size" ? b.tracks.length - a.tracks.length : b.created - a.created)),
  );
  const tile = (title: string, sub: string, onClick: () => void, thumb?: string) => (
    <button className="lib-tile" onClick={onClick} key={title + sub}>
      <Art small src={thumb} />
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
        <input className="text-input" type="search" placeholder="Find in your library" aria-label="Find in your library" value={find} onChange={(e) => setFind(e.target.value)} />
        <select className="select" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="added">Newest first</option>
          <option value="name">By name</option>
          <option value="size">Most songs first</option>
        </select>
      </div>
      {!find.trim() && <div className="lib-grid">
        {tile("Liked songs", `${liked.length} songs`, () => go({ name: "liked" }), liked[0]?.thumb)}
        {tile("Recently played", `${history.length} songs`, () => go({ name: "history" }), history[0]?.thumb)}
        {tile("Downloads", `${downloadCount === 1 ? "1 song" : `${downloadCount} songs`} on this PC`, () => go({ name: "downloads" }))}
        {tile("Music on this PC", "Folders you added", () => go({ name: "localfiles" }))}
        {tile("Stats", "What you listen to", () => go({ name: "stats" }))}
        {mixes.map((m) => tile(m.title, `${m.artist} and more`, () => go({ name: "mix", id: m.id }), m.seed.thumb))}
        {AUTO_LISTS.map((a) => {
          const list = autoPlaylist(a.id, plays, known, liked);
          return tile(a.title, list.length ? `${list.length} songs` : "Fills up as you listen", () => go({ name: "auto", id: a.id }), list[0]?.thumb);
        })}
      </div>}
      {mine.length > 0 && (
        <Carousel title="Your playlists">
          {mine.map((p) => (
            <div key={p.id} className="card" role="button" tabIndex={0} onClick={() => go({ name: "local", id: p.id })} onKeyDown={(e) => e.key === "Enter" && go({ name: "local", id: p.id })} onContextMenu={(e) => playlistMenu(e, p)}>
              <div className="card-art">
                <Art src={p.tracks[0]?.thumb} />
              </div>
              <div className="card-title">{p.name}</div>
              <div className="card-sub">{p.pinned ? "Pinned · " : ""}{p.tracks.length} songs</div>
            </div>
          ))}
        </Carousel>
      )}
      {kinds.map(([k, title]) => {
        const items = saved.filter((x) => x.kind === k && has(`${x.title} ${x.subtitle ?? ""}`));
        if (sort === "name") items.sort((a, b) => byName(a.title, b.title));
        if (!items.length) return null;
        return (
          <Carousel key={k} title={title}>
            {items.map((x) => (
              <CardTile key={x.id} card={{ kind: x.kind, id: x.id, title: x.title, subtitle: x.subtitle ?? "", thumb: x.thumb }} />
            ))}
          </Carousel>
        );
      })}
      {find.trim() && !mine.length && !saved.some((x) => has(`${x.title} ${x.subtitle ?? ""}`)) && <Empty icon={ISearch} title={`Nothing matches “${find.trim()}”`} text="This looks through your playlists and what you saved." />}
      {!saved.length && !find.trim() && <p className="muted">Albums, playlists and artists you save with the heart on their page show up here.</p>}
    </div>
  );
}

/** A daily mix: songs you know by one artist, taking turns with new ones that go with them. */
export function Mix({ id }: { id: MixId }) {
  const m = useMixes().find((x) => x.id === id);
  const more = useAsync(m ? `daily:${m.seed.id}` : null, async () => music.upNext(await yt(), m!.seed.id));
  if (!m) return <Empty icon={IWave} title="Still learning" text="Keep listening. The daily mixes come from what you play." />;
  if (more.loading && !more.data) return <Spinner />;
  const tracks = blend([m.yours, more.data ?? []], new Set(), 40);
  return (
    <div className="page">
      <Hero thumb={m.seed.thumb} kind="Made from your listening" title={m.title} meta={<span>{m.artist} and more, new every day · {tracks.length === 1 ? "1 song" : `${tracks.length} songs`}</span>}>
        <PlayButtons tracks={tracks} />
        <button className="btn" onClick={() => (useLibrary.getState().saveAsPlaylist(m.title, tracks), toast("Saved as one of your playlists"))}>
          Save as playlist
        </button>
      </Hero>
      {more.error && <p className="muted">The new songs didn't load, so these are only ones you know. <button className="link more-link" onClick={more.reload}>Try again</button></p>}
      <TrackList tracks={tracks} showArt />
    </div>
  );
}

/** An auto playlist: Most played, On repeat and the rest of AUTO_LISTS. */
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
      {tracks.length ? <TrackList tracks={tracks} showArt /> : <Empty icon={IWave} title="Still learning" text="Keep listening. This list fills up from what you play." />}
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
      {!st.plays ? <Empty icon={IWave} title="No stats yet" text="Play some music and they start here. Everything stays on this PC."><button className="btn primary" onClick={() => go({ name: "home" })}>Find something to play</button></Empty> : (<>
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
      </>)}
      
    </div>
  );
}
