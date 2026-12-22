import { useEffect, useState } from "react";
import { usePlayer } from "./player/store";
import { seekBy, toggle, next, prev, useVideo } from "./player/engine";
import { isLocalId } from "./library/localFiles";
import { useSettings, type Theme } from "./theme/settings";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { inTauri } from "./lib/http";
import { checkForUpdate } from "./lib/updates";
import { cover, deep, mix, pastel, readCover, tune, type Cover, type RGB } from "./theme/accent";
import { useFull, useNav, type Route } from "./ui/nav";
import { AskLayer, MenuLayer, useMenu } from "./ui/common";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Downloads } from "./ui/downloads";
import { Import } from "./ui/importer";
import { Artist, AutoList, Collection, LocalFiles, History, Home, Library, Liked, LocalPlaylist, Search, Stats } from "./ui/pages";
import { BeatBackdrop } from "./ui/effects";
import { WindowPet } from "./ui/pets";
import { Settings } from "./ui/settings";
import { MiniVideo, wholeScreen } from "./ui/video";
import { NowPlaying, PlayerBar, Sidebar, SleevePanel, TitleBar, Toasts, TopBar } from "./ui/shell";


function Page({ route }: { route: Route }) {
  switch (route.name) {
    case "home": return <Home />;
    case "search": return <Search q={route.q} />;
    case "album": return <Collection key={route.id} kind="album" id={route.id} />;
    case "playlist": return <Collection key={route.id} kind="playlist" id={route.id} />;
    case "artist": return <Artist key={route.id} id={route.id} />;
    case "liked": return <Liked />;
    case "history": return <History />;
    case "local": return <LocalPlaylist id={route.id} />;
    case "settings": return <Settings />;
    case "library": return <Library />;
    case "auto": return <AutoList key={route.id} id={route.id} />;
    case "stats": return <Stats />;
    case "downloads": return <Downloads />;
    case "import": return <Import />;
    case "localfiles": return <LocalFiles />;
  }
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
// Light enough by default that you can still make out the artwork. In pixels of a 256px copy.
const DEPTH = { clear: 6, soft: 12, dreamy: 24 };
const SLATE: RGB = [72, 76, 86];
const PAGE: Record<Theme, RGB> = { light: [246, 246, 244], dark: [18, 18, 19], black: [0, 0, 0] };
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
const TEXT: Record<Theme, RGB> = { light: [22, 22, 22], dark: [240, 240, 238], black: [240, 240, 238] };
// The least page colour over the blurred cover. Hard-to-read covers get more.
const TINT = { soft: 0.6, strong: 0.45, off: 1 };

/**
 * Sets the look and theme on <html>, and what comes from the playing cover:
 * --accent for text and icons (readable), --accent-fill for buttons,
 * --cover, the blurred picture behind every page, --shade, the black over it in the player,
 * and --panel, the player's plain colour when there is no picture.
 */
function useTheme() {
  const { template, motion, theme, followArt, accent, blur, blurDepth, font, corners } = useSettings();
  const thumb = usePlayer((s) => s.queue[s.index]?.thumb);
  useEffect(() => {
    const root = document.documentElement;
    Object.assign(root.dataset, { theme, template, motion, blur, font, corners });
    let live = true;
    const css = (name: string, [r, g, b]: RGB) => root.style.setProperty(name, `${r} ${g} ${b}`);
    const apply = (c: Cover | null) => {
      if (!live) return;
      const showing = c && blur !== "off";
      const colour = (followArt && c?.accent) || rgb(accent);
      const spot = c && (theme === "light" ? c.dark : c.bright);
      const tint = showing && spot ? cover(PAGE[theme], spot, TEXT[theme], TINT[blur], 7.2) : 1;
      const behind = spot ? mix(PAGE[theme], spot, tint) : PAGE[theme];
      css("--bg", PAGE[theme]);
      css("--accent", tune(colour, behind, theme));
      css("--accent-fill", pastel(colour));
      css("--panel", deep((followArt && c?.tone) || SLATE));
      root.style.setProperty("--cover", showing ? `url(${c.blur})` : "none");
      root.style.setProperty("--tint", String(tint));
      root.style.setProperty("--shade", String(showing ? cover(BLACK, c.bright, WHITE, 0.2, 6.2) : 0));
    };
    if (thumb) void readCover(thumb, DEPTH[blurDepth]).then(apply);
    else apply(null);
    return () => {
      live = false;
    };
  }, [theme, followArt, accent, thumb, template, motion, blur, blurDepth, font, corners]);
}

const ZOOM = { s: 0.9, m: 1, l: 1.12, xl: 1.25 };

/** Interface size, and keeping the screen on while you read along or listen. */
function useWindow() {
  const { uiSize, awake } = useSettings();
  const wanted = usePlayer((s) => s.playing && (awake === "playing" || (awake === "lyrics" && s.nowOpen && s.panel === "lyrics")));
  useEffect(() => {
    if (inTauri) void getCurrentWebview().setZoom(ZOOM[uiSize]).catch(() => undefined);
  }, [uiSize]);
  useEffect(() => {
    if (!wanted || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    // Windows drops the lock when Kairos is minimised, so ask again when it comes back.
    const ask = () => document.visibilityState === "visible" && void navigator.wakeLock.request("screen").then((l) => {
      if (live) lock = l;
      else void l.release();
    }, () => undefined);
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [wanted]);
}

/** True when there's room for Sleeve's side panel. The same width as the styles' small-window rules. */
function useWide() {
  const [wide, setWide] = useState(() => matchMedia("(min-width: 1101px)").matches);
  useEffect(() => {
    const m = matchMedia("(min-width: 1101px)");
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** Desktop keyboard shortcuts. They're ignored while you type in a text box. */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range" || el.tagName === "TEXTAREA" || el.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const box = document.getElementById("search") as HTMLInputElement | null;
        box?.focus();
        box?.select();
        return;
      }
      if (typing) {
        if (e.key === "Escape") el.blur();
        return;
      }
      const p = usePlayer.getState();
      switch (e.key) {
        case " ":
          e.preventDefault();
          toggle();
          break;
        case "ArrowRight":
          e.preventDefault();
          if (e.shiftKey) next();
          else seekBy(5);
          break;
        case "ArrowLeft":
          e.preventDefault();
          if (e.shiftKey) prev();
          else seekBy(-5);
          break;
        case "ArrowUp":
          e.preventDefault();
          p.setVolume(p.volume + 0.05);
          break;
        case "ArrowDown":
          e.preventDefault();
          p.setVolume(p.volume - 0.05);
          break;
        case "m":
        case "M":
          p.toggleMute();
          break;
        case "l":
        case "L":
          p.patch(p.nowOpen && p.panel === "lyrics" ? { nowOpen: false } : { nowOpen: true, panel: "lyrics" });
          break;
        case "q":
        case "Q":
          p.patch(p.nowOpen && p.panel === "queue" ? { nowOpen: false } : { nowOpen: true, panel: "queue" });
          break;
        case "f":
        case "F":
          if (p.nowOpen && !useVideo.getState().on && !e.ctrlKey && !e.metaKey) useFull.setState((f) => ({ on: !f.on })); // a video has its own
          break;
        case "Escape":
          if (useMenu.getState().open) break;
          if (useFull.getState().on) useFull.setState({ on: false });
          else p.patch({ nowOpen: false }); // Esc closes an open menu first, then full screen
          break;
        default:
          if (e.altKey && e.key === "ArrowLeft") useNav.getState().back();
      }
    };
    // Mouse back/forward buttons move through pages, like a browser.
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3) useNav.getState().back();
      if (e.button === 4) useNav.getState().forward();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, []);
}

export default function App() {
  const route = useNav((s) => s.stack[s.index]);
  const nowOpen = usePlayer((s) => s.nowOpen && !!s.queue[s.index]);
  const local = usePlayer((s) => isLocalId(s.queue[s.index]?.id ?? ""));
  const template = useSettings((s) => s.template);
  const wide = useWide();
  // Sleeve keeps the player on the left all the time, so it has no bar and no separate full player.
  // A video needs the whole window and has its own controls, so the panel steps aside for it.
  const watching = useVideo((s) => s.on) && nowOpen && !local;
  const split = template === "sleeve" && wide && !watching;
  const full = useFull((f) => f.on);
  useEffect(() => {
    if (!nowOpen || watching) useFull.setState({ on: false });
  }, [nowOpen, watching]);
  useEffect(() => {
    if (!full) return;
    void wholeScreen(true);
    return () => void wholeScreen(false);
  }, [full]);
  useTheme();
  useWindow();
  useShortcuts();
  useEffect(() => {
    // Look for a newer release a little after start, so it doesn't slow the first page.
    const t = setTimeout(() => void checkForUpdate(), 8000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    // New page: start at the top.
    document.querySelector(".main")?.scrollTo({ top: 0 });
    usePlayer.getState().patch({ nowOpen: false });
  }, [route]);
  return (
    <div className={`app ${split ? "split" : ""} ${nowOpen ? "now" : ""} ${full ? "fs" : ""}`} onContextMenu={(e) => e.preventDefault()}>
      <div className="backdrop" aria-hidden="true" />
      <TitleBar />
      <Sidebar />
      <TopBar />
      {split && <SleevePanel />}
      <main className="main">
        <ErrorBoundary key={JSON.stringify(route)} label="This page">
          <Page route={route} />
        </ErrorBoundary>
      </main>
      {nowOpen && (
        <ErrorBoundary label="Now Playing" onClose={() => usePlayer.getState().patch({ nowOpen: false })}>
          <NowPlaying split={split} />
        </ErrorBoundary>
      )}
      {!split && <PlayerBar />}
      <MiniVideo />
      <BeatBackdrop />
      <WindowPet />
      <MenuLayer />
      <AskLayer />
      <Toasts />
    </div>
  );
}
