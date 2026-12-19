// Picks an accent colour from album art, like the Android app does.
//
// How: draw the cover tiny (32×32) on a canvas, then score each pixel by how
// colourful it is (saturation) and how usable (not too dark, not too light).
// The best-scoring colours are averaged. The image is fetched through Rust and
// drawn from a blob: URL, because a canvas refuses to read pixels from another
// site's image ("tainted canvas").

import { httpFetch } from "../lib/http";

export type RGB = [number, number, number];

const cache = new Map<string, RGB>();
const tones = new Map<string, RGB>();

/** The cover's overall colour (average of every pixel), once accentFrom has read it. */
export const toneOf = (url: string): RGB | null => tones.get(url) ?? null;

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** A softer, lighter version for washes behind the page. */
export function pastel(rgb: RGB, theme: "dark" | "light" | "black"): RGB {
  const [h, s, l] = rgbToHsl(rgb);
  return theme === "light" ? hslToRgb(h, Math.min(Math.max(s, 0.35), 0.75), Math.min(Math.max(l, 0.68), 0.82)) : hslToRgb(h, Math.min(Math.max(s, 0.35), 0.7), Math.min(Math.max(l, 0.28), 0.4));
}

/** Keeps the accent readable: bright enough on dark themes, dark enough on light. */
export function tune(rgb: RGB, theme: "dark" | "light" | "black"): RGB {
  const [h, s, l] = rgbToHsl(rgb);
  const sat = Math.max(s, 0.45);
  const light = theme === "light" ? Math.min(Math.max(l, 0.32), 0.45) : Math.min(Math.max(l, 0.58), 0.72);
  return hslToRgb(h, sat, light);
}

export async function accentFrom(url: string): Promise<RGB | null> {
  const hit = cache.get(url);
  if (hit) return hit;
  try {
    const res = await httpFetch(url);
    if (!res.ok) return null;
    const blobUrl = URL.createObjectURL(await res.blob());
    try {
      const img = new Image();
      img.src = blobUrl;
      await img.decode();
      const size = 32;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, size, size);
      const px = ctx.getImageData(0, 0, size, size).data;
      const scored: { rgb: RGB; score: number }[] = [];
      for (let i = 0; i < px.length; i += 4) {
        const rgb: RGB = [px[i], px[i + 1], px[i + 2]];
        const [, s, l] = rgbToHsl(rgb);
        // Saturation counts most; very dark or very light pixels count less.
        const score = s * (1 - Math.abs(l - 0.5) * 1.6);
        scored.push({ rgb, score });
      }
      scored.sort((a, b) => b.score - a.score);
      const top = scored.slice(0, Math.max(8, scored.length >> 4));
      const avg = top
        .reduce<RGB>((acc, p) => [acc[0] + p.rgb[0], acc[1] + p.rgb[1], acc[2] + p.rgb[2]], [0, 0, 0])
        .map((v) => Math.round(v / top.length)) as RGB;
      const all: RGB = [0, 0, 0];
      for (let i = 0; i < px.length; i += 4) {
        all[0] += px[i];
        all[1] += px[i + 1];
        all[2] += px[i + 2];
      }
      const n = px.length / 4;
      tones.set(url, all.map((v) => Math.round(v / n)) as RGB);
      cache.set(url, avg);
      return avg;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    return null;
  }
}
