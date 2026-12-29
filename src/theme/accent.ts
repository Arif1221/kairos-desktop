// Reads a cover once and gives what the look needs from it: an accent colour,
// the overall colour, and a small blurred copy for the background.
//
// Accent: draw the cover tiny (32×32) on a canvas, then score each pixel by how
// colourful it is (saturation) and how usable (not too dark, not too light).
// The best-scoring colours are averaged. The image is fetched through Rust and
// drawn from a blob: URL, because a canvas refuses to read pixels from another
// site's image ("tainted canvas").

import { httpFetch } from "../lib/http";
import { palette } from "../ui/silkArt";

export type RGB = [number, number, number];
type Mode = "dark" | "light" | "black";
/** A blurred copy to lie behind text. `spot` is its hardest place to read on: the lightest of a dark one, the darkest of a light one. */
export type Backdrop = { url: string; spot: RGB };
export type Cover = { accent: RGB; tone: RGB; colours: RGB[]; deep: Backdrop; pale?: Backdrop };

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

/** Black, white or grey, as in black-and-white covers: nothing to colour the app with. */
export const colourless = (rgb: RGB) => Math.max(...rgb) - Math.min(...rgb) < 20;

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

/** The accent on this background: moves lighter or darker until it reads. 4.5:1 for text; buttons and bars do with 3. */
export function tune(rgb: RGB, on: RGB, theme: Mode, ratio = 4.5): RGB {
  const [h, s, l0] = rgbToHsl(rgb);
  const step = theme === "light" ? -0.015 : 0.03;
  let l = theme === "light" ? Math.min(Math.max(l0, 0.45), 0.52) : Math.max(l0, 0.58);
  const full = lift(s, theme === "light" ? 0.82 : 0.45); // dark colours look dull sooner than light ones
  let out = hslToRgb(h, full, l);
  while (contrast(out, on) < ratio && l > 0 && l < 1) {
    l = Math.min(1, Math.max(0, l + step));
    out = hslToRgb(h, full, l);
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

/** The cover's overall colour, a bit stronger; or its accent when the cover is mostly grey. For a whole page in one colour. */
export function vivid(tone: RGB, accent: RGB): RGB {
  const [h, s, l] = rgbToHsl(tone);
  return s < 0.14 ? accent : hslToRgb(h, Math.min(0.8, s * 1.35 + 0.08), l);
}

/** The least of `over` (0 to 1) to lay on the cover so `text` reads on its hardest spot. */
export function cover(over: RGB, spot: RGB, text: RGB, least: number, ratio: number): number {
  let share = least;
  while (share < 1 && contrast(text, mix(over, spot, share)) < ratio) share += 0.02;
  return Math.min(share, 1);
}

const LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const toByte = (l: number) => Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.min(1, l) ** (1 / 2.4) - 0.055));

/** The brightness (0 to 1, as light) that a dark backdrop reaches at most, and that a light one keeps at least. */
const DEEPEST = 0.15;
const PALEST = 0.76;

/**
 * Darkens or lightens a picture for text by changing only how much light it gives, not its hue.
 * Laying grey over a bright cover, as before, is what made the background look dull.
 */
export function regrade(px: Uint8ClampedArray, size: number, pale: boolean): RGB {
  let spot: RGB = [0, 0, 0];
  let hardest = pale ? 2 : -1;
  for (let i = 0; i < px.length; i += 4) {
    let [r, g, b] = [LINEAR[px[i]], LINEAR[px[i + 1]], LINEAR[px[i + 2]]];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (pale) {
      // Stronger colour first, as white takes most of it away; then mixed with white until it's light enough.
      [r, g, b] = [r, g, b].map((v) => Math.min(1, Math.max(0, y + (v - y) * 1.35)));
      const k = (1 - (PALEST + (1 - PALEST) * y * 0.8)) / (1 - Math.min(y, 0.98));
      [r, g, b] = [r, g, b].map((v) => 1 - (1 - v) * Math.min(1, k));
    } else {
      // The curve keeps light and dark parts apart; the lower edge is a little darker, for depth.
      const down = 1 - 0.4 * (Math.floor(i / 4 / size) / size);
      const k = (DEEPEST * down * y ** 0.5) / Math.max(y, 0.0004);
      [r, g, b] = [r * k, g * k, b * k];
    }
    px[i] = toByte(r);
    px[i + 1] = toByte(g);
    px[i + 2] = toByte(b);
    const now = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (pale ? now < hardest : now > hardest) {
      hardest = now;
      spot = [px[i], px[i + 1], px[i + 2]];
    }
  }
  return spot;
}

/** Fine noise over the backdrop, so its soft gradients show no bands. Made once. */
export function grain(): string {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (!g) return "none";
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data.fill(Math.random() < 0.5 ? 0 : 255, i, i + 3);
    img.data[i + 3] = Math.random() * 5;
  }
  g.putImageData(img, 0, 0);
  return `url(${c.toDataURL()})`;
}

/**
 * The picture, in a form whose pixels can be read. The web view loads it, so it comes from its cache when it has it,
 * and a server address that doesn't answer is passed over (the app's own fetch waits for it for good, and then the
 * colours never came). That fetch is only for servers that don't let a page read their pictures.
 */
async function pixels(url: string): Promise<HTMLImageElement> {
  const load = async (src: string) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.src = src;
    await img.decode();
    return img;
  };
  try {
    return await load(url);
  } catch {
    const res = await httpFetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(String(res.status));
    const local = URL.createObjectURL(await res.blob());
    return load(local).finally(() => URL.revokeObjectURL(local));
  }
}

const blanks = new Map<string, Promise<boolean>>();
/** One plain colour, at most with a letter on it: what YouTube shows for an artist without a picture. */
export function isBlank(url: string): Promise<boolean> {
  const look = async () => {
    const ctx = Object.assign(document.createElement("canvas"), { width: 24, height: 24 }).getContext("2d");
    ctx!.drawImage(await pixels(url), 0, 0, 24, 24);
    return mostlyOne(ctx!.getImageData(0, 0, 24, 24).data);
  };
  if (!blanks.has(url)) blanks.set(url, look().catch(() => false));
  return blanks.get(url)!;
}
/** Seven in ten of its pixels look like the first one. */
export function mostlyOne(px: ArrayLike<number>): boolean {
  let same = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]) + Math.abs(px[i + 2] - px[2]) < 24) same++;
  return same / (px.length / 4) > 0.7;
}

export async function readCover(url: string, blur: number, pale: boolean): Promise<Cover | null> {
  const key = `${blur}|${pale}|${url}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const img = await pixels(url);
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
    const sctx = soft.getContext("2d", { willReadFrequently: true });
    if (!sctx) return null;
    sctx.filter = `blur(${blur}px) saturate(1.6)`;
    const edge = blur * 2.5;
    sctx.drawImage(img, -edge, -edge, 256 + edge * 2, 256 + edge * 2); // bigger than the canvas, so the blur has no see-through edges
    sctx.filter = "none";
    // A soft light in the cover's strongest colour, from two corners.
    for (const [x, y, r, a] of [[30, 10, 170, 0.5], [250, 230, 150, 0.34]]) {
      const light = sctx.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, `rgb(${avg.join(" ")} / ${a})`);
      light.addColorStop(1, `rgb(${avg.join(" ")} / 0)`);
      sctx.fillStyle = light;
      sctx.fillRect(0, 0, 256, 256);
    }
    const plain = sctx.getImageData(0, 0, 256, 256);
    const backdrop = (light: boolean): Backdrop => {
      if (light) {
        // Black made lighter is only grey, so dark parts take some of the cover's colour first.
        sctx.putImageData(plain, 0, 0);
        sctx.globalCompositeOperation = "lighten";
        sctx.fillStyle = `rgb(${avg.join(" ")} / 0.5)`;
        sctx.fillRect(0, 0, 256, 256);
        sctx.globalCompositeOperation = "source-over";
      }
      const out = new ImageData(new Uint8ClampedArray(light ? sctx.getImageData(0, 0, 256, 256).data : plain.data), 256, 256);
      const spot = regrade(out.data, 256, light);
      sctx.putImageData(out, 0, 0);
      return { url: soft.toDataURL("image/jpeg", 0.92), spot };
    };
    const cover: Cover = { accent: avg, colours: palette(px), tone: all.map((v) => Math.round(v / n)) as RGB, deep: backdrop(false), ...(pale && { pale: backdrop(true) }) };
    if (cache.size >= MAX_COVERS) cache.delete(cache.keys().next().value!);
    cache.set(key, cover);
    return cover;
  } catch {
    return null;
  }
}
