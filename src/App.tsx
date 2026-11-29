import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
createContext,
useCallback,
useContext,
useEffect,
useMemo,
useRef,
useState,
type CSSProperties,
type FormEvent,
type ReactNode,
} from "react";
import { api } from "./api";
import {
I,
LibraryContext,
ShelfCard,
ShelfView,
Thumb,
TrackRow,
type LibraryApi,
} from "./components";
import {
cardToTrack,
fmtTime,
parseVideoId,
type CardItem,
type Track,
} from "./model";
import {
ACCENT_SWATCHES,
APP_FONTS,
BACKGROUND_MODES,
CONTROL_STYLES,
EDGE_STYLES,
KNOB_STYLES,
LOOK_PRESETS,
OUTLINE_STYLES,
SEEK_MOTIONS,
SEEK_STYLES,
SEEK_SYNCS,
hexToRgb,
seedFromString,
} from "./look";
import { SeekBar as KairosSeekBar, SceneCanvas } from "./KairosSeekBar";
import { PlayerProvider, usePlayer } from "./player";

type View =
  | { name: "home" }
  | { name: "explore" }
  | { name: "search"; query: string; filter: SearchFilter }
  | { name: "library" }
  | { name: "look" }
  | { name: "browse"; browseId: string; seed?: CardItem }
  | { name: "playlist"; id: number };

type SearchFilter =
  | "all"
  | "songs"
  | "videos"
  | "albums"
  | "artists"
  | "playlists";

const FILTERS: { id: SearchFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "songs", label: "Songs" },
  { id: "videos", label: "Videos" },
  { id: "albums", label: "Albums" },
  { id: "artists", label: "Artists" },
  { id: "playlists", label: "Playlists" },
];

const MOODS = [
  "Top hits 2026",
  "Chill vibes",
  "Workout energy",
  "Party anthems",
  "Deep focus",
  "Acoustic covers",
  "Indie pop",
  "Jazz essentials",
  "Lo-fi beats",
  "Rock classics",
];

// ---------------------------------------------------------------------------
// Kairos Look — the Kairos app's customisation model (Look.kt), kept in this
// browser only: seekbar scene + motion + knob, transport style, font, accent
// (from the artwork or a fixed Kairos swatch), player background, theme.
// ---------------------------------------------------------------------------

export interface KairosLook {
  seekStyle: string;
  seekMotion: string;
  knob: string;
  knobScale: number;
  controls: string;
  seekHeightDp: number;
  edgeDp: number;
  edgeStyle: string;
  outlineStyle: string;
  font: string;
  background: string;
  seekSync: string;
  themeMode: "SYSTEM" | "LIGHT" | "DARK";
  pureBlack: boolean;
  colorFromArt: boolean;
  fixedColor: string;
}

const DEFAULT_LOOK: KairosLook = {
  seekStyle: "WAVE",
  seekMotion: "NORMAL",
  knob: "Glow",
  knobScale: 1,
  controls: "CIRCLE",
  seekHeightDp: 84,
  edgeDp: 1.5,
  edgeStyle: "Glow",
  outlineStyle: "Glow",
  font: "URBANIST",
  background: "BLUR",
  seekSync: "ALBUM",
  themeMode: "SYSTEM",
  pureBlack: false,
  colorFromArt: true,
  fixedColor: "#BD3657",
};

const LOOK_KEY = "ytm-kairos-look-v1";

function loadLook(): KairosLook {
  try {
    const raw = window.localStorage.getItem(LOOK_KEY);
    if (!raw) return DEFAULT_LOOK;
    const parsed = JSON.parse(raw) as Partial<KairosLook>;
    return { ...DEFAULT_LOOK, ...parsed };
  } catch {
    return DEFAULT_LOOK;
  }
}

interface LookApi {
  look: KairosLook;
  setLook: (fn: (l: KairosLook) => KairosLook) => void;
  accentHex: string;
}

const LookContext = createContext<LookApi>({
  look: DEFAULT_LOOK,
  setLook: () => undefined,
  accentHex: "#BD3657",
});

function tintToHex(tint: string): string {
  const [r = 189, g = 54, b = 87] = tint.split(",").map((n) => Number(n));
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function App() {
  return (
    <PlayerProvider>
      <Shell />
    </PlayerProvider>
  );
}

function Shell() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>({ name: "home" });
  const [searchText, setSearchText] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState("");
  const [showLink, setShowLink] = useState(false);
  const player = usePlayer();

  const [look, setLookState] = useState<KairosLook>(loadLook);
  const setLook = useCallback(
    (fn: (l: KairosLook) => KairosLook) => setLookState(fn),
    [],
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(LOOK_KEY, JSON.stringify(look));
    } catch {
      // Private mode etc — the Look just won't persist.
    }
  }, [look]);
  const accentHex = look.colorFromArt
    ? tintToHex(player.tint)
    : look.fixedColor;
  const accentRgb = hexToRgb(accentHex);
  const fontStack =
    APP_FONTS.find((f) => f.id === look.font)?.stack ??
    APP_FONTS[0]!.stack;
  const themeClass =
    look.themeMode === "DARK"
      ? look.pureBlack
        ? "kairos-dark kairos-black"
        : "kairos-dark"
      : look.themeMode === "LIGHT"
        ? "kairos-light"
        : "";
  // The stylesheet's dark palette hangs off :root (the <html> element) —
  // the media query and its :root:not(.kairos-light) guard — so the chosen
  // theme classes must land there too, not only on the app div below.
  // Without this, Light on a dark-OS device never disarmed the dark media
  // query and the app stayed dark.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("kairos-light", "kairos-dark", "kairos-black");
    if (look.themeMode === "LIGHT") {
      root.classList.add("kairos-light");
    } else if (look.themeMode === "DARK") {
      root.classList.add("kairos-dark");
      if (look.pureBlack) root.classList.add("kairos-black");
    }
  }, [look.themeMode, look.pureBlack]);
  const lookApi = useMemo<LookApi>(
    () => ({ look, setLook, accentHex }),
    [look, setLook, accentHex],
  );

  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api.getLibrary({}),
  });

  const invalidateLibrary = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["library"] });
    void queryClient.invalidateQueries({ queryKey: ["playlist-items"] });
  }, [queryClient]);

  const likeMutation = useMutation({
    mutationFn: async (track: Track) => api.toggleLike({ track }),
    onSuccess: invalidateLibrary,
    onError: (e) => console.error(e),
  });
  const addMutation = useMutation({
    mutationFn: async (args: { playlistId: number; track: Track }) =>
      api.addToPlaylist(args),
    onSuccess: invalidateLibrary,
  });
  const createMutation = useMutation({
    mutationFn: async (name: string) => api.createPlaylist({ name }),
    onSuccess: invalidateLibrary,
  });

  const openBrowse = useCallback((browseId: string, seed?: CardItem) => {
    setView({ name: "browse", browseId, seed });
  }, []);

  const libraryApi = useMemo<LibraryApi>(
    () => ({
      likedIds: new Set((library.data?.likes ?? []).map((t) => t.videoId)),
      playlists: library.data?.playlists ?? [],
      toggleLike: (track) => likeMutation.mutate(track),
      addToPlaylist: (playlistId, track) =>
        addMutation.mutate({ playlistId, track }),
      createPlaylist: async (name) => {
        const res = await createMutation.mutateAsync(name);
        return res.id;
      },
      openBrowse,
    }),
    [library.data, likeMutation, addMutation, createMutation, openBrowse],
  );

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    const vid = parseVideoId(q);
    if (vid) {
      player.playTrack({
        videoId: vid,
        title: "YouTube video",
        artist: "",
        album: "",
        thumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSec: null,
      });
      return;
    }
    setView({ name: "search", query: q, filter: "all" });
  };

  const submitLink = (e: FormEvent) => {
    e.preventDefault();
    const vid = parseVideoId(linkText);
    if (!vid) {
      setLinkError("That doesn't look like a YouTube link or video ID.");
      return;
    }
    setLinkError("");
    setLinkText("");
    setShowLink(false);
    player.playTrack({
      videoId: vid,
      title: "YouTube video",
      artist: "",
      album: "",
      thumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      durationSec: null,
    });
  };

  const navBtn = (
    label: string,
    icon: ReactNode,
    active: boolean,
    onClick: () => void,
  ) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm font-semibold kairos-press-sm ${active ? "" : "kairos-sidebtn"}`}
      style={{
        borderRadius: 999,
        background: active ? "var(--ink)" : undefined,
        color: active ? "var(--ink-fg)" : "var(--dim)",
        minHeight: 44,
      }}
    >
      <span style={{ color: active ? "var(--accent)" : undefined }}>{icon}</span>
      {label}
    </button>
  );

  return (
    <LibraryContext.Provider value={libraryApi}>
    <LookContext.Provider value={lookApi}>
      <div
        className={`relative flex h-screen overflow-hidden ${themeClass}`}
        style={
          {
            background: `radial-gradient(1000px 520px at 88% -12%, rgba(${player.tint},0.16), transparent 62%), radial-gradient(700px 420px at -10% 108%, rgba(${player.tint},0.10), transparent 60%), var(--bg)`,
            color: "var(--text)",
            fontFamily: fontStack,
            "--accent": accentHex,
            "--tint": `${accentRgb.r},${accentRgb.g},${accentRgb.b}`,
          } as CSSProperties
        }
      >
        {/* Kairos dot-grid backdrop, tinted by the playing artwork */}
        <div
          aria-hidden="true"
          className="kairos-dots pointer-events-none absolute inset-0"
        />
        {/* Sidebar — pinned chrome, ends where the player bar begins */}
        <aside
          className="kairos-frost relative hidden w-60 shrink-0 flex-col lg:flex"
          style={{
            borderRight: "1px solid var(--line)",
            background: "var(--panel)",
            paddingBottom: 92,
          }}
        >
          <nav className="flex flex-col gap-1 p-3" aria-label="Main">
            {navBtn("Home", <I.Home size={20} />, view.name === "home", () =>
              setView({ name: "home" }),
            )}
            {navBtn(
              "Explore",
              <I.Compass size={20} />,
              view.name === "explore",
              () => setView({ name: "explore" }),
            )}
            {navBtn(
              "Library",
              <I.Library size={20} />,
              view.name === "library" || view.name === "playlist",
              () => setView({ name: "library" }),
            )}
            {navBtn(
              "Look",
              <I.Sliders size={20} />,
              view.name === "look",
              () => setView({ name: "look" }),
            )}
          </nav>
          <div
            className="mx-3 mt-2 pt-4"
            style={{ borderTop: "1px solid var(--line)" }}
          >
            <p
              className="px-3 pb-2 text-xs font-semibold uppercase tracking-widest"
              style={{ color: "var(--dim)" }}
            >
              Your playlists
            </p>
            {(library.data?.playlists ?? []).length === 0 ? (
              <p className="px-3 text-sm" style={{ color: "var(--dim)" }}>
                None yet. Create one in Library.
              </p>
            ) : (
              library.data?.playlists.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setView({ name: "playlist", id: p.id })}
                  className="block w-full truncate px-3 py-2 text-left text-sm"
                  style={{
                    borderRadius: 8,
                    color:
                      view.name === "playlist" && view.id === p.id
                        ? "var(--text)"
                        : "var(--dim)",
                    minHeight: 36,
                  }}
                >
                  {p.name}
                  <span style={{ color: "var(--dim)" }}> · {p.count}</span>
                </button>
              ))
            )}
          </div>
          <div className="mt-auto p-4">
            <div
              className="flex items-center gap-2 px-3 py-2.5 text-xs"
              style={{
                background: "var(--card-soft)",
                color: "var(--dim)",
                border: "1px solid var(--line)",
                borderRadius: 16,
              }}
            >
              <span
                className="live-dot inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ background: "#4ade80" }}
              />
              Logged out — no account, no sign-in, no tracking cookies.
            </div>
          </div>
        </aside>

        {/* Main column */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          <header
            className="kairos-frost flex shrink-0 items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-5"
            style={{
              borderBottom: "1px solid var(--line)",
              background: "var(--panel)",
            }}
          >
            <div className="flex gap-1 lg:hidden" role="navigation" aria-label="Main">
              {(
                [
                  ["Home", <I.Home size={19} key="h" />, "home"],
                  ["Explore", <I.Compass size={19} key="e" />, "explore"],
                  ["Library", <I.Library size={19} key="l" />, "library"],
                  ["Look", <I.Sliders size={19} key="k" />, "look"],
                ] as const
              ).map(([label, icon, name]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={label}
                  aria-current={view.name === name ? "page" : undefined}
                  onClick={() => setView({ name } as View)}
                  className="flex items-center justify-center"
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 999,
                    color:
                      view.name === name ? "var(--ink-fg)" : "var(--dim)",
                    background:
                      view.name === name ? "var(--ink)" : undefined,
                  }}
                >
                  {icon}
                </button>
              ))}
            </div>
            <form
              onSubmit={submitSearch}
              className="flex min-w-0 flex-1 items-center gap-2"
              role="search"
            >
              <div
                className="flex min-w-0 flex-1 items-center gap-2 px-3 sm:max-w-xl"
                style={{
                  background: "var(--chip)",
                  border: "1px solid var(--hairline-soft)",
                  borderRadius: 999,
                  height: 42,
                }}
              >
                <span style={{ color: "var(--dim)" }}>
                  <I.Search size={18} />
                </span>
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search songs, artists, albums — or paste a link"
                  aria-label="Search YouTube Music"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  style={{ minHeight: 0, color: "var(--text)" }}
                />
              </div>
              <button
                type="submit"
                className="kairos-press shrink-0 px-4 text-sm font-semibold"
                style={{
                  background: "var(--ink)",
                  color: "var(--ink-fg)",
                  borderRadius: 999,
                  height: 42,
                }}
              >
                Search
              </button>
            </form>
            <button
              type="button"
              onClick={() => setShowLink((s) => !s)}
              aria-expanded={showLink}
              className="kairos-press-sm hidden shrink-0 items-center gap-2 px-3 text-sm sm:flex"
              style={{
                color: "var(--dim)",
                border: "1px solid var(--hairline-soft)",
                borderRadius: 999,
                height: 42,
              }}
            >
              <I.Monitor size={17} /> Play a link
            </button>
          </header>

          {showLink ? (
            <form
              onSubmit={submitLink}
              className="kairos-frost flex shrink-0 flex-wrap items-center gap-2 px-3 py-2 sm:px-5"
              style={{
                borderBottom: "1px solid var(--line)",
                background: "var(--panel)",
              }}
            >
              <input
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder="Paste a YouTube or YouTube Music link, or a video ID"
                aria-label="YouTube link or video ID"
                className="min-w-0 flex-1 px-3 text-sm outline-none sm:max-w-xl"
                style={{
                  background: "var(--chip)",
                  border: "1px solid var(--hairline-soft)",
                  borderRadius: 999,
                  height: 38,
                  color: "var(--text)",
                }}
              />
              <button
                type="submit"
                className="kairos-press px-4 text-sm font-semibold"
                style={{
                  background: "var(--ink)",
                  color: "var(--ink-fg)",
                  borderRadius: 999,
                  height: 38,
                }}
              >
                Play it
              </button>
              {linkError ? (
                <span className="text-sm" style={{ color: "var(--accent)" }}>
                  {linkError}
                </span>
              ) : null}
            </form>
          ) : null}

          <main
            className="pane-scroll min-h-0 flex-1 overflow-y-auto px-3 sm:px-6"
            style={{ paddingBottom: 110 }}
          >
            <div className="mx-auto w-full max-w-[1500px]">
              {view.name === "home" ? (
                <FeedView feed="home" onOpenLook={() => setView({ name: "look" })} onMood={(q) => {
                  setSearchText(q);
                  setView({ name: "search", query: q, filter: "songs" });
                }} />
              ) : null}
              {view.name === "explore" ? (
                <FeedView feed="explore" onMood={(q) => {
                  setSearchText(q);
                  setView({ name: "search", query: q, filter: "songs" });
                }} />
              ) : null}
              {view.name === "search" ? (
                <SearchView
                  query={view.query}
                  filter={view.filter}
                  onFilter={(f) =>
                    setView({ name: "search", query: view.query, filter: f })
                  }
                />
              ) : null}
              {view.name === "library" ? (
                <LibraryView
                  onOpenPlaylist={(id) => setView({ name: "playlist", id })}
                />
              ) : null}
              {view.name === "look" ? <LookView /> : null}
              {view.name === "browse" ? (
                <BrowseView
                  key={view.browseId}
                  browseId={view.browseId}
                  seed={view.seed}
                />
              ) : null}
              {view.name === "playlist" ? (
                <PlaylistView
                  key={view.id}
                  id={view.id}
                  onBack={() => setView({ name: "library" })}
                />
              ) : null}
            </div>
          </main>
        </div>

        <PlayerBar />
        {player.expanded ? <FullPlayer /> : null}
      </div>
    </LookContext.Provider>
    </LibraryContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Home / Explore feeds
// ---------------------------------------------------------------------------

function FeedSkeleton() {
  return (
    <div className="mt-8" aria-label="Loading feed">
      <div
        className="mb-4 h-7 w-56 rounded"
        style={{ background: "var(--surface-2)" }}
      />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="shrink-0">
            <div
              className="rounded-xl"
              style={{
                width: 168,
                height: 168,
                background: "var(--surface-2)",
              }}
            />
            <div
              className="mt-2 h-4 w-32 rounded"
              style={{ background: "var(--surface-2)" }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function FeedError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-16 text-center">
      <p className="font-display text-lg font-semibold">
        Couldn't reach YouTube Music
      </p>
      <p className="mt-1 text-sm" style={{ color: "var(--dim)" }}>
        The anonymous feed didn't answer. Check your connection and try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="kairos-press mt-4 px-5 text-sm font-semibold"
        style={{
          background: "var(--ink)",
          color: "var(--ink-fg)",
          borderRadius: 999,
          height: 40,
        }}
      >
        Retry
      </button>
    </div>
  );
}

function timeOfDayScene(): { styleId: string; greeting: string } {
  const h = new Date().getHours();
  if (h < 5) return { styleId: "STARRY", greeting: "Up late" };
  if (h < 11) return { styleId: "MOUNTAIN", greeting: "Good morning" };
  if (h < 17) return { styleId: "COASTAL", greeting: "Good afternoon" };
  if (h < 21) return { styleId: "LANTERN", greeting: "Good evening" };
  return { styleId: "STARRY", greeting: "Good night" };
}

function FeedView({
  feed,
  onMood,
  onOpenLook,
}: {
  feed: "home" | "explore";
  onMood: (q: string) => void;
  onOpenLook?: () => void;
}) {
  const { look, accentHex } = useContext(LookContext);
  const query = useQuery({
    queryKey: ["feed", feed],
    queryFn: () =>
      feed === "home" ? api.getHome({}) : api.getExplore({}),
    staleTime: 5 * 60 * 1000,
  });
  const tod = timeOfDayScene();
  const heroStyle =
    feed === "home" ? look.seekStyle : tod.styleId;
  const heroMeta = SEEK_STYLES.find((s) => s.id === heroStyle);

  return (
    <div>
      {feed === "home" ? (
        <div className="relative mt-5 overflow-hidden" style={{ borderRadius: 24 }}>
          <SceneCanvas
            styleId={heroStyle}
            accent={accentHex}
            seed={seedFromString("ytm-home-hero")}
            height={150}
            radius={24}
            seekSync={look.seekSync}
          />
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-end p-5 pb-16 sm:pb-5">
            <p className="font-display text-[28px] font-normal leading-tight text-white" style={{ letterSpacing: -0.5, textShadow: "0 2px 14px rgba(0,0,0,0.45)" }}>
              {tod.greeting}, <b className="font-extrabold">listen in Kairos style</b>
            </p>
            <p className="mt-0.5 text-sm text-white/85" style={{ textShadow: "0 1px 8px rgba(0,0,0,0.45)" }}>
              {heroMeta?.label ?? "Scene"} seekbar · colours from your artwork
            </p>
          </div>
          {onOpenLook ? (
            <button
              type="button"
              onClick={onOpenLook}
              className="kairos-press absolute bottom-4 right-4 px-4 text-sm font-semibold"
              style={{
                background: "rgba(255,255,255,0.92)",
                color: "#151515",
                borderRadius: 999,
                height: 38,
              }}
            >
              Customise in Look
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3 pt-6">
        <div>
          <h1 className="kairos-h1 font-display">
            {feed === "home" ? (
              <>YouTube <b>Music</b></>
            ) : (
              <>Explore <b>more</b></>
            )}
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--dim)" }}>
            {feed === "home"
              ? "YouTube Music's own shelves, served anonymously — no account involved."
              : "Charts, new releases, moods and genres — straight from YouTube Music."}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            void (feed === "home"
              ? api.getHome({ refresh: true })
              : api.getExplore({ refresh: true })
            ).then(() => query.refetch())
          }
          className="kairos-press-sm px-4 text-sm"
          style={{
            border: "1px solid var(--hairline-soft)",
            borderRadius: 999,
            height: 38,
            color: "var(--dim)",
          }}
        >
          Refresh feed
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Quick moods">
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onMood(m)}
            className="kairos-press-sm px-3.5 text-sm"
            style={{
              background: "var(--chip)",
              border: "1px solid var(--hairline-soft)",
              borderRadius: 999,
              height: 36,
            }}
          >
            {m}
          </button>
        ))}
      </div>

      {query.isPending ? (
        <>
          <FeedSkeleton />
          <FeedSkeleton />
        </>
      ) : query.isError ? (
        <FeedError onRetry={() => void query.refetch()} />
      ) : query.data.shelves.length === 0 ? (
        <p className="py-16 text-center text-sm" style={{ color: "var(--dim)" }}>
          YouTube returned an empty feed this time. Try Refresh.
        </p>
      ) : (
        query.data.shelves.map((shelf, i) => (
          <ShelfView key={`${shelf.title}-${i}`} shelf={shelf} variant="cards" />
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

function SearchView({
  query,
  filter,
  onFilter,
}: {
  query: string;
  filter: SearchFilter;
  onFilter: (f: SearchFilter) => void;
}) {
  const results = useQuery({
    queryKey: ["search", query, filter],
    queryFn: () => api.searchMusic({ query, filter }),
    staleTime: 60 * 1000,
  });

  return (
    <div>
      <h1 className="kairos-h1 font-display pt-6">
        Results for “{query}”
      </h1>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter results">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => onFilter(f.id)}
            className="px-4 text-sm font-medium"
            style={{
              borderRadius: 999,
              height: 38,
              background:
                filter === f.id ? "var(--ink)" : "var(--chip)",
              color: filter === f.id ? "var(--ink-fg)" : "var(--text)",
              border: "1px solid var(--hairline-soft)",
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {results.isPending ? (
        <FeedSkeleton />
      ) : results.isError ? (
        <FeedError onRetry={() => void results.refetch()} />
      ) : results.data.shelves.length === 0 ? (
        <p className="py-16 text-center text-sm" style={{ color: "var(--dim)" }}>
          Nothing found for “{query}”. Try different words, or check the
          spelling.
        </p>
      ) : (
        results.data.shelves.map((shelf, i) => (
          <ShelfView
            key={`${shelf.title}-${i}`}
            shelf={shelf}
            variant={
              filter === "songs" ||
              filter === "videos" ||
              /song|video/i.test(shelf.title)
                ? "rows"
                : "cards"
            }
          />
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Browse (artist / album / playlist / mood pages)
// ---------------------------------------------------------------------------

function BrowseView({
  browseId,
  seed,
}: {
  browseId: string;
  seed?: CardItem;
}) {
  const player = usePlayer();
  const queryClient = useQueryClient();
  const data = useQuery({
    queryKey: ["browse", browseId],
    queryFn: () => api.getBrowse({ browseId }),
  });
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api.getLibrary({}),
  });
  const saveMutation = useMutation({
    mutationFn: async () =>
      api.toggleSave({
        browseId,
        kind: (seed?.kind === "artist"
          ? "artist"
          : seed?.kind === "playlist"
            ? "playlist"
            : "album") as "album" | "artist" | "playlist",
        title: data.data?.header.title || seed?.title || "",
        subtitle: data.data?.header.subtitle || seed?.subtitle || "",
        thumb: data.data?.header.thumb || seed?.thumb || "",
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["library"] }),
  });

  const isSaved = (library.data?.saved ?? []).some(
    (s) => s.browseId === browseId,
  );
  const canSave =
    seed?.kind === "album" || seed?.kind === "artist" || seed?.kind === "playlist";

  const allTracks: Track[] = (data.data?.shelves ?? []).flatMap((s) =>
    s.items.map(cardToTrack).filter((t): t is Track => t != null),
  );

  const header = data.data?.header;
  const title = header?.title || seed?.title || "Loading…";
  const thumb = header?.thumb || seed?.thumb || "";

  return (
    <div>
      <div className="flex flex-col gap-5 pt-6 sm:flex-row sm:items-end">
        {thumb ? (
          <Thumb
            src={thumb}
            alt=""
            size={176}
            rounded={seed?.kind === "artist" ? 88 : 24}
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p
            className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: "var(--dim)" }}
          >
            {seed?.kind ?? "YouTube Music"}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold leading-tight sm:text-4xl">
            {title}
          </h1>
          {header?.subtitle ? (
            <p className="mt-1 text-sm" style={{ color: "var(--dim)" }}>
              {header.subtitle}
            </p>
          ) : null}
          {header?.description ? (
            <p
              className="mt-2 line-clamp-3 max-w-2xl text-sm"
              style={{ color: "var(--dim)" }}
            >
              {header.description}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {allTracks.length > 0 ? (
              <button
                type="button"
                onClick={() => player.playTracks(allTracks, 0)}
                className="flex items-center gap-2 px-5 text-sm font-semibold"
                style={{
                  background: "var(--ink)",
                  color: "var(--ink-fg)",
                  borderRadius: 999,
                  height: 42,
                }}
              >
                <I.Play size={16} /> Play all
              </button>
            ) : null}
            {canSave ? (
              <button
                type="button"
                onClick={() => saveMutation.mutate()}
                aria-pressed={isSaved}
                className="px-5 text-sm font-medium"
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 999,
                  height: 42,
                  color: isSaved ? "var(--accent)" : "var(--text)",
                }}
              >
                {isSaved ? "Saved to Library" : "Save to Library"}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {data.isPending ? (
        <FeedSkeleton />
      ) : data.isError ? (
        <FeedError onRetry={() => void data.refetch()} />
      ) : (
        data.data.shelves.map((shelf, i) => (
          <ShelfView
            key={`${shelf.title}-${i}`}
            shelf={shelf}
            variant={
              shelf.items.some((it) => it.videoId) &&
              !shelf.items.some((it) => it.browseId)
                ? "rows"
                : "cards"
            }
          />
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------

function LibraryView({
  onOpenPlaylist,
}: {
  onOpenPlaylist: (id: number) => void;
}) {
  const player = usePlayer();
  const queryClient = useQueryClient();
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api.getLibrary({}),
  });
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState("");

  const createMutation = useMutation({
    mutationFn: async (name: string) => api.createPlaylist({ name }),
    onSuccess: () => {
      setNewName("");
      void queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (e) => setNameError(e.message),
  });
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.deletePlaylist({ id }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["library"] }),
  });
  const clearMutation = useMutation({
    mutationFn: async () => api.clearHistory({}),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["library"] }),
  });

  const data = library.data;
  const submitCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setNameError("Give the playlist a name first.");
      return;
    }
    setNameError("");
    createMutation.mutate(newName.trim());
  };

  return (
    <div>
      <h1 className="kairos-h1 font-display pt-6">Your <b>Library</b></h1>
      <p className="mt-1 text-sm" style={{ color: "var(--dim)" }}>
        Yours alone, stored in this app — not tied to any Google account.
      </p>

      {library.isPending ? (
        <FeedSkeleton />
      ) : library.isError ? (
        <FeedError onRetry={() => void library.refetch()} />
      ) : data ? (
        <>
          <section className="mt-8">
            <h2 className="mb-3 font-display text-xl font-semibold">
              Playlists
            </h2>
            <form
              onSubmit={submitCreate}
              className="mb-3 flex flex-wrap items-center gap-2"
            >
              <label htmlFor="new-playlist-name" className="sr-only">
                New playlist name
              </label>
              <input
                id="new-playlist-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New playlist name"
                name="name"
                className="px-3 text-sm outline-none"
                style={{
                  background: "var(--chip)",
                  border: "1px solid var(--hairline-soft)",
                  borderRadius: 999,
                  height: 40,
                  color: "var(--text)",
                  minWidth: 220,
                }}
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 text-sm font-semibold"
                style={{
                  background: "var(--ink)",
                  color: "var(--ink-fg)",
                  borderRadius: 8,
                  height: 40,
                }}
              >
                <I.Plus size={15} /> Create
              </button>
              {nameError ? (
                <span className="text-sm" style={{ color: "var(--accent)" }}>
                  {nameError}
                </span>
              ) : null}
            </form>
            {data.playlists.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--dim)" }}>
                No playlists yet. Create one, then use the + on any track to
                fill it.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {data.playlists.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 px-3 py-2"
                    style={{
                      background: "var(--card-soft)",
                      border: "1px solid var(--line)",
                      borderRadius: 20,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPlaylist(p.id)}
                      className="min-w-0 flex-1 text-left"
                      style={{ minHeight: 44 }}
                      aria-label={`Open playlist ${p.name}`}
                    >
                      <span className="block truncate font-medium">
                        {p.name}
                      </span>
                      <span className="block text-xs" style={{ color: "var(--dim)" }}>
                        {p.count} {p.count === 1 ? "track" : "tracks"}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete playlist ${p.name}`}
                      onClick={() => deleteMutation.mutate(p.id)}
                      className="p-2"
                      style={{ color: "var(--dim)", minHeight: 36, minWidth: 36 }}
                    >
                      <I.Trash size={17} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="mt-10">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">
                Liked songs
              </h2>
              {data.likes.length > 0 ? (
                <button
                  type="button"
                  onClick={() => player.playTracks(data.likes, 0)}
                  className="flex items-center gap-1.5 px-4 text-sm font-semibold"
                  style={{
                    background: "var(--ink)",
                    color: "var(--ink-fg)",
                    borderRadius: 999,
                    height: 36,
                  }}
                >
                  <I.Play size={14} /> Play all
                </button>
              ) : null}
            </div>
            {data.likes.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--dim)" }}>
                Nothing liked yet. Tap the heart on any track and it lands
                here.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-2">
                {data.likes.map((t, i) => (
                  <TrackRow
                    key={t.videoId}
                    track={t}
                    queueTracks={data.likes}
                    queueIndex={i}
                  />
                ))}
              </div>
            )}
          </section>

          {data.saved.length > 0 ? (
            <section className="mt-10">
              <h2 className="mb-3 font-display text-xl font-semibold">
                Saved albums & artists
              </h2>
              <div className="flex flex-wrap gap-4">
                {data.saved.map((s) => (
                  <ShelfCard
                    key={s.browseId}
                    item={{
                      kind: s.kind,
                      videoId: null,
                      browseId: s.browseId,
                      title: s.title,
                      subtitle: s.subtitle,
                      artist: "",
                      album: "",
                      thumb: s.thumb,
                      durationSec: null,
                      wide: false,
                    }}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-10">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">
                Recently played
              </h2>
              {data.history.length > 0 ? (
                <button
                  type="button"
                  onClick={() => clearMutation.mutate()}
                  className="px-3 text-sm"
                  style={{ color: "var(--dim)", minHeight: 36 }}
                >
                  Clear history
                </button>
              ) : null}
            </div>
            {data.history.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--dim)" }}>
                What you play shows up here — only in this app, nowhere else.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-2">
                {data.history.slice(0, 20).map((t, i) => (
                  <TrackRow
                    key={`${t.videoId}-${i}`}
                    track={t}
                    queueTracks={data.history}
                    queueIndex={i}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function PlaylistView({
  id,
  onBack,
}: {
  id: number;
  onBack: () => void;
}) {
  const player = usePlayer();
  const queryClient = useQueryClient();
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api.getLibrary({}),
  });
  const items = useQuery({
    queryKey: ["playlist-items", id],
    queryFn: () => api.getPlaylistItems({ id }),
  });
  const removeMutation = useMutation({
    mutationFn: async (videoId: string) =>
      api.removeFromPlaylist({ playlistId: id, videoId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["playlist-items"] });
      void queryClient.invalidateQueries({ queryKey: ["library"] });
    },
  });

  const meta = library.data?.playlists.find((p) => p.id === id);
  const tracks = items.data?.items ?? [];

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mt-5 text-sm"
        style={{ color: "var(--dim)", minHeight: 36 }}
      >
        ← Back to Library
      </button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">
            {meta?.name ?? "Playlist"}
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--dim)" }}>
            {tracks.length} {tracks.length === 1 ? "track" : "tracks"}
          </p>
        </div>
        {tracks.length > 0 ? (
          <button
            type="button"
            onClick={() => player.playTracks(tracks, 0)}
            className="flex items-center gap-2 px-5 text-sm font-semibold"
            style={{
              background: "var(--ink)",
              color: "var(--ink-fg)",
              borderRadius: 999,
              height: 42,
            }}
          >
            <I.Play size={16} /> Play all
          </button>
        ) : null}
      </div>
      {items.isPending ? (
        <FeedSkeleton />
      ) : tracks.length === 0 ? (
        <p className="py-14 text-center text-sm" style={{ color: "var(--dim)" }}>
          This playlist is empty. Use the + on any track to add it.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-x-6 xl:grid-cols-2">
          {tracks.map((t, i) => (
            <TrackRow
              key={`${t.videoId}-${i}`}
              track={t}
              queueTracks={tracks}
              queueIndex={i}
              onRemove={() => removeMutation.mutate(t.videoId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Look — Kairos' customisation studio, applied to this app: one-tap presets,
// the 19 seekbar scenes, knob / edge / outline, transport style, fonts,
// accent (artwork or swatch), player background and theme. Stored locally.
// ---------------------------------------------------------------------------

function Chips({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { id: string; label: string }[] | readonly string[];
  value: string;
  onPick: (id: string) => void;
}) {
  const opts = options.map((o) =>
    typeof o === "string" ? { id: o, label: o } : o,
  );
  return (
    <div>
      <p
        className="mb-2 text-xs font-semibold uppercase tracking-widest"
        style={{ color: "var(--dim)" }}
      >
        {label}
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {opts.map((o) => {
          const active = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(o.id)}
              className="kairos-press-sm px-3.5 text-sm font-medium"
              style={{
                borderRadius: 999,
                height: 38,
                background: active ? "var(--ink)" : "var(--chip)",
                color: active ? "var(--ink-fg)" : "var(--text)",
                border: "1px solid var(--hairline-soft)",
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint ? (
          <p className="text-xs" style={{ color: "var(--dim)" }}>
            {hint}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className="relative shrink-0"
        style={{
          width: 50,
          height: 30,
          borderRadius: 999,
          background: on ? "var(--accent)" : "var(--chip)",
          border: "1px solid var(--hairline-soft)",
          minHeight: 30,
        }}
      >
        <span
          className="absolute top-1/2"
          style={{
            left: on ? 24 : 3,
            width: 22,
            height: 22,
            borderRadius: "50%",
            background: "#fff",
            transform: "translateY(-50%)",
            transition: "left 160ms ease",
            boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
          }}
        />
      </button>
    </div>
  );
}

function LookView() {
  const { look, setLook, accentHex } = useContext(LookContext);
  const player = usePlayer();
  const [previewPos, setPreviewPos] = useState(62);
  const motion =
    SEEK_MOTIONS.find((m) => m.id === look.seekMotion) ?? SEEK_MOTIONS[2]!;
  const seed = seedFromString(player.current?.videoId ?? "kairos-look");
  const activePreset = LOOK_PRESETS.find(
    (p) =>
      p.seek === look.seekStyle &&
      p.motion === look.seekMotion &&
      p.knob === look.knob &&
      p.controls === look.controls,
  );
  const card: CSSProperties = {
    background: "var(--card-soft)",
    border: "1px solid var(--line)",
    borderRadius: 24,
  };

  return (
    <div className="pb-4">
      <h1 className="kairos-h1 font-display pt-6">
        Your <b>Look</b>
      </h1>
      <p className="mt-1 max-w-2xl text-sm" style={{ color: "var(--dim)" }}>
        Kairos' Look system, on YouTube Music: the scenic seekbar, colours from
        the playing artwork, transport shapes, fonts and theme. Everything here
        applies instantly and is kept in this browser only.
      </p>

      {/* Live preview */}
      <section className="mt-6 p-4 sm:p-5" style={card} aria-label="Seekbar preview">
        <div className="kairos-seekwrap">
          <KairosSeekBar
            styleId={look.seekStyle}
            accent={accentHex}
            seed={seed}
            duration={180}
            value={previewPos}
            playing={player.playing}
            animate
            motionSpeed={motion.speed}
            motionAmp={motion.amp}
            reactive={look.seekMotion === "REACTIVE"}
            seekSync={look.seekSync}
            knob={look.knob}
            knobScale={look.knobScale}
            edgeStyle={look.edgeStyle}
            edgeDp={look.edgeDp}
            outlineStyle={look.outlineStyle}
            heightDp={look.seekHeightDp}
            onSeek={setPreviewPos}
            onScrub={() => undefined}
            ariaLabel="Seekbar preview — drag to scrub the preview"
          />
        </div>
        <p className="mt-2 text-sm" style={{ color: "var(--dim)" }}>
          <span className="font-semibold" style={{ color: "var(--text)" }}>
            {SEEK_STYLES.find((s) => s.id === look.seekStyle)?.label}
          </span>
          {" — "}
          {SEEK_STYLES.find((s) => s.id === look.seekStyle)?.blurb}
          {player.current
            ? ` · Playing: ${player.current.title}`
            : " · Play a track and the scene recolours from its artwork."}
        </p>
      </section>

      {/* One-tap presets */}
      <section className="mt-8">
        <h2 className="mb-3 font-display text-xl font-semibold">Presets</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {LOOK_PRESETS.map((p) => {
            const active = activePreset?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setLook((l) => ({
                    ...l,
                    seekStyle: p.seek,
                    seekMotion: p.motion,
                    knob: p.knob,
                    controls: p.controls,
                    seekHeightDp: p.height,
                    edgeDp: p.edgeDp,
                  }))
                }
                className="kairos-press-sm p-3 text-left"
                style={{
                  ...card,
                  borderRadius: 20,
                  border: active
                    ? "2px solid var(--accent)"
                    : "1px solid var(--line)",
                }}
              >
                <SceneCanvas
                  styleId={p.seek}
                  accent={accentHex}
                  seed={seedFromString(p.id)}
                  height={52}
                  radius={14}
                  animate={false}
                  seekSync={look.seekSync}
                />
                <span className="mt-2 flex items-center justify-between text-sm font-semibold">
                  {p.label}
                  {active ? (
                    <span style={{ color: "var(--accent)" }}>
                      <I.Check size={15} />
                    </span>
                  ) : null}
                </span>
                <span className="block text-xs" style={{ color: "var(--dim)" }}>
                  {SEEK_STYLES.find((s) => s.id === p.seek)?.label} · {p.knob}{" "}
                  knob
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Scenes */}
      <section className="mt-8">
        <h2 className="mb-3 font-display text-xl font-semibold">
          Seekbar scenes
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {SEEK_STYLES.map((s) => {
            const active = look.seekStyle === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => setLook((l) => ({ ...l, seekStyle: s.id }))}
                className="kairos-press-sm p-2.5 text-left"
                style={{
                  ...card,
                  borderRadius: 18,
                  border: active
                    ? "2px solid var(--accent)"
                    : "1px solid var(--line)",
                }}
              >
                <SceneCanvas
                  styleId={s.id}
                  accent={accentHex}
                  seed={seedFromString(s.id)}
                  height={40}
                  radius={12}
                  animate={false}
                  seekSync={look.seekSync}
                />
                <span className="mt-1.5 block truncate text-sm font-semibold">
                  {s.label}
                </span>
                <span className="block truncate text-xs" style={{ color: "var(--dim)" }}>
                  {s.tag} · {s.blurb}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Seekbar tuning */}
        <section className="space-y-5 p-4 sm:p-5" style={card}>
          <h2 className="font-display text-lg font-semibold">Seekbar</h2>
          <Chips
            label="Motion"
            options={SEEK_MOTIONS}
            value={look.seekMotion}
            onPick={(id) => setLook((l) => ({ ...l, seekMotion: id }))}
          />
          <Chips
            label="Colour sync"
            options={SEEK_SYNCS}
            value={look.seekSync}
            onPick={(id) => setLook((l) => ({ ...l, seekSync: id }))}
          />
          <Chips
            label="Knob shape"
            options={KNOB_STYLES}
            value={look.knob}
            onPick={(id) => setLook((l) => ({ ...l, knob: id }))}
          />
          <div>
            <label htmlFor="knob-size" className="mb-1 block text-sm font-medium">
              Knob size · {look.knobScale.toFixed(2)}×
            </label>
            <input
              id="knob-size"
              type="range"
              min={0.7}
              max={1.6}
              step={0.05}
              value={look.knobScale}
              onChange={(e) =>
                setLook((l) => ({ ...l, knobScale: Number(e.target.value) }))
              }
              className="w-full"
              style={{ accentColor: "var(--accent)", minHeight: 0 }}
            />
          </div>
          <div>
            <label htmlFor="seek-height" className="mb-1 block text-sm font-medium">
              Seekbar height · {look.seekHeightDp}px
            </label>
            <input
              id="seek-height"
              type="range"
              min={56}
              max={110}
              step={2}
              value={look.seekHeightDp}
              onChange={(e) =>
                setLook((l) => ({
                  ...l,
                  seekHeightDp: Number(e.target.value),
                }))
              }
              className="w-full"
              style={{ accentColor: "var(--accent)", minHeight: 0 }}
            />
          </div>
          <Chips
            label="Played edge"
            options={EDGE_STYLES}
            value={look.edgeStyle}
            onPick={(id) => setLook((l) => ({ ...l, edgeStyle: id }))}
          />
          <Chips
            label="Outline"
            options={OUTLINE_STYLES}
            value={look.outlineStyle}
            onPick={(id) => setLook((l) => ({ ...l, outlineStyle: id }))}
          />
        </section>

        {/* Player + appearance */}
        <section className="space-y-5 p-4 sm:p-5" style={card}>
          <h2 className="font-display text-lg font-semibold">
            Player & appearance
          </h2>
          <Chips
            label="Transport buttons"
            options={CONTROL_STYLES}
            value={look.controls}
            onPick={(id) => setLook((l) => ({ ...l, controls: id }))}
          />
          <Chips
            label="Player background"
            options={BACKGROUND_MODES}
            value={look.background}
            onPick={(id) => setLook((l) => ({ ...l, background: id }))}
          />
          <div>
            <p
              className="mb-2 text-xs font-semibold uppercase tracking-widest"
              style={{ color: "var(--dim)" }}
            >
              Font
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Font">
              {APP_FONTS.map((f) => {
                const active = look.font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLook((l) => ({ ...l, font: f.id }))}
                    className="kairos-press-sm px-3.5 text-sm font-medium"
                    style={{
                      borderRadius: 999,
                      height: 38,
                      background: active ? "var(--ink)" : "var(--chip)",
                      color: active ? "var(--ink-fg)" : "var(--text)",
                      border: "1px solid var(--hairline-soft)",
                      fontFamily: f.stack,
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
          <Chips
            label="Theme"
            options={[
              { id: "SYSTEM", label: "System" },
              { id: "LIGHT", label: "Light" },
              { id: "DARK", label: "Dark" },
            ]}
            value={look.themeMode}
            onPick={(id) =>
              setLook((l) => ({
                ...l,
                themeMode: id as KairosLook["themeMode"],
              }))
            }
          />
          <SwitchRow
            label="Pure black"
            hint="Black surfaces instead of warm dark — with the Dark theme."
            on={look.pureBlack}
            onToggle={() =>
              setLook((l) => ({
                ...l,
                pureBlack: !l.pureBlack,
                themeMode: !l.pureBlack ? "DARK" : l.themeMode,
              }))
            }
          />
          <div
            className="pt-1"
            style={{ borderTop: "1px solid var(--line)" }}
          >
            <SwitchRow
              label="Colour from artwork"
              hint="The accent and the seekbar scene follow the playing cover, Kairos-style."
              on={look.colorFromArt}
              onToggle={() =>
                setLook((l) => ({ ...l, colorFromArt: !l.colorFromArt }))
              }
            />
            {!look.colorFromArt ? (
              <div
                className="mt-2 flex flex-wrap gap-2"
                role="group"
                aria-label="Fixed accent colour"
              >
                {ACCENT_SWATCHES.map((c) => {
                  const active =
                    look.fixedColor.toUpperCase() === c.toUpperCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Accent ${c}`}
                      aria-pressed={active}
                      onClick={() =>
                        setLook((l) => ({ ...l, fixedColor: c }))
                      }
                      className="kairos-press flex items-center justify-center"
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: "50%",
                        background: c,
                        border: active
                          ? "3px solid var(--text)"
                          : "1px solid var(--hairline-soft)",
                        color: "#fff",
                        minHeight: 38,
                      }}
                    >
                      {active ? <I.Check size={15} /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Persistent bottom player bar (pinned chrome; content scrolls above it)
// ---------------------------------------------------------------------------

function PlayerBar() {
  const player = usePlayer();
  const lib = useLibrarySafe();
  const current = player.current;
  const progress =
    player.duration > 0 ? (player.currentTime / player.duration) * 100 : 0;

  return (
    <div
      className="kairos-frost fixed bottom-0 left-0 right-0 z-40"
      style={{
        background: "var(--mini)",
        borderTop: "1px solid var(--line)",
      }}
    >
      {player.playerError ? (
        <div
          role="alert"
          className="flex items-center gap-2 px-3 py-2 sm:px-4"
          style={{
            borderBottom: "1px solid var(--line)",
            background:
              "color-mix(in srgb, var(--accent) 12%, transparent)",
          }}
        >
          <p className="min-w-0 flex-1 text-sm">{player.playerError}</p>
          <button
            type="button"
            onClick={player.retryPlayback}
            className="kairos-press-sm shrink-0 px-3 text-sm font-semibold"
            style={{
              borderRadius: 999,
              background: "var(--ink)",
              color: "var(--ink-fg)",
              minHeight: 32,
            }}
          >
            Retry
          </button>
          {player.queue.length > 1 ? (
            <button
              type="button"
              onClick={() => player.next()}
              className="kairos-press-sm shrink-0 px-3 text-sm font-semibold"
              style={{
                borderRadius: 999,
                border: "1px solid var(--hairline-soft)",
                minHeight: 32,
              }}
            >
              Next track
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss playback message"
            onClick={player.dismissPlayerError}
            className="shrink-0 p-1.5"
            style={{ color: "var(--dim)", minHeight: 32, minWidth: 32 }}
          >
            <I.X size={16} />
          </button>
        </div>
      ) : player.loading && current ? (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-2 sm:px-4"
          style={{ borderBottom: "1px solid var(--line)" }}
        >
          <span
            aria-hidden
            className="live-dot inline-block shrink-0 rounded-full"
            style={{ width: 8, height: 8, background: "var(--accent)" }}
          />
          <p className="min-w-0 flex-1 text-sm" style={{ color: "var(--dim)" }}>
            Fetching “{current.title}” — the first play takes a few seconds
            while the app grabs the audio.
          </p>
        </div>
      ) : null}
      {/* Edge progress strip */}
      <div
        className="group relative w-full cursor-pointer"
        style={{ height: 10, marginTop: -5 }}
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(player.duration)}
        aria-valuenow={Math.round(player.currentTime)}
        tabIndex={0}
        onClick={(e) => {
          if (!current || player.duration <= 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = (e.clientX - rect.left) / rect.width;
          player.seek(ratio * player.duration);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight")
            player.seek(Math.min(player.duration, player.currentTime + 10));
          if (e.key === "ArrowLeft")
            player.seek(Math.max(0, player.currentTime - 10));
        }}
      >
        <div
          className="absolute left-0 right-0 top-1/2 -translate-y-1/2"
          style={{ height: 3, background: "var(--line)" }}
        />
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2"
          style={{
            height: 3,
            width: `${progress}%`,
            background: "var(--accent)",
            transition: "width 240ms linear",
          }}
        />
        <span
          className="absolute top-1/2 rounded-full"
          style={{
            left: `${progress}%`,
            width: 11,
            height: 11,
            background: "var(--accent)",
            transform: "translate(-50%, -50%)",
            boxShadow: "0 0 0 4px color-mix(in srgb, var(--accent) 25%, transparent)",
          }}
        />
      </div>

      <div className="grid grid-cols-[1fr_auto] items-center gap-2 px-3 py-2 sm:px-4 lg:grid-cols-[1fr_auto_1fr]">
        {/* Track info */}
        <div className="flex min-w-0 items-center gap-3">
          {current ? (
            <>
              <button
                type="button"
                onClick={() => player.setExpanded(true)}
                aria-label="Open full player"
                style={{ minHeight: 0 }}
              >
                <Thumb src={current.thumb} alt="" size={52} rounded={6} />
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{current.title}</p>
                <p
                  className="truncate text-xs"
                  style={{ color: "var(--dim)" }}
                >
                  {current.artist}
                  {current.album ? ` • ${current.album}` : ""}
                </p>
                {player.viaEmbed ? (
                  <p
                    className="mt-0.5 truncate text-[11px] font-medium"
                    style={{ color: "var(--accent)" }}
                  >
                    Playing via YouTube embed — the audio proxy was blocked
                    for this song
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={
                  lib?.likedIds.has(current.videoId)
                    ? `Unlike ${current.title}`
                    : `Like ${current.title}`
                }
                onClick={() => lib?.toggleLike(current)}
                className="hidden shrink-0 p-2 sm:block"
                style={{
                  color: lib?.likedIds.has(current.videoId)
                    ? "var(--accent)"
                    : "var(--dim)",
                  minHeight: 36,
                  minWidth: 36,
                }}
              >
                <I.Heart
                  size={19}
                  filled={lib?.likedIds.has(current.videoId)}
                />
              </button>
            </>
          ) : (
            <p className="text-sm" style={{ color: "var(--dim)" }}>
              Pick a track — it plays here, no sign-in needed.
            </p>
          )}
        </div>

        {/* Transport */}
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            aria-label="Shuffle"
            aria-pressed={player.shuffle}
            onClick={player.toggleShuffle}
            className="hidden p-2 sm:block"
            style={{
              color: player.shuffle ? "var(--accent)" : "var(--dim)",
              minHeight: 40,
              minWidth: 40,
            }}
          >
            <I.Shuffle size={19} />
          </button>
          <button
            type="button"
            aria-label="Previous track"
            onClick={() => player.prev()}
            disabled={!current}
            className="p-2"
            style={{ minHeight: 40, minWidth: 40, opacity: current ? 1 : 0.4 }}
          >
            <I.Prev size={22} />
          </button>
          <button
            type="button"
            aria-label={player.playing ? "Pause" : "Play"}
            onClick={player.togglePlay}
            disabled={!current}
            className="flex items-center justify-center"
            style={{
              width: 48,
              height: 48,
              borderRadius: "50%",
              background: "var(--ink)",
              color: "var(--ink-fg)",
              opacity: current ? 1 : 0.4,
            }}
          >
            {player.playing ? <I.Pause size={22} /> : <I.Play size={22} />}
          </button>
          <button
            type="button"
            aria-label="Next track"
            onClick={() => player.next()}
            disabled={!current}
            className="p-2"
            style={{ minHeight: 40, minWidth: 40, opacity: current ? 1 : 0.4 }}
          >
            <I.Next size={22} />
          </button>
          <button
            type="button"
            aria-label={`Repeat: ${player.repeat}`}
            aria-pressed={player.repeat !== "off"}
            onClick={player.cycleRepeat}
            className="hidden p-2 sm:block"
            style={{
              color: player.repeat !== "off" ? "var(--accent)" : "var(--dim)",
              minHeight: 40,
              minWidth: 40,
            }}
          >
            <I.Repeat size={19} one={player.repeat === "one"} />
          </button>
          <span
            className="ml-1 hidden text-xs tabular-nums md:block"
            style={{ color: "var(--dim)" }}
          >
            {fmtTime(player.currentTime)} / {fmtTime(player.duration)}
          </span>
        </div>

        {/* Volume + expand */}
        <div className="hidden items-center justify-end gap-2 lg:flex">
          <button
            type="button"
            aria-label={player.muted ? "Unmute" : "Mute"}
            onClick={player.toggleMute}
            className="p-2"
            style={{ color: "var(--dim)", minHeight: 40, minWidth: 40 }}
          >
            <I.Volume size={19} muted={player.muted} />
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={player.muted ? 0 : player.volume}
            onChange={(e) => player.setVolumeLevel(Number(e.target.value))}
            aria-label="Volume"
            className="vol kairos-volume w-28"
            style={{
              minHeight: 0,
              background: `linear-gradient(90deg, var(--text) ${player.muted ? 0 : player.volume}%, var(--line) ${player.muted ? 0 : player.volume}%)`,
            }}
          />
          <button
            type="button"
            aria-label="Open full player"
            onClick={() => player.setExpanded(true)}
            disabled={!current}
            className="p-2"
            style={{
              color: "var(--dim)",
              minHeight: 40,
              minWidth: 40,
              opacity: current ? 1 : 0.4,
            }}
          >
            <I.Expand size={19} />
          </button>
        </div>
      </div>
    </div>
  );
}

function useLibrarySafe() {
  return useContext(LibraryContext);
}

// ---------------------------------------------------------------------------
// Full-screen desktop player stage
// ---------------------------------------------------------------------------

type RailTab = "upnext" | "lyrics" | "about";

function FullPlayer() {
  const player = usePlayer();
  const lib = useLibrarySafe();
  const { look, accentHex } = useContext(LookContext);
  const [tab, setTab] = useState<RailTab>("upnext");
  const current = player.current;
  const lyricsScrollRef = useRef<HTMLDivElement>(null);

  const lyrics = useQuery({
    queryKey: ["lyrics", current?.videoId],
    queryFn: () =>
      current
        ? api.getLyrics({
            title: current.title,
            artist: current.artist,
            durationSec: current.durationSec,
          })
        : Promise.resolve({ found: false, lines: [], plain: "" }),
    enabled: !!current,
    staleTime: 60 * 60 * 1000,
  });

  if (!current) return null;
  const liked = lib?.likedIds.has(current.videoId) ?? false;
  const lines = lyrics.data?.lines ?? [];
  const activeLine = lines.reduce((acc, line, i) => {
    return line.timeSec <= player.currentTime ? i : acc;
  }, -1);
  const motion =
    SEEK_MOTIONS.find((m) => m.id === look.seekMotion) ?? SEEK_MOTIONS[2]!;
  // Kairos transport shapes (ControlStyle): the step/shuffle/repeat buttons
  // change dress, the play disc stays a disc.
  const stepStyle: CSSProperties =
    look.controls === "ROUNDED"
      ? { borderRadius: 14, background: "rgba(255,255,255,0.08)" }
      : look.controls === "CIRCLE"
        ? { borderRadius: "50%", background: "rgba(255,255,255,0.08)" }
        : look.controls === "OUTLINE"
          ? {
              borderRadius: "50%",
              border: "1px solid var(--hairline-soft)",
              background: "transparent",
            }
          : { borderRadius: "50%", background: "transparent" };

  return (
    <div
      className="kairos-stage kairos-player fixed inset-0 z-50 overflow-y-auto lg:overflow-hidden"
      style={
        {
          background: `radial-gradient(1100px 600px at 22% 30%, rgba(${player.tint},0.28), transparent 65%), radial-gradient(800px 500px at 85% 90%, rgba(${player.tint},0.14), transparent 60%), #0a0a0b`,
          "--tint": player.tint,
        } as CSSProperties
      }
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing: ${current.title} by ${current.artist}`}
    >
      {/* Player backdrop, per the Look background mode */}
      {look.background === "BLUR" ? (
        <img
          src={current.thumb}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ filter: "blur(90px) saturate(1.4)", opacity: 0.22 }}
        />
      ) : look.background === "ARTWORK" || look.background === "IMAGE" ? (
        <img
          src={current.thumb}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ opacity: look.background === "IMAGE" ? 0.3 : 0.16 }}
        />
      ) : null}
      <div className="relative flex h-full flex-col">
        {/* Stage top bar */}
        <div className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-8">
          <button
            type="button"
            aria-label="Close full player"
            onClick={() => player.setExpanded(false)}
            className="flex items-center justify-center"
            style={{
              width: 42,
              height: 42,
              borderRadius: "50%",
              background: "rgba(255,255,255,0.08)",
            }}
          >
            <I.ChevronDown size={20} />
          </button>
          <div className="text-center">
            <p
              className="text-[11px] font-semibold uppercase tracking-widest"
              style={{ color: "var(--dim)" }}
            >
              Now playing
            </p>
            <p className="max-w-[40vw] truncate text-sm font-medium">
              {current.album || "YouTube Music"}
            </p>
          </div>
          <div
            className="flex items-center gap-1 rounded-full p-1"
            style={{ background: "rgba(255,255,255,0.08)" }}
            role="group"
            aria-label="Stage view"
          >
            <button
              type="button"
              aria-pressed={player.videoMode}
              onClick={() => player.setVideoMode(true)}
              className="flex items-center gap-1.5 px-3 text-xs font-medium"
              style={{
                borderRadius: 999,
                height: 32,
                background: player.videoMode ? "var(--ink)" : undefined,
                color: player.videoMode ? "var(--ink-fg)" : "var(--dim)",
              }}
            >
              <I.Monitor size={14} /> Video
            </button>
            <button
              type="button"
              aria-pressed={!player.videoMode}
              onClick={() => player.setVideoMode(false)}
              className="flex items-center gap-1.5 px-3 text-xs font-medium"
              style={{
                borderRadius: 999,
                height: 32,
                background: !player.videoMode ? "var(--ink)" : undefined,
                color: !player.videoMode ? "var(--ink-fg)" : "var(--dim)",
              }}
            >
              <I.Library size={14} /> Artwork
            </button>
          </div>
        </div>

        {/* Stage body */}
        <div
          className="flex min-h-0 flex-1 flex-col gap-8 px-4 pb-6 sm:px-8 lg:flex-row lg:gap-12"
          style={{
            paddingLeft: "var(--stage-video-left)",
            paddingRight: "var(--stage-video-left)",
          }}
        >
          {/* Left: stage + controls */}
          <div
            className="flex shrink-0 flex-col"
            style={{ width: "var(--stage-video-width)" }}
          >
            {player.videoMode ? (
              <div
                style={{ width: "100%", aspectRatio: "16 / 9" }}
                aria-hidden="true"
              />
            ) : (
              <div
                className="flex items-center justify-center"
                style={{ width: "100%", aspectRatio: "16 / 9" }}
              >
                <img
                  src={current.thumb}
                  alt={`Artwork for ${current.title}`}
                  className="kairos-coverplay h-full object-contain"
                  style={{
                    maxWidth: "min(100%, 46vh)",
                    aspectRatio: "1 / 1",
                    borderRadius: 12,
                    transform: player.playing ? "scale(1)" : "scale(0.94)",
                    boxShadow: player.playing
                      ? `0 24px 70px rgba(0,0,0,0.55), 0 18px 60px rgba(${player.tint},0.35)`
                      : "0 24px 70px rgba(0,0,0,0.55)",
                  }}
                />
              </div>
            )}

            <div className="mt-5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-display text-2xl font-bold sm:text-3xl">
                  {current.title}
                </h2>
                <p
                  className="mt-0.5 truncate text-base"
                  style={{ color: "var(--dim)" }}
                >
                  {current.artist}
                  {current.album ? ` • ${current.album}` : ""}
                </p>
                {player.viaEmbed ? (
                  <p
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--accent)" }}
                  >
                    Playing via YouTube embed — the audio proxy was blocked
                    for this song
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={liked ? `Unlike ${current.title}` : `Like ${current.title}`}
                aria-pressed={liked}
                onClick={() => lib?.toggleLike(current)}
                className="shrink-0 p-2"
                style={{
                  color: liked ? "var(--accent)" : "var(--dim)",
                  minHeight: 44,
                  minWidth: 44,
                }}
              >
                <I.Heart size={24} filled={liked} />
              </button>
            </div>

            <div className="kairos-seekwrap mt-4">
              <KairosSeekBar
                styleId={look.seekStyle}
                accent={accentHex}
                seed={seedFromString(current.videoId)}
                duration={player.duration}
                value={player.currentTime}
                playing={player.playing}
                animate
                motionSpeed={motion.speed}
                motionAmp={motion.amp}
                reactive={look.seekMotion === "REACTIVE"}
                seekSync={look.seekSync}
                knob={look.knob}
                knobScale={look.knobScale}
                edgeStyle={look.edgeStyle}
                edgeDp={look.edgeDp}
                outlineStyle={look.outlineStyle}
                heightDp={Math.min(look.seekHeightDp, 72)}
                onSeek={player.seek}
                onScrub={() => undefined}
                ariaLabel="Seek"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs tabular-nums" style={{ color: "var(--dim)" }}>
                <span>{fmtTime(player.currentTime)}</span>
                <span>
                  {SEEK_STYLES.find((x) => x.id === look.seekStyle)?.label ?? "Scene"} · {fmtTime(player.duration)}
                </span>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-center gap-3 sm:gap-5">
              <button
                type="button"
                aria-label="Shuffle"
                aria-pressed={player.shuffle}
                onClick={player.toggleShuffle}
                className="p-2.5"
                style={{
                  ...stepStyle,
                  color: player.shuffle ? "rgb(var(--tint))" : "var(--dim)",
                  minHeight: 44,
                  minWidth: 44,
                }}
              >
                <I.Shuffle size={21} />
              </button>
              <button
                type="button"
                aria-label="Previous track"
                onClick={() => player.prev()}
                className="p-2.5"
                style={{ ...stepStyle, minHeight: 48, minWidth: 48 }}
              >
                <I.Prev size={28} />
              </button>
              <button
                type="button"
                aria-label={player.playing ? "Pause" : "Play"}
                onClick={player.togglePlay}
                className="flex items-center justify-center"
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: "50%",
                  background: "var(--ink)",
                  color: "var(--ink-fg)",
                  boxShadow: "0 10px 34px rgba(0,0,0,0.5)",
                }}
              >
                {player.playing ? <I.Pause size={28} /> : <I.Play size={28} />}
              </button>
              <button
                type="button"
                aria-label="Next track"
                onClick={() => player.next()}
                className="p-2.5"
                style={{ ...stepStyle, minHeight: 48, minWidth: 48 }}
              >
                <I.Next size={28} />
              </button>
              <button
                type="button"
                aria-label={`Repeat: ${player.repeat}`}
                aria-pressed={player.repeat !== "off"}
                onClick={player.cycleRepeat}
                className="p-2.5"
                style={{
                  ...stepStyle,
                  color:
                    player.repeat !== "off" ? "rgb(var(--tint))" : "var(--dim)",
                  minHeight: 44,
                  minWidth: 44,
                }}
              >
                <I.Repeat size={21} one={player.repeat === "one"} />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-center gap-2">
              <button
                type="button"
                aria-label={player.muted ? "Unmute" : "Mute"}
                onClick={player.toggleMute}
                className="p-2"
                style={{ color: "var(--dim)", minHeight: 40, minWidth: 40 }}
              >
                <I.Volume size={19} muted={player.muted} />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={player.muted ? 0 : player.volume}
                onChange={(e) => player.setVolumeLevel(Number(e.target.value))}
                aria-label="Volume"
                className="vol kairos-volume w-40"
                style={{
                  minHeight: 0,
                  background: `linear-gradient(90deg, var(--text) ${player.muted ? 0 : player.volume}%, var(--line) ${player.muted ? 0 : player.volume}%)`,
                }}
              />
              <span
                className="text-xs tabular-nums"
                style={{ color: "var(--dim)" }}
              >
                {player.muted ? 0 : player.volume}%
              </span>
            </div>
            {player.loading && !player.playerError ? (
              <p
                role="status"
                className="mt-3 text-center text-sm"
                style={{ color: "var(--dim)" }}
              >
                Fetching the audio — first play takes a few seconds…
              </p>
            ) : null}
            {player.playerError ? (
              <div
                role="alert"
                className="mt-3 flex items-center justify-center gap-2"
              >
                <p className="min-w-0 text-center text-sm">
                  {player.playerError}
                </p>
                <button
                  type="button"
                  onClick={player.retryPlayback}
                  className="kairos-press-sm shrink-0 px-3 text-sm font-semibold"
                  style={{
                    borderRadius: 999,
                    background: "var(--ink)",
                    color: "var(--ink-fg)",
                    minHeight: 32,
                  }}
                >
                  Retry
                </button>
                {player.queue.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => player.next()}
                    className="kairos-press-sm shrink-0 px-3 text-sm font-semibold"
                    style={{
                      borderRadius: 999,
                      border: "1px solid var(--hairline-soft)",
                      minHeight: 32,
                    }}
                  >
                    Next track
                  </button>
                ) : null}
              </div>
            ) : null}
            <p
              className="mt-3 hidden text-center text-xs lg:block"
              style={{ color: "var(--dim)" }}
            >
              Space play / pause · M mute · Esc close
            </p>
          </div>

          {/* Right: flat rail */}
          <div
            className="flex min-h-0 flex-1 flex-col"
            style={{
              borderLeft: "1px solid rgba(255,255,255,0.09)",
              paddingLeft: "1.5rem",
            }}
          >
            <div
              className="flex shrink-0 gap-6"
              role="tablist"
              aria-label="Player panels"
              style={{ borderBottom: "1px solid rgba(255,255,255,0.09)" }}
            >
              {(
                [
                  ["upnext", "Up Next"],
                  ["lyrics", "Lyrics"],
                  ["about", "About"],
                ] as [RailTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className="pb-2.5 text-sm font-semibold"
                  style={{
                    color: tab === id ? "var(--text)" : "var(--dim)",
                    borderBottom:
                      tab === id
                        ? "2px solid rgb(var(--tint))"
                        : "2px solid transparent",
                    minHeight: 40,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="pane-scroll min-h-0 flex-1 overflow-y-auto py-3">
              {tab === "upnext" ? (
                <div>
                  {player.queue.map((t, i) => (
                    <div
                      key={`${t.videoId}-${i}`}
                      className="group flex items-center gap-3 px-2 py-1.5"
                      style={{
                        borderRadius: 8,
                        background:
                          i === player.index
                            ? "rgba(255,255,255,0.07)"
                            : undefined,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => player.playAt(i)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        style={{ minHeight: 44 }}
                        aria-label={`Play ${t.title} by ${t.artist}`}
                      >
                        <Thumb src={t.thumb} alt="" size={42} rounded={5} />
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate text-sm font-medium"
                            style={{
                              color:
                                i === player.index
                                  ? "rgb(var(--tint))"
                                  : "var(--text)",
                            }}
                          >
                            {t.title}
                          </span>
                          <span
                            className="block truncate text-xs"
                            style={{ color: "var(--dim)" }}
                          >
                            {t.artist}
                          </span>
                        </span>
                        <span
                          className="text-xs tabular-nums"
                          style={{ color: "var(--dim)" }}
                        >
                          {fmtTime(t.durationSec)}
                        </span>
                      </button>
                      {i !== player.index ? (
                        <button
                          type="button"
                          aria-label={`Remove ${t.title} from queue`}
                          onClick={() => player.removeAt(i)}
                          className="p-1.5 opacity-0 group-hover:opacity-100"
                          style={{ color: "var(--dim)", minHeight: 32, minWidth: 32 }}
                        >
                          <I.X size={14} />
                        </button>
                      ) : (
                        <span
                          className="live-dot px-1 text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: "rgb(var(--tint))" }}
                        >
                          Playing
                        </span>
                      )}
                    </div>
                  ))}
                  {player.radioLoading ? (
                    <p className="px-2 py-3 text-sm" style={{ color: "var(--dim)" }}>
                      <I.Radio size={14} /> Finding more like this…
                    </p>
                  ) : null}
                  <p className="px-2 pt-3 text-xs" style={{ color: "var(--dim)" }}>
                    When the queue runs out, YouTube's own Up Next suggestions
                    keep the music going — anonymously.
                  </p>
                </div>
              ) : null}

              {tab === "lyrics" ? (
                <div ref={lyricsScrollRef}>
                  {lyrics.isPending ? (
                    <p className="text-sm" style={{ color: "var(--dim)" }}>
                      Looking up lyrics…
                    </p>
                  ) : !lyrics.data?.found ? (
                    <p className="text-sm" style={{ color: "var(--dim)" }}>
                      No lyrics found for this track on LRCLIB.
                    </p>
                  ) : lines.length > 0 ? (
                    lines.map((line, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => player.seek(line.timeSec)}
                        className="block w-full px-1 py-1 text-left text-base leading-relaxed"
                        style={{
                          minHeight: 0,
                          color:
                            i === activeLine
                              ? "var(--text)"
                              : "rgba(255,255,255,0.38)",
                          fontWeight: i === activeLine ? 600 : 400,
                        }}
                        aria-label={`Seek to lyric: ${line.text}`}
                      >
                        {line.text || "♪"}
                      </button>
                    ))
                  ) : (
                    <pre
                      className="whitespace-pre-wrap font-sans text-sm leading-relaxed"
                      style={{ color: "var(--dim)" }}
                    >
                      {lyrics.data.plain}
                    </pre>
                  )}
                  <p className="pt-4 text-xs" style={{ color: "var(--dim)" }}>
                    Lyrics via LRCLIB.
                  </p>
                </div>
              ) : null}

              {tab === "about" ? (
                <dl className="space-y-4 text-sm">
                  <div>
                    <dt style={{ color: "var(--dim)" }}>Title</dt>
                    <dd className="mt-0.5 font-medium">{current.title}</dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dim)" }}>Artist</dt>
                    <dd className="mt-0.5 font-medium">
                      {current.artist || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dim)" }}>Album</dt>
                    <dd className="mt-0.5 font-medium">
                      {current.album || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dim)" }}>Duration</dt>
                    <dd className="mt-0.5 font-medium">
                      {fmtTime(player.duration || current.durationSec)}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dim)" }}>Playback</dt>
                    <dd className="mt-0.5" style={{ color: "var(--dim)" }}>
                      Streamed through YouTube's privacy-enhanced embed
                      (youtube-nocookie) — no account, no sign-in, no tracking
                      cookies. Catalogue data comes from the anonymous
                      InnerTube API.
                    </dd>
                  </div>
                  <div>
                    <a
                      href={`https://www.youtube.com/watch?v=${current.videoId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium underline underline-offset-4"
                      style={{ color: "rgb(var(--tint))" }}
                    >
                      Watch on YouTube
                    </a>
                  </div>
                </dl>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
