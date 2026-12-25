// Pixel-art loops, like the GIFs people play lofi to. Each is painted about 216 dots high, in the colours of the cover;
// what stands still is painted once, and a frame only moves a few boxes on top of it.

import { clamp, dice, paint, TAU, type Paint } from "./sceneArt";

type G = OffscreenCanvasRenderingContext2D;
type Sheet = OffscreenCanvas;
type Beat = { level: number; kick: number };
type Frame = (g: G, t: number, p: Beat) => void;
type Ink = Paint["c"];
type Scene = (w: number, h: number, c: Ink) => Frame;

/** How many dots high a loop is; a window's height is split into about this many. */
export const ROWS = 216;

const sheet = (w: number, h: number, draw: (g: G) => void): Sheet => {
  const s = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  draw(s.getContext("2d")!);
  return s;
};
const box = (g: G, colour: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = colour;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
// Colours blend by mixing their dots, as in old games.
const MIX = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const mixed = (x: number, y: number, much: number) => much > (MIX[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** From the first colour at the top to the last at the bottom. */
function fade(g: G, x: number, y: number, w: number, h: number, colours: string[]) {
  for (let j = 0; j < h; j++) {
    const v = (j / h) * (colours.length - 1), i = Math.floor(v);
    box(g, colours[i], x, y + j, w);
    for (let k = 0; k < w; k++) if (mixed(k, j, v - i)) box(g, colours[i + 1], x + k, y + j);
  }
}
/** A light that thins out into its surroundings. */
function halo(g: G, colour: string, x: number, y: number, r: number, much = 0.6, flat = 1) {
  g.globalAlpha = 0.3;
  for (const more of [1, 2.2]) // two thin layers, so the dots stay soft
    for (let j = Math.floor(-r * flat); j <= r * flat; j++)
      for (let i = -r; i <= r; i++) if (mixed(Math.round(x + i) & 3, Math.round(y + j) & 3, (1 - Math.hypot(i, j / flat) / r) * much * more)) box(g, colour, x + i, y + j);
  g.globalAlpha = 1;
}
function disc(g: G, colour: string, x: number, y: number, r: number, flat = 1) {
  for (let j = Math.ceil(-r * flat); j <= r * flat; j++) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - (j / flat) ** 2)));
    box(g, colour, x - half, y + j, half * 2 + 1);
  }
}
/** A small picture written out: each letter is a dot of that colour. */
function sprite(g: G, rows: string[], ink: Record<string, string>, x: number, y: number) {
  rows.forEach((row, j) => [...row].forEach((k, i) => ink[k] && box(g, ink[k], x + i, y + j)));
}
/** Hills as steps of dots. */
function ridge(g: G, colour: string, w: number, h: number, top: (x: number) => number) {
  for (let x = 0; x < w; x++) box(g, colour, x, top(x), 1, h);
}
/** The picture above `y`, upside down in the wet or the water below it. */
function mirror(g: G, copy: Sheet, y: number, rows: number, t: number, sway: number, tint: string, squash = 1) {
  const { width: w } = copy, k = copy.getContext("2d")!;
  k.drawImage(g.canvas, 0, 0);
  for (let j = 0; j < rows; j++) g.drawImage(copy, 0, Math.max(0, y - 1 - Math.round(j * squash)), w, 1, Math.round(Math.sin(j * 0.9 + t * 2.2) * sway * (0.3 + j / rows)), y + j, w, 1);
  box(g, tint, 0, y, w, rows);
}

type Light = { x: number; y: number; w: number; h: number; at: number };
/** A row of houses from `x` on. Gives back its windows. */
function houses(g: G, r: () => number, x: number, to: number, base: number, [low, high]: [number, number], wall: string[], edge: string, pane = 2): Light[] {
  const out: Light[] = [];
  while (x < to) {
    const w = 14 + Math.floor(r() * 5) * 4, h = Math.round(low + r() * (high - low)), y = base - h;
    box(g, wall[Math.floor(r() * wall.length)], x, y, w, h + 4);
    box(g, edge, x, y, w, 1);
    box(g, edge, x, y, 1, h);
    if (r() < 0.4) box(g, edge, x + w / 2, y - 7, 1, 7);
    else if (r() < 0.5) box(g, wall[0], x + 4, y - 4, 6, 4);
    for (let j = y + 5; j < base - 5; j += pane + 4) for (let i = x + 3; i < x + w - pane; i += pane + 3) out.push({ x: i, y: j, w: pane, h: pane + 1, at: r() });
    x += w + (r() < 0.3 ? 2 : 0);
  }
  return out;
}
const WARM = ["#ffd97a", "#ffc25a", "#ffe9a8", "#ff9f5a"];
/** Someone comes home, someone goes to bed. */
function lit(g: G, all: Light[], t: number, share: number, colours = WARM) {
  for (const l of all) {
    const turn = Math.floor(t / (9 + l.at * 14) + l.at * 40);
    if ((Math.sin(turn * 12.9 + l.at * 78.2) * 43758.5) % 1 > 1 - share * 1.5) box(g, colours[Math.floor(l.at * 97) % colours.length], l.x, l.y, l.w, l.h);
  }
}
/** Long thin clouds, one row of dots on another. */
function streaks(g: G, r: () => number, w: number, from: number, to: number, n: number, colour: string) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = from + r() * (to - from), long = 24 + r() * 60;
    for (let j = 0; j < 3; j++) box(g, colour, x + (j === 1 ? 0 : 4 + r() * long * 0.4), y + j, long * (j === 1 ? 1 : 0.3 + r() * 0.35));
  }
}
/** The Milky Way in dots. */
function milky(g: G, r: () => number, w: number, h: number, colour: string, faint: string) {
  for (let i = 0; i < 1100; i++) {
    const k = r(), off = (r() + r() + r() - 1.5) * h * 0.34;
    box(g, r() < 0.12 ? colour : faint, w * (0.05 + k * 0.9) + off * 0.5, h * (0.95 - k * 0.9) + off);
  }
}
const drops = (seed: number, n: number) => {
  const q = dice(seed);
  return Array.from({ length: n }, () => ({ x: q(), at: q(), pace: 0.8 + q() * 0.5 }));
};
/** Slanted rain over a part of the picture. */
function rain(g: G, all: ReturnType<typeof drops>, t: number, colour: string, x: number, y: number, w: number, h: number, long = 5) {
  g.fillStyle = colour;
  for (const d of all) {
    const k = (t * d.pace * 1.6 + d.at) % 1, top = y + k * (h + long) - long, from = Math.max(y, top);
    g.fillRect(Math.round(x + (((d.x * w - k * 14) % w) + w) % w), Math.round(from), 1, Math.round(Math.min(y + h, top + long) - from));
  }
}
function steam(g: G, colour: (a: number) => string, x: number, y: number, t: number, high: number, wide = 2) {
  for (let i = 0; i < 9; i++) {
    const k = (t * 0.32 + i / 9) % 1;
    box(g, colour((1 - k) * 0.6), x + Math.sin(k * 7 + i * 2 + t) * wide * (0.4 + k), y - k * high, 1 + (k > 0.4 ? 1 : 0), 2);
  }
}

/* ---- a cat at a window, and the city in the rain behind it ---- */
const CAT = [
  "...x...x..............",
  "...xx.xx.....xxxx.....",
  "..xxxxxxx.xxxxxxxxx...",
  "..xexxxexxxxxxxxxxxx..",
  "..xxxnxxxxxxxxxxxxxxx.",
  "...xxxxxxxxxxxxxxxxxx.",
  "..xxxxxxxxxxxxxxxxxxxx",
  ".xxxxxxxxxxxxxxxxxxxxx",
];
const room: Scene = (W, H, c) => {
  const x0 = Math.round(W * 0.3), y0 = 20, w = Math.round(W * 0.54), h = 118, sill = y0 + h, desk = 178;
  const q = dice(4), wood = [c(12, 42, 16), c(17, 42, 18), c(24, 44, 20)];
  let near: Light[] = [], far: Light[] = [];
  const city = sheet(w, h, (g) => {
    fade(g, 0, 0, w, h, [c(9, 58, -26), c(15, 58, -14), c(24, 56, 6), c(36, 56, 26)]);
    halo(g, c(60, 60, 20), w * 0.74, 28, 30, 0.45);
    disc(g, c(86, 60, 20), w * 0.74, 28, 8);
    far = houses(g, q, -4, w, h, [34, 66], [c(21, 50, 4), c(19, 50, -2)], c(27, 50, 8));
    near = houses(g, q, -8, w, h, [16, 46], [c(11, 50, -12), c(9, 50, -18)], c(17, 48, -8), 3);
  });
  const books = [c(48, 50, 0), c(38, 52, 40), c(56, 46, -30), c(30, 48, 14), c(62, 40, 60)];
  const inside = sheet(W, H, (g) => {
    fade(g, 0, 0, W, H, [c(9, 40, 6), c(13, 42, 12), c(17, 42, 18)]);
    halo(g, "#ffb65a", W * 0.14, 128, 74, 0.5);
    g.clearRect(x0, y0, w, h);
    for (const [x, y, a, b] of [[x0 - 4, y0 - 4, w + 8, 4], [x0 - 4, y0, 4, h], [x0 + w, y0, 4, h], [x0 + w / 3, y0, 2, h], [x0 + (w * 2) / 3, y0, 2, h], [x0, y0 + 40, w, 2]]) {
      box(g, wood[2], x, y, a, b);
      box(g, wood[0], x, y + b - 1, a, 1);
    }
    box(g, c(34, 42, 22), x0 - 10, sill, w + 20, 3);
    box(g, wood[1], x0 - 10, sill + 3, w + 20, 4);
    // curtains
    for (const [x, way] of [[x0 - 14, 1], [x0 + w + 13, -1]])
      for (let j = y0 - 8; j < sill + 18; j++) for (let i = 0; i < 17; i++) box(g, i % 5 < 2 ? c(22, 46, -20) : c(28, 46, -20), x + way * (i + Math.round(Math.sin(j / 19) * 2)), j);
    box(g, wood[2], x0 - 22, y0 - 10, w + 44, 2);
    // shelf
    for (const [y, seed] of [[44, 3], [82, 7]]) {
      const r = dice(seed), to = x0 - 34;
      box(g, wood[2], 8, y, to - 8, 2);
      box(g, wood[0], 8, y + 2, to - 8, 1);
      for (let x = 12; x < to - 8; ) {
        const a = 3 + Math.floor(r() * 3), b = 12 + Math.floor(r() * 9);
        if (r() < 0.82) box(g, books[Math.floor(r() * 5)], x, y - b, a, b), box(g, c(74, 30), x + 1, y - b + 3, Math.max(1, a - 2), 1);
        x += a + (r() < 0.15 ? 6 : 0);
      }
    }
    // on the other wall: a clock, two pictures and a plant that hangs down
    const wx = x0 + w + 34;
    if (W - wx > 20) {
      disc(g, wood[2], wx + 8, 36, 9);
      disc(g, c(82, 30, 20), wx + 8, 36, 7);
      box(g, wood[0], wx + 8, 31, 1, 6);
      box(g, wood[0], wx + 8, 36, 5, 1);
      for (const [x, y, a, b, k] of [[wx - 2, 58, 22, 28, 0], [wx + 4, 94, 18, 16, 1]]) {
        box(g, wood[2], x, y, a, b);
        fade(g, x + 2, y + 2, a - 4, b - 4, k ? [c(30, 50, 40), c(56, 60, 20)] : [c(24, 56, -20), c(40, 56, 10), c(62, 60, 30)]);
        disc(g, "#ffd98a", x + a / 2 + 2, y + b * 0.4, k ? 2 : 4);
        for (let i = 0; i < a - 4; i++) box(g, c(14, 46, -10), x + 2 + i, y + b - 5 - Math.round(3 * Math.sin(i / 3 + k)), 1, 3 + Math.round(3 * Math.sin(i / 3 + k)));
      }
    }
    for (let i = 0; i < 9; i++) for (let j = 0, long = 12 + ((i * 11) % 26); j < long; j++) if (j % 3 < 2) box(g, i % 2 ? "#2c6f55" : "#3f8f63", W * 0.24 - 6 + i * 1.6 + Math.sin(j / 5 + i) * 1.5, 84 + j, 2, 1);
    // desk
    box(g, c(36, 44, 22), 0, desk, W, 2);
    fade(g, 0, desk + 2, W, H - desk, [c(24, 44, 20), c(14, 42, 16)]);
    halo(g, "#ffcf7a", W * 0.14, desk + 5, 58, 0.6, 0.2);
    // lamp
    const lx = Math.round(W * 0.14);
    box(g, wood[0], lx - 9, desk - 3, 19, 3);
    box(g, c(40, 20), lx, desk - 40, 2, 38);
    for (let j = 0; j < 15; j++) box(g, j > 12 ? "#fff0c0" : "#f0a848", lx - 6 - j * 0.7, desk - 54 + j, 14 + j * 1.4, 1);
    // a plant
    const px = Math.round(W * 0.92);
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI * (0.08 + (i / 12) * 0.84), long = 20 + ((i * 7) % 13);
      for (let k = 0; k < long; k++) box(g, i % 2 ? "#3f8f63" : "#2c6f55", px + Math.cos(a) * k, desk - 16 + Math.sin(a) * k + (k * k) / 70, 2, 2);
    }
    for (let j = 0; j < 17; j++) box(g, j < 3 ? "#d9805a" : "#b8623f", px - 9 + j / 5, desk - 16 + j, 19 - (j / 5) * 2, 1);
    // a tape player
    const tx = Math.round(W * 0.64);
    box(g, c(46, 34, 10), tx, desk - 25, 52, 25);
    box(g, c(58, 34, 10), tx, desk - 25, 52, 2);
    box(g, c(28, 34, 10), tx + 8, desk - 31, 36, 2);
    box(g, c(28, 34, 10), tx + 8, desk - 31, 2, 6);
    box(g, c(28, 34, 10), tx + 42, desk - 31, 2, 6);
    for (const i of [10, 41]) disc(g, c(14, 30, 10), tx + i, desk - 11, 7), disc(g, c(24, 30, 10), tx + i, desk - 11, 3);
    box(g, c(10, 40, 0), tx + 19, desk - 21, 14, 17);
    // a cup
    const mx = Math.round(W * 0.34);
    box(g, c(84, 30, 20), mx, desk - 10, 12, 10);
    box(g, c(70, 30, 20), mx, desk - 2, 12, 2);
    box(g, c(84, 30, 20), mx + 12, desk - 8, 3, 1);
    box(g, c(84, 30, 20), mx + 14, desk - 8, 1, 5);
    box(g, c(84, 30, 20), mx + 12, desk - 4, 3, 1);
    // books, one of them open
    for (const [i, a, col] of [[0, 30, "#b8523f"], [1, 26, "#3f7f8f"], [2, 28, "#d9a24f"]] as const) box(g, col, W * 0.8 - a / 2 + i, desk - 5 - i * 5, a, 5), box(g, "rgb(255 255 255 / 0.25)", W * 0.8 - a / 2 + i, desk - 5 - i * 5, a, 1);
    // paper and a pencil
    for (let j = 0; j < 9; j++) box(g, c(88, 24, 20), W * 0.44 + j, desk + 6 + j, 30, 1);
    for (let j = 0; j < 3; j++) box(g, c(60, 24, 20), W * 0.44 + 6 + j * 2, desk + 8 + j * 2, 17, 1);
  });
  const wet = drops(12, 90), run = drops(5, 18), bulbs = Math.floor((W - 20) / 15);
  const cx = x0 + Math.round(w * 0.42), tx = Math.round(W * 0.64), mx = Math.round(W * 0.34);
  return (g, t, p) => {
    g.drawImage(city, x0, y0);
    g.save();
    g.translate(x0, y0);
    lit(g, far, t, 0.45);
    lit(g, near, t + 90, 0.4);
    g.restore();
    const flash = t % 23;
    if (flash < 0.12 || (flash > 0.24 && flash < 0.32)) box(g, "rgb(255 255 255 / 0.22)", x0, y0, w, h);
    rain(g, wet, t, c(78, 50, 0, 0.5), x0, y0, w, h);
    for (const d of run) {
      const k = (t * 0.07 * d.pace + d.at) % 1, y = y0 + (k + 0.03 * Math.sin(k * 40)) * h;
      box(g, c(86, 50, 0, 0.28), x0 + d.x * w, y - 9, 1, 9);
      box(g, c(92, 50, 0, 0.8), x0 + d.x * w, y, 1, 2);
    }
    g.drawImage(inside, 0, 0);
    // fairy lights over the window
    for (let i = 0; i < bulbs; i++) {
      const x = 10 + i * 15, y = 5 + Math.round(Math.sin(((i % 6) / 6) * Math.PI) * 5), on = (i + Math.floor(t * 1.4)) % 3 > 0;
      for (let k = 0; k < 15; k++) box(g, c(30, 30), x + k, 5 + Math.round(Math.sin((((i + k / 15) % 6) / 6) * Math.PI) * 5));
      box(g, on ? WARM[i % 4] : c(38, 40, 20), x, y + 1, 2, 3);
      if (on) box(g, "rgb(255 210 120 / 0.2)", x - 1, y, 4, 5);
    }
    // the cat breathes, looks up now and then, and flicks its tail
    const fur = "#d98a52", up = t % 11 > 8.6 && t % 0.9 > 0.08, breath = Math.sin(t * 1.7) > 0.3 ? 1 : 0;
    box(g, fur, cx + 12, sill - 8 - breath, 7, 2);
    sprite(g, CAT, { x: fur, e: up ? "#2a2030" : "#8a4f30", n: "#8a4f30" }, cx, sill - 8);
    for (const k of [12, 15, 18]) box(g, "#b3683a", cx + k, sill - 7, 1, 3);
    const flick = Math.sin(t * 1.1) * (t % 7 > 4 ? 4 : 1.5);
    for (let k = 0; k < 16; k++) box(g, k % 5 > 3 ? "#b3683a" : fur, cx + 19 + Math.sin(k / 6) * 2 + (flick * k * k) / 256, sill - 2 + k, 2, 1);
    steam(g, (a) => `rgb(255 255 255 / ${a})`, mx + 5, desk - 12, t, 22);
    for (let i = 0; i < 5; i++) {
      const n = 2 + Math.round((p.level ? p.level * 11 : 2) * (0.5 + 0.5 * Math.abs(Math.sin(t * (3 + i) + i * 2))));
      box(g, i % 2 ? "#ff7f8f" : "#ffd35a", tx + 20 + i * 2.5, desk - 5 - n, 2, n);
    }
  };
};

/* ---- the last train, over the river ---- */
const train: Scene = (W, H, c) => {
  const water = 158, rail = 122, q = dice(11), copy = new OffscreenCanvas(W, H);
  let far: Light[] = [], near: Light[] = [];
  const back = sheet(W, H, (g) => {
    fade(g, 0, 0, W, water, [c(7, 60, -34), c(12, 60, -24), c(20, 60, -6), c(32, 60, 18), c(46, 62, 34)]);
    milky(g, dice(5), W * 0.8, 96, c(82, 50, 10, 0.8), c(50, 60, 0, 0.35));
    streaks(g, dice(6), W, 48, 84, 9, c(44, 50, 20, 0.35));
    halo(g, c(70, 60, 10), W * 0.72, 40, 46, 0.4);
    disc(g, c(90, 60, 20), W * 0.72, 40, 15);
    for (const [x, y, r] of [[-5, -4, 3], [4, 3, 4], [-3, 7, 2], [7, -6, 2]]) disc(g, c(82, 50, 20), W * 0.72 + x, 40 + y, r);
    far = houses(g, q, -6, W, water, [44, 88], [c(20, 54, 2), c(18, 54, -4)], c(26, 54, 6));
    near = houses(g, q, -10, W, water, [18, 54], [c(11, 54, -14), c(9, 54, -20)], c(17, 52, -8), 3);
  });
  const bank = sheet(W, H, (g) => {
    const dark = c(4, 44, -24), rim = c(30, 48, 10), at = Math.round(W * 0.2);
    for (let x = 0; x < W; x++) box(g, dark, x, H - 9 - 13 * Math.max(0, 1 - Math.abs(x - at) / (W * 0.3)) ** 0.6 - (x % 7 === 0 ? 2 : 0), 1, 40);
    for (let i = 0; i < W / 5; i++) { const x = Math.round((Math.sin(i * 77.7) * 0.5 + 0.5) * W), long = 5 + ((i * 7) % 11); for (let k = 0; k < long; k++) box(g, dark, x + (k * k) / 40, H - 9 - k); }
    // a bench under a lamp, two who watch the trains, and their cat
    const y = H - 24;
    box(g, dark, at - 17, y - 5, 36, 2);
    box(g, dark, at - 17, y - 11, 36, 2);
    for (const x of [-15, 15]) box(g, dark, at + x, y - 11, 2, 14);
    for (const [x, tall] of [[-9, 15], [0, 13]]) {
      box(g, dark, at + x, y - tall, 7, tall - 4);
      disc(g, dark, at + x + 3, y - tall - 3, 3);
      box(g, rim, at + x + 6, y - tall - 5, 1, 4);
      box(g, rim, at + x + 7, y - tall + 1, 1, 7);
    }
    sprite(g, ["x.x..", "xxx..", "xxx..", "xxxx.", "xxxxx"], { x: dark }, at + 11, y - 10);
    box(g, dark, at + 32, y - 48, 2, 52);
    box(g, dark, at + 24, y - 49, 10, 2);
    box(g, "#ffe2a0", at + 24, y - 47, 5, 2);
    halo(g, "#ffc978", at + 26, y - 44, 26, 0.5);
  });
  const signs = [[0.12, 96, "#ff7f9c"], [0.38, 88, "#7fe6ff"], [0.62, 92, "#ffd35a"], [0.88, 86, "#ff7f9c"]] as const;
  const bridge = sheet(W, H, (g) => {
    const dark = c(6, 44, -20), edge = c(24, 46, 0);
    box(g, dark, 0, rail, W, 6);
    box(g, edge, 0, rail, W, 1);
    for (let x = -10; x < W; x += 46) {
      box(g, dark, x, rail + 6, 7, water - rail - 6);
      box(g, edge, x, rail + 6, 1, water - rail - 6);
      for (let k = 0; k < 8; k++) box(g, dark, x - 8 + k, rail + 6, 1, k), box(g, dark, x + 14 - k, rail + 6, 1, k);
      box(g, dark, x + 3, rail - 26, 2, 26);
      box(g, dark, x - 2, rail - 24, 12, 1);
    }
    box(g, dark, 0, rail - 25, W, 1);
  });
  const CARS = 5, LONG = 62;
  const cars = sheet(CARS * LONG, 20, (g) => {
    const r = dice(8);
    for (let i = 0; i < CARS; i++) {
      const x = i * LONG;
      box(g, c(74, 26, 10), x, 1, LONG - 2, 17);
      box(g, c(88, 26, 10), x, 1, LONG - 2, 2);
      box(g, c(56, 70, 0), x, 13, LONG - 2, 2);
      box(g, c(30, 30, 0), x + 2, 18, LONG - 6, 2);
      box(g, c(20, 30, 0), x + LONG - 2, 5, 2, 12);
      for (let k = 0; k < 7; k++) {
        const door = k === 2 || k === 5, a = x + 4 + k * 8;
        box(g, "#ffe9a8", a, door ? 4 : 5, door ? 4 : 6, door ? 13 : 6);
        if (!door && r() < 0.6) box(g, "#4a3850", a + 1 + r() * 2, 7, 3, 4), box(g, "#4a3850", a + 2, 6, 1, 1);
      }
    }
    box(g, "#fff6d0", 0, 10, 2, 3);
  });
  const stars = Array.from({ length: 70 }, () => ({ x: q() * W, y: q() ** 1.5 * 92, at: q() }));
  return (g, t, p) => {
    g.drawImage(back, 0, 0);
    for (const s of stars) if (Math.sin(t * (0.6 + s.at) + s.at * 60) > -0.5) box(g, c(88, 40, 0, s.at > 0.8 ? 1 : 0.55), s.x, s.y);
    const star = (t % 17) / 0.9; // one falls now and then
    if (star < 1) for (let k = 0; k < 9; k++) box(g, `rgb(255 255 255 / ${(1 - k / 9) * (1 - star)})`, W * 0.2 + star * 70 - k * 2, 14 + star * 26 - k * 0.7, 2);
    // back over the windows of the houses only: the stars must not shine through them
    g.drawImage(back, 0, 60, W, water - 60, 0, 60, W, water - 60);
    lit(g, far, t, 0.42);
    lit(g, near, t + 50, 0.4);
    signs.forEach(([x, y, col], i) => { // signs on the houses
      const on = (t * 0.7 + i) % 7 > 0.3;
      box(g, c(5, 40, -20), x * W - 1, y - 1, 7, 22);
      if (on) for (let k = 0; k < 4; k++) box(g, col, x * W + (k % 2 ? 1 : 0), y + 1 + k * 5, k % 2 ? 3 : 5, 3), box(g, col, x * W + 2, y + 1 + k * 5, 1, 4);
    });
    const go = W + CARS * LONG, x = W - ((t * 74) % (go * 1.7));
    if (x > -CARS * LONG) {
      g.drawImage(cars, Math.round(x), rail - 19 + (Math.floor(t * 6) % 5 ? 0 : 1));
      if (t % 1.3 < 0.09) box(g, "#e8f6ff", x + 90, rail - 26, 3, 3), box(g, "#bfe6ff", x + 88, rail - 25, 7, 1);
    }
    g.drawImage(bridge, 0, 0);
    mirror(g, copy, water, H - water, t, 3, c(9, 60, -10, 0.45), 1.5);
    box(g, c(50, 50, 10, 0.5), 0, water, W, 1);
    for (let i = 0; i < 40; i++) {
      const a = Math.sin(i * 91.7) * 0.5 + 0.5, y = water + 3 + ((i * 17) % (H - water - 4)), on = Math.sin(t * 1.3 + i * 2.4);
      if (on > 0.2) box(g, c(76, 60, 16, 0.3 + p.level * 0.4), a * W + Math.sin(t * 0.3 + i) * 6, y, 3 + on * 6);
    }
    g.drawImage(bank, 0, 0);
  };
};

/* ---- the sun goes down over the sea ---- */
const cloud = (seed: number, w: number, colours: string[]) =>
  sheet(w, 20, (g) => {
    colours.forEach((colour, i) => {
      const r = dice(seed);
      for (let k = 0; k < 8; k++) disc(g, colour, 8 + (k / 7) * (w - 17), 14 + i * 2 - Math.sin((k / 7) * Math.PI) * 4 * r(), Math.max(1, 3 + Math.sin((k / 7) * Math.PI) * (3 + r() * 5) - i * 1.5), 0.8);
    });
    g.clearRect(0, 17, w, 3);
  });
const BOAT = ["......s.......", "......ss......", ".....zsss.....", "....zzssss....", "...zzzsssss...", "..zzzzssssss..", ".zzzzzsssssss.", "......m.......", "hhhhhhhhhhhhhh", ".hhhhhhhhhhhh.", "..hhhhhhhhhh.."];
const coast: Scene = (W, H, c) => {
  const sea = 122, sand = H - 32, sx = Math.round(W * 0.6), sy = 104, R = 40, q = dice(21);
  const back = sheet(W, H, (g) => {
    fade(g, 0, 0, W, sea, [c(13, 58, -46), c(24, 58, -34), c(38, 62, -14), c(54, 72, 8), c(68, 82, 26)]);
    halo(g, "#ffd9a0", sx, sy, 92, 0.55);
    streaks(g, dice(14), W, 62, 116, 16, "rgb(255 190 150 / 0.4)");
    streaks(g, dice(15), W, 88, 118, 9, c(40, 56, -24, 0.45));
    for (let j = -R; j <= R; j++) {
      const half = Math.round(Math.sqrt(R * R - j * j)), low = (j + R) / (R * 2);
      if (low > 0.45 && (j + R) % 9 < (low - 0.4) * 9) continue; // the stripes of an evening sun
      box(g, low < 0.3 ? "#fff0b8" : low < 0.55 ? "#ffd27a" : low < 0.75 ? "#ffa964" : "#ff8468", sx - half, sy + j, half * 2 + 1);
    }
    ridge(g, c(30, 50, -22), W * 0.44, sea, (x) => sea - (20 * Math.max(0, Math.sin((x / W) * 5.4 + 0.5)) + 2 * Math.sin(x / 11) + 4) * Math.min(1, 6 - x / (W * 0.44 / 6)));
    ridge(g, c(22, 50, -30), W * 0.27, sea, (x) => sea - 14 * Math.max(0, Math.cos((x / W) * 5.9)));
    fade(g, 0, sea, W, H - sea, [c(46, 60, 4), c(32, 58, -16), c(20, 56, -30), c(16, 56, -36)]);
    box(g, "#ffe2a8", 0, sea, W);
  });
  const lighthouse = sheet(W, H, (g) => {
    // a lighthouse on its rock
    const lx = Math.round(W * 0.16);
    box(g, c(14, 40, -30), lx - 14, sea - 9, 30, 11);
    box(g, c(14, 40, -30), lx - 9, sea - 13, 20, 5);
    for (let j = 0; j < 34; j++) box(g, Math.floor(j / 7) % 2 ? "#d8566a" : "#f4e4e0", lx - 3 - j / 16, sea - 46 + j, 7 + j / 8);
    box(g, c(16, 40, -30), lx - 5, sea - 48, 11, 2);
    box(g, "#fff3c0", lx - 2, sea - 54, 5, 6);
    box(g, c(16, 40, -30), lx - 4, sea - 56, 9, 2);
    box(g, c(16, 40, -30), lx - 1, sea - 59, 3, 3);
  });
  const palm = [0, 1, 2].map((lean) =>
    sheet(110, 150, (g) => {
      const dark = c(8, 46, -40), tip = (k: number) => [34 + (k / 100) ** 2 * (24 + lean), 148 - k] as const;
      for (let k = 0; k < 100; k++) box(g, k % 6 ? dark : c(16, 44, -30), tip(k)[0], tip(k)[1], 5 - k / 40);
      const [x, y] = tip(100);
      for (let i = 0; i < 9; i++) {
        const a = -2.95 + i * 0.34, long = 34 + (i % 3) * 5;
        for (let k = 0; k < long; k++) {
          const px = x + 2 + Math.cos(a) * k * 1.05 + lean * (k / 34), py = y + Math.sin(a) * k * 0.72 + (k * k) / 62;
          box(g, dark, px, py, 2, 2);
          if (k > 5 && k % 2) box(g, dark, px - 1, py, 1, Math.max(1, 7 * Math.sin((k / long) * Math.PI)));
        }
      }
      disc(g, dark, x, y + 3, 3);
      disc(g, dark, x + 5, y + 4, 2);
    }),
  );
  const things = sheet(W, H, (g) => {
    // an umbrella, a chair with a towel, and a basket, dark against the sea
    const x = Math.round(W * 0.38), y = H - 8, dark = c(10, 46, -36);
    for (let k = 0; k < 40; k++) box(g, dark, x + k * 0.12, y - k, 2, 1);
    for (let j = 0; j < 13; j++) {
      const half = Math.round(Math.sqrt(1 - ((12 - j) / 13) ** 2) * 27);
      for (let i = -half; i <= half; i++) box(g, Math.floor(((i / Math.max(1, half)) * 27 + 27) / 9) % 2 ? (j < 4 ? "#ffd9b0" : "#e9b08c") : j < 4 ? "#e8606a" : "#a83f58", x + 5 + i, y - 51 + j);
    }
    for (let k = 0; k < 20; k++) box(g, dark, x + 12 + k, y - 3 - k * 0.28, 1, 2), k < 13 && box(g, "#e9b08c", x + 31 + k * 0.6, y - 9 - k, 3, 1);
    box(g, dark, x + 15, y - 3, 1, 6);
    box(g, dark, x + 30, y - 8, 1, 11);
    box(g, "#8a5a4a", x - 16, y - 7, 11, 8);
    box(g, "#b87a5a", x - 16, y - 7, 11, 2);
    for (const [a, b, col] of [[0.52, 4, "#ffd9b0"], [0.68, 9, "#e8606a"], [0.24, 6, "#ffd9b0"], [0.8, 3, "#ffe9d0"]] as const) box(g, col, a * W, H - b, 3, 2), box(g, col, a * W + 1, H - b - 1);
  });
  const shades = [c(50, 56, -18), c(66, 66, 4), c(84, 76, 22)];
  const sky = [[70, 22, 1], [54, 44, 0.7], [90, 62, 1.2], [44, 14, 0.5], [62, 78, 0.8]].map(([w, y, pace], i) => ({ pic: cloud(i + 3, w, shades), y, pace, at: q() }));
  const glints = Array.from({ length: 130 }, () => ({ x: q() - 0.5, y: q() ** 1.4, at: q() * TAU }));
  return (g, t, p) => {
    g.drawImage(back, 0, 0);
    for (const s of sky) g.drawImage(s.pic, Math.round(((s.at * (W + 100) + t * 2.6 * s.pace) % (W + 100)) - 95), s.y);
    g.drawImage(lighthouse, 0, 0);
    const beam = Math.sin(t * 0.5), lx = Math.round(W * 0.16);
    for (let k = 4; k < 74; k += 1) if (mixed(k, k >> 1, 0.5 - k / 170)) box(g, "rgb(255 244 200 / 0.6)", lx + k * beam, sea - 52 - k * 0.05, 1, 1 + (k * Math.abs(beam)) / 14);
    for (let i = 0; i < 4; i++) {
      const x = ((t * 7 + i * 13) % (W * 1.5)) - 20, y = 40 + i * 5 + Math.sin(t * 0.6 + i) * 4, wing = Math.floor(t * 5 + i) % 4 < 2 ? 1 : -1;
      for (const k of [-3, -2, -1, 1, 2, 3]) box(g, c(12, 40, -40), x + k, y - (Math.abs(k) > 1 ? wing : 0) - (Math.abs(k) > 2 ? wing : 0));
      box(g, c(12, 40, -40), x, y);
    }
    // the sun on the water: wide at the front, narrow at the back
    for (const s of glints) {
      const on = Math.sin(t * 1.9 + s.at);
      if (on < -0.2) continue;
      const y = sea + 2 + s.y * (sand - sea), wide = (16 + s.y * 80) * (1 + p.kick * 0.2);
      box(g, s.y < 0.35 ? "#ffe2a0" : on > 0.6 ? "#ffc98a" : "#f59a7a", sx + s.x * wide * 2, y, 2 + (1 + on) * (1 + s.y * 4));
    }
    for (let i = 0; i < 26; i++) {
      const y = sea + 6 + ((i * 23) % (sand - sea - 8)), x = (((i * 71 + t * (3 + (i % 3))) % (W + 30)) + W + 30) % (W + 30);
      box(g, c(58, 60, 6, 0.5), x - 20, y, 6 + (i % 5) * 2);
    }
    const bx = ((t * 2.2 + W * 0.36) % (W + 40)) - 20;
    sprite(g, BOAT, { s: "#fff1e0", z: "#f3c9b8", m: c(14, 40, -30), h: c(16, 46, -30) }, bx, sea + 3 + Math.round(Math.sin(t * 1.4) * 1.2));
    // the wave comes up the beach and draws back
    const up = Math.sin(t * 0.55) * 5;
    for (let x = 0; x < W; x++) {
      const edge = sand + 5 - up + Math.sin(x / 17 + t * 0.4) * 2.5 + Math.sin(x / 41) * 4;
      box(g, c(30, 44, 6), x, sand + 10 + Math.sin(x / 41) * 4 + 1, 1, 40);
      if (edge < sand + 11 + Math.sin(x / 41) * 4) box(g, c(22, 40, 0), x, edge, 1, 13);
      box(g, c(40, 44, 14), x, sand + 13 + Math.sin(x / 41) * 4 + 3, 1, 40);
      box(g, "rgb(255 246 236 / 0.85)", x, edge, 1, 2 + (Math.sin(x * 1.7) > 0.4 ? 1 : 0));
    }
    g.drawImage(things, 0, 0);
    const lean = 1 + Math.round(Math.sin(t * 0.8) * 1.2);
    g.drawImage(palm[clamp(lean, 0, 2)], Math.round(W * 0.9 - 70), 62);
    g.save();
    g.scale(-1, 1);
    g.drawImage(palm[clamp(2 - lean, 0, 2)], -Math.round(W * 0.03 + 74), 84);
    g.restore();
  };
};

/* ---- a waterfall in the woods, with fireflies ---- */
const falls: Scene = (W, H, c) => {
  const mid = Math.round(W * 0.56), wide = Math.round(clamp(W * 0.12, 34, 60)), lip = 46, pool = 156, q = dice(33);
  const tree = (g: G, x: number, y: number, s: number, dark: string, light: string) => {
    box(g, dark, x - 1, y - 4, 3, 6);
    for (let j = 0; j < s; j++) {
      const layer = (j % 9) / 9, half = Math.round((j / s) * s * 0.26 + layer * 3);
      box(g, dark, x - half, y - s + j, half * 2 + 1);
      if (layer < 0.4) box(g, light, x - half, y - s + j, Math.ceil(half * 0.7));
    }
  };
  const back = sheet(W, H, (g) => {
    fade(g, 0, 0, W, H, [c(10, 52, -34), c(18, 52, -20), c(30, 52, 0), c(42, 50, 14)]);
    halo(g, c(80, 50, 10), W * 0.3, 34, 54, 0.4);
    disc(g, c(92, 50, 20), W * 0.3, 34, 12);
    ridge(g, c(30, 44, 0), W, H, (x) => 62 - 22 * Math.sin((x / W) * 4 + 0.6) - 3 * Math.sin(x / 9));
    ridge(g, c(24, 46, -6), W, H, (x) => 78 - 20 * Math.sin((x / W) * 5 + 2.6) - 3 * Math.sin(x / 7));
    for (let i = 0; i < 26; i++) tree(g, q() * W, 92 + q() * 14, 26 + q() * 18, c(18, 48, -10), c(24, 48, -4));
    // the cliff, in blocks
    ridge(g, c(15, 38, -14), W, H, (x) => lip + 6 + Math.abs(x - mid) * 0.36 - 6 * Math.round(Math.sin(x / 13) + Math.sin(x / 29)));
    for (let i = 0; i < 420; i++) {
      const x = q() * W, y = 60 + q() * 100, top = lip + 14 + Math.abs(x - mid) * 0.36 + 8;
      if (y < top) continue;
      const a = 4 + q() * 9;
      box(g, q() < 0.5 ? c(20, 38, -10) : c(11, 40, -18), x, y, a, 2 + q() * 3);
      if (q() < 0.3) box(g, c(28, 38, -4), x, y, a, 1);
    }
    for (let i = 0; i < 90; i++) {
      const x = q() * W, y = lip + 12 + Math.abs(x - mid) * 0.36;
      if (Math.abs(x - mid) > wide / 2 + 4) box(g, q() < 0.5 ? "#3f8f63" : "#2c6f55", x, y - 3 + q() * 4, 5 + q() * 8, 3 + q() * 3), q() < 0.4 && box(g, "#2c6f55", x + 2, y, 1, 6 + q() * 12);
    }
    fade(g, 0, pool, W, H - pool, [c(34, 54, 0), c(22, 54, -12), c(14, 52, -22)]);
    streaks(g, dice(9), W, 18, 48, 6, c(52, 46, 8, 0.3));
    // moonlight comes down between the trees
    for (const [x, much] of [[0.3, 0.42], [0.41, 0.3], [0.2, 0.26]]) for (let y = 48; y < pool; y++) for (let k = 0; k < 12 + (y - 48) * 0.16; k++) if (mixed((x * W + k + (y - 48) * 0.3) & 3, y & 3, much * (1 - (y - 48) / 120))) box(g, c(76, 50, 6, 0.2), x * W + k + (y - 48) * 0.3, y);
    // plants on the ledges
    for (let i = 0; i < 46; i++) {
      const x = q() * W, y = 84 + q() * 62;
      if (Math.abs(x - mid) < wide * 0.8) continue;
      const long = 4 + q() * 9, green = q() < 0.5 ? "#2c6f55" : "#245a4c";
      box(g, green, x - 2, y, 6, 2);
      for (let k = 0; k < 3; k++) box(g, green, x - 2 + k * 2, y + 2, 1, long * (0.4 + q() * 0.6));
    }
  });
  const front = sheet(W, H, (g) => {
    for (const [x, y, s] of [[0.03, 210, 118], [0.12, 214, 84], [0.21, 222, 62], [0.95, 212, 126], [0.87, 218, 80], [0.79, 224, 56]]) tree(g, Math.round(x * W), y, s, c(7, 46, -26), c(12, 46, -20));
    for (let x = 0; x < W; x++) {
      const y = H - 9 - 16 * Math.abs((x / W) * 2 - 1) ** 2 - 2 * Math.sin(x / 6);
      box(g, c(8, 44, -26), x, y, 1, 60);
      if ((x * 7) % 5 < 2) box(g, c(13, 46, -18), x, y - 3 - ((x * 13) % 4), 1, 5);
    }
    for (const [x, r] of [[-0.62, 9], [0.66, 11], [0.35, 6]]) disc(g, c(18, 34, -14), mid + x * wide * 1.4, pool + 4, r, 0.6), disc(g, c(28, 34, -8), mid + x * wide * 1.4 - 1, pool + 2, r - 3, 0.4);
  });
  const threads = Array.from({ length: wide }, (_, i) => ({ at: q() * 60, pace: 62 + q() * 34, end: Math.round(Math.sin(i / 5) * 2 + q() * 2) }));
  const flies = Array.from({ length: 26 }, () => ({ x: q(), y: q(), at: q() * TAU, pace: 0.3 + q() * 0.4 }));
  return (g, t, p) => {
    g.drawImage(back, 0, 0);
    threads.forEach((s, i) => {
      const k = i / (wide - 1) - 0.5, top = lip + 5 + s.end + Math.round(k * k * 14), side = Math.abs(k) > 0.43, mid1 = top + 34 + ((i * 7) % 5), mid2 = mid1 + 36;
      const at = (y: number) => mid + k * wide * (y < mid1 ? 0.72 : y < mid2 ? 0.94 : 1.16); // each step it falls over makes it wider
      const tone = side ? c(48, 28, 0) : Math.abs(k + 0.12) < 0.13 || Math.abs(k - 0.3) < 0.07 ? c(56, 32, 0) : c(68, 28, 4);
      for (const [from, to] of [[top, mid1], [mid1, mid2], [mid2, pool]]) box(g, tone, at(from), from, 2, to - from);
      for (let y = top - ((60 - ((t * s.pace + s.at) % 60)) | 0); y < pool; y += 30 + (i % 4) * 5) {
        const a = Math.max(top, y), b = Math.min(pool, y + 13 + (i % 5) * 2);
        if (b > a) box(g, i % 3 ? c(90, 30, 6) : c(50, 30, -4), at(a), a, 1, b - a);
      }
      for (const y of [mid1, mid2]) if ((i + Math.floor(t * 9)) % 4) box(g, c(95, 24, 6), at(y), y - 1 + ((i * 5 + Math.floor(t * 7)) % 3), 2, 2);
    });
    for (let i = 0; i < 44; i++) { // foam where it lands
      const a = Math.sin(i * 12.9) * 0.5, w = 3 + ((i * 5) % 6), y = pool - 3 + ((i * 3) % 7) + Math.sin(t * 5 + i * 2);
      box(g, i % 3 ? "#ffffff" : c(80, 34, 6), mid + a * wide * 1.3 - w / 2, y, w, 2);
    }
    // a thin second fall over the ledges, and the moon in the pool
    const by = mid - Math.round(wide * 1.5);
    for (let y = 92; y < pool; y++) {
      const x = by + (y > 122 ? -5 : 0), k = (y - Math.floor(t * 52)) & 15;
      box(g, k < 9 ? c(74, 28, 4) : c(52, 28, 0), x + ((y >> 3) % 2), y, y === 122 ? 9 : 4);
    }
    for (let i = 0; i < 18; i++) {
      const y = pool + 4 + i * 2, on = Math.sin(t * 1.6 + i * 1.9);
      if (on > -0.5) box(g, c(84, 50, 10, 0.5), W * 0.3 + Math.sin(t + i) * 3 - 5 - on * 4, y, 6 + on * 8);
    }
    for (let i = 0; i < 26; i++) { // spray hangs over the foot of the fall
      const k = (t * 0.1 + i / 26) % 1, a = Math.sin(i * 51.7);
      box(g, `rgb(220 236 255 / ${0.2 * Math.sin(k * Math.PI)})`, mid + a * wide * (0.6 + k * 0.7) - 5, pool - 2 - k * 26, 10, 3);
    }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { // rings run out over the pool
      const f = (t * 0.35 + i / 3) % 1, half = wide * (0.5 + f * 1.4), y = pool + 5 + f * 26;
      box(g, c(70, 54, 4, (1 - f) * 0.6), mid + (k ? 1 : -1) * half * 0.6 - half * 0.25, y, half * 0.5, 1);
    }
    for (let i = 0; i < 46; i++) {
      const f = (t * (0.7 + (i % 5) * 0.12) + i * 0.37) % 1, a = Math.sin(i * 33.3);
      box(g, `rgb(255 255 255 / ${(1 - f) * 0.7})`, mid + a * wide * (0.5 + f * 0.35), pool + 3 - Math.sin(f * Math.PI) * (6 + (i % 4) * 4), 2, 2);
    }
    g.drawImage(front, 0, 0);
    // a deer at the water: it drinks, then looks up
    const dx = Math.round(W * 0.34), dy = H - 34, up = t % 16 > 9, fur = "#b9825a", dim = "#80563f";
    box(g, fur, dx, dy, 17, 7);
    box(g, dim, dx, dy + 5, 17, 2);
    for (const k of [1, 4, 12, 15]) box(g, k % 3 ? fur : dim, dx + k, dy + 7, 2, 11);
    box(g, "#f0dcc0", dx + 16, dy + 1 - (Math.sin(t * 5) > 0.92 ? 1 : 0), 2, 3);
    for (let k = 0; k < 8; k++) box(g, fur, dx - 1 - k * 0.6, up ? dy - k : dy + 2 + k, 4, 2);
    const hx = dx - 9, hy = up ? dy - 11 : dy + 9;
    box(g, fur, hx, hy, 7, 4);
    box(g, "#2a2030", hx + 3, hy + 1);
    box(g, "#2a2030", hx, hy + 2);
    box(g, fur, hx + 6, hy - 2, 2, 2);
    for (const k of [3, 6]) box(g, dim, hx + k, hy - 6, 1, 6), box(g, dim, hx + k - 1, hy - 5, 1, 1);
    for (const f of flies) {
      const on = Math.sin(t * f.pace * 4 + f.at) + p.kick * 0.5;
      if (on < 0) continue;
      const x = f.x * W + Math.sin(t * f.pace + f.at) * 16, y = 92 + f.y * 108 + Math.sin(t * f.pace * 1.7 + f.at * 2) * 8;
      if (on > 0.5) box(g, "rgb(255 226 120 / 0.28)", x - 1, y - 1, 3, 3);
      box(g, "#fff0a0", x, y);
    }
  };
};

/* ---- a noodle shop on a wet street ---- */
const shop: Scene = (W, H, c) => {
  const road = 166, q = dice(17), copy = new OffscreenCanvas(W, H);
  const w = 150, x0 = Math.round(W * 0.58 - w / 2), top = 74;
  let far: Light[] = [], side: Light[] = [];
  const back = sheet(W, H, (g) => {
    fade(g, 0, 0, W, road, [c(7, 56, -30), c(12, 56, -20), c(20, 54, 0), c(28, 54, 16)]);
    far = houses(g, q, -4, W, road, [70, 126], [c(13, 48, -10), c(15, 48, -4)], c(20, 48, 0));
    side = [...houses(g, q, -10, x0 - 16, road, [84, 122], [c(9, 44, -18), c(11, 44, -14)], c(17, 44, -8), 5), ...houses(g, q, x0 + w + 8, W, road, [70, 112], [c(9, 44, -18), c(11, 44, -14)], c(17, 44, -8), 5)];
    // no lit windows behind the pole, the machine and the shop
    side = side.filter((l) => (l.x < x0 - 40 || l.x > x0 + w) && Math.abs(l.x - W * 0.16) > 7);
    far = far.filter((l) => l.y < 52 && Math.abs(l.x - W * 0.16) > 5);
    halo(g, "#ff9a5a", x0 + w / 2, 128, 118, 0.42);
    // the shop
    box(g, c(15, 40, 6), x0, top - 22, w, road - top + 22);
    box(g, c(24, 40, 10), x0, top - 22, w, 2);
    for (let j = top - 16; j < top + 14; j += 5) box(g, c(12, 40, 4), x0, j, w, 1);
    box(g, "#ffd993", x0 + 8, top + 26, w - 50, 46);
    fade(g, x0 + 8, top + 26, w - 50, 46, ["#e79a50", "#d97f45", "#b9603c"]);
    for (let i = 0; i < 8; i++) box(g, ["#b8523f", "#7a4a5a", "#e9d8b8"][i % 3], x0 + 14 + i * 11, top + 32, 6, 7);
    box(g, "#8a4a3a", x0 + 10, top + 39, w - 54, 2);
    box(g, c(20, 44, 12), x0 + 4, top + 66, w - 42, 26);
    box(g, "#c9834f", x0 + 2, top + 64, w - 38, 3);
    for (let i = 0; i < 6; i++) box(g, c(14, 44, 10), x0 + 10 + i * 18, top + 72, 1, 18);
    for (const i of [0, 1, 2, 3]) {
      box(g, "#d8566a", x0 + 15 + i * 25, road - 14, 13, 3);
      box(g, c(8, 30), x0 + 20 + i * 25, road - 11, 2, 11);
    }
    // the door
    box(g, "#ffcf86", x0 + w - 36, top + 30, 26, road - top - 30);
    for (const i of [0, 12, 24]) box(g, c(12, 40, 8), x0 + w - 36 + i, top + 30, 2, road - top - 30);
    for (let j = top + 30; j < road; j += 15) box(g, c(12, 40, 8), x0 + w - 36, j, 26, 1);
    // the striped roof
    for (let i = 0; i < w + 12; i++) {
      const s = Math.floor(i / 9) % 2, dip = i % 9 === 0 || i % 9 === 8 ? 0 : 2;
      box(g, s ? "#f3e6d4" : "#d24b5a", x0 - 6 + i, top + 12, 1, 10 + dip);
      box(g, s ? "#cdb9b0" : "#9c3348", x0 - 6 + i, top + 19, 1, 3 + dip);
    }
    // a machine with drinks
    const vx = x0 - 34;
    box(g, "#4f86c9", vx, road - 46, 24, 46);
    box(g, "#79aee6", vx, road - 46, 24, 2);
    box(g, "#eaf6ff", vx + 3, road - 41, 18, 22);
    for (let i = 0; i < 10; i++) box(g, ["#e0596a", "#58a86a", "#e8b04a", "#5a6ad0", "#c06ac0"][(i * 3) % 5], vx + 4 + (i % 5) * 3.4, road - 38 + Math.floor(i / 5) * 10, 2, 6);
    box(g, "#22304a", vx + 4, road - 12, 16, 6);
    // a pole with wires
    const px = Math.round(W * 0.16);
    box(g, c(6, 34, -20), px, 22, 4, road - 22);
    box(g, c(6, 34, -20), px - 12, 30, 28, 2);
    box(g, c(6, 34, -20), px - 9, 40, 22, 2);
    box(g, c(24, 30, 0), px + 4, 58, 8, 13);
    for (const [y, sag] of [[29, 24], [39, 17], [31, 34]]) for (let x = 0; x < W; x++) box(g, c(6, 34, -20), x, y + sag * (0.25 - ((((x - px + W * 2) % (W * 0.8)) / (W * 0.8)) - 0.5) ** 2) * 2);
    box(g, c(26, 24, 0), 0, road - 2, W, 2);
    // a bicycle by the door
    const bx = x0 + w + 14;
    for (const k of [0, 19]) for (let i = 0; i < 24; i++) box(g, c(50, 24, 10), bx + k + Math.cos((i / 24) * TAU) * 6, road - 9 + Math.sin((i / 24) * TAU) * 6);
    for (let k = 0; k <= 10; k++) box(g, "#e8b04a", bx + k, road - 9 - k * 0.8), box(g, "#e8b04a", bx + 10 + k * 0.6, road - 9 - k * 0.9), box(g, "#e8b04a", bx + 5 + k, road - 16), box(g, "#e8b04a", bx + 19 - k * 0.3, road - 9 - k);
    box(g, c(8, 30), bx + 2, road - 19, 6, 2);
    box(g, c(8, 30), bx + 14, road - 20, 5, 1);
  });
  const tall = Math.round(W * 0.93);
  const wet = drops(9, 130), CAT_UP = ["x.x....", "xxx....", "xex....", "xxxx...", ".xxxx..", ".xxxxx.", ".xxxxx.", ".xx.xx."];
  return (g, t, p) => {
    g.drawImage(back, 0, 0);
    lit(g, side, t, 0.35);
    lit(g, far, t + 30, 0.3);
    // a tall sign on the next house
    box(g, c(6, 40, -10), tall - 2, 62, 13, 58);
    box(g, "rgb(127 230 255 / 0.12)", tall - 8, 56, 25, 70);
    for (let i = 0; i < 4; i++) {
      const on = Math.floor(t * 1.5) % 5 === i ? "#d8fbff" : i % 2 ? "#ff7f9c" : "#7fe6ff", y = 66 + i * 13;
      box(g, on, tall, y, 9, 1), box(g, on, tall + 4, y - 1, 1, 10), box(g, on, tall + 1, y + 4, 7, 1), box(g, on, tall, y + 8, i % 2 ? 9 : 4, 1), i % 2 && box(g, on, tall + 8, y, 1, 9);
    }
    // the sign: one tube is loose
    const off = t % 9 > 8.3 && Math.floor(t * 14) % 2, sx = x0 + 34, sy = top - 16;
    box(g, c(7, 40, -10), sx - 4, sy - 3, 74, 22);
    if (!off) box(g, "rgb(255 110 140 / 0.16)", sx - 7, sy - 6, 80, 28);
    const pink = off ? "#6a3448" : p.kick > 0.5 ? "#ffd0da" : "#ff7f9c", blue = "#7fe6ff";
    // a bowl, two sticks and three waves of steam in light tubes
    box(g, pink, sx + 2, sy + 7, 20, 2);
    for (let j = 0; j < 7; j++) box(g, pink, sx + 3 + j * 0.9, sy + 9 + j, 2), box(g, pink, sx + 19 - j * 0.9, sy + 9 + j, 2);
    box(g, pink, sx + 8, sy + 15, 8, 2);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) box(g, blue, sx + 6 + i * 5 + Math.sin(j * 1.3 + Math.floor(t * 4) * 1.6) * 1.2, sy + j - 1);
    sprite(g, ["r...r..ooo..ooo..dd...l....eee", "rr..r.o..o.o..o..d.d..l....e..", "r.r.r.o..o.o..o..d.d..l....ee.", "r..rr.o..o.o..o..d.d..l....e..", "r...r..oo...oo...dd...lll..eee"].map((s) => s.replace(/[^.]/g, "n")), { n: blue }, sx + 30, sy + 3);
    box(g, pink, sx + 30, sy + 12, 32, 1);
    // the cook goes to and fro behind the counter
    const cx = x0 + 34 + Math.sin(t * 0.35) * 24, bob = Math.floor(t * 3) % 2;
    box(g, "#5a3348", cx, top + 46 + bob, 14, 18 - bob);
    box(g, "#ffd9b8", cx + 3, top + 41 + bob, 8, 6);
    for (const i of [5, 8]) box(g, "#3a2030", cx + i, top + 43 + bob);
    box(g, "#fff6ea", cx + 2, top + 37 + bob, 10, 4);
    box(g, "#5a3348", cx + (bob ? 12 : 13), top + 50, 7, 3);
    for (const i of [0, 1]) steam(g, (a) => `rgb(255 255 255 / ${a})`, x0 + 26 + i * 46, top + 62, t + i * 3, 26, 3);
    // cloths over the counter
    for (let i = 0; i < 5; i++) box(g, i % 2 ? "#3f5fa8" : "#4a6fc0", x0 + 9 + i * 20, top + 24, 18, 8 + Math.round(Math.sin(t * 1.5 + i) * 1.2));
    // lanterns in the wind
    for (let i = 0; i < 3; i++) {
      const x = x0 + [-2, w - 42, w + 1][i] + Math.round(Math.sin(t * 1.2 + i * 1.3) * 1.6), y = top + 26;
      box(g, "rgb(255 120 80 / 0.18)", x - 8, y - 4, 17, 22);
      box(g, c(8, 30), x, y - 5, 1, 5);
      disc(g, "#e8503f", x, y + 6, 5, 1.2);
      box(g, "#ffb070", x - 2, y + 2, 4, 9);
      box(g, c(8, 30), x - 2, y, 5, 1);
      box(g, c(8, 30), x - 2, y + 12, 5, 1);
    }
    // someone goes home under an umbrella
    const go = ((t * 9) % (W * 1.7)) - 30, step = Math.floor(t * 5) % 2;
    if (go < W + 20) {
      box(g, "#3c3450", go + 4, road - 25, 9, 16);
      box(g, "#e2b48e", go + 6, road - 31, 6, 6);
      box(g, "#2a2030", go + 5, road - 32, 7, 3);
      box(g, "#22304a", go + (step ? 4 : 6), road - 9, 3, 9);
      box(g, "#22304a", go + (step ? 10 : 8), road - 9, 3, 9 - step);
      box(g, "#d9d2e0", go + 14, road - 41, 1, 22);
      for (let j = 0; j < 8; j++) { const half = Math.round(Math.sqrt(1 - ((7 - j) / 8) ** 2) * 15); box(g, j < 3 ? "#ffd35a" : "#d99a35", go + 13 - half, road - 49 + j, half * 2 + 1); }
    }
    const kx = x0 - 52, tail = Math.sin(t * 1.6) > 0 ? 1 : 0;
    sprite(g, CAT_UP, { x: "#e8ddd0", e: t % 4 < 0.15 ? "#e8ddd0" : "#2a2030" }, kx, road - 8);
    box(g, "#e8ddd0", kx + 6, road - 3 - tail * 2, 2 + tail, 2);
    mirror(g, copy, road, H - road, t, 2, c(8, 50, -14, 0.5), 1.3);
    for (let i = 0; i < 24; i++) { // drops burst on the street
      const k = (t * 1.7 + i * 0.41) % 1, a = Math.sin(i * 57.3 + Math.floor(t * 1.7 + i * 0.41) * 9.1) * 0.5 + 0.5, y = road + 4 + ((i * 11) % (H - road - 6));
      if (k < 0.5) box(g, c(84, 40, 0, 0.6 - k), a * W - k * 6, y, 1 + k * 12);
    }
    rain(g, wet, t, c(82, 40, 0, 0.4), 0, 0, W, H, 7);
  };
};

const PIXELS = { room, train, coast, falls, shop };
export type PixelId = keyof typeof PIXELS;
export const PIXEL_NAMES: Record<PixelId, string> = { room: "Rainy room", train: "Last train", coast: "Sunset coast", falls: "Waterfall", shop: "Noodle shop" };
export const PIXEL_IDS = Object.keys(PIXELS) as PixelId[];
export const isPixel = (id: string): id is PixelId => id in PIXELS;

/** Starts a loop of `w` by `h` dots. Its frames fill whatever canvas they are given. `day`: for the light theme. */
export function loop(id: PixelId, w: number, h: number, accent: [number, number, number], day: boolean): Frame {
  const night = paint(w, h, accent).c, c: Ink = day ? (l, s = 55, turn = 0, a = 1) => night(75 + l * 0.24, s, turn, a) : night;
  const dots = new OffscreenCanvas(w, h), s = dots.getContext("2d")!, frame = PIXELS[id](w, h, c);
  return (g, t, p) => {
    frame(s, t, p);
    g.imageSmoothingEnabled = g.canvas.width < w; // a very blurred picture has fewer dots than the loop
    g.imageSmoothingQuality = "high";
    g.drawImage(dots, 0, 0, g.canvas.width, g.canvas.height);
  };
}
