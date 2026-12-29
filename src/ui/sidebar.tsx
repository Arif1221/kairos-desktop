// The side menu. Three designs (Settings > Appearance): your whole library with a few tiles over it, a slim rail
// that floats over the page, or big words with a wall of covers. The rail is the first one, narrowed down to its icons and covers.
// Sleeve has its own menu, a row along the top.

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { usePlayer } from "../player/store";
import { toggle } from "../player/engine";
import { useOffline } from "../library/offline";
import { useLocalFiles } from "../library/localFiles";
import { useNowFrom } from "../library/nowFrom";
import { useLibrary, type SavedItem } from "../library/store";
import { useUpdate } from "../lib/updates";
import { motionOf, SIDE, useSettings } from "../theme/settings";
import { useFly, useNav, type Route } from "./nav";
import { Art, askText, Made, useMenu } from "./common";
import { inOrder, playlistMenu, useAuto, useMixes } from "./lists";
import { UpdateNote, useGrip } from "./shell";
import { make, IFolder, IStats, IClock, IDownload, IHeartFill, IHome, IPause, IPlay, IPlus, ISettings, ISide } from "./icons";

const IShelf = make(["M5 4v16M9 4v16M14 4l5 16"], false);

/** The places in the menu. `short`: for a tile. Those you hid in Settings are left out. */
type Place = { name: "liked" | "history" | "downloads" | "localfiles" | "stats"; title: string; short: string; word: string; Icon: (p: { size?: number }) => ReactNode };
const PLACES: Place[] = [
  { name: "liked", title: "Liked songs", short: "Liked", word: "Liked", Icon: IHeartFill },
  { name: "history", title: "Recently played", short: "Recent", word: "Recent", Icon: IClock },
  { name: "downloads", title: "Downloads", short: "Offline", word: "Downloads", Icon: IDownload },
  { name: "localfiles", title: "Music on this PC", short: "This PC", word: "This PC", Icon: IFolder },
  { name: "stats", title: "Stats", short: "Stats", word: "Stats", Icon: IStats },
];

/** What every menu needs: where you are, how to go somewhere, and how many songs are in each place. */
function useMenuData() {
  const route = useNav((s) => s.stack[s.index]);
  const nav = useNav((s) => s.go);
  const hidden = useSettings((s) => s.hidden);
  const counts = {
    liked: useLibrary((s) => s.liked.length),
    downloads: useOffline((s) => Object.values(s.saved).filter((x) => x.kind === "download").length),
    localfiles: useLocalFiles((s) => s.songs.length),
    history: 0,
    stats: 0,
  };
  const downloading = useOffline((s) => s.queue.length);
  const create = useLibrary((s) => s.createPlaylist);
  const go = (r: Route) => {
    usePlayer.getState().patch({ nowOpen: false }); // also when you're already on that page
    useFly.setState({ open: false });
    nav(r);
  };
  const newList = async () => {
    const name = await askText("New playlist", "My playlist", "Create");
    if (name != null) go({ name: "local", id: create(name) });
  };
  const on = (name: Route["name"], id?: string) => route.name === name && (!id || ("id" in route && route.id === id));
  return { route, go, on, counts, downloading, newList, places: PLACES.filter((p) => !hidden.includes(p.name)) };
}
type MenuData = ReturnType<typeof useMenuData>;

const songs = (n: number) => (n === 1 ? "1 song" : `${n} songs`);

/** The + of the playlists: a new one, or one from another app. */
const NewList = ({ m, className = "icon-btn", size = 19 }: { m: MenuData; className?: string; size?: number }) => (
  <button className={className} title="Add a playlist" aria-label="Add a playlist" onClick={(e) => useMenu.getState().show(e, [
    { label: "New playlist…", onClick: () => void m.newList() },
    { label: "Import from Spotify, Apple Music…", onClick: () => m.go({ name: "import" }) },
  ])}>
    <IPlus size={size} />
  </button>
);

type Entry = { key: string; group?: string; title: string; sub: string; art: ReactNode; route: Route; playId?: string; play?: () => void; menu?: (e: MouseEvent) => void };
const HEART = <span className="sd-heart"><IHeartFill size={19} /></span>;
const openSaved = (x: SavedItem): Route => ({ name: x.kind, id: x.id });

/** A few playlists made from your listening: today's first mix, then the fullest of the rest. Recently liked comes last, as Liked songs is right above. */
function useMade(): Entry[] {
  const [mix] = useMixes();
  const auto = useAuto();
  const group = "Made for you";
  return [
    ...(mix ? [{ key: mix.id, group, title: mix.title, sub: `${mix.artist} and more`, art: <Made small pics={[mix.seed.thumb]} mark={mix.title.match(/\d+/)?.[0]} />, route: { name: "mix", id: mix.id } as Route }] : []),
    ...["on-repeat", "this-time", "new-finds", "most-played", "forgotten", "recent-likes"].flatMap((id) => auto.filter((a) => a.id === id)).map((a): Entry => ({
      key: a.id, group, title: a.title, sub: songs(a.tracks.length), art: <Made small pics={a.tracks.map((t) => t.thumb)} />, route: { name: "auto", id: a.id }, play: () => usePlayer.getState().playList(a.tracks, 0),
    })),
  ].slice(0, 4);
}

/** Your lists as entries: liked songs first, a few auto playlists, then playlists (pinned ones on top), then saved ones from YouTube Music. */
function useLists(withLiked = true): Entry[] {
  const { liked, playlists, saved } = useLibrary();
  const hidden = useSettings((s) => s.hidden);
  const made = useMade();
  const player = usePlayer.getState();
  return [
    ...(withLiked && !hidden.includes("liked") ? [{ key: "liked", title: "Liked songs", sub: songs(liked.length), art: HEART, route: { name: "liked" } as Route, playId: "liked", play: liked.length ? () => player.playList(liked, 0) : undefined }] : []),
    ...(hidden.includes("auto") ? [] : made),
    ...inOrder(playlists).map((p): Entry => ({
      key: p.id, group: "Your playlists", title: p.name, sub: songs(p.tracks.length), art: <Art small src={p.tracks.find((t) => t.thumb)?.thumb} />, route: { name: "local", id: p.id }, playId: p.id,
      play: p.tracks.length ? () => player.playList(p.tracks, 0) : undefined, menu: (e) => playlistMenu(e, p),
    })),
    ...saved.filter((x) => x.kind === "playlist").map((x) => ({ ...savedEntry(x), group: "Your playlists" })),
  ];
}
const savedEntry = (x: SavedItem): Entry => ({ key: `${x.kind}${x.id}`, title: x.title, sub: x.kind === "artist" ? "Artist" : x.subtitle?.replace("N/A", "") || (x.kind === "album" ? "Album" : "Playlist"), art: <Art small round={x.kind === "artist"} src={x.thumb} />, route: openSaved(x) });

/** The cover's play button. On the list that is playing it shows moving bars until you point at it. */
function PlayCover({ entry }: { entry: Entry }) {
  const from = useNowFrom((s) => s.id === entry.playId);
  const playing = usePlayer((s) => s.playing) && from;
  if (!entry.play) return null;
  return (
    <button className={`sd-go ${from ? "now" : ""}`} aria-label={playing ? "Pause" : `Play ${entry.title}`} title={playing ? "Pause" : "Play"} onClick={() => (from ? toggle() : entry.play!())}>
      {from && <span className={`eq ${playing ? "" : "still"}`} aria-hidden="true"><i /><i /><i /></span>}
      {playing ? <IPause size={18} /> : <IPlay size={18} />}
    </button>
  );
}

function Row({ entry, m }: { entry: Entry; m: MenuData }) {
  const from = useNowFrom((s) => !!entry.playId && s.id === entry.playId);
  const r = entry.route;
  return (
    <div className={`sd-row ${from ? "playing" : ""}`}>
      <button className={m.on(r.name, "id" in r ? r.id : undefined) ? "on" : ""} title={entry.title} onClick={() => m.go(r)} onContextMenu={entry.menu}>
        <span className="sd-art">{entry.art}</span>
        <span className="sd-text"><b className="ellipsis">{entry.title}</b><span className="ellipsis">{entry.sub}</span></span>
      </button>
      <PlayCover entry={entry} />
    </div>
  );
}

const TABS = ["Playlists", "Albums", "Artists"] as const;
let lastTab: (typeof TABS)[number] = "Playlists";
/** Everything you keep: playlists, albums and artists behind three tabs. In the menu, and in the rail's panel. */
function Collection({ m }: { m: MenuData }) {
  const [picked, setTab] = useState(lastTab);
  const lists = useLists();
  const saved = useLibrary((s) => s.saved);
  const own = useLibrary((s) => s.playlists.length);
  const kindOf = (t: string) => (t === "Albums" ? "album" : "artist");
  const tabs = TABS.filter((t) => t === "Playlists" || saved.some((x) => x.kind === kindOf(t))); // no empty ones
  const tab = tabs.includes(picked) ? picked : "Playlists", kind = kindOf(tab);
  const entries = tab === "Playlists" ? lists : saved.filter((x) => x.kind === kind).map(savedEntry);
  return (
    <>
      <div className="sd-head">
        <button title="Open your library" onClick={() => m.go({ name: "library" })}>Your library</button>
        <NewList m={m} />
      </div>
      {tabs.length > 1 && <div className="sd-tabs" role="group" aria-label="Show">
        {tabs.map((t) => <button key={t} className={t === tab ? "on" : ""} aria-pressed={t === tab} onClick={() => setTab((lastTab = t))}>{t}</button>)}
      </div>}
      <div className="sd-list" key={tab}>
        {entries.map((e, i) => <Fragment key={e.key}>{e.group && e.group !== entries[i - 1]?.group && <h3>{e.group}</h3>}<Row entry={e} m={m} /></Fragment>)}
        {tab === "Playlists" && !own && <button className="sd-new" onClick={() => void m.newList()}><IPlus size={18} /> Make your first playlist</button>}
      </div>
    </>
  );
}

/** Collapses the side: the menu to the floating rail, or in Sleeve the player panel to the bar at the bottom. */
function SideToggle() {
  const mini = useSettings((s) => s.sideMini);
  const sleeve = useSettings((s) => s.template === "sleeve");
  const label = sleeve ? (mini ? "Show the player panel" : "Put the player panel away") : mini ? "Open the menu" : "Collapse the menu";
  return (
    <button className="icon-btn side-toggle" title={`${label} (Ctrl+B)`} aria-label={label} aria-expanded={!mini} onClick={() => useSettings.getState().set({ sideMini: !mini })}>
      <ISide size={18} />
    </button>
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
      const on = bar.querySelector<HTMLElement>(":scope > .nav-item.on, :scope > .nav-foot > .nav-item.on"); // playlists scroll, so they keep their own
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

const Brand = ({ opens = true, last }: { opens?: boolean; last?: boolean }) => {
  const grip = useGrip();
  return (
    <div className="brand" {...grip}>
      {opens && !last && <SideToggle />}
      <img src="/icon.webp" alt="Kairos" />
      <span className="lbl">Kairos</span>
      {last && <SideToggle />}
    </div>
  );
};
function SettingsButton({ m }: { m: MenuData }) {
  const update = useUpdate((u) => !!u.update);
  return (
    <div className="sd-end">
      <button className={`sd-home ${m.on("settings") ? "on" : ""}`} title="Settings" aria-label="Settings" onClick={() => m.go({ name: "settings" })}>
        <ISettings size={20} /><span>Settings</span>{update && <i className="sd-dot" title="A new version is out" />}
      </button>
    </div>
  );
}
const Busy = ({ m, at }: { m: MenuData; at: string }) => (at === "downloads" && m.downloading > 0 ? <span className="nav-count" aria-label={`${m.downloading} downloading`}>{m.downloading}</span> : null);

/** A: home, a few tiles, and then all the room for your library. B, and what A and C collapse into, is the same with only its
    icons and covers showing (sidebar.css): nothing changes its place. `opens`: it can be made wide. */
function Shelf({ m, rail, opens }: { m: MenuData; rail: boolean; opens: boolean }) {
  const open = useFly((s) => s.open);
  const tiles = m.places.filter((p) => p.name !== "liked"); // it is the first of the playlists
  return (
    <>
      <Brand opens={opens} />
      <button className={`sd-home ${m.on("home") ? "on" : ""}`} title="Home" aria-label="Home" onClick={() => m.go({ name: "home" })}><IHome size={20} /><span>Home</span></button>
      {tiles.length > 0 && (
        <div className="sd-tiles">
          {tiles.map(({ name, title, short, Icon }) => (
            <button key={name} className={m.on(name) ? "on" : ""} title={title} aria-label={title} onClick={() => m.go({ name })}><Icon size={20} /><span>{short}</span><Busy m={m} at={name} /></button>
          ))}
        </div>
      )}
      <div className="sd-lib">
        {rail && <button className={`sd-opens ${open ? "open" : ""} ${m.on("library") ? "on" : ""}`} title="Your library" aria-label="Your library" aria-expanded={open} onClick={() => useFly.setState({ open: !open })}><IShelf size={20} /></button>}
        <Collection m={m} />
      </div>
      {!rail && <UpdateNote />}
      <SettingsButton m={m} />
    </>
  );
}

/** C: words instead of icons, and playlists as covers. */
function Words({ m }: { m: MenuData }) {
  const lists = useLists(false);
  const from = useNowFrom((s) => s.id);
  const [over, setOver] = useState<string>();
  const big = m.places.filter((p) => ["liked", "history", "downloads"].includes(p.name));
  const rest = m.places.filter((p) => !big.includes(p));
  const word = (label: string, on: boolean, go: () => void, count = 0) => <button key={label} className={on ? "on" : ""} aria-current={on ? "page" : undefined} onClick={go}>{label}{count > 0 && <span>{count}</span>}</button>;
  return (
    <>
      <Brand />
      <div className="sd-big">
        {word("Home", m.on("home"), () => m.go({ name: "home" }))}
        {word("Library", m.on("library"), () => m.go({ name: "library" }))}
        {big.map((p) => word(p.word, m.on(p.name), () => m.go({ name: p.name }), p.name === "downloads" && m.downloading ? m.downloading : m.counts[p.name]))}
      </div>
      <div className="sd-label"><b>Playlists</b><span className="ellipsis">{over ?? lists.find((e) => e.playId === from)?.title ?? ""}</span></div>
      <div className="sd-wall" onPointerLeave={() => setOver(undefined)}>
        {lists.map((e) => {
          const r = e.route;
          return (
            <button key={e.key} className={`${e.playId && e.playId === from ? "playing" : ""} ${m.on(r.name, "id" in r ? r.id : undefined) ? "on" : ""}`} title={`${e.title}, ${e.sub}`} aria-label={e.title} onClick={() => m.go(r)} onContextMenu={e.menu} onPointerEnter={() => setOver(e.title)} onFocus={() => setOver(e.title)} onBlur={() => setOver(undefined)}>{e.art}</button>
          );
        })}
        <NewList m={m} className="sd-more" size={22} />
      </div>
      <UpdateNote />
      <div className="sd-foot">
        {rest.map((p) => <button key={p.name} className={m.on(p.name) ? "on" : ""} onClick={() => m.go({ name: p.name })}>{p.word}</button>)}
        <button className={m.on("settings") ? "on" : ""} onClick={() => m.go({ name: "settings" })}>Settings</button>
      </div>
    </>
  );
}

/** The rail's library, sliding out beside it. A click elsewhere, Esc or going somewhere closes it. */
function Fly({ m }: { m: MenuData }) {
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const shut = () => useFly.setState({ open: false });
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!el.current?.contains(t) && !t.closest(".sd-opens, .menu, .ask, .sheet")) shut();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // nothing else closes with it
      shut();
    };
    document.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key, true);
    el.current?.querySelector<HTMLElement>(".sd-head button")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  return <section ref={el} className="sd-fly" aria-label="Your library"><Collection m={m} /></section>;
}

/** Sleeve's: a row over the page. Only the open page shows its name. */
function TopMenu({ m }: { m: MenuData }) {
  const item = (name: "home" | "library" | "settings" | Place["name"], title: string, icon: ReactNode, extra = false) => (
    <button key={name} title={title} className={`nav-item ${extra ? "extra" : ""} ${m.on(name) ? "on" : ""}`} onClick={() => m.go({ name })}>{icon} <span className="lbl">{title}</span><Busy m={m} at={name} /></button>
  );
  return (
    <>
      <NavPill at={`${JSON.stringify(m.route)}${m.places.length}`} />
      <Brand last />
      {item("home", "Home", <IHome />)}
      {item("library", "Library", <IShelf />)}
      {m.places.map((p) => item(p.name, p.title, <p.Icon size={22} />, p.name !== "liked"))}
      {item("settings", "Settings", <ISettings />)}
      <UpdateNote />
    </>
  );
}

/** The menu draws in or opens out, and the page moves along beside it. The page is laid out once; the rest is only shifted. */
function useDraw(nav: RefObject<HTMLElement | null>, rail: boolean) {
  const was = useRef(rail);
  useLayoutEffect(() => {
    const el = nav.current!, app = el.parentElement!;
    if (was.current === rail) return;
    was.current = rail;
    const { template } = useSettings.getState();
    if (template === "sleeve" || motionOf(useSettings.getState()) === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const look = getComputedStyle(app);
    const by = (parseFloat(look.getPropertyValue("--side-w")) - parseFloat(look.getPropertyValue("--rail"))) * (rail ? 1 : -1);
    const how = { duration: 520, easing: "cubic-bezier(0.4, 0.1, 0.1, 1)" };
    el.toggleAttribute("data-moving", true); // its content keeps its width meanwhile
    const width = el.offsetWidth;
    const move = el.animate({ width: [`${width + by}px`, `${width}px`] }, how);
    const beside = [app.querySelector(template === "marquee" ? ".main > .page" : ".main"), app.querySelector(".topbar")].map((x) => x?.animate({ translate: [`${by}px 0`, "0 0"] }, how));
    move.onfinish = () => el.toggleAttribute("data-moving", false);
    return () => {
      move.cancel();
      beside.forEach((x) => x?.cancel());
      el.toggleAttribute("data-moving", false);
    };
  }, [nav, rail]);
}

/** `rail`: collapsed, a small window, or the design you chose. */
export function Sidebar({ rail, wide }: { rail: boolean; wide: boolean }) {
  const m = useMenuData();
  const grip = useGrip();
  const sleeve = useSettings((s) => s.template === "sleeve");
  const look = useSettings((s) => s.side);
  const open = useFly((s) => s.open);
  useEffect(() => {
    if (sleeve || !rail) useFly.setState({ open: false }); // the panel belongs to the strip
  }, [sleeve, rail]);
  const kind = sleeve ? "top" : rail ? "rail" : look === "words" ? "words" : "shelf";
  const nav = useRef<HTMLElement>(null);
  useDraw(nav, rail);
  return (
    <>
      <nav ref={nav} className={`sidebar sd-${kind} ${kind === "rail" ? "sd-shelf" : ""}`} aria-label="Main" {...grip}>
        {kind === "top" ? <TopMenu m={m} /> : kind === "words" ? <Words m={m} /> : <Shelf m={m} rail={rail} opens={!rail || wide && look !== "rail"} />}
      </nav>
      {kind === "rail" && open && <Fly m={m} />}
    </>
  );
}

/**
 * The edge of the menu, or of Sleeve's player panel: pull it to change the width, double-click it for the usual one.
 * Pulled in far enough, the side collapses; pulled out again, it opens.
 */
export function SideGrip({ split }: { split: boolean }) {
  const mini = useSettings((s) => s.sideMini);
  const width = useSettings((s) => (split ? s.panelWidth : s.sideWidth));
  const sleeve = useSettings((s) => s.template === "sleeve");
  const el = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const moved = useRef(false); // a plain click changes nothing
  const rail = useSettings((s) => s.side === "rail");
  if (sleeve ? !split : rail) return null; // Sleeve's menu runs along the top, and the rail has one width
  const { set } = useSettings.getState();
  const [least, most] = split ? [260, 640] : [SIDE.least, SIDE.most];
  const app = () => el.current!.parentElement!;
  const to = (x: number, done: boolean) => {
    const shut = x < least - 60;
    if (shut !== mini) set({ sideMini: shut });
    if (shut) return;
    const w = Math.round(Math.min(most, Math.max(least, x)));
    // While pulling, only the style changes; the setting follows at the end.
    app().style.setProperty(split ? "--panel-w" : "--side-w", split ? `min(${w}px, 44vw)` : `${w}px`);
    if (done) set(split ? { panelWidth: w } : { sideWidth: w });
  };
  const gap = split ? 10 : 0; // the panel floats a little off the edges
  const x = (e: { clientX: number }) => e.clientX - app().getBoundingClientRect().left - gap;
  const edge = () => el.current!.offsetLeft + 5 - gap;
  const label = split ? "Width of the player panel" : "Width of the menu";
  return (
    <div ref={el} className={`side-grip ${held ? "held" : ""}`} role="separator" aria-orientation="vertical" tabIndex={0} aria-label={label} aria-valuenow={width} title="Pull to resize, double-click for the usual size"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        moved.current = false;
        setHeld(true);
      }}
      onPointerMove={(e) => {
        if (!held || (!moved.current && Math.abs(x(e) - edge()) < 6)) return;
        moved.current = true;
        to(x(e), false);
      }}
      onPointerUp={(e) => {
        if (!held) return;
        setHeld(false);
        if (moved.current) to(x(e), true);
      }}
      onPointerCancel={() => setHeld(false)}
      onDoubleClick={() => set(split ? { panelWidth: 0 } : { sideWidth: SIDE.usual, sideMini: false })}
      onKeyDown={(e) => {
        const by = e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0;
        if (!by) return;
        e.preventDefault();
        e.stopPropagation(); // not the song's 5 seconds
        to(edge() + by, true);
      }}
    />
  );
}
