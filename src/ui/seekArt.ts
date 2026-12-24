// Draws the seek bars. Everything is drawn at the bar's real width, so nothing is ever stretched.

import { STILL, type Pulse } from "../player/pulse";
import type { SeekScene } from "../theme/settings";

export type Look = { accent: string; accent2: string; text: string; knob: string };
/** `x`: the playhead. `lift`: 0 to 1 as the pointer comes over it. `peek`: where the pointer is. `t`: seconds, standing still while paused. */
export type Frame = { g: CanvasRenderingContext2D; w: number; h: number; x: number; lift: number; peek: number | null; t: number; going: boolean; big: boolean; seed: number; look: Look; beat: Pulse; tint?: boolean };
type Draw = (f: Frame) => void;

const TAU = Math.PI * 2;
/** The same number for the same place every time: a pattern without storing one. */
const at = (n: number, seed: number) => {
  const v = Math.sin(n * 127.1 + seed * 0.0131) * 43758.5453;
  return v - Math.floor(v);
};
const ink = (rgb: string, a = 1) => `rgb(${rgb} / ${a})`;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

function pill(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = h / 2) {
  if (w <= 0 || h <= 0) return;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  g.fill();
}
/** The same shape added to a path: many bars filled in one go cost far less than one by one. */
function pillTo(p: Path2D, x: number, y: number, w: number, h: number, r = h / 2) {
  if (w > 0 && h > 0) p.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}
function ball(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  g.fill();
}
function glowAt(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, ink(rgb, a));
  s.addColorStop(0.4, ink(rgb, a * 0.35));
  s.addColorStop(1, ink(rgb, 0));
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
/** How much of the last two beats' ripples is at this distance from the playhead. They run outwards, grow in and fade. */
function ripple({ beat, big }: Frame, far: number) {
  let sum = 0;
  for (const age of [beat.since, beat.before]) {
    if (age >= 0.9) continue;
    const off = (far - age * (big ? 620 : 300)) / (big ? 38 : 20);
    if (off > 3 || off < -3) continue;
    sum += Math.min(1, age / 0.05) * (1 - age / 0.9) * Math.exp(-(off ** 2));
  }
  return sum;
}
/** The band a bar listens to: always the same one, but neighbours differ. */
const bandOf = ({ beat, seed }: Frame, i: number) => beat.bands[Math.floor(at(i + 500, seed) * beat.bands.length)] ?? 0;
/** The song's own bar heights don't change, so they are worked out once. */
const shapes = new Map<string, Float32Array>();
function shape(seed: number, n: number) {
  const key = `${seed} ${n}`;
  let s = shapes.get(key);
  if (!s) {
    if (shapes.size > 24) shapes.clear();
    shapes.set(key, (s = Float32Array.from({ length: n }, (_, i) => loud(i / n, i, seed))));
  }
  return s;
}
const REST = 0.24;
const PEEK = 0.5;

/** A round handle with a soft shadow. In the bottom bar it only shows under the pointer. */
function knob({ g, h, x, lift, big, look, beat }: Frame, r = 7) {
  const size = r * (big ? 1 + lift * 0.18 + beat.kick * 0.34 : lift * 0.9);
  if (size < 0.5) return;
  g.save();
  g.shadowColor = "rgb(0 0 0 / 0.35)";
  g.shadowBlur = 6;
  g.shadowOffsetY = 1;
  g.fillStyle = ink(look.knob);
  ball(g, x, h / 2, size);
  g.restore();
}
/** A slim upright handle, with a little room on both sides of it. */
function stick({ g, h, x, lift, look, beat }: Frame, tall: number) {
  tall = Math.min(h + 8, tall * (1 + beat.kick * 0.42));
  g.fillStyle = ink(look.knob);
  pill(g, x - 2, h / 2 - (tall * (1 + lift * 0.15)) / 2, 4, tall * (1 + lift * 0.15));
}
/** What the pointer would jump over, a little brighter. */
function peeked({ x, peek }: Frame): [number, number] | null {
  return peek === null || Math.abs(peek - x) < 1 ? null : [Math.min(x, peek), Math.max(x, peek)];
}

/** Bars of a fixed width. `put` adds it to a path, and its reflection (if any) to `soft`. */
function bars(f: Frame, wide: number, gap: number, put: (path: Path2D, soft: Path2D, x: number, tall: number) => void) {
  const { g, w, x, look } = f;
  const step = wide + gap;
  const n = Math.floor((w + gap) / step);
  const left = (w - n * step + gap) / 2;
  const own = shape(f.seed, n);
  const over = peeked(f);
  const group = () => [new Path2D(), new Path2D()] as const;
  const [rest, peek, now, played] = [group(), group(), group(), group()];
  let part = 0; // how much of the bar being played is done
  for (let i = 0; i < n; i++) {
    const bx = left + i * step;
    const done = clamp((x - bx) / wide);
    // Where the song has been, the bars dance; close to the playhead most of all.
    const near = Math.exp(-Math.max(0, x - bx) / (f.big ? 260 : 90));
    const dance = done > 0 && f.beat !== STILL ? mix(1, 0.62 + 0.85 * bandOf(f, i), 0.45 + 0.55 * near) + ripple(f, x - bx) * 0.35 : 1;
    const tall = clamp(own[i] * dance);
    if (done < 1) put(...(over && bx + wide / 2 > over[0] && bx + wide / 2 < over[1] ? peek : rest), bx, tall);
    if (done === 1) put(...played, bx, tall);
    else if (done > 0) {
      part = done; // it lights up slowly
      put(...now, bx, tall);
    }
  }
  const fill = ([path, soft]: ReturnType<typeof group>, colour: string, a = 1) => {
    g.fillStyle = colour;
    g.globalAlpha = a;
    g.fill(path);
    g.globalAlpha = a * 0.34;
    g.fill(soft);
    g.globalAlpha = 1;
  };
  fill(rest, ink(look.text, REST));
  if (over) fill(peek, ink(look.text, PEEK));
  fill(played, ink(look.accent));
  if (part) fill(now, ink(look.accent), part);
}
/** The parts of a song: a soft start, verses, louder choruses, a break, an ending. */
const PARTS = [0.3, 0.52, 0.6, 0.94, 0.58, 0.66, 1, 0.4, 0.9, 1, 0.36];
function loud(share: number, i: number, seed: number) {
  const p = share * (PARTS.length - 1);
  const k = Math.floor(p);
  const part = mix(PARTS[k] * mix(0.84, 1.1, at(k, seed)), (PARTS[k + 1] ?? 0.3) * mix(0.84, 1.1, at(k + 1, seed)), p - k);
  return clamp(part * mix(0.4, 1.16, at(i + 40, seed) * 0.65 + at(Math.floor(i / 3) + 900, seed) * 0.35), 0.08);
}

const simple: Partial<Record<SeekScene, Draw>> = {
  classic(f) {
    const { g, w, h, x, lift, look, beat, big } = f;
    const t = mix(4, 6, lift) + beat.kick * (big ? 2.4 : 2);
    if (beat.kick > 0.04 && big) {
      // A ring of light leaves the handle on every beat.
      g.fillStyle = ink(look.accent, 0.3 * Math.max(0, 1 - beat.since / 0.5));
      ball(g, x, h / 2, 8 + beat.since * 22);
    }
    const y = (h - t) / 2;
    g.fillStyle = ink(look.text, REST);
    pill(g, 0, y, w, t);
    const over = peeked(f);
    if (over && f.peek! > x) pill(g, x, y, over[1] - x, t);
    g.fillStyle = ink(look.accent);
    pill(g, 0, y, x, t);
    knob(f);
  },
  thick(f) {
    const { g, w, h, x, lift, look, big, beat } = f;
    const t = mix(big ? 12 : 9, big ? 15 : 11, lift) + beat.kick * (big ? 4.5 : 3);
    const y = (h - t) / 2;
    g.fillStyle = ink(look.text, REST);
    pill(g, 0, y, w, t);
    const over = peeked(f);
    if (over && f.peek! > x) pill(g, x - t, y, over[1] - x + t, t);
    // Never narrower than it's tall, so the start of a song is a dot and not a sliver.
    const wide = Math.max(t, x + t / 2);
    g.fillStyle = ink(look.accent);
    pill(g, 0, y, Math.min(w, wide), t);
    g.fillStyle = ink(look.knob === look.accent ? "255 255 255" : look.knob);
    ball(g, Math.min(w, wide) - t / 2, h / 2, t * mix(0.2, 0.3, lift));
  },
  hair(f) {
    const { g, w, h, x, look, big } = f;
    const gap = 5;
    g.fillStyle = ink(look.text, REST + 0.08);
    pill(g, x + gap, h / 2 - 1, w - x - gap, 2);
    g.fillStyle = ink(look.accent);
    pill(g, 0, h / 2 - 1, x - gap, 2);
    stick(f, big ? 20 : 13);
  },
  dashes(f) {
    const { g, w, h, x, lift, look, big } = f;
    // Even pieces, however wide the bar is; the one being played fills up.
    const n = Math.max(6, Math.round(w / (big ? 46 : 24)));
    const gap = big ? 5 : 3;
    const one = (w - gap * (n - 1)) / n;
    const t = mix(big ? 5 : 4, big ? 8 : 6, lift);
    const over = peeked(f);
    for (let i = 0; i < n; i++) {
      const px = i * (one + gap);
      g.fillStyle = ink(look.text, over && px + one > over[0] && px < over[1] ? PEEK : REST);
      pill(g, px, (h - t) / 2, one, t);
      const done = clamp(x - px, 0, one);
      g.fillStyle = ink(look.accent);
      const tall = t + ripple(f, x - px - one / 2) * (big ? 9 : 5);
      if (done > 0) pill(g, px, (h - tall) / 2, Math.max(done, Math.min(tall, one)), tall);
    }
  },
  dots(f) {
    const { g, w, h, x, look, big, lift } = f;
    const step = big ? 12 : 9;
    const n = Math.floor(w / step);
    const left = (w - (n - 1) * step) / 2;
    const over = peeked(f);
    for (let i = 0; i < n; i++) {
      const dx = left + i * step;
      // Dots swell around the playhead, like a lens passing over them.
      const near = Math.exp(-(((dx - x) / (step * 1.7)) ** 2));
      const r = (big ? 2 : 1.6) + near * (big ? 4.2 + lift : 2.4 + lift) * (1 + f.beat.kick * 0.3) + ripple(f, Math.abs(dx - x)) * (big ? 3 : 1.7);
      g.fillStyle = dx <= x + step / 2 ? ink(look.accent) : ink(look.text, over && dx > over[0] && dx < over[1] ? PEEK + 0.1 : REST + 0.08);
      ball(g, dx, h / 2, r);
    }
  },
  squiggle(f) {
    const { g, w, h, x, t, look, big, lift, going } = f;
    const gap = 7;
    g.fillStyle = ink(look.text, REST);
    pill(g, x + gap, h / 2 - 2, w - x - gap, 4);
    const over = peeked(f);
    if (over && f.peek! > x) pill(g, x + gap, h / 2 - 2, over[1] - x - gap, 4);
    const end = x - gap;
    if (end > 2) {
      const high = (big ? 5 : 3.4) * (going ? 1 + (f.beat.level - 0.3) * 0.9 + f.beat.kick * 0.5 : 0.55);
      const long = big ? 30 : 20;
      g.strokeStyle = ink(look.accent);
      g.lineWidth = big ? 4 : 3;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      for (let px = 2; px <= end; px += 1.5) {
        const ease = clamp(px / 18) * clamp((end - px) / 14 + 0.12); // calm at both ends
        g.lineTo(px, h / 2 + Math.sin((px / long) * TAU - t * 3.4) * high * ease);
      }
      g.stroke();
    }
    stick(f, big ? 20 + lift * 2 : 14);
  },
  bars(f) {
    // Standing on a line, with a faint reflection under it.
    const { h, big } = f;
    const floor = h * 0.7;
    bars(f, big ? 5 : 3, big ? 3 : 2, (path, soft, bx, tall) => {
      const wide = big ? 5 : 3;
      const up = Math.max(3, tall * (floor - 2));
      pillTo(path, bx, floor - up, wide, up, 2);
      pillTo(soft, bx, floor + 2, wide, Math.max(2, up * 0.36), 2);
    });
  },
  waveform(f) {
    const { g, h, big, lift } = f;
    const wide = big ? 3 : 2;
    bars(f, wide, big ? 3 : 2, (path, _soft, bx, tall) => {
      const up = Math.max(wide, tall * (h - 4) * mix(0.94, 1, lift));
      pillTo(path, bx, (h - up) / 2, wide, up);
    });
    if (lift > 0.02) {
      g.globalAlpha = lift;
      stick({ ...f, lift: 0 }, h);
      g.globalAlpha = 1;
    }
  },
  glow(f) {
    const { g, w, h, x, look, big, lift, beat } = f;
    const t = mix(4, 5, lift) + beat.kick * 1.6;
    g.fillStyle = ink(look.text, REST);
    pill(g, 0, (h - t) / 2, w, t);
    // The light gathers towards the playhead, and nothing cuts it off.
    const from = Math.max(0, x - (big ? 340 : 120));
    const trail = g.createLinearGradient(from, 0, Math.max(from + 1, x), 0);
    trail.addColorStop(0, ink(look.accent, 0));
    trail.addColorStop(1, ink(look.accent, 0.95));
    g.save();
    g.shadowColor = ink(look.accent, 0.9);
    g.fillStyle = trail;
    for (const blur of big ? [10, 22] : [6, 12]) {
      g.shadowBlur = blur * (1 + beat.kick * 0.9) * (window.devicePixelRatio || 1); // shadows don't scale with the canvas
      pill(g, from, (h - t) / 2, x - from, t);
    }
    g.restore();
    const line = g.createLinearGradient(0, 0, Math.max(1, x), 0);
    line.addColorStop(0, ink(look.accent, 0.75));
    line.addColorStop(1, ink(look.accent2));
    g.fillStyle = line;
    pill(g, 0, (h - t) / 2, x, t);
    glowAt(g, x, h / 2, (big ? 26 : 15) * (1 + beat.kick * 0.55), look.accent2, 0.62 + beat.kick * 0.38);
    g.fillStyle = ink(look.knob === look.accent ? look.accent2 : look.knob);
    ball(g, x, h / 2, (big ? 6 + lift : 3.5 + lift * 2) * (1 + beat.kick * 0.3));
  },
};

// ---- pictures ----------------------------------------------------------------

function sky({ g, w, h }: Frame, ...stops: string[]) {
  const s = g.createLinearGradient(0, 0, 0, h);
  stops.forEach((c, i) => s.addColorStop(i / (stops.length - 1), c));
  g.fillStyle = s;
  g.fillRect(0, 0, w, h);
}
/** Land or water: filled from a line of gentle waves down to the bottom. */
function under({ g, w, h }: Frame, colour: string | CanvasGradient, y: (x: number) => number) {
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, y(x));
  g.lineTo(w, h);
  g.fill();
}
/** What's still to come lies in the shade. The edge is soft, so the picture stays one picture. */
function shade({ g, w, h, x }: Frame, colour: string, a: number) {
  const soft = 26;
  const s = g.createLinearGradient(x, 0, x + soft, 0);
  s.addColorStop(0, ink(colour, 0));
  s.addColorStop(1, ink(colour, a));
  g.fillStyle = s;
  g.fillRect(x, 0, w - x, h);
}
function stars({ g, w, h, t, seed, beat }: Frame, every: number, to: number) {
  g.fillStyle = "#fff";
  for (let i = 0; i < w / every; i++) {
    const big = at(i + 7, seed) ** 5;
    g.globalAlpha = (0.28 + 0.6 * at(i + 90, seed)) * (0.7 + 0.3 * Math.sin(t * (0.6 + at(i, seed) * 1.6) + i));
    const flash = i % 3 ? 0 : beat.kick; // some of them blink along
    if (flash > 0.1) g.globalAlpha = Math.min(1, g.globalAlpha + flash * 0.6);
    ball(g, at(i + 300, seed) * w, at(i + 600, seed) * h * to, (0.6 + big * 1.1) * (1 + flash * 0.7));
  }
  g.globalAlpha = 1;
}

let strips: HTMLCanvasElement[] | null = null;
/** Upright strips of northern light, made once. */
function lights() {
  return (strips ??= ["72 255 178", "70 214 235", "168 120 255"].map((c) => {
    const s = document.createElement("canvas");
    s.width = 1;
    s.height = 64;
    const g = s.getContext("2d")!;
    const l = g.createLinearGradient(0, 0, 0, 64);
    l.addColorStop(0, ink(c, 0));
    l.addColorStop(0.55, ink(c, 0.32));
    l.addColorStop(0.92, ink(c, 0.95));
    l.addColorStop(1, ink(c, 0));
    g.fillStyle = l;
    g.fillRect(0, 0, 1, 64);
    return s;
  }));
}

const pictures: Partial<Record<SeekScene, Draw>> = {
  /** The moon crosses a night sky. */
  starry(f) {
    const { g, w, h, x, t, seed } = f;
    sky(f, "#0b1035", "#242a68", "#6a4a8c", "#c9798a");
    stars(f, 8, 0.72);
    const fly = (t * 0.16) % 1; // one falls now and then
    if (fly < 0.1) {
      const k = fly / 0.1;
      const sx = w * (0.15 + 0.7 * at(Math.floor(t * 0.16), seed)) + k * 90;
      const s = g.createLinearGradient(sx - 44, h * 0.1, sx, h * 0.1 + k * 18);
      s.addColorStop(0, "rgb(255 255 255 / 0)");
      s.addColorStop(1, `rgb(255 255 255 / ${1 - k})`);
      g.strokeStyle = s;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(sx - 44, h * 0.1 + k * 18 - 9);
      g.lineTo(sx, h * 0.1 + k * 18);
      g.stroke();
    }
    const my = h * (0.52 - 0.2 * Math.sin((x / w) * Math.PI));
    glowAt(g, x, my, h * (1 + f.beat.kick * 0.8), "255 236 196", 0.5 + f.beat.kick * 0.35);
    under(f, "#3a2b62", (px) => h * 0.8 - 5 * Math.sin(px / 74 + 1) - 3 * Math.sin(px / 31));
    under(f, "#1b1538", (px) => h * 0.9 - 4 * Math.sin(px / 53 + 3) - 2 * Math.sin(px / 19));
    shade(f, "9 9 30", 0.5);
    g.fillStyle = "#fff4d6";
    ball(g, x, my, h * 0.19 * (1 + f.beat.kick * 0.12));
    g.fillStyle = "rgb(214 190 150 / 0.55)";
    ball(g, x - h * 0.06, my - h * 0.03, h * 0.045);
    ball(g, x + h * 0.06, my + h * 0.06, h * 0.032);
  },
  /** A sailing boat on three rows of waves. */
  waves(f) {
    const { g, w, h, x, t } = f;
    sky(f, "#8fd2f2", "#d9f3fb", "#fbeed3");
    g.fillStyle = "rgb(255 255 255 / 0.75)";
    for (let i = 0; i < w / 240; i++) {
      const cx = ((i * 240 + at(i, 5) * 120 + t * 3) % (w + 80)) - 40;
      const cy = h * (0.14 + at(i, 9) * 0.16);
      pill(g, cx, cy, 34, 5);
      pill(g, cx + 8, cy - 4, 17, 7);
    }
    // The sea gets up with the music, and the boat hops on the beat.
    const swell = 1 + f.beat.level * 0.9;
    const back = (px: number) => h * 0.56 + 2.2 * swell * Math.sin(px / 23 + t * 0.7);
    const mid = (px: number) => h * 0.68 + 2.8 * swell * Math.sin(px / 29 - t * 1.05 + 1);
    const front = (px: number) => h * 0.84 + 2.6 * swell * Math.sin(px / 19 + t * 1.5 + 2);
    under(f, "#63bde0", back);
    const tilt = Math.atan((mid(x + 8) - mid(x - 8)) / 16);
    g.save();
    g.translate(x, mid(x) + 2 - f.beat.kick * h * 0.09);
    g.rotate(tilt - f.beat.kick * 0.09);
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(1, -h * 0.58);
    g.quadraticCurveTo(h * 0.3, -h * 0.28, h * 0.27, -h * 0.13);
    g.lineTo(1, -h * 0.13);
    g.fill();
    g.fillStyle = "#ff8a65";
    g.beginPath();
    g.moveTo(-2, -h * 0.5);
    g.quadraticCurveTo(-h * 0.2, -h * 0.26, -h * 0.2, -h * 0.13);
    g.lineTo(-2, -h * 0.13);
    g.fill();
    g.fillStyle = "#8c3b2e";
    g.beginPath();
    g.moveTo(-h * 0.3, -h * 0.09);
    g.lineTo(h * 0.34, -h * 0.09);
    g.quadraticCurveTo(h * 0.24, h * 0.1, h * 0.12, h * 0.1);
    g.lineTo(-h * 0.17, h * 0.1);
    g.fill();
    g.restore();
    under(f, "#2f93c9", mid);
    // Its wake: foam behind it, fading out.
    g.lineWidth = 1.8;
    g.lineCap = "round";
    for (let px = Math.max(0, x - 210); px < x - 12; px += 14) {
      g.strokeStyle = `rgb(255 255 255 / ${0.85 * (1 - (x - px) / 210)})`;
      g.beginPath();
      g.moveTo(px, mid(px) + 3);
      g.lineTo(px + 8, mid(px + 8) + 3);
      g.stroke();
    }
    under(f, "#1c6ba6", front);
    shade(f, "10 44 78", 0.46);
  },
  /** The sun sinks as the song goes on, and the sky with it. */
  sunset(f) {
    const { g, w, h, x, t } = f;
    const p = x / w;
    const c = (a: number[], b: number[], k = p) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k))).join(" ")})`;
    sky(f, c([255, 178, 102], [54, 40, 104]), c([255, 150, 116], [168, 74, 128]), c([255, 214, 140], [255, 138, 104]));
    const sy = h * mix(0.3, 0.66, p);
    glowAt(g, x, sy, h * (2 + f.beat.kick * 1.1), "255 226 150", 0.66 + f.beat.kick * 0.3);
    g.fillStyle = c([255, 246, 206], [255, 196, 120]);
    ball(g, x, sy, h * 0.24 * (1 + f.beat.kick * 0.14));
    under(f, c([196, 92, 118], [104, 50, 112]), (px) => h * 0.72 - 7 * Math.sin(px / 88 + 0.6) - 3 * Math.sin(px / 37));
    under(f, c([122, 56, 112], [58, 30, 84]), (px) => h * 0.88 - 6 * Math.sin(px / 61 + 2.4) - 2 * Math.sin(px / 24));
    g.strokeStyle = "rgb(60 26 70 / 0.75)";
    g.lineWidth = 1.5;
    g.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const bx = (w * 0.2 + i * 17 + t * 7) % (w + 40);
      const by = h * 0.24 + i * 4;
      const flap = 2.4 + Math.sin(t * 7 + i) * 1.6;
      g.beginPath();
      g.moveTo(bx - 5, by - flap);
      g.quadraticCurveTo(bx - 2, by - flap * 0.4, bx, by);
      g.quadraticCurveTo(bx + 2, by - flap * 0.4, bx + 5, by - flap);
      g.stroke();
    }
    shade(f, "40 16 58", 0.42);
  },
  /** Northern lights over snowy mountains; the played part shines. */
  aurora(f) {
    const { g, w, h, x, t, seed } = f;
    sky(f, "#060d26", "#0c2140", "#123a52");
    stars(f, 14, 0.6);
    const set = lights();
    g.globalCompositeOperation = "lighter";
    for (let k = 0; k < 2; k++)
      for (let px = 0; px < w; px += 5) {
        const u = px / 120 + k * 9 + (seed % 17);
        const fold = Math.sin(u + t * 0.22) + Math.sin(u * 2.3 - t * 0.31 + k) * 0.55;
        const tall = h * (0.66 + 0.22 * Math.sin(u * 0.7 + t * 0.17 + k * 2));
        const loudHere = f.beat.bands[Math.floor((0.5 + 0.5 * Math.sin(px / 85 + k)) * (f.beat.bands.length - 0.01))] ?? 0;
        g.globalAlpha = clamp((f.beat === STILL ? 1 : 0.62 + 0.75 * loudHere) * (0.5 + 0.36 * fold + 0.16 * Math.sin(px * 0.21 + t * 1.1 + k))) * (k ? 0.65 : 1);
        g.drawImage(set[k ? 2 : Math.sin(u * 0.5) > 0.2 ? 1 : 0], px, h * (0.76 + 0.07 * fold) - tall, 5.3, tall);
      }
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    // Two ranges of peaks: far ones in the haze, near ones with snow on top.
    const peak = (px: number, long: number, n: number) => {
      const u = px / long;
      const k = Math.floor(u);
      return (1 - Math.abs((u - k) * 2 - 1)) * mix(0.45, 1, at(k + n, seed));
    };
    under(f, "#1a4660", (px) => h * (0.98 - 0.4 * peak(px + 30, 66, 9)));
    const snow = g.createLinearGradient(0, h * 0.6, 0, h);
    snow.addColorStop(0, "#f2fcff");
    snow.addColorStop(0.42, "#a9d3e0");
    snow.addColorStop(0.62, "#1c4157");
    snow.addColorStop(1, "#0a1c2b");
    under(f, snow, (px) => h * (1 - 0.4 * peak(px, 96, 60)) + 1.2 * Math.sin(px / 3.1));
    shade(f, "4 9 24", 0.62);
    glowAt(g, x, h * 0.42, h * (0.6 + f.beat.kick * 0.4), "190 255 226", 0.9);
    g.fillStyle = "#fff";
    ball(g, x, h * 0.42, h * 0.075);
    g.globalAlpha = 0.8;
    pill(g, x - h * 0.22, h * 0.42 - 0.75, h * 0.44, 1.5);
    pill(g, x - 0.75, h * 0.42 - h * 0.22, 1.5, h * 0.44);
    g.globalAlpha = 1;
  },
  /** A night bus through the rain. The town lights up as it passes. */
  rain(f) {
    const { g, w, h, x, t, seed } = f;
    sky(f, "#1a2340", "#33426a", "#5a5f88");
    const road = h * 0.86;
    const dark = new Path2D();
    const lights: Path2D[] = []; // from dim to bright
    let bx = -6;
    for (let i = 0; bx < w; i++) {
      const wide = 20 + Math.floor(at(i, seed) * 5) * 7;
      const top = h * (0.16 + at(i + 50, seed) * 0.4);
      g.fillStyle = i % 2 ? "#18203b" : "#1f2947";
      g.fillRect(bx, top, wide - 2, road - top);
      const dim = f.beat === STILL ? 1 : 0.42 + 0.58 * Math.max(bandOf(f, i), f.beat.kick * 0.7); // each house to its own part of the music
      for (let wx = bx + 4; wx < bx + wide - 7; wx += 7)
        for (let wy = top + 4; wy < road - 5; wy += 7) {
          const pick = at(wx * 3.1 + wy * 7.7 + i, seed);
          if (pick < 0.42) continue;
          const lit = wx < x ? clamp((x - wx) / 40) * dim : 0;
          if (!lit || pick <= 0.52) dark.rect(wx, wy, 3, 3.6);
          else (lights[Math.min(5, Math.floor(lit * 6))] ??= new Path2D()).rect(wx, wy, 3, 3.6);
        }
      bx += wide;
    }
    g.fillStyle = "rgb(120 140 190 / 0.2)";
    g.fill(dark);
    lights.forEach((path, i) => {
      g.fillStyle = `rgb(255 226 116 / ${0.35 + 0.65 * ((i + 1) / 6)})`;
      g.fill(path);
    });
    g.fillStyle = "#10162b";
    g.fillRect(0, road, w, h - road);
    g.fillStyle = "rgb(255 205 130 / 0.16)";
    g.fillRect(0, road, x, 2);
    shade(f, "10 14 32", 0.3);
    const beam = g.createLinearGradient(x + 14, 0, x + 92, 0);
    beam.addColorStop(0, "rgb(255 236 170 / 0.75)");
    beam.addColorStop(1, "rgb(255 236 170 / 0)");
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x + 14, road - 7);
    g.lineTo(x + 92, road - 15);
    g.lineTo(x + 92, road + 3);
    g.lineTo(x + 14, road - 3);
    g.fill();
    const hop = (f.going ? Math.sin(t * 11) * 0.35 : 0) - f.beat.kick * 3.4;
    g.fillStyle = "#ffbd3e";
    pill(g, x - 20, road - 19 + hop, 36, 16, 4);
    g.fillStyle = "#fff6d8";
    for (let k = 0; k < 4; k++) pill(g, x - 17 + k * 8, road - 16 + hop, 6, 5.5, 1.5);
    g.fillStyle = "#0b1022";
    ball(g, x - 12, road - 2.5, 3.2);
    ball(g, x + 8, road - 2.5, 3.2);
    g.lineWidth = 1;
    const drops = [new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < w / 11; i++) {
      const speed = 74 + at(i, 3) * 50;
      const y = ((at(i, 11) * 90 + t * speed) % (h + 24)) - 12;
      const rx = at(i, 21) * (w + 30) - y * 0.22;
      drops[i % 3].moveTo(rx, y);
      drops[i % 3].lineTo(rx - 2.4, y + 10);
    }
    drops.forEach((path, i) => {
      g.strokeStyle = `rgb(205 224 255 / ${0.24 + i * 0.13})`;
      g.stroke(path);
    });
  },
  /** Neon bars that dance where the song has been, and wait quietly ahead. */
  pulse(f) {
    const { g, w, h, x, t, seed, going, look } = f;
    const tone = tinted(f) ? look.accent2 : null;
    glowAt(g, x, h / 2, h * 0.52, tone ?? "214 74 255", 0.3 + f.beat.kick * 0.35);
    const wide = 3;
    const step = 6;
    const n = Math.floor((w - 20) / step);
    const left = (w - n * step + step - wide) / 2;
    const paint = g.createLinearGradient(0, 0, w, 0);
    paint.addColorStop(0, tone ? ink(tone, 0.6) : "#37e6ff");
    paint.addColorStop(0.5, tone ? ink(tone) : "#a06bff");
    paint.addColorStop(1, tone ? ink(tone) : "#ff4fb4");
    const own = shape(seed, n);
    const tall = (i: number) => {
      const dance = !going ? 0.7 : f.beat === STILL ? 0.62 + 0.38 * Math.sin(t * (3 + at(i, 2) * 5) + i * 0.7) : 0.4 + 0.85 * bandOf(f, i) + ripple(f, x - left - i * step) * 0.3;
      return clamp(own[i] * dance * (h - 12), 3, h - 10);
    };
    for (const [grow, a] of [[4, 0.2], [0, 1]] as const) {
      g.fillStyle = paint;
      g.globalAlpha = a;
      const path = new Path2D();
      for (let i = 0; i < n && left + i * step < x; i++) {
        const up = tall(i) + grow;
        pillTo(path, left + i * step - grow / 2, (h - up) / 2, wide + grow, up);
      }
      g.fill(path);
    }
    g.globalAlpha = 1;
    g.fillStyle = ink(look.text, REST);
    const ahead = new Path2D();
    for (let i = Math.max(0, Math.ceil((x - left) / step)); i < n; i++) {
      const up = Math.max(3, own[i] * (h - 16) * 0.5);
      pillTo(ahead, left + i * step, (h - up) / 2, wide, up);
    }
    g.fill(ahead);
    glowAt(g, x, h / 2, h * 0.5, tone ?? "255 255 255", 0.4);
    g.fillStyle = ink(look.knob);
    pill(g, x - 1.75, 6, 3.5, h - 12);
  },
};

export const isPicture = (s: SeekScene) => s in pictures;
/** Styles that move by themselves while the song plays. */
export const moves = (s: SeekScene) => s === "squiggle" || isPicture(s);

/** Room around the bar for its glow and handle, so nothing is cut off at the edges. */
export const ROOM = 28;

/** Where the playhead is drawn. In a picture it stays inside the frame; the clock at the side has the exact time. */
export function playhead(scene: SeekScene, { x, w }: Frame) {
  const edge = isPicture(scene) ? Math.min(34, w / 9) : 0;
  return mix(edge, w - edge, x / w);
}

/** A white or grey accent would only wash a picture out. */
const tinted = ({ tint, look }: Frame) => {
  const c = look.accent2.split(" ").map(Number);
  return !!tint && Math.max(...c) - Math.min(...c) > 24;
};

/** Fades what is drawn at the start and the end of a gradient, slowly at first and last so no line shows. */
function soften({ g, w, h }: Frame, fade: CanvasGradient, start: number, end: number) {
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    const a = ink("0 0 0", k * k * (3 - 2 * k));
    fade.addColorStop(k * start, a);
    fade.addColorStop(1 - k * end, a);
  }
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
}

export function drawSeek(scene: SeekScene, f: Frame) {
  const { g, w, h } = f;
  if (!isPicture(scene)) return (simple[scene] ?? simple.classic!)(f);
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  pictures[scene]!({ ...f, x: playhead(scene, f) });
  if (scene !== "pulse" && tinted(f)) {
    // The picture keeps its light and shade and takes the accent's colour, with a trace of its own left.
    g.globalCompositeOperation = "color";
    g.fillStyle = ink(f.look.accent2, 0.88);
    g.fillRect(0, 0, w, h);
  }
  // No frame: every edge melts into the page.
  g.globalCompositeOperation = "destination-in";
  // The sides fade over a long way, but never over the playhead.
  const x = playhead(scene, f);
  const side = (room: number) => clamp(room * 1.15, Math.min(48, w / 8), w * 0.2) / w;
  soften(f, g.createLinearGradient(0, 0, w, 0), side(x), side(w - x));
  if (scene !== "pulse") soften(f, g.createLinearGradient(0, 0, 0, h), 0.44, 0.3);
  g.restore();
  if (f.peek !== null && f.lift > 0.02) {
    g.fillStyle = `rgb(255 255 255 / ${0.85 * f.lift})`;
    pill(g, f.peek - 1, 5, 2, h - 10);
  }
}
