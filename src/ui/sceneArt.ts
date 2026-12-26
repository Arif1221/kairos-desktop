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
/** Blades of grass along `y`. */
function grass(g: G, { r }: Paint, w: number, y: number, n: number, tall: number, colour: string) {
  g.strokeStyle = colour;
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = r() * w, high = tall * (0.35 + r() * 0.75), lean = (r() - 0.5) * tall * 0.7;
    g.lineWidth = tall * (0.04 + r() * 0.05);
    (g.beginPath(), g.moveTo(x, y), g.quadraticCurveTo(x, y - high * 0.6, x + lean, y - high), g.stroke());
  }
}
/** The edges a little darker, which draws the eye in. */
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

/** How loud it is at a place between low (0) and high (1), without steps from band to band. */
function band({ bands }: Pulse, at: number) {
  const x = clamp(at) * (bands.length - 1), i = Math.min(bands.length - 2, Math.floor(x));
  return bands[i] + (bands[i + 1] - bands[i]) * (x - i);
}

/* ---- a window in the rain ---- */
function rain(o: Paint): Frame {
  const { w, h, u, c, r } = o;
  const back = sheet(w, h, (g) => {
    wash(g, 0, 0, w, h, [[0, c(7, 45, -20)], [0.55, c(17, 45, -8)], [0.8, c(24, 50)], [1, c(9, 45, -14)]]);
    // The town, far out of focus: houses, their windows, the glow over the street and its shine on the wet ground.
    const warm = glow((a) => `rgb(255 190 120 / ${a})`), cool = glow((a) => c(58, 90, 0, a));
    /** Blurred as one picture: a blur for each window would hold the graphics chip up. */
    const soft = (px: number, draw: (g: G) => void) => {
      const one = sheet(w, h, draw);
      g.filter = `blur(${px * u}px)`;
      g.drawImage(one, 0, 0);
      g.filter = "none";
    };
    soft(1.3, (g) => {
      for (let i = 0; i < 11; i++) {
        const x = (i / 10.2 - 0.06) * w, wide = (0.08 + r() * 0.08) * w, tall = (0.26 + r() * 0.42) * h, top = h * 0.8 - tall;
        g.fillStyle = c(8 + r() * 8, 42, -16);
        g.fillRect(x, top, wide, tall + h * 0.3);
        for (let y = top + 3 * u; y < h * 0.74; y += 4.4 * u)
          for (let k = x + 2 * u; k < x + wide - 2 * u; k += 3.8 * u)
            if (r() < 0.3) (g.fillStyle = r() < 0.7 ? `rgb(255 196 122 / ${0.5 + r() * 0.5})` : c(66, 80, 0, 0.7)), g.fillRect(k, y, 1.9 * u, 2.5 * u);
      }
    });
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) light(g, i % 2 ? cool : warm, ((i + r()) / 7) * w, h * (0.7 + r() * 0.12), (22 + r() * 20) * u, 0.26 + r() * 0.16, 0.6);
    soft(1.1, (g) => {
      for (let i = 0; i < 26; i++) {
        const x = r() * w, y = h * (0.82 + r() * 0.05);
        wash(g, x, y, (0.8 + r() * 2.4) * u, h * (0.08 + r() * 0.12), [[0, i % 3 ? `rgb(255 186 112 / ${0.4 + r() * 0.4})` : c(60, 90, 0, 0.6)], [1, "rgb(0 0 0 / 0)"]]);
      }
    });
    g.globalCompositeOperation = "source-over";
  });
  const tints = [glow((a) => c(66, 95, 0, a)), glow((a) => c(72, 90, 24, a)), glow((a) => c(60, 90, -40, a)), glow((a) => `rgb(255 214 160 / ${a})`)];
  const disc = tints.map((_, k) =>
    sheet(96, 96, (g) => {
      const col = (a: number) => (k === 3 ? `rgb(255 214 160 / ${a})` : c([66, 72, 60][k], 92, [0, 24, -40][k], a));
      const f = g.createRadialGradient(48, 48, 0, 48, 48, 46);
      [[0, 0.5], [0.72, 0.56], [0.88, 0.72], [1, 0]].forEach(([at, a]) => f.addColorStop(at, col(a)));
      g.fillStyle = f;
      g.fillRect(0, 0, 96, 96);
    }));
  const lamps = Array.from({ length: 26 }, (_, i) => ({ x: r() * w, y: h * (0.72 - r() ** 2 * 0.42 + r() * 0.08), s: (1.3 + r() ** 2.4 * 6) * u, k: Math.floor(r() * 4), band: i % 8, a: 0.85 + r() * 0.6 }));
  const cars = Array.from({ length: 5 }, (_, i) => ({ x: r() * w, v: (i % 2 ? 1 : -1) * (3 + r() * 4) * u, k: i % 2 ? 3 : 0 }));
  // A drop shows the street upside down: light at its foot, dark at its top.
  const bead = sheet(64, 64, (g) => {
    g.beginPath();
    g.ellipse(32, 32, 26, 29, 0, 0, TAU);
    g.clip();
    wash(g, 0, 0, 64, 64, [[0, c(5, 40, -10, 0.72)], [0.45, c(26, 50, 0, 0.42)], [0.8, c(74, 80, 10, 0.7)], [1, c(90, 90, 20, 0.9)]]);
    g.fillStyle = "rgb(255 255 255 / 0.9)";
    g.beginPath();
    g.ellipse(23, 17, 4.5, 3, -0.6, 0, TAU);
    g.fill();
  });
  type Drop = { x: number; y: number; s: number };
  const put = (g: G, d: Drop, tall = 1) => g.drawImage(bead, d.x - d.s, d.y - d.s * tall, d.s * 2, d.s * 2 * tall);
  const small: Drop[] = Array.from({ length: 330 }, () => ({ x: r() * w, y: r() * h, s: (0.16 + r() ** 5 * 1.15) * u }));
  const run = Array.from({ length: 11 }, () => ({ x: r() * w, y: r() * h, s: (0.8 + r() * 0.8) * u, v: 0, wait: r() * 5 }));
  // The glass is misted. A drop wipes a path as it runs, which slowly mists over again.
  const less = 4;
  const fog = sheet(w / less, h / less, (g) => (wash(g, 0, 0, w / less, h / less, [[0, c(16, 34, -10, 0.42)], [0.6, c(34, 40, 0, 0.3)], [1, c(18, 34, -10, 0.4)]]), corners(g, w / less, h / less, 0.3)));
  const clean = sheet(w / less, h / less, (g) => g.drawImage(fog, 0, 0));
  const f = fog.getContext("2d")!;
  const wipe = (x: number, y: number, to: number, wide: number) => {
    f.globalCompositeOperation = "destination-out";
    f.lineCap = "round";
    f.lineWidth = wide / less;
    f.strokeStyle = "rgb(0 0 0 / 0.5)";
    (f.beginPath(), f.moveTo(x / less, y / less), f.lineTo(x / less, to / less), f.stroke());
  };
  for (const d of run) for (let y = Math.max(0, d.y - h * (0.2 + r() * 0.5)); y < d.y; y += 2 * u) wipe(d.x + Math.sin(y / (5 * u)) * 0.6 * u, y, y + 2 * u, d.s * 1.2);
  for (const d of small) if (d.s > 0.5 * u) wipe(d.x, d.y, d.y + 0.01, d.s * 2);
  let again = 0;
  return (g, t, dt, p) => {
    g.drawImage(back, 0, 0);
    g.globalCompositeOperation = "lighter";
    for (const l of lamps) {
      const on = l.a * (0.5 + 0.6 * p.bands[l.band]) + p.kick * 0.12;
      g.globalAlpha = clamp(on);
      const s = l.s * (1 + p.kick * 0.05);
      g.drawImage(disc[l.k], l.x - s, l.y - s, s * 2, s * 2);
    }
    for (const x of cars) {
      x.x = (((x.x + x.v * dt + w * 0.2) % (w * 1.4)) + w * 1.4) % (w * 1.4) - w * 0.2;
      for (const d of [0, 3.6]) {
        g.globalAlpha = 0.85;
        g.drawImage(disc[x.k], x.x + d * u - 2 * u, h * 0.88 - 2 * u, 4 * u, 4 * u);
        light(g, tints[x.k], x.x + d * u, h * 0.95, 5 * u, 0.4, 1.4);
      }
    }
    g.globalAlpha = 1;
    // Rain behind the glass.
    g.strokeStyle = c(84, 40, 0, 0.13);
    g.lineWidth = 0.14 * u;
    g.beginPath();
    for (let i = 0; i < 46; i++) {
      const v = 1.1 + (i % 7) * 0.13;
      const y = ((t * v + i * 0.377) % 1.15) * h * 1.1 - h * 0.08;
      const x = ((i * 0.618) % 1) * w * 1.1 - y * 0.05;
      g.moveTo(x, y);
      g.lineTo(x - 0.35 * u, y + 7 * u);
    }
    g.stroke();
    g.globalCompositeOperation = "source-over";
    if ((again += dt) > 0.6) {
      again = 0;
      f.globalCompositeOperation = "destination-over";
      f.globalAlpha = 0.05;
      f.drawImage(clean, 0, 0);
      f.globalAlpha = 1;
    }
    g.drawImage(fog, 0, 0, w, h);
    for (const d of small) put(g, d);
    for (const d of run) {
      d.wait -= dt * (1 + p.level);
      if (d.wait < 0 && d.v < 4 * u) d.v = (12 + r() * 30) * u;
      d.v *= Math.exp(-dt * 1.4);
      if (d.v < 3 * u && d.wait < 0) d.wait = 0.4 + r() * 2.6;
      const before = d.y;
      d.y += d.v * dt;
      d.x += Math.sin(d.y / (5 * u)) * d.v * dt * 0.05;
      if (d.y - before > 0.05) wipe(d.x, before, d.y, d.s * 1.25);
      // It takes the drops it meets with it, and leaves small ones behind.
      for (const b of small)
        if (Math.abs(b.x - d.x) < d.s + b.s * 0.6 && b.y > before - d.s && b.y < d.y + d.s) {
          d.s = Math.min(1.9 * u, Math.hypot(d.s, b.s * 0.35));
          if (r() < 0.5) Object.assign(b, { x: r() * w, y: r() * h, s: (0.24 + r() ** 3 * 0.9) * u });
          else Object.assign(b, { x: d.x + (r() - 0.5) * d.s * 0.5, y: d.y - d.s * 2.4 - r() * u, s: (0.2 + r() * 0.22) * u });
        }
      put(g, d, 1 + clamp(d.v / (40 * u)) * 0.6);
      if (d.y > h + 4 * u) Object.assign(d, { x: r() * w, y: -3 * u, s: (0.8 + r() * 0.8) * u, v: 0, wait: r() * 3 });
    }
  };
}

/* ---- a road at night ---- */
function drive(o: Paint): Frame {
  const { w, h, u, c, r } = o;
  const road = h * 0.84;
  const sky = sheet(w, h, (g) => {
    wash(g, 0, 0, w, h, [[0, c(6, 55, -30)], [0.45, c(16, 55, -16)], [0.72, c(38, 60)], [0.84, c(58, 72, 14)], [1, c(20, 40)]]);
    milky(g, o, w, h * 0.7, 0.8);
    stars(g, o, w, h * 0.6, 130);
  });
  const moon = glow((a) => c(84, 80, 10, a));
  const moonAt = [w * 0.7, h * 0.27, 6.4 * u] as const;
  // Strips that repeat: they are drawn twice, side by side, and pushed along.
  const strip = (base: number, high: number, colour: string, foot: string, rough: number, more?: (g: G, long: number, y: (x: number) => number) => void) => {
    const long = Math.ceil(w * 1.6);
    const at = hills(r, rough);
    const y = (x: number) => base - high * (0.55 + 0.45 * at(x / long));
    return sheet(long, h, (g) => {
      const f = g.createLinearGradient(0, base - high, 0, base + high * 0.12); // mist lies at its foot
      f.addColorStop(0, colour);
      f.addColorStop(1, foot);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= long; x += 3) g.lineTo(x, y(x));
      g.lineTo(long, h);
      g.fill();
      more?.(g, long, y);
    });
  };
  const far = strip(h * 0.76, h * 0.26, c(26, 48, -8), c(50, 58, 6), 0.62);
  const mid = strip(h * 0.8, h * 0.17, c(17, 48, -12), c(36, 50), 0.6);
  const near = strip(h * 0.835, h * 0.08, c(9, 46, -18), c(15, 44, -12), 0.55, (g, long, y) => {
    for (let i = 0; i < 84; i++) {
      const x = ((i + r() * 0.8) / 84) * long, s = (4 + r() ** 1.6 * 10) * u;
      if (x > s * 0.4 && x < long - s * 0.4) pine(g, x, y(x) + u, s);
    }
  });
  const veil = glow((a) => c(72, 44, 4, a));
  const clouds = sheet(w * 1.6, h * 0.5, (g) => {
    for (let i = 0; i < 9; i++) {
      const x = (0.12 + r() * 0.76) * w * 1.6, y = (0.25 + r() * 0.6) * h * 0.5;
      for (let k = 0; k < 12; k++) light(g, veil, x + (r() - 0.5) * 34 * u, y + (r() - 0.5) * 2.4 * u, (6 + r() * 9) * u, 0.05 + r() * 0.05, 0.2);
    }
  });
  const edge = sheet(w / 6, h / 6, (g) => corners(g, w / 6, h / 6, 0.42));
  const slide = (g: G, img: HTMLCanvasElement, way: number) => {
    const x = -(way % img.width);
    g.drawImage(img, x, 0);
    if (x + img.width < w) g.drawImage(img, x + img.width, 0);
  };
  const warm = glow((a) => `rgb(255 222 168 / ${a})`);
  const red = glow((a) => `rgb(255 70 60 / ${a})`);
  const cu = Math.min(u, w / 62);
  const car = sheet(34 * cu, 14 * cu, (g) => {
    g.scale(cu, cu);
    g.fillStyle = c(9, 40, -14);
    for (const x of [8, 25.4]) (g.beginPath(), g.arc(x, 10.6, 2.75, 0, TAU), g.fill());
    const f = g.createLinearGradient(0, 2, 0, 11);
    f.addColorStop(0, c(76, 72, 6));
    f.addColorStop(0.5, c(52, 66));
    f.addColorStop(1, c(24, 56, -10));
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(1.4, 9.8);
    g.bezierCurveTo(0.8, 7.4, 1.4, 6, 4.4, 5.6);
    g.bezierCurveTo(8, 2.4, 10.6, 1.5, 15, 1.5);
    g.bezierCurveTo(19.4, 1.5, 21.4, 3, 24, 5.4);
    g.bezierCurveTo(29.6, 5.9, 32.6, 6.8, 32.7, 9);
    g.quadraticCurveTo(32.7, 10.4, 31.6, 10.5);
    g.lineTo(28.8, 10.5);
    g.arc(25.4, 10.6, 3.4, 0, Math.PI, true);
    g.lineTo(11.4, 10.6);
    g.arc(8, 10.6, 3.4, 0, Math.PI, true);
    g.lineTo(2.2, 10.6);
    g.closePath();
    g.fill();
    g.fillStyle = c(13, 50, -20);
    g.beginPath();
    g.moveTo(7.3, 5.5);
    g.bezierCurveTo(9.6, 3.3, 11.4, 2.7, 14.4, 2.6);
    g.lineTo(14.4, 5.5);
    g.closePath();
    g.moveTo(15.4, 2.6);
    g.bezierCurveTo(18.6, 2.7, 20, 3.6, 22, 5.5);
    g.lineTo(15.4, 5.5);
    g.closePath();
    g.fill();
    g.fillStyle = "#ff5a4c";
    g.fillRect(1.3, 6.9, 1.2, 1.3);
    g.fillStyle = "#fff1d2";
    g.beginPath();
    g.ellipse(31.6, 7.8, 0.9, 0.75, 0, 0, TAU);
    g.fill();
    g.fillStyle = c(92, 60, 0, 0.5);
    g.fillRect(4.6, 6.1, 19, 0.22);
  });
  const wheel = sheet(6 * cu, 6 * cu, (g) => {
    g.scale(cu, cu);
    g.translate(3, 3);
    g.fillStyle = "#0b0a0e";
    (g.beginPath(), g.arc(0, 0, 2.6, 0, TAU), g.fill());
    g.fillStyle = c(72, 24);
    (g.beginPath(), g.arc(0, 0, 1.55, 0, TAU), g.fill());
    g.strokeStyle = "#0b0a0e";
    g.lineWidth = 0.42;
    for (let i = 0; i < 5; i++) (g.beginPath(), g.moveTo(0, 0), g.lineTo(Math.cos((i / 5) * TAU) * 1.6, Math.sin((i / 5) * TAU) * 1.6), g.stroke());
  });
  let way = 0;
  const gap = Math.max(46 * u, w * 0.5);
  return (g, t, dt, p) => {
    way += dt * u * (30 + 22 * p.level);
    g.drawImage(sky, 0, 0);
    light(g, moon, moonAt[0], moonAt[1], moonAt[2] * (3.6 + p.kick * 0.5), 0.6);
    g.fillStyle = c(93, 70, 8);
    (g.beginPath(), g.arc(...moonAt, 0, TAU), g.fill());
    g.fillStyle = c(82, 50, 4, 0.55);
    for (const [x, y, s] of [[-0.3, -0.2, 0.24], [0.28, 0.16, 0.32], [-0.1, 0.45, 0.17], [0.3, -0.45, 0.13]]) (g.beginPath(), g.arc(moonAt[0] + x * moonAt[2], moonAt[1] + y * moonAt[2], s * moonAt[2], 0, TAU), g.fill());
    slide(g, clouds, way * 0.02);
    slide(g, far, way * 0.05);
    slide(g, mid, way * 0.13);
    slide(g, near, way * 0.42);
    wash(g, 0, road - 0.6 * u, w, h - road + u, [[0, c(26, 34, -8)], [0.08, c(12, 32, -14)], [1, c(5, 34, -20)]]);
    // The moon on the wet road.
    g.globalCompositeOperation = "lighter";
    light(g, moon, moonAt[0], road + (h - road) * 0.5, 9 * u, 0.34, 1.3);
    g.globalCompositeOperation = "source-over";
    // A rail along the far side.
    g.fillStyle = c(4, 36, -20);
    for (let x = -(way % (7 * u)); x < w; x += 7 * u) g.fillRect(x, road - 3.1 * u, 0.6 * u, 3.4 * u);
    g.fillRect(0, road - 3.2 * u, w, 0.95 * u);
    g.fillStyle = c(62, 40, 6, 0.4);
    g.fillRect(0, road - 3.2 * u, w, 0.16 * u);
    g.fillStyle = c(82, 60, 10, 0.75);
    for (let x = -(way % (12 * u)); x < w; x += 12 * u) g.fillRect(x, road + (h - road) * 0.52, 5.4 * u, 0.5 * u);
    const cx = w * 0.4 - 17 * cu, cy = road + (h - road) * 0.4 - 13.2 * cu + Math.sin(t * 7) * 0.05 * cu - p.kick * 0.32 * cu;
    // Street lamps, and what they light as they pass.
    g.globalCompositeOperation = "lighter";
    for (let x = gap - (way % gap) - gap; x < w + gap; x += gap) {
      light(g, warm, x - 5 * u, road - 25 * u, (8 + p.kick * 2) * u, 0.85);
      light(g, warm, x - 5 * u, road + 3 * u, 17 * u, 0.32 + p.kick * 0.16, 0.24);
      light(g, warm, x - 5 * u, road - 14 * u, 26 * u, 0.13);
      light(g, warm, x - 5 * u, road + 7 * u, 3 * u, 0.4 + p.kick * 0.2, 3); // and in the wet
    }
    // The beam.
    const bx = cx + 31.6 * cu, by = cy + 7.8 * cu;
    const f = g.createLinearGradient(bx, 0, bx + 40 * cu, 0);
    f.addColorStop(0, `rgb(255 232 180 / ${0.42 + p.kick * 0.2})`);
    f.addColorStop(1, "rgb(255 232 180 / 0)");
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(bx, by - 0.5 * cu);
    g.lineTo(bx + 40 * cu, by - 4 * cu);
    g.lineTo(bx + 40 * cu, by + 8 * cu);
    g.lineTo(bx, by + 0.6 * cu);
    g.fill();
    light(g, warm, bx, by, 4 * cu, 0.9);
    light(g, red, cx + 1.6 * cu, by, (3.6 + p.kick * 1.6) * cu, 0.9);
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = c(7, 40, -20);
    g.lineWidth = 0.55 * u;
    for (let x = gap - (way % gap) - gap; x < w + gap; x += gap) {
      g.beginPath();
      g.moveTo(x, road + 0.6 * u);
      g.lineTo(x, road - 23 * u);
      g.quadraticCurveTo(x, road - 26 * u, x - 5 * u, road - 25.4 * u);
      g.stroke();
    }
    g.fillStyle = "rgb(0 0 0 / 0.4)";
    (g.beginPath(), g.ellipse(cx + 17 * cu, cy + 13.4 * cu, 16 * cu, 1.1 * cu, 0, 0, TAU), g.fill());
    g.save(); // the car in the wet road
    g.globalAlpha = 0.12;
    g.translate(0, (cy + 13.3 * cu) * 2);
    g.scale(1, -1);
    g.drawImage(car, cx, cy);
    g.restore();
    g.drawImage(car, cx, cy);
    for (const x of [8, 25.4]) {
      g.save();
      g.translate(cx + x * cu, cy + 10.7 * cu + p.kick * 0.2 * cu);
      g.rotate(way / (2.6 * cu));
      g.drawImage(wheel, -3 * cu, -3 * cu);
      g.restore();
    }
    g.drawImage(edge, 0, 0, w, h);
  };
}

/* ---- a cat by the campfire ---- */
function fire(o: Paint): Frame {
  const { w, h, u, c, r } = o;
  const ground = h * 0.8;
  const s = Math.min(u, w / 70);
  const fx = w * 0.54, fy = ground + 4 * s;
  const back = sheet(w, h, (g) => {
    wash(g, 0, 0, w, h, [[0, c(5, 50, -26)], [0.5, c(12, 50, -14)], [0.82, c(27, 48, -4)], [1, c(10, 40)]]);
    milky(g, o, w, h * 0.86);
    stars(g, o, w, h * 0.7, 170);
    const haze = glow((a) => c(48, 46, 0, a));
    const ridge = hills(r, 0.6);
    g.fillStyle = c(16, 44, -10);
    (g.beginPath(), g.moveTo(0, h));
    for (let x = 0; x <= w; x += 4) g.lineTo(x, h * 0.68 - h * 0.09 * ridge((x / w) * 0.7));
    (g.lineTo(w, h), g.fill());
    for (const [n, tall, col, y] of [[44, 11, c(17, 42, -10), ground - 3 * u], [30, 17, c(10, 42, -14), ground - 1.5 * u], [15, 30, c(5, 40, -18), ground]] as const) {
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const x = ((i + r()) / n) * w;
        if (tall < 20 || Math.abs(x - fx) > w * 0.22) pine(g, x, y + u, (tall * (0.65 + r() * 0.6)) * u);
      }
      g.fillRect(0, y, w, h);
      if (tall < 20) mist(g, o, haze, w, y - 2 * u, 0.2);
    }
    // What the fire lights up among the trees.
    g.globalCompositeOperation = "lighter";
    light(g, glow((a) => `rgb(255 140 60 / ${a})`), fx, ground - 8 * u, 40 * u, 0.2);
    g.globalCompositeOperation = "source-over";
    wash(g, 0, ground, w, h - ground, [[0, c(9, 36, -10)], [1, c(4, 36, -20)]]);
    for (let i = 0; i < 2600; i++) { // earth, needles and small stones; the ones near the fire are lit
      const y = ground + r() ** 1.5 * (h - ground), x = r() * w, near = Math.exp(-Math.hypot((x - fx) / (24 * s), (y - fy) / (9 * s))), big = (0.1 + r() ** 4 * 0.5) * u * (0.5 + (y - ground) / (h - ground));
      g.fillStyle = r() < 0.5 ? "rgb(0 0 0 / 0.35)" : r() < 0.25 + near ? `rgb(255 156 82 / ${0.05 + near * 0.42 * r()})` : c(18, 30, -8, 0.5);
      g.fillRect(x, y, big * (1 + r() * 2.5), big * 0.55);
    }
    grass(g, o, w, ground + 0.6 * u, 420, 2.2 * u, c(8, 36, -12));
    for (let k = 1; k < 6; k++) grass(g, o, w, ground + ((h - ground) * k) / 5, 260, (1.4 + k * 0.5) * u, c(9 - k, 36, -12));
    for (let i = 0; i < 420; i++) { // blades that catch the light, fewer the further from the fire
      const off = (r() + r() - 1) * 40 * s, x = fx + off, y = ground + r() * (h - ground), near = 1 - Math.abs(off) / (40 * s);
      g.strokeStyle = `rgb(255 158 78 / ${0.34 * near * r()})`;
      g.lineWidth = 0.16 * u;
      (g.beginPath(), g.moveTo(x, y), g.lineTo(x + (r() - 0.5) * u, y - (0.8 + r() * 1.4) * u), g.stroke());
    }
    // The tent, lit from inside: its far side, the ropes, the front with its seams, and the open flap.
    const tx = fx - 27 * s, ty = ground + 1.6 * s;
    const shape = (fill: string | CanvasGradient, ...at: number[]) => {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < at.length; i += 2) g.lineTo(tx + at[i] * s, ty + at[i + 1] * s);
      g.fill();
    };
    g.fillStyle = "rgb(0 0 0 / 0.4)";
    (g.beginPath(), g.ellipse(tx - s, ty, 17 * s, 1.5 * s, 0, 0, TAU), g.fill());
    g.strokeStyle = c(40, 30, 0, 0.6);
    g.lineWidth = 0.16 * s;
    for (const [x, y, k] of [[1, -14, 15], [-9, -12.6, -20]]) (g.beginPath(), g.moveTo(tx + x * s, ty + y * s), g.lineTo(tx + k * s, ty + 0.6 * s), g.stroke());
    const side = g.createLinearGradient(tx - 17 * s, 0, tx, 0), front = g.createLinearGradient(tx - 8 * s, 0, tx + 12 * s, 0);
    side.addColorStop(0, c(12, 48, -8));
    side.addColorStop(1, c(27, 54));
    front.addColorStop(0, c(38, 64, 4));
    front.addColorStop(0.55, "rgb(255 178 96)");
    front.addColorStop(1, c(50, 66, 8));
    shape(side, -17, 0, -9, -12.6, 1, -14, -8, 0);
    shape(front, -8, 0, 1, -14, 12, 0);
    const inside = g.createRadialGradient(tx + 2 * s, ty - 3 * s, 0, tx + 2 * s, ty - 3 * s, 9 * s);
    inside.addColorStop(0, "rgb(255 240 196)");
    inside.addColorStop(1, "rgb(240 146 62)");
    shape(inside, -1.6, 0, 1, -11.4, 5.6, 0);
    shape(c(44, 62, 4), 5.6, 0, 1, -11.4, 7.6, -1.4);
    shape("rgb(60 26 20)", 0.4, 0, 0.6, -2.4, 2.4, -3.2, 4.2, -1.6, 4.4, 0); // someone's bag
    g.save(); // the cloth: a weave, and folds that run down from the poles
    (g.beginPath(), g.moveTo(tx - 17 * s, ty), g.lineTo(tx - 9 * s, ty - 12.6 * s), g.lineTo(tx + s, ty - 14 * s), g.lineTo(tx + 12 * s, ty), g.clip());
    for (let i = 0; i < 46; i++) {
      const left = i % 3 === 0, x = tx + (left ? -17 + r() * 9 : -8 + r() * 20) * s;
      g.strokeStyle = r() < 0.5 ? `rgb(255 226 180 / ${0.05 + r() * 0.08})` : `rgb(20 8 20 / ${0.08 + r() * 0.14})`;
      g.lineWidth = (0.1 + r() * 0.5) * s;
      (g.beginPath(), g.moveTo(tx + (left ? -9 + r() * 6 : 1) * s, ty - (left ? 13 : 14) * s), g.quadraticCurveTo((tx + x) / 2 + (r() - 0.5) * 2 * s, ty - 6 * s, x, ty), g.stroke());
    }
    for (let i = 0; i < 1500; i++) (g.fillStyle = i % 2 ? "rgb(255 240 210 / 0.05)" : "rgb(10 4 16 / 0.09)"), g.fillRect(tx + (r() * 29 - 17) * s, ty - r() * 14 * s, 0.12 * s, 0.5 * s);
    g.restore();
    g.strokeStyle = "rgb(70 30 24 / 0.4)";
    (g.beginPath(), g.moveTo(tx + s, ty - 14 * s), g.lineTo(tx - 4.6 * s, ty), g.moveTo(tx + s, ty - 14 * s), g.lineTo(tx + 9 * s, ty), g.stroke());
    g.globalCompositeOperation = "lighter";
    light(g, glow((a) => `rgb(255 180 96 / ${a})`), tx + 3 * s, ty + 0.6 * s, 17 * s, 0.34, 0.26);
    g.globalCompositeOperation = "source-over";
    // Stones around the fire.
    for (let i = 0; i < 11; i++) {
      const k = (i / 11) * TAU, x = fx + Math.cos(k) * 9.6 * s, y = fy + 1.2 * s + Math.sin(k) * 2.4 * s, big = (1 + r() * 0.6) * s;
      const face = g.createRadialGradient(x - Math.cos(k) * big * 0.9, y - big * 0.5, 0, x, y, big * 1.5); // lit from the fire's side
      [[0, "rgb(236 146 84)"], [0.35, "rgb(124 74 54)"], [0.75, c(12, 20, -8)], [1, c(5, 20, -8)]].forEach(([at, ink]) => face.addColorStop(at as number, ink as string));
      g.fillStyle = face;
      g.beginPath();
      for (let n = 0; n < 9; n++) g.lineTo(x + Math.cos((n / 9) * TAU) * big * (1.05 + r() * 0.3), y + Math.sin((n / 9) * TAU) * big * (0.7 + r() * 0.22));
      g.fill();
      for (let n = 0; n < 16; n++) (g.fillStyle = n % 2 ? "rgb(255 206 160 / 0.14)" : "rgb(0 0 0 / 0.25)"), g.fillRect(x + (r() - 0.5) * big * 1.6, y + (r() - 0.5) * big, 0.16 * s, 0.12 * s);
    }
    corners(g, w, h, 0.5);
  });
  const hot = glow((a) => `rgb(255 168 74 / ${a})`);
  const tongue = (g: G, x: number, wide: number, tall: number, sway: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x - wide, fy);
    g.bezierCurveTo(x - wide * 1.25, fy - tall * 0.42, x - wide * 0.1 + sway * 0.4, fy - tall * 0.5, x + sway, fy - tall);
    g.bezierCurveTo(x + wide * 0.35 + sway * 0.5, fy - tall * 0.52, x + wide * 1.25, fy - tall * 0.4, x + wide, fy);
    g.quadraticCurveTo(x, fy + wide * 0.4, x - wide, fy);
    g.fill();
  };
  // Flames are soft: they're drawn small, and stretched. The logs have bark, and embers in their cracks.
  const small = 1, bw = 26 * s, bh = 34 * s, blaze = sheet(bw / 2.6 / small + 1, bh / 2.6 / small + 1, () => {}), bg = blaze.getContext("2d")!;
  const logs = sheet(20 * s, 9 * s, (g) => {
    g.translate(10 * s, 4.5 * s);
    for (const k of [-1, 1]) {
      const at = (n: number, off: number) => [(-k * 7 + k * 12 * n) * s + off * 0.25 * k * s, (1.4 - 2.8 * n) * s + off * s] as const;
      g.lineCap = "round";
      for (const [wide, ink, off] of [[2.2, "#120a09", 0], [1.5, "#2a1710", -0.25], [0.6, "#5a2f1a", -0.6]] as const) (g.strokeStyle = ink), (g.lineWidth = wide * s), g.beginPath(), g.moveTo(...at(0, off)), g.lineTo(...at(1, off)), g.stroke();
      for (let i = 0; i < 70; i++) {
        const n = r() * 0.96, off = (r() - 0.5) * 1.8, hot = Math.abs(n - 0.55) < 0.3 && r() < 0.4;
        g.strokeStyle = hot ? `rgb(255 ${90 + r() * 90} 30 / ${0.4 + r() * 0.5})` : r() < 0.6 ? "rgb(4 2 2 / 0.7)" : "rgb(150 86 50 / 0.35)";
        g.lineWidth = (0.06 + r() * 0.14) * s;
        (g.beginPath(), g.moveTo(...at(n, off)), g.lineTo(...at(n + 0.04 + r() * 0.08, off + (r() - 0.5) * 0.2)), g.stroke());
      }
    }
  });
  const puff = glow((a) => c(60, 16, 0, a)), fly = glow((a) => `rgb(214 255 130 / ${a})`);
  const flies = Array.from({ length: 16 }, () => ({ x: r() * w, y: ground - (r() * 14 - 5) * u, at: r() * TAU, v: 0.2 + r() * 0.3 }));
  const sparks: { x: number; y: number; vx: number; vy: number; age: number; long: number }[] = [];
  let owed = 0, felt = 0;
  const cat = (g: G, t: number, p: Pulse) => {
    const x = fx + 18 * s, y = ground + 4.6 * s, nod = p.kick * 0.5 * s;
    g.strokeStyle = g.fillStyle = "#0c0910";
    g.lineWidth = 1.7 * s;
    g.lineCap = "round";
    const flick = Math.sin(t * 1.3) * 2.4 * s;
    (g.beginPath(), g.moveTo(x + 3 * s, y - 0.8 * s), g.bezierCurveTo(x + 9 * s, y, x + 9 * s, y - 5 * s, x + 8 * s + flick, y - 8 * s), g.stroke());
    (g.beginPath(), g.moveTo(x - 4 * s, y), g.bezierCurveTo(x - 4.4 * s, y - 6 * s, x - 3 * s, y - 9 * s, x - 0.6 * s, y - 9.6 * s), g.bezierCurveTo(x + 4 * s, y - 8 * s, x + 5.4 * s, y - 3 * s, x + 4.4 * s, y), g.fill());
    const hy = y - 11 * s + nod;
    (g.beginPath(), g.ellipse(x - 1.6 * s, hy, 3.5 * s, 3 * s, 0, 0, TAU), g.fill());
    for (const k of [-1, 1]) (g.beginPath(), g.moveTo(x - 1.6 * s + k * 0.7 * s, hy - 2.4 * s), g.lineTo(x - 1.6 * s + k * 2.8 * s, hy - 5.4 * s), g.lineTo(x - 1.6 * s + k * 3.4 * s, hy - 0.8 * s), g.fill());
    // The fire's light on its side.
    g.strokeStyle = `rgb(255 170 84 / ${0.6 + p.level * 0.4})`;
    g.lineWidth = 0.42 * s;
    (g.beginPath(), g.moveTo(x - 4 * s, y - 0.6 * s), g.bezierCurveTo(x - 4.4 * s, y - 6 * s, x - 3.2 * s, y - 8.2 * s, x - 2.6 * s, y - 8.6 * s), g.stroke());
    (g.beginPath(), g.ellipse(x - 1.6 * s, hy, 3.4 * s, 2.9 * s, 0, 2.2, 4), g.stroke());
  };
  return (g, t, dt, p) => {
    g.drawImage(back, 0, 0);
    const wild = 0.62 + 0.42 * p.level + 0.3 * p.kick;
    g.globalCompositeOperation = "lighter";
    light(g, hot, fx, fy - 6 * s, (38 + 9 * wild + Math.sin(t * 9) * 0.8) * s, 0.4 * wild + 0.14);
    light(g, hot, fx, fy + s, 34 * s, 0.4 * wild, 0.2);
    for (const k of flies) light(g, fly, k.x + Math.sin(t * k.v + k.at) * 7 * u, k.y + Math.sin(t * k.v * 1.7 + k.at * 3) * 3 * u, 1.1 * u, clamp(Math.sin(t * 0.9 + k.at * 5) * 1.6 - 0.3));
    g.globalCompositeOperation = "source-over";
    for (let i = 0; i < 9; i++) {
      const k = (t * 0.07 + i / 9) % 1;
      light(g, puff, fx + (Math.sin(k * 5 + i) * 2 + k * 9) * s, fy - (12 + k * 46) * s, (3 + k * 13) * s, 0.13 * Math.sin(k * Math.PI));
    }
    g.drawImage(logs, fx - 10 * s, fy - 4.5 * s);
    g.globalCompositeOperation = "lighter";
    const wave = (k: number, v: number) => Math.sin(t * v + k * 2.3) + 0.5 * Math.sin(t * v * 1.9 + k);
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.clearRect(0, 0, blaze.width, blaze.height);
    bg.setTransform(blaze.width / bw, 0, 0, blaze.height / bh, ((bw / 2 - fx) * blaze.width) / bw, ((bh * 0.92 - fy) * blaze.height) / bh);
    bg.globalCompositeOperation = "lighter";
    for (let k = 0; k < 5; k++) tongue(bg, fx + (k - 2) * 2.1 * s, (3.1 - Math.abs(k - 2) * 0.5) * s, (15 - Math.abs(k - 2) * 3.6) * s * wild * (0.82 + 0.16 * wave(k, 5.2) + 0.24 * p.bands[k]), wave(k, 3.1) * 1.5 * s, "rgb(236 84 26 / 0.5)");
    for (let k = 0; k < 7; k++) { // licks that come loose and go out
      const up = (t * (0.7 + (k % 3) * 0.17) + k * 0.37) % 1, x = fx + (Math.sin(k * 2.7) * 3.4 * (1 - up) + wave(k, 2.6) * 0.9) * s, big = (1 - up) * (1.1 + (k % 2) * 0.5) * s;
      light(bg, hot, x, fy - (5 + up * 15 * wild) * s, big * 1.5, Math.sin(up * Math.PI) * 0.7, 2.2);
    }
    for (let k = 0; k < 3; k++) tongue(bg, fx + (k - 1) * 2 * s, 2.3 * s, (10.5 - Math.abs(k - 1) * 2.8) * s * wild * (0.84 + 0.18 * wave(k + 7, 6.4)), wave(k + 3, 4) * 1.1 * s, "rgb(255 164 48 / 0.62)");
    tongue(bg, fx, 1.8 * s, 6 * s * wild * (0.9 + 0.1 * wave(2, 8)), wave(5, 5) * 0.5 * s, "rgb(255 236 170 / 0.8)");
    g.drawImage(blaze, fx - bw / 2, fy - bh * 0.92, bw, bh);
    owed += dt * (5 + 9 * p.level) + (p.kick > felt + 0.25 ? 9 : 0);
    felt = p.kick;
    for (; owed > 1; owed--) if (sparks.length < 90) sparks.push({ x: fx + (r() - 0.5) * 6 * s, y: fy - 5 * s, vx: (r() - 0.5) * 7 * s, vy: -(9 + r() * 17) * s, age: 0, long: 1.2 + r() * 2.2 });
    for (let i = sparks.length - 1; i >= 0; i--) {
      const k = sparks[i];
      k.age += dt;
      k.x += (k.vx + Math.sin(t * 3 + i) * 3 * s) * dt;
      k.y += k.vy * dt;
      k.vy *= Math.exp(-dt * 0.35);
      if (k.age > k.long) sparks.splice(i, 1);
      else light(g, hot, k.x, k.y, 1.05 * s, (1 - k.age / k.long) * 1.2);
    }
    g.globalCompositeOperation = "source-over";
    cat(g, t, p);
  };
}

/* ---- northern lights over a lake ---- */
function lights(o: Paint): Frame {
  const { w, h, u, c, r } = o;
  const shore = h * 0.7;
  const sky = sheet(w, shore, (g) => {
    wash(g, 0, 0, w, shore, [[0, c(4, 60, -34)], [0.6, c(10, 55, -20)], [1, c(22, 50, -8)]]);
    milky(g, o, w, shore, 0.6);
    stars(g, o, w, shore, 190);
  });
  const at = hills(r, 0.66), low = hills(r, 0.6);
  const land = sheet(w, shore, (g) => {
    // Two ranges of peaks with snow on them, and mist before each.
    const haze = glow((a) => c(46, 50, 6, a));
    for (const [k, high, dark] of [[0, 0.3, 20], [1, 0.2, 11]] as const) {
      const y = (x: number) => shore - h * high * (0.44 + 0.4 * at((x / w) * 0.8 + k * 0.37) + 0.16 * Math.abs(low((x / w) * 3 + k)) + 0.04 * Math.abs(at((x / w) * 11)));
      const f = g.createLinearGradient(0, shore - h * high, 0, shore);
      f.addColorStop(0, c(dark + 14, 40, -8));
      f.addColorStop(0.5, c(dark, 42, -16));
      f.addColorStop(1, c(dark + 8, 44, -8));
      g.fillStyle = f;
      (g.beginPath(), g.moveTo(0, shore));
      for (let x = 0; x <= w; x += 2) g.lineTo(x, y(x));
      (g.lineTo(w, shore), g.fill());
      mist(g, o, haze, w, shore - 1.5 * u, 0.24);
    }
    g.fillStyle = c(5, 40, -26);
    (g.beginPath(), g.moveTo(0, shore));
    for (let x = 0; x <= w; x += 3) g.lineTo(x, shore - h * (0.03 + 0.025 * low(x / w)));
    (g.lineTo(w, shore), g.fill());
    for (let i = 0; i < 90; i++) {
      const x = r() * w;
      pine(g, x, shore - h * 0.012, (2.4 + r() * 8 * (0.35 + Math.abs(x / w - 0.5))) * u);
    }
    // A hut with its lamp on.
    const x = w * 0.27;
    g.fillStyle = c(3, 40, -26);
    g.fillRect(x, shore - 5 * u, 6 * u, 4.6 * u);
    (g.beginPath(), g.moveTo(x - u, shore - 4.8 * u), g.lineTo(x + 3 * u, shore - 8 * u), g.lineTo(x + 7 * u, shore - 4.8 * u), g.fill());
    g.fillStyle = "rgb(255 206 130)";
    g.fillRect(x + 2.1 * u, shore - 3.9 * u, 1.7 * u, 1.6 * u);
  });
  // Close by: firs at the sides, reeds, and a jetty with a boat.
  const front = sheet(w, h, (g) => {
    const dark = c(2.5, 40, -26);
    g.fillStyle = dark;
    for (const [x, tall] of [[-0.01, 66], [0.075, 46], [0.13, 30], [1.01, 58], [0.945, 40], [0.9, 24]]) pine(g, x * w, h + 2 * u, tall * u);
    grass(g, o, w, h, 260, 6 * u, dark);
    const jx = w * 0.6, jy = h * 0.875;
    g.fillStyle = dark;
    g.fillRect(jx, jy, w * 0.3, 0.9 * u);
    for (let i = 0; i < 6; i++) g.fillRect(jx + (1 + i * 4.6) * u, jy - 1.4 * u, 0.7 * u, h - jy);
    (g.beginPath(), g.moveTo(jx - 15 * u, jy + 1.2 * u), g.quadraticCurveTo(jx - 8 * u, jy + 5.4 * u, jx - 1.5 * u, jy + 1 * u), g.quadraticCurveTo(jx - 8 * u, jy + 2.6 * u, jx - 15 * u, jy + 1.2 * u), g.fill());
    corners(g, w, h, 0.4);
  });
  // The curtains are drawn small and stretched, which also makes them soft.
  const small = 4;
  const veil = sheet(w / small, shore / small, () => undefined);
  const v = veil.getContext("2d")!;
  const ray = [c(60, 95, 0, 1), c(66, 92, 34, 1), c(62, 90, -46, 1)].map((col, k) =>
    sheet(1, 64, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 64);
      const see = (a: number) => col.replace(/\/ [\d.]+\)/, `/ ${a})`);
      f.addColorStop(0, see(0));
      f.addColorStop(0.55, see(0.26 + k * 0.03));
      f.addColorStop(0.9, see(0.85));
      f.addColorStop(1, see(0));
      g.fillStyle = f;
      g.fillRect(0, 0, 1, 64);
    }));
  let shot: { x: number; y: number; age: number } | null = null, next = 4, felt = 0;
  return (g, t, dt, p) => {
    v.clearRect(0, 0, veil.width, veil.height);
    v.globalCompositeOperation = "lighter";
    for (let k = 0; k < 3; k++)
      for (let x = 0; x < veil.width; x++) {
        const s = (x / veil.width) * (w / h) * 1.2 + k * 3.1;
        const foot = 0.62 - k * 0.11 + 0.1 * Math.sin(s * 2.1 + t * 0.21 + k) + 0.06 * Math.sin(s * 4.7 - t * 0.34) + 0.02 * Math.sin(s * 11 + t * 0.8);
        const tall = 0.42 + 0.14 * Math.sin(s * 3.3 + t * 0.4 + k * 2) + 0.18 * band(p, x / veil.width);
        const a = 0.28 + 0.26 * Math.sin(s * 9 + t * 0.9 + k) + 0.12 * Math.sin(s * 23 - t * 1.7) + 0.13 * Math.sin(s * 71 + t * 1.1 + 3 * Math.sin(s * 13)) + 0.1 * Math.sin(s * 157 - t * 2.3) + 0.34 * p.level + 0.2 * p.kick;
        v.globalAlpha = clamp(a * (k ? 0.62 : 0.95));
        v.drawImage(ray[k], x, (foot - tall) * veil.height, 1, tall * veil.height);
      }
    g.drawImage(sky, 0, 0);
    g.imageSmoothingQuality = "medium";
    g.globalCompositeOperation = "lighter";
    g.drawImage(veil, 0, 0, w, shore);
    g.globalCompositeOperation = "source-over";
    next -= dt;
    if (!shot && (next < 0 || (p.kick > 0.92 && felt < 0.5 && next < 6))) (shot = { x: w * (0.1 + r() * 0.6), y: h * (0.05 + r() * 0.18), age: 0 }), (next = 9 + r() * 8);
    felt = p.kick;
    if (shot) {
      shot.age += dt / 0.8;
      const x = shot.x + shot.age * 40 * u, y = shot.y + shot.age * 15 * u;
      const f = g.createLinearGradient(x, y, x - 17 * u, y - 6.4 * u);
      f.addColorStop(0, `rgb(255 255 255 / ${Math.sin(clamp(shot.age) * Math.PI)})`);
      f.addColorStop(1, "rgb(255 255 255 / 0)");
      g.strokeStyle = f;
      g.lineWidth = 0.42 * u;
      (g.beginPath(), g.moveTo(x, y), g.lineTo(x - 17 * u, y - 6.4 * u), g.stroke());
      if (shot.age > 1) shot = null;
    }
    g.drawImage(land, 0, 0);
    // The lake: the same picture upside down, in strips that sway.
    const deep = h - shore, strip = Math.max(2, Math.round(0.8 * u));
    g.fillStyle = c(7, 55, -24);
    g.fillRect(0, shore, w, deep);
    g.globalAlpha = 0.66;
    for (let y = 0; y < deep; y += strip) {
      const from = shore - (y / deep) * shore * 0.8 - strip;
      const sway = Math.sin(y / (1.5 * u) + t * 1.7) * (0.25 + (y / deep) * 1.5) * u;
      g.drawImage(sky, 0, Math.max(0, from), w, strip, sway - 2 * u, shore + y, w + 4 * u, strip);
      g.drawImage(land, 0, Math.max(0, from), w, strip, sway - 2 * u, shore + y, w + 4 * u, strip);
      g.globalCompositeOperation = "lighter";
      g.drawImage(veil, 0, Math.max(0, from / small), veil.width, Math.max(0.5, strip / small), sway - 2 * u, shore + y, w + 4 * u, strip);
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;
    wash(g, 0, shore, w, deep, [[0, c(60, 70, 0, 0.16)], [0.1, c(10, 50, -20, 0.06)], [1, c(3, 60, -30, 0.6)]]);
    g.drawImage(front, 0, 0);
  };
}

/* ---- jellyfish ---- */
function deep(o: Paint): Frame {
  const { w, h, u, c, r } = o;
  const back = sheet(w, h, (g) => {
    wash(g, 0, 0, w, h, [[0, c(34, 66, 8)], [0.35, c(18, 66)], [1, c(4, 66, -24)]]);
    light(g, glow((a) => c(76, 80, 10, a)), w * 0.4, -h * 0.1, h * 0.8, 0.5, 0.8); // the sun, far above
    // Rocks and coral, each row nearer and darker.
    for (const [k, high, l] of [[0, 0.24, 15], [1, 0.16, 8], [2, 0.07, 3]] as const) {
      const bed = hills(r, 0.68), y = (x: number) => h - h * high * (0.5 + 0.5 * bed((x / w) * (0.8 + k * 0.3)) + 0.5 * Math.abs(x / w - 0.5));
      const f = g.createLinearGradient(0, h * (1 - high * 1.3), 0, h);
      f.addColorStop(0, c(l + 6, 62, -12));
      f.addColorStop(1, c(l, 62, -22));
      g.fillStyle = f;
      (g.beginPath(), g.moveTo(0, h));
      for (let x = 0; x <= w; x += 3) g.lineTo(x, y(x));
      (g.lineTo(w, h), g.fill());
      g.lineCap = "round";
      const branch = (x: number, y: number, long: number, way: number, thick: number) => {
        if (long < 0.7 * u) return;
        const nx = x + Math.cos(way) * long, ny = y + Math.sin(way) * long;
        g.lineWidth = thick;
        (g.beginPath(), g.moveTo(x, y), g.lineTo(nx, ny), g.stroke());
        for (const d of [-0.45, 0.4]) branch(nx, ny, long * (0.64 + r() * 0.16), way + d + (r() - 0.5) * 0.3, thick * 0.72);
      };
      for (let i = 0; i < 7; i++) {
        const x = r() * w;
        g.strokeStyle = r() < 0.4 ? c(l + 14, 60, 60) : c(l + 7, 62, -14);
        branch(x, y(x) + u, (1.6 + r() * 2.2) * u * (0.7 + k * 0.4), -Math.PI / 2 + (r() - 0.5) * 0.4, (0.5 + k * 0.2) * u);
      }
    }
    corners(g, w, h, 0.5);
  });
  const shine = glow((a) => c(74, 95, 6, a));
  const jelly = Array.from({ length: 6 }, (_, i) => ({ x: ((i * 0.618 + 0.22) % 1) * w, y: (0.16 + ((i * 0.37) % 1) * 0.66) * h, s: [7.4, 4.8, 6, 3.4, 4.2, 2.8][i] * Math.min(u, w / 46), at: r() * TAU, turn: [0, 40, -34, 18, -58, 8][i], tilt: (r() - 0.5) * 0.4, push: 0 }));
  const dust = Array.from({ length: 70 }, () => ({ x: r() * w, y: r() * h, v: (0.4 + r() * 1.6) * u, s: (0.25 + r() ** 2 * 0.7) * u, at: r() * TAU }));
  const weed = Array.from({ length: 16 }, () => ({ x: r() * w, tall: (8 + r() * 20) * u, at: r() * TAU, s: (0.5 + r() * 0.7) * u }));
  // One soft beam, stretched for each.
  const beam = sheet(80, 200, (g) => {
    g.filter = "blur(7px)";
    const f = g.createLinearGradient(0, 0, 0, 200);
    f.addColorStop(0, c(82, 80, 10, 0.9));
    f.addColorStop(1, c(82, 80, 10, 0));
    g.fillStyle = f;
    (g.beginPath(), g.moveTo(24, -10), g.lineTo(40, -10), g.lineTo(62, 200), g.lineTo(18, 200), g.fill());
  });
  const shoal = Array.from({ length: 34 }, () => ({ x: (r() + r() - 1) * 17, y: (r() + r() - 1) * 6, s: 0.5 + r() * 0.5, at: r() * TAU }));
  let felt = 0;
  return (g, t, dt, p) => {
    g.drawImage(back, 0, 0);
    // Small fish, far off, turning as one.
    const span = w + 60 * u, sx = ((t * 3.4 * u + w * 0.3) % span) - 30 * u, sy = h * 0.6 + Math.sin(t * 0.23) * 7 * u;
    g.fillStyle = c(58, 60, 0, 0.6);
    for (const f of shoal) {
      const x = sx + (f.x + Math.sin(t * 0.5 + f.at) * 1.2) * u, y = sy + (f.y + Math.sin(t * 0.7 + f.x * 0.2 + f.at) * 0.8) * u, z = f.s * u, tail = Math.sin(t * 9 + f.at) * 0.3 * z;
      (g.beginPath(), g.moveTo(x + z * 1.3, y), g.quadraticCurveTo(x, y - z * 0.75, x - z, y), g.lineTo(x - z * 1.7, y - z * 0.5 + tail), g.lineTo(x - z * 1.7, y + z * 0.5 + tail), g.lineTo(x - z, y), g.quadraticCurveTo(x, y + z * 0.75, x + z * 1.3, y), g.fill());
    }
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) {
      g.globalAlpha = clamp(0.2 + 0.12 * Math.sin(t * 0.5 + i * 1.7) + 0.14 * p.level);
      g.drawImage(beam, w * (i * 0.15 - 0.08) + Math.sin(t * 0.17 + i * 2) * 7 * u, 0, (24 + i * 4) * u, h * (0.74 + (i % 3) * 0.1));
      g.globalAlpha = 1;
    }
    for (const d of dust) {
      d.y -= d.v * dt;
      if (d.y < -u) (d.y = h + u), (d.x = r() * w);
      light(g, shine, d.x + Math.sin(t * 0.7 + d.at) * u, d.y, d.s * 1.6, 0.25 + 0.3 * Math.sin(t + d.at) + p.kick * 0.25);
    }
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = c(6, 55, -20);
    g.lineCap = "round";
    for (const k of weed) {
      g.lineWidth = k.s;
      const sway = Math.sin(t * 0.8 + k.at) * k.tall * 0.2;
      (g.beginPath(), g.moveTo(k.x, h), g.bezierCurveTo(k.x + k.tall * 0.1, h - k.tall * 0.4, k.x - sway, h - k.tall * 0.7, k.x + sway, h - k.tall), g.stroke());
    }
    const hit = p.kick > felt + 0.25;
    felt = p.kick;
    g.globalCompositeOperation = "lighter";
    for (const [i, j] of jelly.entries()) {
      if (hit && i % 2 === Math.floor(t) % 2) j.push = 1;
      j.push *= Math.exp(-dt * 1.7);
      const idle = 0.5 + 0.5 * Math.sin(t * 1.15 + j.at);
      const shut = clamp(j.push * 0.8 + idle * 0.32); // how far the bell is drawn in
      j.y -= (0.7 + j.push * 5.5) * u * dt;
      j.x += Math.sin(t * 0.3 + j.at) * 0.7 * u * dt;
      if (j.y < -j.s * 5) (j.y = h + j.s * 2), (j.x = (0.08 + r() * 0.84) * w);
      const wide = j.s * (1.16 - shut * 0.34), tall = j.s * (0.92 + shut * 0.3);
      light(g, shine, j.x, j.y, j.s * (2.6 + j.push), 0.26 + j.push * 0.3);
      g.save();
      g.translate(j.x, j.y);
      g.rotate(j.tilt + Math.sin(t * 0.4 + j.at) * 0.12);
      g.lineCap = "round";
      for (let k = 0; k < 9; k++) {
        const x = ((k - 4) / 4) * wide * 0.8, inner = k > 2 && k < 6;
        const long = j.s * (inner ? 2.1 : 3) * (1 + shut * 0.18);
        g.strokeStyle = c(78, 85, j.turn, inner ? 0.42 : 0.24);
        g.lineWidth = j.s * (inner ? 0.13 : 0.045);
        const at = (n: number) => Math.sin(t * 1.6 - n * 2.4 + j.at + k * 0.5) * j.s * 0.34 * n;
        (g.beginPath(), g.moveTo(x, tall * 0.1), g.bezierCurveTo(x + at(0.4), long * 0.36, x * 0.7 + at(0.9), long * 0.7, x * 0.6 + at(1.5), long), g.stroke());
      }
      const f = g.createRadialGradient(0, -tall * 0.5, 0, 0, -tall * 0.2, j.s * 1.3);
      f.addColorStop(0, c(88, 90, j.turn, 0.78));
      f.addColorStop(0.55, c(64, 88, j.turn, 0.42));
      f.addColorStop(1, c(56, 88, j.turn, 0.2));
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(-wide, tall * 0.12);
      g.bezierCurveTo(-wide * 1.06, -tall * 1.25, wide * 1.06, -tall * 1.25, wide, tall * 0.12);
      for (let k = 0; k < 6; k++) {
        const x = wide - ((k + 1) / 6) * wide * 2;
        g.quadraticCurveTo(x + wide / 6, tall * 0.34, x, tall * 0.12);
      }
      g.fill();
      g.strokeStyle = c(92, 90, j.turn, 0.34);
      g.lineWidth = j.s * 0.05;
      for (const k of [-0.55, -0.2, 0.2, 0.55]) (g.beginPath(), g.moveTo(k * wide * 0.4, -tall * 0.78), g.quadraticCurveTo(k * wide * 1.1, -tall * 0.4, k * wide * 1.2, tall * 0.1), g.stroke());
      g.restore();
    }
    g.globalCompositeOperation = "source-over";
  };
}

/* ---- sky lanterns over a village ---- */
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

const SCENES = { rain, drive, fire, lights, deep, lanterns };
export type SceneId = keyof typeof SCENES;
export const SCENE_NAMES: Record<SceneId, string> = { rain: "Rainy window", drive: "Night drive", fire: "Campfire", lights: "Northern lights", deep: "Deep sea", lanterns: "Sky lanterns" };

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
