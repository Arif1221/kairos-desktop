import { useEffect } from "react";
import { usePlayer } from "./player/store";
import { seekBy, toggle, next, prev } from "./player/engine";
import { useSettings } from "./theme/settings";
import { accentFrom, tune, type RGB } from "./theme/accent";
import { useNav, type Route } from "./ui/nav";
import { MenuLayer } from "./ui/common";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Artist, Collection, History, Home, Liked, LocalPlaylist, Search, Settings } from "./ui/pages";
import { Backdrop, NowPlaying, PlayerBar, Sidebar, Toasts, TopBar } from "./ui/shell";

const KAIROS_ROSE: RGB = [232, 106, 146];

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
  }
}

/** Sets --accent from the playing cover (or the Kairos rose) and the theme on <html>. */
function useTheme() {
  const theme = useSettings((s) => s.theme);
  const followArt = useSettings((s) => s.followArt);
  const thumb = usePlayer((s) => s.queue[s.index]?.thumb);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    let live = true;
    const apply = (rgb: RGB) => {
      if (!live) return;
      const [r, g, b] = tune(rgb, theme);
      document.documentElement.style.setProperty("--accent", `${r} ${g} ${b}`);
    };
    if (followArt && thumb) accentFrom(thumb).then((c) => apply(c ?? KAIROS_ROSE));
    else apply(KAIROS_ROSE);
    return () => {
      live = false;
    };
  }, [theme, followArt, thumb]);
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
        case "Escape":
          p.patch({ nowOpen: false });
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
  const nowOpen = usePlayer((s) => s.nowOpen);
  useTheme();
  useShortcuts();
  useEffect(() => {
    // New page: start at the top.
    document.querySelector(".main")?.scrollTo({ top: 0 });
    usePlayer.getState().patch({ nowOpen: false });
  }, [route]);
  return (
    <div className="app" onContextMenu={(e) => e.preventDefault()}>
      <Backdrop />
      <Sidebar />
      <main className="main">
        <TopBar />
        <ErrorBoundary key={JSON.stringify(route)} label="This page">
          <Page route={route} />
        </ErrorBoundary>
      </main>
      {nowOpen && (
        <ErrorBoundary label="Now Playing" onClose={() => usePlayer.getState().patch({ nowOpen: false })}>
          <NowPlaying />
        </ErrorBoundary>
      )}
      <PlayerBar />
      <MenuLayer />
      <Toasts />
    </div>
  );
}
