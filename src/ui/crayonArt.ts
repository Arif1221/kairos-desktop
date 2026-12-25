// Backgrounds drawn with crayons, in the colours of the cover. Everything is painted three times by a slightly different
// hand; showing those in turn gives the shaky look of hand-made animation, and a frame is only a few pictures on each other.

import { clamp, dice, paint, TAU, type Paint } from "./sceneArt";

type G = OffscreenCanvasRenderingContext2D;

/** One frame, `t` seconds into it. */
type Frame = (g: G, t: number, p: { level: number; kick: number }) => void;
/** Paints a sheet between two yields, so the picture before it can go on meanwhile. */
type Painting = Generator<void, Frame>;
type Box = [x: number, y: number, w: number, h: number];

const HANDS = [1, 2, 3];
const FLIPS = 8; // times a second that another hand is shown

/** Painted by the processor (`willReadFrequently`): on the graphics chip the app's own frames would wait for it. */
function sheet(w: number, h: number, draw: (g: G) => void): ImageBitmap {
  const c = new OffscreenCanvas(Math.ceil(w), Math.ceil(h));
  draw(c.getContext("2d", { willReadFrequently: true })!);
  return c.transferToImageBitmap();
}

// Paper: wax only catches its high spots.
let paper: ImageBitmap | null = null;
const grain = () => (paper ??= sheet(256, 256, (g) => {
  const d = g.createImageData(256, 256), r = dice(9);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = r() < 0.3 ? 110 + r() * 145 : 0;
  g.putImageData(d, 0, 0);
}));

function crayons({ w, h, c: night }: Paint, day: boolean, blur: number) {
  const u = Math.min(h / 100, w / 120);
  /** The page's own colours: dark, or pale in the light theme. */
  const c: Paint["c"] = (l, s = 55, turn = 0, a = 1) => (day ? night(60 + l * 0.75, s, turn, a) : night(l, s, turn, a));
  const line = (g: G, r: () => number, x: number, y: number, a: number, long: number, wide: number, colour: string) => {
    const bend = (r() - 0.5) * long * 0.3, dx = Math.cos(a), dy = Math.sin(a);
    g.strokeStyle = colour;
    g.lineWidth = wide * (0.6 + r() * 0.8);
    g.beginPath();
    g.moveTo(x - (dx * long) / 2, y - (dy * long) / 2);
    g.quadraticCurveTo(x - dy * bend, y + dx * bend, x + (dx * long) / 2, y + (dy * long) / 2);
    g.stroke();
  };
  /** A shape in the first colour, scribbled over in the others. */
  const fill = (g: G, r: () => number, shape: Path2D, [x, y, bw, bh]: Box, a: number, [ground, ...rest]: string[], n: number, long: number, wide: number) => {
    g.save();
    g.fillStyle = ground;
    g.fill(shape);
    g.clip(shape);
    for (let i = 0; i < n; i++) line(g, r, x + r() * bw, y + r() * bh, a + (r() - 0.5) * 0.5, long * (0.5 + r()), wide, rest[Math.floor(r() * rest.length)]);
    g.restore();
  };
  /** The same picture by each hand. The blur is painted in, so it costs nothing while it's on screen. */
  function* hands(w: number, h: number, seed: number, draw: (g: G, r: () => number, wob: (k: number) => number) => void, waxy = true, solid = false): Generator<void, ImageBitmap[]> {
    const out: ImageBitmap[] = [];
    for (const n of HANDS) {
      const r = dice(n * seed);
      const one = sheet(w, h, (g) => {
        g.lineCap = "round";
        g.save();
        draw(g, r, (k) => (r() - 0.5) * k * u);
        g.restore();
        if (!waxy) return;
        const s = Math.max(1, u / 5);
        g.globalCompositeOperation = "destination-out";
        g.globalAlpha = 0.55;
        g.scale(s, s);
        g.fillStyle = g.createPattern(grain(), "repeat")!;
        g.fillRect(0, 0, w / s, h / s);
      });
      const over = solid ? blur * 2 : 0; // or the edges of the window would blur into nothing
      out.push(!blur ? one : sheet(w, h, (g) => ((g.filter = `blur(${blur}px)`), g.drawImage(one, -over, -over, w + over * 2, h + over * 2))));
      yield;
    }
    return out;
  }
  const strokes = (n: number, wide: number, seed: number, flow: (x: number, y: number) => number, ground: string, colour: (r: () => number, y: number) => string) =>
    hands(w, h, seed, (g, r) => {
      g.fillStyle = ground;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const x = r(), y = r();
        line(g, r, x * w, y * h, flow(x, y), (3 + r() * 6) * u, wide * u, colour(r, y));
      }
    }, false, true);
  const hill = (g: G, r: () => number, wob: (k: number) => number, y: number, high: number, turns: number, at: number, colours: string[]) => {
    const s = new Path2D();
    s.moveTo(-9, h + 9);
    for (let x = -9; x <= w + 9; x += w / 60) s.lineTo(x, h * (y + high * Math.sin((x / w) * turns + at)) + wob(0.5));
    s.lineTo(w + 9, h + 9);
    fill(g, r, s, [0, h * (y - high), w, h * (1 - y + high)], -0.25, colours, 1300, 7 * u, 0.6 * u);
  };
  const daisy = (R: number, seed: number, petals: string[]) => hands(R * 2.2, R * 2.2, seed, (g, r, wob) => {
    g.translate(R * 1.1, R * 1.1);
    for (let i = 0; i < 9; i++) {
      g.save();
      g.rotate((i / 9) * TAU + wob(0.004));
      const s = new Path2D();
      s.moveTo(R * 0.14, 0);
      s.bezierCurveTo(R * 0.35, -R * 0.3 + wob(0.5), R * 0.95, -R * 0.26 + wob(0.5), R * 0.98, wob(0.6));
      s.bezierCurveTo(R * 0.95, R * 0.26, R * 0.35, R * 0.24, R * 0.14, 0);
      fill(g, r, s, [R * 0.1, -R * 0.3, R * 0.9, R * 0.6], 0, petals, 46, 6 * u, 0.5 * u);
      g.restore();
    }
    const eye = new Path2D();
    eye.arc(0, 0, R * 0.24, 0, TAU);
    fill(g, r, eye, [-R * 0.25, -R * 0.25, R * 0.5, R * 0.5], 0.8, ["hsl(36 85% 48%)", "hsl(44 90% 60%)", "hsl(28 80% 42%)"], 50, 2.5 * u, 0.5 * u);
  });
  return { u, c, line, fill, hands, strokes, hill, daisy };
}
type Crayons = ReturnType<typeof crayons>;

/** Lays a picture down with its middle (or the spot `ox`, `oy` of it) at x, y. */
function lay(g: G, img: ImageBitmap, x: number, y: number, turn = 0, size = 1, flip = 1, ox = 0.5, oy = 0.5) {
  const a = Math.cos(turn) * size, b = Math.sin(turn) * size;
  g.setTransform(a * flip, b * flip, -b, a, x, y);
  g.drawImage(img, -img.width * ox, -img.height * oy);
}
const flat = (g: G) => (g.setTransform(1, 0, 0, 1, 0, 0), (g.globalAlpha = 1));
const WHITE = ["hsl(250 14% 80%)", "hsl(250 20% 92%)", "hsl(250 10% 98%)", "hsl(246 18% 68%)"];
const PINK = ["hsl(345 55% 72%)", "hsl(345 65% 82%)", "hsl(350 60% 88%)", "hsl(338 50% 60%)"];

/* ---- houses under a windy night sky ---- */
function* town({ w, h }: Paint, { u, c, line, fill, hands, strokes, hill, daisy }: Crayons): Painting {
  const flow = (x: number, y: number) => Math.sin(x * 3.1 + y * 2) * 0.9 + Math.cos(y * 5 - x * 1.7) * 0.7 - 0.3;
  const sky = yield* strokes(2600, 0.55, 77, flow, c(9, 62), (r) => c(10 + r() * 13, 60 + r() * 15, -14 + r() * 26, 0.55));
  const land = yield* hands(w, h, 31, (g, r, wob) => {
    const q = dice(5);
    hill(g, r, wob, 0.66, 0.06, 5, 1, [c(13, 48, 24), c(18, 50, 30), c(22, 46, 20), c(10, 50, 26)]);
    for (let i = 0, x = w * 0.46; i < 6; i++) {
      const wide = (9 + q() * 8) * u, tall = (17 + q() * 20) * u, y = h * 0.86, roof = (3 + q() * 5) * u, s = new Path2D();
      s.moveTo(x + wob(0.5), y);
      s.lineTo(x + wob(0.6), y - tall);
      s.lineTo(x + wide / 2 + wob(0.6), y - tall - roof);
      s.lineTo(x + wide + wob(0.6), y - tall);
      s.lineTo(x + wide + wob(0.5), y);
      fill(g, r, s, [x, y - tall - roof, wide, tall + roof], 1.5, [c(5, 45, 6), c(8, 45), c(11, 40, 14)], 150, 6 * u, 0.6 * u);
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < Math.floor(tall / (6 * u)); b++) {
          const lit = q() < 0.55, wx = x + wide * (0.2 + a * 0.3), wy = y - tall + (2 + b * 5.6) * u, pane = new Path2D();
          pane.rect(wx + wob(0.25), wy + wob(0.25), 1.9 * u, 3.1 * u);
          fill(g, r, pane, [wx, wy, 2 * u, 3.2 * u], 1.4, lit ? ["hsl(42 80% 58%)", "hsl(46 90% 72%)", "hsl(34 80% 52%)"] : [c(12, 35), c(15, 35)], 8, 3 * u, 0.4 * u);
        }
      x += wide + q() * 1.5 * u;
    }
    hill(g, r, wob, 0.88, 0.035, 4, 3.4, [c(9, 50, 60), c(15, 50, 66), c(19, 46, 56), c(12, 52, 50)]);
  });
  const flower = yield* daisy(17 * u, 13, WHITE);
  const dash = yield* hands(9 * u, 2 * u, 1, (g, r, wob) => {
    for (let i = 0; i < 3; i++) line(g, r, 4.5 * u, u + wob(0.4), wob(0.004), 7 * u, 0.42 * u, c(80, 40, 10, 0.8));
  });
  const q = dice(3), wind = Array.from({ length: 150 }, () => ({ x: q(), y: q() * 0.62, at: q(), pace: 0.5 + q() }));
  const blooms = [[0.09, 0.86, 1.25], [0.27, 1, 1], [0.4, 0.93, 0.62], [0.93, 0.95, 1.3], [0.79, 1.03, 0.8], [0.01, 0.55, 0.7]];
  return (g, t, p) => {
    const n = Math.floor(t * FLIPS);
    g.drawImage(sky[n % 3], 0, 0);
    for (const s of wind) {
      const k = (t * 0.05 * s.pace + s.at) % 1, x = (s.x + k * 0.5) % 1;
      g.globalAlpha = clamp(Math.sin(k * Math.PI) * (0.35 + p.level * 0.8));
      lay(g, dash[(n + Math.floor(s.at * 9)) % 3], x * w, (s.y + 0.03 * Math.sin(x * 9)) * h, flow(x, s.y));
    }
    flat(g);
    g.drawImage(land[n % 3], 0, 0);
    blooms.forEach(([x, y, s], i) => lay(g, flower[(n + i) % 3], x * w, y * h, Math.sin(t * 0.6 + i) * 0.12, s * (1 + p.kick * 0.05)));
    flat(g);
  };
}

/* ---- a whale and small fish between tall weeds ---- */
function* sea({ w, h }: Paint, { u, c, line, fill, hands, strokes, hill }: Crayons): Painting {
  const water = yield* strokes(2400, 0.6, 41, (x, y) => Math.sin(x * 5 + y * 9) * 0.16, c(15, 60, -8), (r, y) => c(11 + r() * 12 + (1 - y) * 10, 58, -20 + r() * 26, 0.55));
  const ground = yield* hands(w, h, 23, (g, r, wob) => {
    hill(g, r, wob, 0.93, 0.03, 6, 0.5, [c(11, 46, 30), c(16, 46, 36), c(20, 40, 26), c(8, 48, 30)]);
  });
  const weed = yield* hands(22 * u, 84 * u, 17, (g, r, wob) => {
    const gold = ["hsl(44 70% 36%)", "hsl(46 76% 46%)", "hsl(40 70% 28%)", "hsl(50 72% 52%)"], mid = 11 * u;
    const x = (y: number) => mid + Math.sin((y / (84 * u)) * 7) * 2.4 * u;
    for (let i = 0; i < 9; i++) {
      const y = (8 + i * 8.6) * u, way = i % 2 ? 1 : -1, tip = x(y) + way * 8 * u, s = new Path2D();
      s.moveTo(x(y), y);
      s.quadraticCurveTo(x(y) + way * 5 * u, y - 7 * u + wob(1), tip + wob(0.8), y - 6 * u);
      s.quadraticCurveTo(x(y) + way * 6 * u, y + 2 * u + wob(1), x(y), y);
      fill(g, r, s, [Math.min(x(y), tip), y - 7 * u, 8 * u, 9 * u], -way * 0.6, gold, 30, 4 * u, 0.5 * u);
    }
    for (let y = 2 * u; y < 84 * u; y += 1.1 * u) line(g, r, x(y) + wob(0.4), y, 1.5, 3 * u, 0.9 * u, gold[Math.floor(r() * 4)]);
  });
  const whale = yield* hands(58 * u, 26 * u, 29, (g, r, wob) => {
    const s = new Path2D(), belly = new Path2D();
    s.moveTo(3 * u, 13 * u + wob(0.5));
    s.bezierCurveTo(4 * u, 2 * u, 26 * u, 1 * u + wob(0.8), 44 * u, 11 * u);
    s.bezierCurveTo(48 * u, 12 * u, 50 * u, 6 * u, 56 * u, 3 * u + wob(0.8));
    s.bezierCurveTo(55 * u, 9 * u, 53 * u, 12 * u, 56 * u, 19 * u + wob(0.8));
    s.bezierCurveTo(50 * u, 17 * u, 47 * u, 16 * u, 42 * u, 17 * u);
    s.bezierCurveTo(28 * u, 25 * u + wob(0.8), 5 * u, 25 * u, 3 * u, 13 * u);
    fill(g, r, s, [2 * u, u, 54 * u, 24 * u], 0.15, [c(30, 46, 4), c(37, 46, 10), c(25, 48), c(43, 42, 6)], 420, 7 * u, 0.6 * u);
    belly.moveTo(3 * u, 15 * u);
    belly.bezierCurveTo(12 * u, 19 * u + wob(0.5), 24 * u, 19 * u, 34 * u, 20 * u);
    belly.bezierCurveTo(22 * u, 25 * u, 6 * u, 25 * u, 3 * u, 15 * u);
    fill(g, r, belly, [3 * u, 15 * u, 32 * u, 9 * u], 0.1, WHITE, 90, 6 * u, 0.5 * u);
    const fin = new Path2D();
    fin.moveTo(17 * u, 17 * u);
    fin.quadraticCurveTo(22 * u, 24 * u + wob(1), 28 * u, 25 * u + wob(0.6));
    fin.quadraticCurveTo(27 * u, 19 * u, 23 * u, 16 * u);
    fill(g, r, fin, [16 * u, 16 * u, 12 * u, 10 * u], 0.8, [c(22, 48), c(30, 46, 6), c(18, 50)], 50, 4 * u, 0.5 * u);
    g.fillStyle = "#120d1c";
    g.beginPath();
    g.arc(9.5 * u, 13.4 * u, 0.75 * u, 0, TAU);
    g.fill();
  });
  const fish = yield* hands(10 * u, 6 * u, 37, (g, r, wob) => {
    const s = new Path2D();
    s.moveTo(0.6 * u, 3 * u);
    s.quadraticCurveTo(3.4 * u, 0.2 * u + wob(0.4), 6.8 * u, 2.8 * u);
    s.lineTo(9.4 * u, 0.9 * u + wob(0.5));
    s.lineTo(8.8 * u, 3 * u);
    s.lineTo(9.4 * u, 5.2 * u + wob(0.5));
    s.lineTo(6.8 * u, 3.3 * u);
    s.quadraticCurveTo(3.4 * u, 5.9 * u + wob(0.4), 0.6 * u, 3 * u);
    fill(g, r, s, [0.5 * u, 0.5 * u, 9 * u, 5 * u], 0.1, ["hsl(14 72% 56%)", "hsl(20 80% 64%)", "hsl(6 66% 48%)", "hsl(30 84% 66%)"], 60, 2.4 * u, 0.4 * u);
    g.fillStyle = "#120d1c";
    g.beginPath();
    g.arc(2.4 * u, 2.7 * u, 0.32 * u, 0, TAU);
    g.fill();
  });
  const bubble = yield* hands(5 * u, 5 * u, 7, (g, r, wob) => {
    g.strokeStyle = c(78, 40, 0, 0.8);
    for (let i = 0; i < 2; i++) {
      g.lineWidth = (0.2 + r() * 0.2) * u;
      g.beginPath();
      g.ellipse(2.5 * u + wob(0.2), 2.5 * u + wob(0.2), 1.9 * u + wob(0.2), 1.9 * u + wob(0.2), 0, 0, TAU);
      g.stroke();
    }
  });
  const q = dice(6);
  const school = Array.from({ length: 13 }, () => ({ x: q() * 26 - 13, y: q() * 20 - 10, s: 0.6 + q() * 0.6, at: q() * TAU }));
  const air = Array.from({ length: 26 }, () => ({ x: q(), at: q(), s: 0.25 + q() * 0.8, pace: 0.6 + q() }));
  const weeds = [[0.03, 1.05, 1], [0.12, 1.12, 0.72], [0.95, 1.05, 1.05], [0.86, 1.14, 0.7], [0.62, 1.2, 0.5]];
  return (g, t, p) => {
    const n = Math.floor(t * FLIPS), across = (pace: number, at: number, room: number) => w + room - (((t * pace + at) * u) % (w + room * 2));
    g.drawImage(water[n % 3], 0, 0);
    lay(g, whale[n % 3], across(2.2, 70, 32 * u), h * (0.4 + 0.03 * Math.sin(t * 0.4)), Math.sin(t * 0.4 + 1) * 0.05);
    for (const a of air) {
      const k = (t * 0.045 * a.pace + a.at) % 1;
      g.globalAlpha = clamp(Math.sin(k * Math.PI) * 1.6) * 0.8;
      lay(g, bubble[(n + Math.floor(a.at * 9)) % 3], (a.x + 0.012 * Math.sin(t + a.at * 9)) * w, (1.05 - k * 1.1) * h, 0, a.s * (1 + p.kick * 0.25));
    }
    g.globalAlpha = 1;
    const middle = across(-4.5, 20, 24 * u);
    for (const f of school) lay(g, fish[(n + Math.floor(f.at)) % 3], middle + f.x * u + Math.sin(t * 0.7 + f.at) * 1.5 * u, h * 0.68 + f.y * u + Math.sin(t * 1.3 + f.at) * u, Math.sin(t * 2 + f.at) * 0.08, f.s, -1);
    flat(g);
    g.drawImage(ground[n % 3], 0, 0);
    weeds.forEach(([x, y, s], i) => lay(g, weed[(n + i) % 3], x * w, y * h, Math.sin(t * 0.5 + i * 1.7) * (0.05 + p.level * 0.04), s, i % 2 ? -1 : 1, 0.5, 1));
    flat(g);
  };
}

/* ---- big daisies on windy hills, under a paper sun ---- */
function* hills({ w, h }: Paint, { u, c, line, fill, hands, strokes, hill, daisy }: Crayons): Painting {
  const flow = (x: number, y: number) => Math.sin(x * 4 - 1) * 0.5 + Math.sin(y * 6 + x * 2) * 0.35;
  const sky = yield* strokes(2400, 0.6, 59, flow, c(20, 58, -4), (r) => c(16 + r() * 14, 56 + r() * 12, -18 + r() * 24, 0.55));
  const land = yield* hands(w, h, 47, (g, r, wob) => {
    const gold = ["hsl(42 62% 58%)", "hsl(38 58% 48%)", "hsl(46 66% 68%)"];
    [0.52, 0.66, 0.8].forEach((y, i) => {
      const turns = 4 + i * 1.3, at = i * 2.1, top = (x: number) => h * (y + 0.06 * Math.sin((x / w) * turns + at));
      hill(g, r, wob, y, 0.06, turns, at, [c(17 - i * 3, 52, 14 + i * 22), c(22 - i * 3, 52, 20 + i * 22), c(26 - i * 3, 46, 10 + i * 22), c(14 - i * 2, 54, 14 + i * 22)]);
      // The wind in the grass, as golden lines along the hill.
      for (let k = 0; k < 3; k++)
        for (let x = 0; x < w; x += 2.2 * u) if (r() < 0.8) line(g, r, x, top(x) + (k * 4.2 + 0.4) * u + Math.sin(x / (9 * u) + k * 2) * 1.2 * u + wob(0.5), Math.cos((x / w) * turns + at) * 0.2, 3.6 * u, (0.5 - k * 0.12) * u, gold[Math.floor(r() * 3)]);
    });
  });
  const sun = yield* hands(34 * u, 34 * u, 61, (g, r) => {
    const m = 17 * u, disc = new Path2D();
    for (let i = 0; i < 22; i++) for (let k = 0; k < 3; k++) line(g, r, m + Math.cos((i / 22) * TAU) * 13 * u, m + Math.sin((i / 22) * TAU) * 13 * u, (i / 22) * TAU, (i % 2 ? 4 : 6) * u, 0.7 * u, k ? "hsl(42 88% 60%)" : "hsl(30 84% 54%)");
    disc.arc(m, m, 8.4 * u, 0, TAU);
    fill(g, r, disc, [m - 9 * u, m - 9 * u, 18 * u, 18 * u], 0.7, ["hsl(38 86% 54%)", "hsl(44 92% 64%)", "hsl(30 84% 50%)"], 150, 6 * u, 0.7 * u);
  });
  const white = yield* daisy(17 * u, 13, WHITE);
  const pink = yield* daisy(14 * u, 19, PINK);
  const petal = yield* hands(5 * u, 3 * u, 11, (g, r, wob) => {
    const s = new Path2D();
    s.ellipse(2.5 * u, 1.5 * u, 2.1 * u + wob(0.2), 0.95 * u + wob(0.2), 0, 0, TAU);
    fill(g, r, s, [0.4 * u, 0.5 * u, 4.2 * u, 2 * u], 0.1, WHITE, 12, 2 * u, 0.4 * u);
  });
  const q = dice(8), loose = Array.from({ length: 24 }, () => ({ x: q(), y: q(), at: q() * TAU, pace: 0.6 + q() * 0.9, s: 0.4 + q() * 0.6 }));
  const blooms: [ImageBitmap[], number, number, number][] = [[pink, 0.33, 0.78, 0.55], [white, 0.7, 0.76, 0.5], [white, 0.07, 0.8, 1.25], [pink, 0.22, 0.96, 1.2], [white, 0.41, 1.02, 0.95], [pink, 0.61, 1, 0.85], [white, 0.94, 0.82, 1.35], [pink, 0.8, 1.02, 1.1]];
  return (g, t, p) => {
    const n = Math.floor(t * FLIPS);
    g.drawImage(sky[n % 3], 0, 0);
    lay(g, sun[n % 3], w * 0.72, h * 0.25, t * 0.04, 1 + p.kick * 0.06);
    flat(g);
    g.drawImage(land[n % 3], 0, 0);
    blooms.forEach(([img, x, y, s], i) => lay(g, img[(n + i) % 3], x * w, y * h, Math.sin(t * 0.6 + i * 1.4) * 0.13, s * (1 + p.kick * 0.05)));
    for (const f of loose) {
      const x = (f.x + t * 0.018 * f.pace) % 1.1, y = (f.y + t * 0.008 * f.pace + 0.03 * Math.sin(t * 0.8 + f.at)) % 1.1;
      lay(g, petal[(n + Math.floor(f.at)) % 3], (x - 0.05) * w, (y - 0.05) * h, f.at + t * 0.5 * f.pace, f.s);
    }
    flat(g);
  };
}

const DRAWN = { town, sea, hills };
export type DrawnId = keyof typeof DRAWN;
export const DRAWN_NAMES: Record<DrawnId, string> = { town: "Night town", sea: "Underwater", hills: "Flower hills" };
export const DRAWN_IDS = Object.keys(DRAWN) as DrawnId[];

/** Starts a background of `w` by `h` dots: call next() until it's done, which gives the frames. `day`: for the light theme. */
export function draw(id: DrawnId, w: number, h: number, accent: [number, number, number], day: boolean, blur: number): Painting {
  const o = paint(w, h, accent);
  return DRAWN[id](o, crayons(o, day, blur));
}
