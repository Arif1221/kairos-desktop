import { useEffect } from "react";
import { usePlayer } from "./player/store";
import { seekBy, toggle, next, prev } from "./player/engine";
import { useSettings } from "./theme/settings";
import { checkForUpdate } from "./lib/updates";
import { accentFrom, pastel, toneOf, tune, type RGB } from "./theme/accent";
import { useNav, type Route } from "./ui/nav";
import { MenuLayer } from "./ui/common";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Import } from "./ui/importer";
import { Artist, AutoList, Collection, Downloads, LocalFiles, History, Home, Library, Liked, LocalPlaylist, Search, Settings, Stats } from "./ui/pages";
import { Backdrop, NowPlaying, PlayerBar, Sidebar, TitleBar, Toasts, TopBar } from "./ui/shell";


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

/**
 * Sets the theme on <html> and the colours taken from the playing cover:
 * --accent for text and icons (readable), --accent-fill for buttons, and
 * --wash1/--wash2 for the soft background behind every page.
 */
// Each template's own colour when the cover's colour isn't used.
const TEMPLATE_COLOUR: Record<string, RGB> = { kairos: [242, 203, 60], meadow: [124, 196, 122], midnight: [124, 140, 255], mono: [90, 90, 90] };
const TEMPLATE_TONE: Record<string, RGB> = { kairos: [150, 205, 170], meadow: [200, 230, 150], midnight: [190, 120, 255], mono: [150, 150, 150] };
const MONO_FILL: RGB = [226, 226, 226];

function useTheme() {
  const template = useSettings((s) => s.template);
  const motion = useSettings((s) => s.motion);
  // Midnight is a dark look whatever the theme says.
  const theme = useSettings((s) => (s.template === "midnight" ? "dark" : s.theme));
  const followArt = useSettings((s) => s.followArt);
  const thumb = usePlayer((s) => s.queue[s.index]?.thumb);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.template = template;
    root.dataset.motion = motion;
    let live = true;
    const css = (name: string, [r, g, b]: RGB) => root.style.setProperty(name, `${r} ${g} ${b}`);
    const apply = (rgb: RGB, tone: RGB | null) => {
      if (!live) return;
      css("--accent", tune(rgb, theme));
      // Buttons use a bright, light version of the colour so black icons on them stay readable.
      const light = pastel(rgb, "light");
      css("--accent-fill", template === "mono" ? MONO_FILL : followArt && thumb ? (light.map((v, k) => Math.round(v * 0.6 + rgb[k] * 0.4)) as RGB) : base);
      css("--wash1", pastel(rgb, theme));
      css("--wash2", pastel(tone ?? rgb, theme));
    };
    const base = TEMPLATE_COLOUR[template];
    if (template === "mono") apply([90, 90, 90], [150, 150, 150]);
    else if (followArt && thumb) accentFrom(thumb).then((c) => apply(c ?? base, toneOf(thumb)));
    else apply(base, TEMPLATE_TONE[template]);
    return () => {
      live = false;
    };
  }, [theme, followArt, thumb, template, motion]);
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
    <div className="app" onContextMenu={(e) => e.preventDefault()}>
      <Backdrop />
      <TitleBar />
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
