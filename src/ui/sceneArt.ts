// The scenes you can watch instead of lyrics. Each is drawn in code, in the colours of the cover, and follows the music.
// What doesn't move is painted once on a canvas of its own; a frame only adds what does.

import type { Pulse } from "../player/pulse";

type G = CanvasRenderingContext2D;
/** One frame: `t` is the scene's own time in seconds, which stands still with the music. */
type Frame = (g: G, t: number, dt: number, p: Pulse) => void;
export type Paint = { w: number; h: number; u: number; hue: number; c: (l: number, s?: number, turn?: number, a?: number) => string; r: () => number };

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** The same numbers every time, so a scene keeps its shapes when the window changes size. */
export const dice = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function sheet(w: number, h: number, draw: (g: G) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  draw(c.getContext("2d")!);
  return c;
}
/** A soft round light. Drawn as a picture: a gradient made anew for each light in each frame is slow. */
const glow = (colour: (a: number) => string) =>
  sheet(128, 128, (g) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, 1], [0.18, 0.62], [0.42, 0.22], [0.7, 0.06], [1, 0]].forEach(([at, a]) => f.addColorStop(at, colour(a)));
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
  });
function light(g: G, img: HTMLCanvasElement, x: number, y: number, r: number, a = 1, flat = 1) {
  g.globalAlpha = clamp(a);
  g.drawImage(img, x - r, y - r * flat, r * 2, r * 2 * flat);
  g.globalAlpha = 1;
}
function wash(g: G, x: number, y: number, w: number, h: number, stops: [number, string][]) {
  const f = g.createLinearGradient(0, y, 0, y + h);
  for (const [at, c] of stops) f.addColorStop(at, c);
  g.fillStyle = f;
  g.fillRect(x, y, w, h);
}
/** The height of a line of hills; it joins up with itself after `turn`. */
const hills = (r: () => number, rough: number) => {
  const waves = Array.from({ length: 6 }, (_, i) => [i + 1 + Math.floor(r() * (i + 1)), r() * TAU, rough ** i] as const);
  const all = waves.reduce((n, w) => n + w[2], 0);
  return (at: number) => waves.reduce((n, [f, p, a]) => n + Math.sin(at * TAU * f + p) * a, 0) / all;
};
function stars(g: G, { r, u }: Paint, w: number, h: number, n: number) {
  for (let i = 0; i < n; i++) {
    const y = r() ** 1.4 * h;
    g.fillStyle = `rgb(255 255 255 / ${(0.2 + r() * 0.7) * (1 - (y / h) * 0.7)})`;
    g.beginPath();
    g.arc(r() * w, y, (0.1 + r() ** 3 * 0.22) * u, 0, TAU);
    g.fill();
  }
}
/** The Milky Way: a leaning band of faint light and fine stars. */
function milky(g: G, { r, u, c }: Paint, w: number, h: number, a = 1) {
  const soft = glow((a) => c(74, 60, 16, a)), at = (k: number) => [w * (0.12 + k * 0.9), h * (0.98 - k * 1.05)] as const;
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 90; i++) {
    const [x, y] = at(r()), off = (r() + r() + r() - 1.5) * h * 0.2;
    light(g, soft, x + off * 0.6, y + off, (5 + r() * 13) * u, (0.02 + r() * 0.045) * a, 0.8);
  }
  for (let i = 0; i < 620; i++) {
    const [x, y] = at(r()), off = (r() + r() + r() - 1.5) * h * 0.26;
    g.fillStyle = `rgb(255 255 255 / ${(0.12 + r() * 0.5) * a})`;
    const d = (0.09 + r() ** 5 * 0.2) * u;
    g.fillRect(x + off * 0.6, y + off, d, d);
  }
  g.globalCompositeOperation = "source-over";
}
/** A bank of mist lying at `y`. */
function mist(g: G, { r, u }: Paint, img: HTMLCanvasElement, w: number, y: number, a: number, n = 26) {
  for (let i = 0; i < n; i++) light(g, img, ((i + r()) / n) * w, y + (r() - 0.5) * 3 * u, (12 + r() * 16) * u, a * (0.5 + r()), 0.2);
}
function corners(g: G, w: number, h: number, a = 0.5) {
  const f = g.createRadialGradient(w / 2, h * 0.52, Math.min(w, h) * 0.45, w / 2, h * 0.52, Math.hypot(w, h) * 0.56);
  f.addColorStop(0, "rgb(2 2 10 / 0)");
  f.addColorStop(1, `rgb(2 2 10 / ${a})`);
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
}
/** A fir: branches that hang down, with their needles. */
const pine = (g: G, x: number, y: number, s: number) => {
  const odd = (n: number) => Math.abs(Math.sin(n * 12.9898 + x * 0.37) * 43758.5453) % 1, tiers = Math.round(clamp(s / 16, 14, 30)); // a big one is close by
  g.beginPath();
  g.rect(x - s * 0.008, y - s * 0.97, s * 0.016, s * 0.97);
  for (const side of [-1, 1])
    for (let i = 0; i < tiers; i++) {
      const k = i * 2 + (side + 1) / 2, down = (i + 0.2 + odd(k) * 0.6) / tiers, from = y - s + down * s * 0.9, long = s * (0.02 + down * 0.27) * (0.65 + odd(k + 50) * 0.5), hang = s * (0.014 + down * 0.026), needles = Math.max(3, Math.min(40, Math.round(long / 3)));
      g.moveTo(x, from - s * 0.012);
      g.lineTo(x + side * long, from + long * 0.42);
      for (let n = needles; n >= 0; n--) {
        const at = (n / needles) * long;
        g.lineTo(x + side * at, from + at * 0.42 + hang * (0.5 + odd(k + n * 7) * 0.9));
        if (n) g.lineTo(x + side * (at - (long / needles) * 0.5), from + at * 0.4 + hang * 0.2);
      }
      g.closePath();
    }
  g.fill();
};

/* ---- a window in the rain ---- */
function lanterns(o: Paint): Frame {
  const { w, h, u, c, r } = o;
  const shore = h * 0.82;
  const warm = glow((a) => `rgb(255 176 92 / ${a})`);
  const back = sheet(w, h, (g) => {
    wash(g, 0, 0, w, h, [[0, c(8, 55, -34)], [0.4, c(20, 52, -20)], [0.7, c(42, 55)], [0.82, c(62, 70, 16)], [0.821, c(22, 46, -6)], [1, c(6, 50, -26)]]);
    milky(g, o, w, h * 0.7, 0.7);
    stars(g, o, w, h * 0.5, 120);
    const haze = glow((a) => c(66, 60, 14, a));
    for (const [y, high, col] of [[0.75, 0.24, c(34, 44, -4)], [0.78, 0.17, c(24, 42, -10)], [0.81, 0.09, c(14, 42, -18)]] as const) {
      const at = hills(r, 0.58);
      g.fillStyle = col;
      (g.beginPath(), g.moveTo(0, shore));
      for (let x = 0; x <= w; x += 3) g.lineTo(x, Math.min(shore, h * y - h * high * (0.45 + 0.55 * at((x / w) * 0.8))));
      (g.lineTo(w, shore), g.fill());
      mist(g, o, haze, w, shore - 3 * u, 0.14);
    }
    g.fillStyle = c(9, 44, -22);
    for (let i = 0; i < 40; i++) pine(g, r() * w, shore, (2.5 + r() * 4.5) * u);
    for (let i = 0; i < 17; i++) {
      const x = ((i + r() * 0.6) / 17) * w, wide = (3.4 + r() * 2.6) * u, tall = (2.6 + r() * 3) * u;
      g.fillStyle = c(8, 44, -24);
      g.fillRect(x, shore - tall, wide, tall);
      (g.beginPath(), g.moveTo(x - 0.8 * u, shore - tall), g.quadraticCurveTo(x + wide / 2, shore - tall - 1.4 * u, x + wide / 2, shore - tall - 2.8 * u), g.quadraticCurveTo(x + wide / 2, shore - tall - 1.4 * u, x + wide + 0.8 * u, shore - tall), g.fill());
      g.fillStyle = "rgb(255 202 126 / 0.95)";
      if (r() < 0.8) {
        for (const k of wide > 4.6 * u ? [0.2, 0.58] : [0.38]) g.fillRect(x + wide * k, shore - tall * 0.62, 0.9 * u, 1.1 * u);
        light(g, warm, x + wide * 0.45, shore - tall * 0.45, 4 * u, 0.4);
        light(g, warm, x + wide * 0.38, shore + 2.4 * u, 3 * u, 0.4, 1.8);
      }
      if (i % 4 === 1) light(g, warm, x - u, shore - 1.2 * u, 1.3 * u, 1); // a lamp on the quay
    }
    g.fillStyle = c(4, 40, -26);
    g.fillRect(0, shore - 0.3 * u, w, 0.7 * u);
    corners(g, w, h, 0.4);
  });
  const paper = sheet(80, 100, (g) => {
    const f = g.createRadialGradient(40, 84, 4, 40, 60, 74);
    [[0, "#fffbe0"], [0.25, "#ffdf8e"], [0.6, "#f7923c"], [1, "#b5421f"]].forEach(([at, col]) => f.addColorStop(at as number, col as string));
    g.fillStyle = f;
    (g.beginPath(), g.moveTo(22, 94), g.bezierCurveTo(4, 58, 2, 8, 24, 5), g.quadraticCurveTo(40, 0, 56, 5), g.bezierCurveTo(78, 8, 76, 58, 58, 94), g.quadraticCurveTo(40, 99, 22, 94), g.fill());
    g.strokeStyle = "rgb(120 40 20 / 0.32)";
    g.lineWidth = 1.6;
    for (const x of [-14, 0, 14]) (g.beginPath(), g.moveTo(40 + x * 0.7, 4), g.quadraticCurveTo(40 + x * 1.7, 50, 40 + x * 0.8, 95), g.stroke());
  });
  type Lamp = { x: number; y: number; z: number; at: number };
  const make = (y: number): Lamp => ({ x: r() * w, y, z: 0.22 + r() ** 1.8 * 0.78, at: r() * TAU });
  const far = Array.from({ length: 70 }, () => ({ x: r() * w, y: r() * shore, v: 0.25 + r() * 0.5, at: r() * TAU })); // a long way off: only their light
  const up = Array.from({ length: 34 }, () => make(r() * shore * 1.05)).sort((a, b) => a.z - b.z);
  let felt = 0, lift = 0;
  return (g, t, dt, p) => {
    if (p.kick > felt + 0.25) lift = 1;
    felt = p.kick;
    lift *= Math.exp(-dt * 2);
    g.drawImage(back, 0, 0);
    g.globalCompositeOperation = "lighter";
    for (const l of far) {
      l.y -= l.v * u * dt;
      if (l.y < 0) l.y = shore - 6 * u;
      light(g, warm, l.x + Math.sin(t * 0.2 + l.at) * u, l.y, (0.7 + l.v) * u, (0.6 + 0.2 * Math.sin(t * 2 + l.at)) * clamp((shore - l.y) / (10 * u)));
    }
    g.globalCompositeOperation = "source-over";
    for (const l of up) {
      l.y -= (1.1 + 3.3 * l.z) * (1 + lift * 1.5) * u * dt;
      l.x += Math.sin(t * 0.35 + l.at) * l.z * 0.9 * u * dt;
      if (l.y < -10 * u) Object.assign(l, { x: r() * w, y: shore + 4 * u * l.z });
      const s = 5.4 * l.z * u, on = 0.72 + 0.2 * Math.sin(t * 6 + l.at * 9) * 0.5 + 0.35 * p.kick, near = clamp((shore + 2 * u - l.y) / (9 * u));
      g.globalCompositeOperation = "lighter";
      light(g, warm, l.x, l.y + s * 0.3, s * (2.7 + p.kick * 0.5), 0.55 * on * near);
      // And on the water.
      const down = shore + (shore - l.y) * 0.2;
      if (down < h) light(g, warm, l.x + Math.sin(t * 2 + l.at) * 0.6 * u, down, s * 1.1, 0.42 * on * near * (1 - (down - shore) / (h - shore)), 1.9);
      g.globalCompositeOperation = "source-over";
      g.save();
      g.globalAlpha = near * clamp(0.62 + l.z * 0.5);
      g.translate(l.x, l.y);
      g.rotate(Math.sin(t * 0.8 + l.at) * 0.09);
      g.drawImage(paper, -s * 0.8, -s, s * 1.6, s * 2);
      g.restore();
    }
    g.strokeStyle = c(78, 70, 10, 0.13);
    g.lineWidth = 0.22 * u;
    g.beginPath();
    for (let i = 0; i < 22; i++) {
      const y = shore + ((i + 0.5) / 22) ** 1.4 * (h - shore), long = (3 + (i % 5) * 2.4) * u;
      const x = (((i * 0.618) % 1) * w * 1.2 + t * (0.5 + (i % 3) * 0.4) * u) % (w * 1.2) - w * 0.1;
      (g.moveTo(x, y), g.lineTo(x + long, y));
    }
    g.stroke();
    // A boat drifts by with a lantern of its own.
    const bx = ((t * 0.7 * u + w * 0.62) % (w + 30 * u)) - 15 * u, by = shore + (h - shore) * 0.52 + Math.sin(t * 0.9) * 0.2 * u;
    g.globalCompositeOperation = "lighter";
    light(g, warm, bx + 4 * u, by + 5 * u, 4 * u, 0.6 + p.kick * 0.2, 1.7);
    light(g, warm, bx + 4 * u, by - 3.6 * u, 6 * u, 0.7 + p.kick * 0.2);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = g.strokeStyle = c(4, 40, -26);
    (g.beginPath(), g.moveTo(bx - 8 * u, by - 0.8 * u), g.quadraticCurveTo(bx, by + 3 * u, bx + 8 * u, by - 1.2 * u), g.quadraticCurveTo(bx, by + 0.8 * u, bx - 8 * u, by - 0.8 * u), g.fill());
    (g.beginPath(), g.ellipse(bx - 3 * u, by - 1.4 * u, 1.1 * u, 1.9 * u, 0, 0, TAU), g.arc(bx - 2.9 * u, by - 3.9 * u, 0.75 * u, 0, TAU), g.fill());
    g.lineWidth = 0.24 * u;
    (g.beginPath(), g.moveTo(bx + 4 * u, by), g.lineTo(bx + 4 * u, by - 5 * u), g.stroke());
    g.fillStyle = "#ffdf9a";
    (g.beginPath(), g.ellipse(bx + 4 * u, by - 3.6 * u, 0.7 * u, 0.95 * u, 0, 0, TAU), g.fill());
  };
}

const SCENES = { lanterns };
export type SceneId = keyof typeof SCENES;
export const SCENE_NAMES: Record<SceneId, string> = { lanterns: "Sky lanterns" };

/** Each song keeps its own scene. */
export const pickFor = <T,>(song: string, from: T[]): T => from[[...song].reduce((n, x) => (n * 31 + x.charCodeAt(0)) >>> 0, 7) % from.length];

/** What a picture of `w` by `h` dots is painted with, in the hue of `accent`. */
export function paint(w: number, h: number, accent: [number, number, number]): Paint {
  const [r, g, b] = accent.map((v) => v / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const hue = !d ? 230 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  const rich = clamp(d * 2.6, 0.3, 1); // a grey cover gives a quiet scene
  // Nights are blue, whatever the cover: the darker a colour, the further it drifts there. The cover's own is in the light.
  const night = ((248 - hue + 540) % 360) - 180;
  const c: Paint["c"] = (l, s = 50, turn = 0, a = 1) => `hsl(${(hue + turn * 0.7 + night * 0.8 * clamp((46 - l) / 34) + 720) % 360} ${s * rich}% ${l}% / ${a})`;
  return { w, h, u: Math.min(Math.sqrt(w * h) / 100, w / 54), hue, c, r: dice(11) };
}

/** Makes a scene ready to draw. */
export const makeScene = (id: SceneId, w: number, h: number, accent: [number, number, number]): Frame => SCENES[id](paint(w, h, accent));
