export interface CardItem {
  kind: "song" | "video" | "album" | "artist" | "playlist" | "mood";
  videoId: string | null;
  browseId: string | null;
  title: string;
  subtitle: string;
  artist: string;
  album: string;
  thumb: string;
  durationSec: number | null;
  wide: boolean;
}

export interface Shelf {
  title: string;
  strapline: string;
  items: CardItem[];
}

export interface Library {
  likes: Track[];
  playlists: { id: number; name: string; count: number }[];
  history: Track[];
  saved: {
    browseId: string;
    kind: "album" | "artist" | "playlist";
    title: string;
    subtitle: string;
    thumb: string;
  }[];
}

export type LibraryTrack = Track;

export interface Track {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  thumb: string;
  durationSec: number | null;
}

export function cardToTrack(item: CardItem): Track | null {
  if (!item.videoId) return null;
  return {
    videoId: item.videoId,
    title: item.title,
    artist: item.artist,
    album: item.album,
    thumb: item.thumb,
    durationSec: item.durationSec,
  };
}

export function fmtTime(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

/** Extract a YouTube video id from a pasted link or bare id. */
export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /\/shorts\/([A-Za-z0-9_-]{11})/,
    /\/embed\/([A-Za-z0-9_-]{11})/,
    /\/live\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = p.exec(text);
    if (m?.[1]) return m[1];
  }
  return null;
}

/** Average colour of an image, darkened for use as a stage tint. */
export function extractTint(
  thumbUrl: string,
): Promise<{ r: number; g: number; b: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 8;
        canvas.height = 8;
        const cx = canvas.getContext("2d");
        if (!cx) return resolve(null);
        cx.drawImage(img, 0, 0, 8, 8);
        const data = cx.getImageData(0, 0, 8, 8).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] ?? 0;
          g += data[i + 1] ?? 0;
          b += data[i + 2] ?? 0;
          n++;
        }
        if (n === 0) return resolve(null);
        resolve({
          r: Math.round(r / n),
          g: Math.round(g / n),
          b: Math.round(b / n),
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = thumbUrl;
  });
}
