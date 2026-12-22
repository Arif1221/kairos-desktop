// Reads a cover once and gives what the look needs from it: an accent colour,
// the overall colour, and a small blurred copy for the background.
//
// Accent: draw the cover tiny (32×32) on a canvas, then score each pixel by how
// colourful it is (saturation) and how usable (not too dark, not too light).
// The best-scoring colours are averaged. The image is fetched through Rust and
// drawn from a blob: URL, because a canvas refuses to read pixels from another
// site's image ("tainted canvas").

import { httpFetch } from "../lib/http";

export type RGB = [number, number, number];
type Mode = "dark" | "light" | "black";
/** bright and dark: the lightest and darkest spots of the blurred copy, the hardest places to read text on. */
export type Cover = { accent: RGB; tone: RGB; blur: string; bright: RGB; dark: RGB };

const cache = new Map<string, Cover>();
const MAX_COVERS = 60;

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

// Grey covers have no real hue, so don't push colour into them.
const lift = (s: number, min: number) => (s < 0.08 ? s : Math.max(s, min));

/** A light version for buttons, so dark icons on them stay readable. */
export function pastel(rgb: RGB): RGB {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb(h, Math.min(lift(s, 0.35), 0.85), Math.min(Math.max(l, 0.68), 0.82));
}

function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export const mix = (a: RGB, b: RGB, share: number): RGB => a.map((v, k) => Math.round(v * share + b[k] * (1 - share))) as RGB;

/** The accent as text on this background: moves lighter or darker until it reads (4.5:1). */
export function tune(rgb: RGB, on: RGB, theme: Mode): RGB {
  const [h, s, l0] = rgbToHsl(rgb);
  const step = theme === "light" ? -0.03 : 0.03;
  let l = theme === "light" ? Math.min(l0, 0.45) : Math.max(l0, 0.58);
  let out = hslToRgb(h, lift(s, 0.45), l);
  while (contrast(out, on) < 4.5 && l > 0 && l < 1) {
    l = Math.min(1, Math.max(0, l + step));
    out = hslToRgb(h, lift(s, 0.45), l);
  }
  return out;
}

/** A deep version of the cover's colour that white text reads on, even with some of a bright cover showing through. */
export function deep(rgb: RGB): RGB {
  const [h, s, l0] = rgbToHsl(rgb);
  let l = Math.min(l0, 0.42);
  while (contrast([255, 255, 255], hslToRgb(h, Math.min(s, 0.75), l)) < 9 && l > 0) l -= 0.02;
  return hslToRgb(h, Math.min(s, 0.75), Math.max(l, 0));
}

/** The least of `over` (0 to 1) to lay on the cover so `text` reads on its hardest spot. */
export function cover(over: RGB, spot: RGB, text: RGB, least: number, ratio: number): number {
  let share = least;
  while (share < 1 && contrast(text, mix(over, spot, share)) < ratio) share += 0.02;
  return Math.min(share, 1);
}

export async function readCover(url: string, blur: number): Promise<Cover | null> {
  const key = `${blur}|${url}`;
  const hit = cache.get(key);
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
      // Blurred once here, then only stretched, so the background costs nothing while it's on screen.
      const soft = document.createElement("canvas");
      soft.width = soft.height = 256;
      const sctx = soft.getContext("2d");
      if (!sctx) return null;
      sctx.filter = `blur(${blur}px) saturate(1.25)`;
      const edge = blur * 2.5;
      sctx.drawImage(img, -edge, -edge, 256 + edge * 2, 256 + edge * 2); // bigger than the canvas, so the blur has no see-through edges
      const bp = sctx.getImageData(0, 0, 256, 256).data;
      let bright: RGB = [0, 0, 0];
      let dark: RGB = [255, 255, 255];
      for (let i = 0; i < bp.length; i += 64) {
        const c: RGB = [bp[i], bp[i + 1], bp[i + 2]];
        if (luminance(c) > luminance(bright)) bright = c;
        if (luminance(c) < luminance(dark)) dark = c;
      }
      const cover: Cover = { accent: avg, tone: all.map((v) => Math.round(v / n)) as RGB, blur: soft.toDataURL("image/jpeg", 0.9), bright, dark };
      if (cache.size >= MAX_COVERS) cache.delete(cache.keys().next().value!);
      cache.set(key, cover);
      return cover;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    return null;
  }
}
