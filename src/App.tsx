import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useOwnPics } from "./library/ownPics";
import { usePlayer } from "./player/store";
import { Board, openInvite, showBoard, useBoard } from "./ui/board";
import { seekBy, shownVideo, toggle, next, prev, useVideo } from "./player/engine";
import { lite, motionOf, useSettings, type Theme } from "./theme/settings";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { inTauri } from "./lib/http";
import { checkForUpdate } from "./lib/updates";
import { toast } from "./ui/toast";
import { colourless, cover, deep, grain, mix, pastel, readCover, tune, vivid, type Cover, type RGB } from "./theme/accent";
import { picture } from "./lib/picture";
import { Aside, openPanel } from "./ui/aside";
import { useFly, useFull, useMood, useNav, useSide, type Route } from "./ui/nav";
import { AskLayer, MenuLayer, useMenu } from "./ui/common";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Downloads } from "./ui/downloads";
import { SheetLayer } from "./ui/sheets";
import { Import } from "./ui/importer";
import { Artist, AutoList, Mix, Collection, LocalFiles, History, Home, Library, Liked, LocalPlaylist, Search, Stats } from "./ui/pages";
import { flyCover } from "./ui/coverFlight";
import { Drawn, useSceneBack } from "./ui/backdrop";
import { BeatBackdrop } from "./ui/effects";
import { WindowPet } from "./ui/pets";
import { Settings } from "./ui/settings";
import { useSeen, NEWS } from "./lib/seen";
import { News, Tour } from "./ui/welcome";
import { Zen } from "./ui/zen";
import { useZen } from "./player/mood";
import { MiniVideo, wholeScreen } from "./ui/video";
import { NowPlaying, PlayerBar, TitleBar, Toasts, TopBar } from "./ui/shell";
import { Sidebar, SideGrip } from "./ui/sidebar";


// The player opens over it: that's no reason to work it all out again.
const Page = memo(function Page({ route }: { route: Route }) {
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
    case "mix": return <Mix key={route.id} id={route.id} />;
    case "auto": return <AutoList key={route.id} id={route.id} />;
    case "stats": return <Stats />;
    case "downloads": return <Downloads />;
    case "import": return <Import />;
    case "localfiles": return <LocalFiles />;
  }
});

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
// Light enough by default that you can still make out the artwork. In pixels of a 256px copy.
const DEPTH = { clear: 4.5, soft: 12, dreamy: 24 };
const SLATE: RGB = [72, 76, 86];
const QUIET: RGB = [38, 38, 42]; // nothing playing
const PAGE: Record<Theme, RGB> = { light: [250, 250, 251], dark: [21, 21, 23], black: [0, 0, 0] };
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
const TEXT: Record<Theme, RGB> = { light: [22, 22, 22], dark: [240, 240, 238], black: [240, 240, 238] };
// The least page colour over the blurred cover. Hard-to-read covers get more.
const TINT = { soft: 0.1, strong: 0, off: 1 };

/** Windows' own light or dark setting, for the "system" theme. It changes while the app is open too. */
const WINDOWS_DARK = matchMedia("(prefers-color-scheme: dark)");
const onWindowsTheme = (tell: () => void) => {
  WINDOWS_DARK.addEventListener("change", tell);
  return () => WINDOWS_DARK.removeEventListener("change", tell);
};

/** The page's old background stays on top for a moment and fades, so the slideshow's colours melt into each other. */
function meltOver() {
  const now = document.querySelector<HTMLElement>(".app > .backdrop");
  if (!now) return;
  const { backgroundImage, backgroundColor } = getComputedStyle(now);
  const old = document.createElement("div");
  old.className = "backdrop was";
  Object.assign(old.style, { backgroundImage, backgroundColor });
  document.querySelector(".backdrop.was")?.remove();
  now.after(old);
  // The next look at the page is with the new colours; if nothing changed, nobody sees this one go.
  old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease", fill: "forwards" }).onfinish = () => old.remove();
}

/**
 * Sets the look and theme on <html>, and what comes from the playing cover:
 * --accent for text and icons (readable), --accent-fill for buttons,
 * --cover, the blurred picture behind every page, --cover-deep, a dark one for the widget and videos, --shade, the black over that,
 * --cover-player and --veil, the picture behind the player and what lies over it,
 * and --panel, the player's plain colour when there is no picture.
 */
function useTheme() {
  const { template, motion, perf, theme: chosen, followArt, accent, albumBack, back, backOn, blur, blurDepth, font, corners } = useSettings();
  const easy = lite({ perf });
  const none = useOwnPics((o) => !o.list.length);
  const scene = useSceneBack();
  const behindIs = !backOn ? "none" : scene ? "scene" : back === "mine" && none ? "cover" : back;
  const playing = usePlayer((s) => s.queue[s.index]?.thumb);
  // One picture per song: read, blurred and melted in once, whatever page or slide is up.
  // Marquee's pages lend theirs only until something plays.
  const mood = useMood((s) => s.thumb);
  const thumb = picture(playing || (template === "marquee" ? mood : undefined), 240, undefined, 1); // it is only blurred
  const windowsDark = useSyncExternalStore(onWindowsTheme, () => WINDOWS_DARK.matches);
  const theme: Theme = chosen !== "system" ? chosen : windowsDark ? "dark" : "light";
  useEffect(() => {
    const root = document.documentElement;
    const black = theme === "black"; // nothing behind the app but black
    const drawn = behindIs !== "cover" && behindIs !== "none" && !black; // the cover then only gives its colours
    Object.assign(root.dataset, { theme, template, motion: motionOf({ perf, motion }), blur, font, corners, back: drawn ? "drawn" : "cover" });
    root.toggleAttribute("data-lite", easy);
    let live = true;
    const css = (name: string, [r, g, b]: RGB) => root.style.setProperty(name, `${r} ${g} ${b}`);
    const apply = (c: Cover | null) => {
      if (!live) return;
      const dark = c && blur !== "off" && !black; // behind videos
      const showing = dark && behindIs === "cover";
      const colour = followArt && c && !colourless(c.accent) ? c.accent : rgb(accent);
      const pale = c && (theme === "light" ? c.pale ?? c.deep : c.deep);
      const spot = pale?.spot;
      // Marquee lays a colour of the cover over the blurred cover, where the others use the theme's own.
      // With the blur off, that colour is all there is.
      const marquee = template === "marquee";
      const base: RGB = !marquee || !c || !followArt ? PAGE[theme] : theme === "black" ? BLACK : theme === "light" ? mix(PAGE.light, vivid(c.tone, colour), 0.95) : mix([18, 16, 20], deep(vivid(c.tone, colour)), 0.6);
      const tint = showing && spot ? cover(base, spot, TEXT[theme], marquee ? TINT[blur] + 0.2 : TINT[blur], 5.6) : 1;
      const behind = spot ? mix(base, spot, tint) : base;
      if (marquee && motion !== "off" && !easy && !drawn) meltOver();
      css("--bg", base);
      css("--accent", tune(colour, behind, theme));
      css("--accent-fill", pastel(colour));
      root.style.setProperty("--album", !albumBack ? rgb(accent).join(" ") : (c?.colours.flat().join(" ") ?? "")); // what the silks are dyed with (backdrop.tsx)
      const light = theme === "light";
      const plain = !c ? QUIET : (followArt && c.tone) || SLATE;
      const shade = dark ? cover(BLACK, c.deep.spot, WHITE, 0, 5.6) : 0;
      css("--hot", light ? tune(colour, WHITE, theme, 3.2) : pastel(colour)); // the player's buttons and seek bar
      css("--panel", black ? BLACK : light ? mix(WHITE, plain, 0.86) : deep(plain));
      root.style.setProperty("--cover", pale && showing ? `url(${pale.url})` : "none");
      root.style.setProperty("--cover-deep", dark ? `url(${c.deep.url})` : "none");
      root.style.setProperty("--tint", String(tint));
      root.style.setProperty("--shade", String(shade));
      root.style.setProperty("--cover-player", showing && pale ? `url(${pale.url})` : "none");
      root.style.setProperty("--veil", String(!showing ? 0 : light ? 0.3 : shade));
    };
    let again = 0;
    const read = (tries: number) =>
      void readCover(thumb!, DEPTH[blurDepth], theme === "light").then((c) => {
        apply(c);
        if (!c && live && tries > 1) again = window.setTimeout(read, 5000, tries - 1); // the network may have been away for a moment
      });
    if (thumb) read(3);
    else apply(null);
    return () => {
      live = false;
      clearTimeout(again);
    };
  }, [theme, followArt, accent, albumBack, thumb, template, motion, easy, behindIs, blur, blurDepth, font, corners]);
}

if (typeof document !== "undefined") document.documentElement.style.setProperty("--grain", grain());

/** Normal is also set in place.rs, so the window opens at it. */
const ZOOM = { s: 0.8, m: 0.9, l: 1, xl: 1.15 };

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
    const ask = () => document.visibilityState === "visible" && (!lock || lock.released) && void navigator.wakeLock.request("screen").then((l) => {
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

/** True when there's room for the side menu and the full player. The same width as the styles' small-window rules. */
function useWide() {
  const [wide, setWide] = useState(() => matchMedia("(min-width: 1181px)").matches);
  useEffect(() => {
    const m = matchMedia("(min-width: 1181px)");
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
        // The open player hides the search box, so it closes first.
        usePlayer.getState().patch({ nowOpen: false });
        setTimeout(() => {
          const box = document.getElementById("search") as HTMLInputElement | null;
          box?.focus();
          box?.select();
        }, 60);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        const s = useSettings.getState();
        if (s.template === "sleeve") return; // its menu runs along the top
        if (s.side === "rail") return useFly.setState((f) => ({ open: !f.open }));
        return s.set({ sideMini: !s.sideMini });
      }
      if (typing) {
        if (e.key === "Escape") el.blur();
        return;
      }
      // The arrows move the slider you are on, not the song.
      if (e.key.startsWith("Arrow") && el.tagName === "INPUT" && el.closest(".board, .settings, .menu")) return;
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
          openPanel("lyrics");
          break;
        case "q":
        case "Q":
          openPanel("queue");
          break;
        case "e":
        case "E":
          if (!e.ctrlKey && !e.metaKey) useBoard.getState().open ? useBoard.setState({ open: false }) : showBoard("sound");
          break;
        case "f":
        case "F":
          if (p.nowOpen && !shownVideo(p.queue[p.index]?.id)(useVideo.getState()) && !e.ctrlKey && !e.metaKey) useFull.setState((f) => ({ on: !f.on })); // a video has its own
          break;
        case "Escape":
          if (useMenu.getState().open) break;
          if (useBoard.getState().open) {
            useBoard.setState({ open: false });
            break;
          }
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
    // On its own and first, so it works in a text box and with a sheet open too.
    const onF11 = (e: KeyboardEvent) => {
      if (e.key !== "F11") return;
      e.preventDefault();
      if (!e.repeat) useFull.setState((f) => ({ on: !f.on }));
    };
    window.addEventListener("keydown", onF11, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onF11, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, []);
}

let toldFull = false; // how to leave full screen, said once

/** True for `ms` after `open` turns false. */
/** You are in another program, and may still see Kairos: what moves on its own rests (home.css, marquee.css), and the background slows down (backdrop.tsx). */
function useAway() {
  useEffect(() => {
    const look = () => document.documentElement.classList.toggle("away", !document.hasFocus());
    window.addEventListener("focus", look);
    window.addEventListener("blur", look);
    return () => (window.removeEventListener("focus", look), window.removeEventListener("blur", look));
  }, []);
}

function useLeaving(open: boolean, ms: number): boolean {
  const [was, setWas] = useState(open);
  useEffect(() => {
    if (open) return setWas(true);
    const t = setTimeout(() => setWas(false), ms);
    return () => clearTimeout(t);
  }, [open, ms]);
  return was && !open && ms > 0;
}

export default function App() {
  const route = useNav((s) => s.stack[s.index]);
  const nowOpen = usePlayer((s) => s.nowOpen && !!s.queue[s.index]);
  const playing = usePlayer((s) => s.queue[s.index]?.id);
  const template = useSettings((s) => s.template);
  const wide = useWide();
  const sideMini = useSettings((s) => s.sideMini);
  const sideWidth = useSettings((s) => s.sideWidth);
  const side = useSettings((s) => s.side);
  const rail = template !== "sleeve" && (sideMini || !wide || side === "rail");
  const opened = useSide((s) => s.open);
  const beside = playing ? opened : null;
  const full = useFull((f) => f.on);
  useEffect(() => {
    if (!full) return;
    void wholeScreen("app", true);
    if (!toldFull) toast("Full screen. Press F11 or Esc to leave, or move to the top edge.");
    toldFull = true;
    return () => void wholeScreen("app", false);
  }, [full]);
  // The player stays a moment after it's closed, so it can slide away. Not a video: that goes on in its corner.
  const filming = useVideo((s) => !!shownVideo(playing)(s));
  const plain = useSettings((s) => motionOf(s) === "off") || matchMedia("(prefers-reduced-motion: reduce)").matches; // nothing slides away then
  const leaving = useLeaving(nowOpen, filming || plain ? 0 : 480);
  const wasOpen = useRef(nowOpen);
  useLayoutEffect(() => {
    if (wasOpen.current !== nowOpen) flyCover((wasOpen.current = nowOpen));
  }, [nowOpen]);
  const way = useNav((s) => s.way);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = main.current;
    let t = 0;
    let under = false; // something of the page is under the top bar. Not a class: React writes those anew, and the bar lost its background
    const on = () => {
      if (el && el.scrollTop > 30 !== under) el.parentElement?.toggleAttribute("data-under", (under = !under));
      if (!t) el?.classList.add("scrolling");
      clearTimeout(t);
      t = window.setTimeout(() => {
        t = 0;
        el?.classList.remove("scrolling");
      }, 100);
    };
    el?.addEventListener("scroll", on, { passive: true });
    return () => {
      clearTimeout(t);
      el?.removeEventListener("scroll", on);
    };
  }, []);
  // A scrollbar shows while its list moves, and a second longer.
  useEffect(() => {
    const bars = new Map<Element, number>();
    const on = ({ target: el }: Event) => {
      if (!(el instanceof Element)) return;
      if (!bars.has(el)) el.setAttribute("data-bar", "");
      clearTimeout(bars.get(el));
      bars.set(el, window.setTimeout(() => (bars.delete(el), el.removeAttribute("data-bar")), 1000));
    };
    document.addEventListener("scroll", on, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", on, { capture: true });
  }, []);
  useEffect(() => {
    if (!inTauri) return;
    const take = () => void invoke<string | null>("link_take").then((link) => link && openInvite(link), () => undefined);
    const off = listen("link", take);
    void off.then(take); // the link Kairos was started with
    return () => void off.then((stop) => stop());
  }, []);
  const zen = useZen((z) => z.on);
  const waking = useLeaving(zen, plain ? 0 : 700); // Zen goes as softly as it came
  const seen = useSeen();
  const [settled, setSettled] = useState(false); // the opening is over
  useEffect(() => {
    const t = setTimeout(setSettled, 3400, true);
    return () => clearTimeout(t);
  }, []);
  useTheme();
  useWindow();
  useAway();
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
    <div className={`app ${beside ? "sided" : ""} ${rail ? "rail" : ""} ${wide ? "" : "narrow"} ${nowOpen ? "now" : ""} ${leaving ? "leaving" : ""} ${full ? "fs" : ""} ${sideWidth < 232 ? "slim" : ""}`} style={{ "--side-w": `${sideWidth}px` } as CSSProperties} onContextMenu={(e) => e.preventDefault()}>
      <div className="backdrop" aria-hidden="true"><Drawn /></div>
      <TitleBar />
      <Sidebar rail={rail} wide={wide} />
      <TopBar />
      {wide && <SideGrip />}
      <main className="main" data-way={way} ref={main}>
        <ErrorBoundary key={JSON.stringify(route)} label="This page">
          <Page route={route} />
        </ErrorBoundary>
      </main>
      {beside && (
        <ErrorBoundary label="The sidebar" onClose={() => useSide.setState({ open: null })}>
          <Aside open={beside} />
        </ErrorBoundary>
      )}
      {(nowOpen || leaving) && (
        <ErrorBoundary label="Now Playing" onClose={() => usePlayer.getState().patch({ nowOpen: false })}>
          <NowPlaying wide={wide} />
        </ErrorBoundary>
      )}
      <PlayerBar />
      <MiniVideo />
      <BeatBackdrop />
      <WindowPet />
      <Board />
      {(zen || waking) && <Zen />}
      {!seen.tour ? <Tour /> : seen.news !== NEWS && settled && !zen && !waking && <News />}
      <MenuLayer />
      <SheetLayer />
      <AskLayer />
      <Toasts />
    </div>
  );
}
