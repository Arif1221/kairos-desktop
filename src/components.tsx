import {
createContext,
useContext,
useRef,
useState,
type ReactNode,
} from "react";
import { cardToTrack, fmtTime, type CardItem, type Shelf, type Track } from "./model";
import { usePlayer } from "./player";

// ---------------------------------------------------------------------------
// Library context (provided by App; rows and cards consume it)
// ---------------------------------------------------------------------------

export interface LibraryApi {
  likedIds: Set<string>;
  playlists: { id: number; name: string; count: number }[];
  toggleLike: (track: Track) => void;
  addToPlaylist: (playlistId: number, track: Track) => void;
  createPlaylist: (name: string) => Promise<number | null>;
  openBrowse: (browseId: string, seed?: CardItem) => void;
}

export const LibraryContext = createContext<LibraryApi | null>(null);

export function useLibrary(): LibraryApi {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary outside provider");
  return ctx;
}

// ---------------------------------------------------------------------------
// Icons (inline SVG, currentColor)
// ---------------------------------------------------------------------------

function Svg({
  children,
  size = 20,
}: {
  children: ReactNode;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const I = {
  Play: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.02 1.02 0 0 0 0-1.76L9.56 4.26A1.02 1.02 0 0 0 8 5.14Z" />
    </Svg>
  ),
  Pause: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M7 5a1 1 0 0 1 1 1v12a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1Zm10 0a1 1 0 0 1 1 1v12a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1Z" />
    </Svg>
  ),
  Next: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M6.7 5.9v12.2c0 .83.92 1.33 1.63.89l9.34-6.1a1.04 1.04 0 0 0 0-1.78L8.33 5a1.04 1.04 0 0 0-1.63.9Z" />
      <rect x="17.5" y="5" width="2" height="14" rx="1" transform="translate(37 24) rotate(180)" />
    </Svg>
  ),
  Prev: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M17.3 5.9v12.2c0 .83-.92 1.33-1.63.89l-9.34-6.1a1.04 1.04 0 0 1 0-1.78L15.67 5a1.04 1.04 0 0 1 1.63.9Z" />
      <rect x="4.5" y="5" width="2" height="14" rx="1" />
    </Svg>
  ),
  Heart: ({ size, filled }: { size?: number; filled?: boolean }) =>
    filled ? (
      <Svg size={size}>
        <path d="M12 21s-7.5-4.9-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4c.9-1.3 2.3-2.4 4.3-2.4 3.4 0 5.3 3.6 3.7 6.7C19.5 16.1 12 21 12 21Z" transform="scale(0.92) translate(1 0)" />
      </Svg>
    ) : (
      <Svg size={size}>
        <path d="M12 20.7C6 16.9 3 13.6 3 10.2 3 7.2 5.2 5 8 5c1.7 0 3.2.8 4 2.1C12.8 5.8 14.3 5 16 5c2.8 0 5 2.2 5 5.2 0 3.4-3 6.7-9 10.5Zm0-2.2c5-3.3 7.5-6 7.5-8.3C19.5 8 18 6.5 16.1 6.5c-1.5 0-3 .9-4.1 2.6C10.9 7.4 9.4 6.5 7.9 6.5 6 6.5 4.5 8 4.5 10.2c0 2.3 2.5 5 7.5 8.3Z" />
      </Svg>
    ),
  Plus: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M11 5a1 1 0 0 1 2 0v6h6a1 1 0 1 1 0 2h-6v6a1 1 0 1 1-2 0v-6H5a1 1 0 1 1 0-2h6V5Z" />
    </Svg>
  ),
  Shuffle: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M16.6 3.3a1 1 0 0 1 1.4 0l3 3a1 1 0 0 1 0 1.4l-3 3a1 1 0 1 1-1.4-1.4l1.3-1.3H14c-1.9 0-3 .7-4.2 2.5L7.6 13.7C5.9 16.3 4.3 17.5 2 17.5a1 1 0 1 1 0-2c1.9 0 3-.7 4.2-2.5l2.2-3.2C10.1 7.2 11.7 6 14 6h3.9L16.6 4.7a1 1 0 0 1 0-1.4ZM14 12.5h3.9l-1.3-1.3a1 1 0 1 1 1.4-1.4l3 3a1 1 0 0 1 0 1.4l-3 3a1 1 0 1 1-1.4-1.4l1.3-1.3H14c-1.2 0-2.2-.3-3.1-.8l1.5-2.2c.5.3 1 .5 1.6.5ZM6.3 10.2 5 12.1c-.9 1.2-1.8 1.9-3 1.9a1 1 0 1 0 0 2c2.3 0 3.9-1.2 5.6-3.8l1.6-2.4a8.3 8.3 0 0 1-1.9-1.6Z" transform="scale(0.96)" />
    </Svg>
  ),
  Repeat: ({ size, one }: { size?: number; one?: boolean }) => (
    <Svg size={size}>
      <path d="M17.3 3.3a1 1 0 0 1 1.4 0l3 3a1 1 0 0 1 0 1.4l-3 3a1 1 0 1 1-1.4-1.4L18.6 8H7a4 4 0 0 0-4 4v1a1 1 0 1 1-2 0v-1a6 6 0 0 1 6-6h11.6L17.3 4.7a1 1 0 0 1 0-1.4ZM6.7 20.7a1 1 0 0 1-1.4 0l-3-3a1 1 0 0 1 0-1.4l3-3a1 1 0 1 1 1.4 1.4L5.4 16H17a4 4 0 0 0 4-4v-1a1 1 0 1 1 2 0v1a6 6 0 0 1-6 6H5.4l1.3 1.3a1 1 0 0 1 0 1.4Z" transform="scale(0.92) translate(1 1)" />
      {one ? <circle cx="12" cy="12" r="2.2" fill="var(--bg)" /> : null}
    </Svg>
  ),
  Volume: ({ size, muted }: { size?: number; muted?: boolean }) => (
    <Svg size={size}>
      <path d="M4 9.5A1.5 1.5 0 0 1 5.5 8H8l4.6-4.1A1 1 0 0 1 14.3 4.6v14.8a1 1 0 0 1-1.7.7L8 16H5.5A1.5 1.5 0 0 1 4 14.5v-5Z" />
      {muted ? (
        <path d="M16.6 9.4a1 1 0 0 1 1.4 0l4.2 4.2a1 1 0 1 1-1.4 1.4l-4.2-4.2a1 1 0 0 1 0-1.4Z" />
      ) : (
        <path d="M17.5 8.2a5 5 0 0 1 0 7.6 1 1 0 1 1-1.4-1.4 3 3 0 0 0 0-4.8 1 1 0 1 1 1.4-1.4Z" />
      )}
    </Svg>
  ),
  Search: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M10.5 3a7.5 7.5 0 1 0 4.6 13.5l4 4a1 1 0 1 0 1.4-1.4l-4-4A7.5 7.5 0 0 0 10.5 3Zm-5.5 7.5a5.5 5.5 0 1 1 11 0 5.5 5.5 0 0 1-11 0Z" />
    </Svg>
  ),
  Home: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M12 3.6 2.8 11a1 1 0 1 0 1.3 1.5L5 11.7V20a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-5h2v5a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-8.3l.9.8A1 1 0 1 0 21.2 11L12 3.6Z" />
    </Svg>
  ),
  Compass: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.7 5.3-1.9 5.5a1 1 0 0 1-.6.6l-5.5 1.9a1 1 0 0 1-1.3-1.3l1.9-5.5a1 1 0 0 1 .6-.6l5.5-1.9a1 1 0 0 1 1.3 1.3Z" />
    </Svg>
  ),
  Library: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M5 3a1 1 0 0 1 1 1v16a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1Zm4 0h7a3 3 0 0 1 3 3v14a1 1 0 0 1-1.7.7L15 18.4l-2.3 2.3A1 1 0 0 1 11 20V6a2 2 0 0 0-2-2Z" transform="scale(0.95) translate(0.5 0.5)" />
    </Svg>
  ),
  ChevronDown: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M5.3 8.3a1 1 0 0 1 1.4 0L12 13.6l5.3-5.3a1 1 0 1 1 1.4 1.4l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.4Z" />
    </Svg>
  ),
  X: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M6.4 5a1 1 0 0 0-1.4 1.4L10.6 12 5 17.6A1 1 0 1 0 6.4 19L12 13.4l5.6 5.6a1 1 0 1 0 1.4-1.4L13.4 12 19 6.4A1 1 0 1 0 17.6 5L12 10.6 6.4 5Z" />
    </Svg>
  ),
  Trash: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M9 3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1h4a1 1 0 1 1 0 2h-.6l-.9 14.1A3 3 0 0 1 14.5 22h-5a3 3 0 0 1-3-2.9L5.6 5H5a1 1 0 1 1 0-2h4Zm1 2h4V4h-4v1Z" transform="scale(0.94) translate(0.7 0.7)" />
    </Svg>
  ),
  Radio: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-4.2 1.6a6 6 0 0 0 0 .8 1 1 0 1 1-1.8.8 8 8 0 0 1 0-2.4 1 1 0 1 1 1.8.8Zm8.4 0a1 1 0 1 1 1.8-.8 8 8 0 0 1 0 2.4 1 1 0 1 1-1.8-.8 6 6 0 0 0 0-.8ZM4.6 8.4a10.5 10.5 0 0 0 0 7.2 1 1 0 1 1-1.7 1A12.5 12.5 0 0 1 2.9 7.4a1 1 0 1 1 1.7 1Zm14.8 0a1 1 0 1 1 1.7-1 12.5 12.5 0 0 1 0 9.2 1 1 0 1 1-1.7-1 10.5 10.5 0 0 0 0-7.2Z" />
    </Svg>
  ),
  Monitor: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6v2h3a1 1 0 1 1 0 2H8a1 1 0 1 1 0-2h3v-2H5a2 2 0 0 1-2-2V5Zm7 3.2v5.6c0 .8.9 1.3 1.6.9l4.3-2.8a1 1 0 0 0 0-1.8L11.6 7.3A1 1 0 0 0 10 8.2Z" />
    </Svg>
  ),
  List: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M3 6a1 1 0 0 1 1-1h16a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1Zm0 6a1 1 0 0 1 1-1h16a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1Zm0 6a1 1 0 0 1 1-1h10a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1Z" />
    </Svg>
  ),
  Clock: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 5a1 1 0 1 0-2 0v5.2c0 .3.1.5.3.7l3.5 2.6a1 1 0 1 0 1.2-1.6l-3-2.3V7Z" />
    </Svg>
  ),
  Expand: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M4 4a1 1 0 0 1 1-1h5a1 1 0 1 1 0 2H6.4l4.3 4.3a1 1 0 1 1-1.4 1.4L5 6.4V10a1 1 0 1 1-2 0V5a1 1 0 0 1 1-1Zm15 0a1 1 0 0 1 1 1v5a1 1 0 1 1-2 0V6.4l-4.3 4.3a1 1 0 1 1-1.4-1.4L17.6 5H14a1 1 0 1 1 0-2h5ZM5 18.6l4.3-4.3a1 1 0 0 1 1.4 1.4L6.4 20H10a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1v-5a1 1 0 1 1 2 0v2.6Zm13 0V16a1 1 0 1 1 2 0v5a1 1 0 0 1-1 1h-5a1 1 0 1 1 0-2h3.6l-4.3-4.3a1 1 0 1 1 1.4-1.4l4.3 4.3Z" transform="scale(0.94) translate(0.7 0.7)" />
    </Svg>
  ),
  Sliders: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M4 7a1 1 0 0 1 1-1h3.2a3 3 0 0 1 5.6 0H19a1 1 0 1 1 0 2h-5.2a3 3 0 0 1-5.6 0H5a1 1 0 0 1-1-1Zm7 1.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4 12a1 1 0 0 1 1-1h10.2a3 3 0 0 1 5.6 0H22v2h-1.2a3 3 0 0 1-5.6 0H5a1 1 0 0 1-1-1Zm14 1.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4 17a1 1 0 0 1 1-1h3.2a3 3 0 0 1 5.6 0H19a1 1 0 1 1 0 2h-5.2a3 3 0 0 1-5.6 0H5a1 1 0 0 1-1-1Zm7 1.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" transform="scale(0.92) translate(1 1)" />
    </Svg>
  ),
  Check: ({ size }: { size?: number }) => (
    <Svg size={size}>
      <path d="M20.7 5.3a1 1 0 0 1 0 1.4l-11 11a1 1 0 0 1-1.4 0l-5-5a1 1 0 1 1 1.4-1.4L9 15.6l10.3-10.3a1 1 0 0 1 1.4 0Z" />
    </Svg>
  ),
};

// ---------------------------------------------------------------------------
// Artwork
// ---------------------------------------------------------------------------

export function Thumb({
  src,
  alt,
  size,
  rounded = 8,
}: {
  src: string;
  alt: string;
  size: number;
  rounded?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: rounded,
          background: "var(--surface-2)",
          flexShrink: 0,
        }}
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{
        width: size,
        height: size,
        borderRadius: rounded,
        objectFit: "cover",
        flexShrink: 0,
        background: "var(--surface-2)",
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Track row with like + add-to-playlist menu
// ---------------------------------------------------------------------------

export function TrackRow({
  track,
  queueTracks,
  queueIndex,
  showAlbum = true,
  onRemove,
  dim = false,
}: {
  track: Track;
  queueTracks?: Track[];
  queueIndex?: number;
  showAlbum?: boolean;
  onRemove?: () => void;
  dim?: boolean;
}) {
  const player = usePlayer();
  const lib = useLibrary();
  const [menuOpen, setMenuOpen] = useState(false);
  const active = player.current?.videoId === track.videoId;
  const liked = lib.likedIds.has(track.videoId);

  const play = () => {
    if (queueTracks && queueIndex != null) {
      player.playTracks(queueTracks, queueIndex, queueTracks.length === 1);
    } else {
      player.playTrack(track);
    }
  };

  return (
    <div
      className="group relative flex items-center gap-3 px-3 py-2"
      style={{
        borderRadius: 16,
        background: active
          ? "color-mix(in srgb, rgb(var(--tint)) 13%, transparent)"
          : undefined,
        opacity: dim ? 0.55 : 1,
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = "var(--hover)";
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = "";
      }}
    >
      <button
        type="button"
        onClick={play}
        aria-label={`Play ${track.title} by ${track.artist}`}
        className="relative shrink-0"
        style={{ minHeight: 0 }}
      >
        <Thumb src={track.thumb} alt="" size={48} rounded={6} />
        <span
          className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100"
          style={{
            background: "rgba(0,0,0,0.45)",
            borderRadius: 6,
            color: "#fff",
            opacity: active && player.playing ? 1 : undefined,
          }}
        >
          {active && player.playing ? <I.Pause size={18} /> : <I.Play size={18} />}
        </span>
      </button>
      <button
        type="button"
        onClick={play}
        className="min-w-0 flex-1 text-left"
        style={{ minHeight: 0 }}
        aria-label={`Play ${track.title}`}
      >
        <span
          className="block truncate text-sm font-medium"
          style={{ color: active ? "var(--accent)" : "var(--text)" }}
        >
          {track.title}
        </span>
        <span className="block truncate text-xs" style={{ color: "var(--dim)" }}>
          {track.artist}
          {showAlbum && track.album ? ` • ${track.album}` : ""}
        </span>
      </button>
      <span
        className="hidden shrink-0 text-xs tabular-nums sm:block"
        style={{ color: "var(--dim)" }}
      >
        {fmtTime(track.durationSec)}
      </span>
      <button
        type="button"
        aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
        onClick={() => lib.toggleLike(track)}
        className="shrink-0 p-2"
        style={{
          color: liked ? "var(--accent)" : "var(--dim)",
          minHeight: 36,
          minWidth: 36,
        }}
      >
        <I.Heart size={18} filled={liked} />
      </button>
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={`Add ${track.title} to a playlist`}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
          className="p-2"
          style={{ color: "var(--dim)", minHeight: 36, minWidth: 36 }}
        >
          <I.Plus size={18} />
        </button>
        {menuOpen ? (
          <>
            <button
              type="button"
              aria-label="Close playlist menu"
              className="fixed inset-0 z-30 cursor-default"
              style={{ minHeight: 0 }}
              onClick={() => setMenuOpen(false)}
            />
            <div
              className="absolute right-0 z-40 w-56 py-1.5"
              style={{
                top: "100%",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: 10,
                boxShadow: "0 16px 48px rgba(0,0,0,0.5)",
              }}
              role="menu"
              aria-label="Playlists"
            >
              <p
                className="px-3 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--dim)" }}
              >
                Add to playlist
              </p>
              {lib.playlists.length === 0 ? (
                <p className="px-3 py-2 text-sm" style={{ color: "var(--dim)" }}>
                  No playlists yet — create one in Library.
                </p>
              ) : (
                lib.playlists.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitem"
                    className="block w-full truncate px-3 py-2 text-left text-sm"
                    style={{ minHeight: 36 }}
                    onClick={() => {
                      lib.addToPlaylist(p.id, track);
                      setMenuOpen(false);
                    }}
                  >
                    {p.name}
                    <span style={{ color: "var(--dim)" }}> · {p.count}</span>
                  </button>
                ))
              )}
              {onRemove ? (
                <button
                  type="button"
                  role="menuitem"
                  className="block w-full px-3 py-2 text-left text-sm"
                  style={{ minHeight: 36, color: "var(--accent)" }}
                  onClick={() => {
                    onRemove();
                    setMenuOpen(false);
                  }}
                >
                  Remove from this playlist
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shelf card
// ---------------------------------------------------------------------------

export function ShelfCard({
  item,
  shelfTracks,
  shelfIndex,
}: {
  item: CardItem;
  shelfTracks?: Track[];
  shelfIndex?: number;
}) {
  const player = usePlayer();
  const lib = useLibrary();
  const track = cardToTrack(item);
  const width = item.wide ? 264 : 168;

  const open = () => {
    if (track) {
      if (shelfTracks && shelfIndex != null) {
        player.playTracks(shelfTracks, shelfIndex, shelfTracks.length === 1);
      } else {
        player.playTrack(track);
      }
    } else if (item.browseId) {
      lib.openBrowse(item.browseId, item);
    }
  };

  return (
    <div style={{ width, flexShrink: 0, scrollSnapAlign: "start" }}>
      <button
        type="button"
        onClick={open}
        aria-label={
          track
            ? `Play ${item.title} by ${item.artist}`
            : `Open ${item.title}`
        }
        className="group relative block w-full"
        style={{ minHeight: 0 }}
      >
        <Thumb
          src={item.thumb}
          alt=""
          size={width}
          rounded={item.kind === "artist" ? width / 2 : 18}
        />
        {track ? (
          <span
            className="kairos-press absolute bottom-2 right-2 flex items-center justify-center opacity-0 group-hover:opacity-100"
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "var(--ink)",
              color: "var(--ink-fg)",
              boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
            }}
          >
            <I.Play size={18} />
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={open}
        className="mt-2 block w-full text-left"
        style={{ minHeight: 0 }}
        aria-label={`Open ${item.title}`}
      >
        <span className="block truncate text-sm font-medium">{item.title}</span>
        <span
          className="block truncate text-xs"
          style={{ color: "var(--dim)" }}
        >
          {item.kind === "song" || item.kind === "video"
            ? item.artist
            : item.subtitle || item.kind}
        </span>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shelf (carousel of cards, or two-column rows for track lists)
// ---------------------------------------------------------------------------

export function ShelfView({
  shelf,
  variant,
}: {
  shelf: Shelf;
  variant: "cards" | "rows";
}) {
  const tracks = shelf.items
    .map(cardToTrack)
    .filter((t): t is Track => t != null);
  if (shelf.items.length === 0) return null;

  return (
    <section className="mt-8">
      <div className="mb-3 px-1">
        {shelf.strapline ? (
          <p
            className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: "var(--dim)" }}
          >
            {shelf.strapline}
          </p>
        ) : null}
        <h2 className="font-display text-xl font-semibold sm:text-2xl">
          {shelf.title}
        </h2>
      </div>
      {variant === "rows" ? (
        <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-2">
          {shelf.items.map((item, i) => {
            const t = cardToTrack(item);
            if (t) {
              const ti = tracks.findIndex((x) => x.videoId === t.videoId);
              return (
                <TrackRow
                  key={`${t.videoId}-${i}`}
                  track={t}
                  queueTracks={tracks}
                  queueIndex={ti >= 0 ? ti : undefined}
                />
              );
            }
            return (
              <div key={`${item.browseId ?? item.title}-${i}`} className="py-1">
                <ShelfCard item={item} />
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="flex gap-4 overflow-x-auto pb-2"
          style={{ scrollSnapType: "x proximity", scrollbarWidth: "thin" }}
        >
          {shelf.items.map((item, i) => {
            const t = cardToTrack(item);
            const ti = t
              ? tracks.findIndex((x) => x.videoId === t.videoId)
              : -1;
            return (
              <ShelfCard
                key={`${item.videoId ?? item.browseId ?? item.title}-${i}`}
                item={item}
                shelfTracks={tracks}
                shelfIndex={ti >= 0 ? ti : undefined}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Seekbar: thin at rest, knob swells on hover/scrub, times at the ends,
// fill glides between playback ticks instead of stepping.
// ---------------------------------------------------------------------------

export function SeekBar({
  value,
  duration,
  onSeek,
  tinted = false,
}: {
  value: number;
  duration: number;
  onSeek: (sec: number) => void;
  tinted?: boolean;
}) {
  const [scrub, setScrub] = useState<number | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const shown = scrub ?? value;
  const pct = duration > 0 ? Math.min(100, (shown / duration) * 100) : 0;

  const posFromEvent = (clientX: number): number => {
    const el = barRef.current;
    if (!el || duration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * duration;
  };

  return (
    <div className="flex items-center gap-3">
      <span
        className="w-10 text-right text-xs tabular-nums"
        style={{ color: "var(--dim)" }}
      >
        {fmtTime(shown)}
      </span>
      <div
        ref={barRef}
        role="slider"
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${fmtTime(shown)} of ${fmtTime(duration)}`}
        tabIndex={0}
        className="group relative flex-1 cursor-pointer py-2"
        style={{ minHeight: 36, touchAction: "none" }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          setScrub(posFromEvent(e.clientX));
        }}
        onPointerMove={(e) => {
          if (scrub != null) setScrub(posFromEvent(e.clientX));
        }}
        onPointerUp={(e) => {
          if (scrub != null) {
            onSeek(posFromEvent(e.clientX));
            setScrub(null);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") onSeek(Math.min(duration, value + 10));
          if (e.key === "ArrowLeft") onSeek(Math.max(0, value - 10));
        }}
      >
        <div
          className="relative w-full overflow-visible"
          style={{
            height: scrub != null ? 6 : 4,
            borderRadius: 999,
            background: "var(--line)",
            transition: "height 150ms ease",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              borderRadius: 999,
              background: tinted ? "rgb(var(--tint))" : "var(--accent)",
              transition: scrub != null ? "none" : "width 240ms linear",
            }}
          />
          <span
            className="absolute top-1/2"
            style={{
              left: `${pct}%`,
              width: scrub != null ? 16 : 12,
              height: scrub != null ? 16 : 12,
              borderRadius: "50%",
              background: "var(--text)",
              transform: "translate(-50%, -50%)",
              boxShadow: "0 1px 6px rgba(0,0,0,0.5)",
              opacity: scrub != null ? 1 : 0,
              transition: "opacity 150ms ease, width 150ms, height 150ms",
            }}
          />
        </div>
        {scrub != null ? (
          <span
            className="absolute -top-6 rounded px-1.5 py-0.5 text-xs tabular-nums"
            style={{
              left: `${pct}%`,
              transform: "translateX(-50%)",
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
            }}
          >
            {fmtTime(scrub)}
          </span>
        ) : null}
      </div>
      <span
        className="w-10 text-xs tabular-nums"
        style={{ color: "var(--dim)" }}
      >
        {fmtTime(duration)}
      </span>
    </div>
  );
}
