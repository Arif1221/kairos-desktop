// Sounds to mix with the music, made here from noise and sine waves, so there is nothing to download.
// Each is a stereo loop: beds of noise fade over their own seam, and single sounds run on past the end into the start.

export const SOUNDS = { rain: "Rain", thunder: "Thunder", waves: "Waves", wind: "Wind", fire: "Fire", night: "Crickets", train: "Train", vinyl: "Vinyl crackle", hum: "Soft noise", forest: "Forest rain", storm: "Storm", stream: "Stream" };
export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
export const TONES = { normal: "Normal", lofi: "Lofi", room: "Next room" };
export type Tone = keyof typeof TONES;
/** Where the song rings. `secs`: until it has died away, `size`: its width, depth and height in metres, `soft`: how much sound its walls swallow (0 to 1), `air`: how much of the highs is left at the end, `gain`: makes the echo as loud as the song. A plate has no walls. */
export const SPACES = {
  room: { name: "Room", secs: 0.75, size: [5.2, 6.8, 2.9], soft: 0.32, air: 0.5, gain: 0.95 },
  plate: { name: "Plate", secs: 2.1, size: null, soft: 0, air: 0.72, gain: 0.92 },
  hall: { name: "Concert hall", secs: 2.7, size: [24, 41, 17], soft: 0.2, air: 0.42, gain: 0.88 },
  church: { name: "Church", secs: 5.8, size: [19, 58, 24], soft: 0.09, air: 0.3, gain: 0.72 },
  stadium: { name: "Stadium", secs: 3.6, size: [96, 128, 38], soft: 0.26, air: 0.34, gain: 0.76 },
} as const;
export type Space = "off" | keyof typeof SPACES;
/** How loud each sound is, 1 to 100. One that's off isn't in it. */
export type Mix = Partial<Record<SoundId, number>>;
export type Mood = { tone: Tone; mix: Mix };

export const MOODS: Record<string, Mood> = {
  Off: { tone: "normal", mix: {} },
  "Rainy day": { tone: "normal", mix: { rain: 60, thunder: 40 } },
  Lofi: { tone: "lofi", mix: { vinyl: 55 } },
  Study: { tone: "lofi", mix: { rain: 40, hum: 35 } },
  Fireside: { tone: "normal", mix: { fire: 65, wind: 25 } },
  Seaside: { tone: "normal", mix: { waves: 65, wind: 20 } },
  "Night camp": { tone: "normal", mix: { night: 45, fire: 45 } },
  "Night train": { tone: "room", mix: { train: 60, rain: 35 } },
  "Deep forest": { tone: "normal", mix: { forest: 65, stream: 25 } },
  Storm: { tone: "normal", mix: { storm: 70 } },
  Riverside: { tone: "normal", mix: { stream: 60, wind: 20 } },
  "Winter cabin": { tone: "normal", mix: { fire: 55, wind: 45 } },
  "Golden wood": { tone: "normal", mix: { forest: 45, night: 25, wind: 15 } },
  Hilltop: { tone: "normal", mix: { wind: 40, vinyl: 30 } },
  "Farm at dusk": { tone: "normal", mix: { night: 50, wind: 30 } },
  "Above the clouds": { tone: "normal", mix: { wind: 50, hum: 25 } },
  "Cliff house": { tone: "normal", mix: { waves: 50, wind: 35 } },
  "Story hill": { tone: "normal", mix: { stream: 35, wind: 30 } },
  "Late café": { tone: "room", mix: { rain: 50, vinyl: 30 } },
  "Dandelion night": { tone: "normal", mix: { night: 45, stream: 25 } },
};

/** The name of this mix, or null for one of your own. */
export const moodName = ({ tone, mix }: Mood) =>
  Object.keys(MOODS).find((k) => MOODS[k].tone === tone && SOUND_IDS.every((id) => MOODS[k].mix[id] === mix[id])) ?? null;

/** An equaliser curve: ten bands of -12 to 12 dB. */
export const isCurve = (g: unknown): g is number[] => Array.isArray(g) && g.length === 10 && g.every((v) => Number.isFinite(v) && Math.abs(v) <= 12);

/** What a backup file says, with anything unknown left out. */
export function cleanMood(x: { tone?: unknown; mix?: unknown; space?: unknown; wet?: unknown; mine?: unknown }): Partial<Mood & { space: Space; wet: number; mine: Record<string, number[]> }> {
  const mix = x.mix && typeof x.mix === "object" ? (x.mix as Record<string, unknown>) : null;
  return {
    ...(typeof x.tone === "string" && Object.hasOwn(TONES, x.tone) && { tone: x.tone as Tone }),
    ...(typeof x.space === "string" && (x.space === "off" || Object.hasOwn(SPACES, x.space)) && { space: x.space as Space }),
    ...(Number.isFinite(x.wet) && { wet: Math.max(5, Math.min(100, Math.round(x.wet as number))) }),
    ...(!!x.mine && typeof x.mine === "object" && { mine: Object.fromEntries(Object.entries(x.mine).filter(([name, g]) => name.length <= 100 && isCurve(g)).slice(0, 50)) }),
    ...(mix && { mix: Object.fromEntries(SOUND_IDS.filter((id) => Number.isFinite(mix[id]) && (mix[id] as number) > 0).map((id) => [id, Math.min(100, Math.round(mix[id] as number))])) }),
  };
}

// ---- making them ----

/** What a space answers to a single clap: first its walls, one after another, then a tail that thickens and dies away, the highs before the lows. */
export function ring(space: keyof typeof SPACES, rate: number): Pair {
  const { secs, size, soft, air } = SPACES[space];
  const r = random(7), out = [0, 1].map(() => new Float32Array(Math.ceil(secs * 1.15 * rate))) as Pair;
  let start = 0.002; // when the tail sets in
  if (size) {
    // Every wall is a mirror: each echo is the song playing in the room behind it (Allen and Berkley 1979).
    const [w, d, h] = size, me = [w * 0.46, d * 0.62, Math.min(h * 0.45, 1.7)], song = [w * 0.53, d * 0.2, Math.min(h * 0.5, 2.2)];
    const straight = Math.hypot(...me.map((v, i) => v - song[i]));
    start = (Math.cbrt(w * d * h) * 1.1) / 343;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -2; k <= 2; k++) {
      const bounces = Math.abs(i) + Math.abs(j) + Math.abs(k);
      if (!bounces || bounces > 4) continue;
      const [x, y, z] = [i, j, k].map((n, a) => n * size[a] + (n % 2 ? size[a] - song[a] : song[a]) - me[a]);
      const far = Math.hypot(x, y, z), loud = (straight / far) * (1 - soft) ** bounces, side = x / far;
      const dull = Math.min(0.9, 0.18 + 0.13 * bounces + far / 700); // each wall and each metre takes some of the highs
      out.forEach((c, s) => {
        // The ear further away hears it later, and softer.
        const off = s ? -side : side, at = Math.round(((far - straight) / 343 + 0.0004 * Math.max(0, off) + 0.0006 * r()) * rate) + 1;
        for (let n = 0, v = loud * (1 - 0.45 * Math.max(0, off)) * (1 - dull); n < 48 && at + n < c.length; n++, v *= dull) c[at + n] += v;
      });
    }
  }
  const early = Math.sqrt(out[0].reduce((n, v) => n + v * v, 0)) || 1;
  const from = Math.floor(start * 0.35 * rate), full = start * 1.6 * rate;
  for (const c of out) {
    // At first single echoes, then ever more of them, until they are one sound.
    const x = new Float32Array(c.length), drop = Math.exp(-6.91 / (secs * rate)), slow = Math.exp(-6.91 / (secs * 1.2 * rate));
    for (let i = from; i < x.length; i++) if (i - from > full || r() < 0.04 + 0.96 * ((i - from) / full) ** 2) x[i] = r() * 2 - 1;
    // The air takes ever more of the highs, and the lows ring longest.
    const deep = pass(x, "low", 220, 0.5, rate), rest = pass(pass(x, "high", 220, 0.5, rate), "low", (t) => 14000 * (air * 0.3) ** (t / secs), 0.55, rate);
    let sum = 0;
    for (let i = from, a = 1, b = 1; i < x.length; i++, a *= drop, b *= slow) sum += (x[i] = rest[i] * a + deep[i] * b) ** 2;
    const loud = (early / Math.sqrt(sum)) * (size ? 1.5 : 1), end = 0.12 * c.length;
    for (let i = from; i < c.length; i++) c[i] = (c[i] + x[i] * loud * Math.min(1, (i - from) / full + (size ? 0 : 0.7))) * Math.min(1, (c.length - i) / end);
  }
  return out;
}

export const RATE = 32000;
const SEAM = RATE; // a second

type Rnd = () => number;
const random = (seed: number): Rnd => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const noise = (n: number, r: Rnd) => new Float32Array(n).map(() => r() * 2 - 1);
/** A filter of 12 dB an octave, whose pitch can move. "band" leaves its middle as loud as it was. */
function pass(x: Float32Array, kind: "low" | "high" | "band", hz: number | ((t: number) => number), q = 0.7, rate = RATE) {
  const out = new Float32Array(x.length), k = 1 / q;
  let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0;
  for (let i = 0; i < x.length; i++) {
    if (!(i & 31)) {
      const g = Math.tan((Math.PI * Math.min(typeof hz === "number" ? hz : hz(i / rate), rate * 0.47)) / rate);
      a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    }
    const d = x[i] - b, mid = a1 * a + a2 * d, deep = b + a2 * a + a3 * d;
    a = 2 * mid - a, b = 2 * deep - b;
    out[i] = kind === "low" ? deep : kind === "band" ? k * mid : x[i] - k * mid - deep;
  }
  return out;
}
/** Turns a sound up and down by `f` of the time, which is asked 1000 times a second. */
function fade(x: Float32Array, f: (t: number) => number) {
  let now = f(0), step = 0;
  return x.map((v, i) => {
    if (!(i & 31)) step = (f((i + 32) / RATE) - now) / 32;
    now += step;
    return v * now;
  });
}
/** White noise made pink: as strong in every octave, like most of nature. */
function pink(x: Float32Array) {
  let a = 0, b = 0, c = 0;
  return x.map((v) => {
    a = 0.99765 * a + v * 0.099046, b = 0.963 * b + v * 0.2965164, c = 0.57 * c + v * 1.0526913;
    return a + b + c + v * 0.1848;
  });
}
/** The same sound at a loudness of `to`, so that layers can be weighed against each other. */
function even<T extends Float32Array[]>(to: number, ...sides: T): T {
  let sum = 0;
  for (const x of sides) for (let i = 0; i < x.length; i++) sum += (x[i] * x[i]) / x.length / sides.length;
  const by = to / Math.sqrt(sum);
  return sides.map((x) => x.map((v) => v * by)) as T;
}
/** A bed of `secs`, made a second longer so that its end can fade into its start. */
function bed(secs: number, r: Rnd, shape: (x: Float32Array) => Float32Array) {
  const n = secs * RATE;
  const x = shape(pink(noise(n + SEAM, r)));
  for (let i = 0; i < SEAM; i++) x[i] = x[i] * Math.sqrt(i / SEAM) + x[n + i] * Math.sqrt(1 - i / SEAM);
  return x.slice(0, n);
}
type Pair = [Float32Array, Float32Array];
const empty = (secs: number): Pair => [new Float32Array(secs * RATE), new Float32Array(secs * RATE)];
/** Lays a sound over the loop at `at` seconds; `pan` is 0 (left) to 1. */
function put(out: Pair, at: number, x: Float32Array, gain: number, pan: number) {
  const n = out[0].length;
  const from = Math.floor(at * RATE), left = gain * Math.sqrt(1 - pan), right = gain * Math.sqrt(pan);
  for (let i = 0; i < x.length; i++) {
    out[0][(from + i) % n] += x[i] * left;
    out[1][(from + i) % n] += x[i] * right;
  }
}
function add(...layers: Float32Array[]) {
  const sum = layers[0].slice();
  for (const x of layers.slice(1)) for (let i = 0; i < sum.length; i++) sum[i] += x[i];
  return sum;
}
const mix = (...layers: Pair[]): Pair => [add(...layers.map((l) => l[0])), add(...layers.map((l) => l[1]))];
/** A short sound of `secs`: `f` gets the time and how much of it has passed (0 to 1). */
const blip = (secs: number, f: (t: number, k: number) => number) => new Float32Array(Math.ceil(secs * RATE)).map((_, i) => f(i / RATE, i / (secs * RATE)));
const TAU = Math.PI * 2;
/** Wanders between 0 and 1 with no pattern, and is back where it began after `secs`. */
function drift(secs: number, steps: number, r: Rnd) {
  const v = Array.from({ length: steps }, r);
  return (t: number) => {
    const p = ((t / secs) % 1) * steps, i = Math.floor(p), k = (1 - Math.cos(Math.PI * (p - i))) / 2;
    return v[i] * (1 - k) + v[(i + 1) % steps] * k;
  };
}
/** Many of a sound at random, from a few different ones. Most are far and faint, few are near: `rare` says how few. */
function scatter(secs: number, each: number, r: Rnd, one: () => Float32Array, rare: number, when = (_: number) => 1) {
  const out = empty(secs), some = Array.from({ length: 160 }, one);
  for (let i = 0; i < secs * each; i++) {
    const at = r() * secs;
    if (r() < when(at)) put(out, at, some[Math.floor(r() * some.length)], Math.min(6, (1 - r()) ** -rare), 0.08 + 0.84 * r());
  }
  return out;
}
/** Something small hitting something hard: a tick of noise around a pitch, gone in `ms`. */
const tick = (r: Rnd, hz: number, ms: number, q = 0.8) => even(1, pass(blip((ms * 7) / 1000, (t) => (r() * 2 - 1) * Math.exp((-t * 1000) / ms)), "band", hz, q))[0].map((v) => v * 0.3);
/** An air bubble closing in water. Its size, in metres, sets its pitch and how soon it's still (Minnaert; van den Doel 2005). */
function bubble(size: number, rise: number) {
  const hz = 3 / size, calm = 0.13 / size + 0.0072 * size ** -1.5;
  return blip(6 / calm, (t) => Math.sin(TAU * hz * t * (1 + rise * calm * t)) * Math.exp(-calm * t) * Math.min(1, t * 3000));
}
/** Something struck: its own pitches, each `[hz, how loud, how soon it's still]`. */
const struck = (secs: number, modes: number[][], r: Rnd) => {
  const own = modes.map(([hz, loud, calm]) => [hz * (0.98 + 0.04 * r()), loud * (0.75 + 0.5 * r()), calm]);
  return blip(secs, (t) => own.reduce((n, [hz, loud, calm]) => n + Math.sin(TAU * hz * t) * loud * Math.exp(-calm * t), 0) * Math.min(1, t * 900));
};

/** A bolt from the ground up into the cloud, crooked, with side arms: `[x, y, z]` every 5 metres. */
function lightning(r: Rnd) {
  const arm = (x: number, y: number, z: number, steps: number, up: number) => {
    const way: number[][] = [];
    let lean = 0, side = 0, rise = 1;
    for (let i = 0; i < steps; i++) {
      if (r() < 0.035 || !i) lean = r() * 2 - 1, side = r() * 2 - 1, rise = r(); // it bends
      const high = z > 2400 ? 0.12 : up; // through the cloud it runs flat
      const step = [lean + (r() - 0.5) * 0.8, side + (r() - 0.5) * 0.8, high * (0.25 + rise)], long = 5 / Math.hypot(...step);
      way.push([(x += step[0] * long), (y += step[1] * long), (z = Math.max(0, z + step[2] * long))]);
    }
    return way;
  };
  const main = arm(0, 0, 0, 1500, 1);
  return [main, ...Array.from({ length: 5 }, () => { const [x, y, z] = main[Math.floor((0.1 + 0.6 * r()) * main.length)]; return arm(x, y, z, 120 + 200 * r(), -0.5); })];
}
/** Rings on like open country: hills and clouds answer from everywhere (after Schroeder 1962). */
function country(x: Float32Array, secs: number, stretch: number) {
  const sum = new Float32Array(x.length);
  for (const late of [0.187, 0.243, 0.311, 0.367, 0.421, 0.493]) {
    const d = Math.floor(late * stretch * RATE), y = x.slice(), keep = Math.exp((-6.91 * late) / secs);
    for (let i = d; i < y.length; i++) y[i] += keep * y[i - d], sum[i] += y[i - d] / 3;
  }
  for (const late of [0.0531, 0.0317, 0.0173]) {
    const d = Math.floor(late * stretch * RATE), y = new Float32Array(sum.length);
    for (let i = 0; i < y.length; i++) y[i] = -0.6 * sum[i] + (i < d ? 0 : sum[i - d] + 0.6 * y[i - d]);
    sum.set(y);
  }
  return sum;
}
/** Thunder: a bolt is kilometres long, and each piece of it is heard when its own crack gets here. Where a stretch lies square to you, all of it comes at once: a clap (Ribner and Roy 1982). */
function thunder(r: Rnd, away: number, ear: number, bolt: number[][][]) {
  const reach = (p: number[]) => Math.hypot(p[0] + away, p[1] + ear, p[2]);
  const first = Math.min(...bolt[0].map(reach)), last = Math.max(...bolt.flat().map(reach));
  const x = new Float32Array(Math.ceil(((last - first) / 343 + 9) * RATE));
  bolt.forEach((arm, n) => {
    for (let i = 1; i < arm.length; i++) {
      const far = reach(arm[i]), along = (far - reach(arm[i - 1])) / 5; // 1: it runs straight away from you, 0: square to you
      const loud = (n ? 0.4 : 1) * (first / far) * (1 - along * along) ** 2;
      const from = Math.max(0, Math.floor(((far - first) / 343) * RATE)), long = Math.floor((0.004 + 0.007 * r()) * RATE);
      for (let k = 0; k < long; k++) x[from + k] += (1 - (2 * k) / long) * loud;
    }
  });
  // The air takes the highs, more of them the longer the way.
  const near = 6500 * Math.exp(-away / 1100) + 300, roll = drift(x.length / RATE, 24, r);
  const heard = pass(pass(x, "low", (t) => near * Math.exp(-t / 2.2) + 330, 0.6), "high", 42);
  const [close, hills] = [even(1, heard)[0], even(0.75, country(pass(heard, "low", 420), 6.5, 1 + ear / 300))[0]];
  const long = x.length / RATE;
  return fade(add(close, hills), (t) => (0.55 + 0.75 * roll(t)) * Math.min(1, (long - t) / 4, 0.3 + t * 12));
}

// Those that more than one sound is made with.
function rainfall(secs: number, r: Rnd, [wash, drops, near, puddle]: number[], bright = 1): Pair {
  const more = drift(secs, 11, r), busy = (t: number) => 0.55 + 0.45 * more(t);
  // Far away the drops melt into one sound; nearer ones are heard apart, on leaves, stone and now and then a puddle.
  const far = () => bed(secs, r, (x) => fade(pass(pass(x, "high", 210), "low", 7500 * bright), (t) => 0.75 + 0.5 * more(t)));
  return mix(
    even(wash, far(), far()),
    even(drops, ...scatter(secs, 1700, r, () => tick(r, (1800 + 7500 * r()) * bright, (0.5 + 1.6 * r()) / bright), 0.42, busy)),
    even(near, ...scatter(secs, 38, r, () => tick(r, 500 + 1500 * r(), 2 + 5 * r(), 1.1), 0.35, busy)),
    even(puddle, ...scatter(secs, 5, r, () => bubble(0.0009 + 0.0016 * r(), 0.05 * r()), 0.3)),
  );
}
function blow(secs: number, r: Rnd): Pair {
  const slow = drift(secs, Math.round(secs / 4), r), quick = drift(secs, Math.round(secs * 1.15), r);
  const side = (late: number) => {
    const g = (t: number) => 0.7 * slow(t + late) + 0.3 * quick(t + late), shake = drift(secs, secs * 12, r);
    const [air] = even(1, bed(secs, r, (x) => fade(pass(pass(x, "low", (t) => 190 + 1000 * g(t) ** 1.4), "high", 60), (t) => 0.12 + g(t) ** 1.7)));
    const [howl] = even(0.3, bed(secs, r, (x) => fade(pass(pass(x, "band", (t) => 260 + 460 * g(t), 5), "band", (t) => 290 + 520 * g(t), 3), (t) => g(t) ** 2)));
    const [leaves] = even(0.2, bed(secs, r, (x) => fade(pass(pass(x, "high", 1700), "low", 6500), (t) => g(t) ** 3 * (0.3 + shake(t)))));
    return add(air, howl, leaves);
  };
  return [side(0), side(0.35)];
}
/** Lightning in a loop of `secs`: each `[when, how far away in metres, how loud]`. */
function strikes(secs: number, r: Rnd, all: number[][]): Pair {
  const out = empty(secs);
  for (const [at, away, loud] of all) {
    const bolt = lightning(r);
    [-14, 14].forEach((ear, s) => put(out, at, even(loud, thunder(r, away, ear, bolt))[0], 1, s ? 0.88 : 0.12));
  }
  return out;
}
/** A few birds, well away: each has a phrase of its own, sings it, and waits. The trees send it back. */
function birds(secs: number, r: Rnd): Pair {
  const out = empty(secs);
  for (let who = 0; who < 5; who++) {
    const home = 2300 + 2100 * r(), pan = 0.1 + 0.8 * r(), loud = 0.3 + 0.7 * r();
    const song = Array.from({ length: 3 + Math.floor(4 * r()) }, () => [home * (0.8 + 0.45 * r()), 0.75 + 0.5 * r(), 0.06 + 0.13 * r()]);
    for (let at = secs * r(), n = 0; n < 3; n++, at += 6 + 5 * r()) {
      let t = at;
      for (const [hz, bend, long] of song) {
        let turn = 0;
        const note = blip(long, (_, k) => ((turn += (TAU * hz * (1 + (bend - 1) * k + 0.02 * Math.sin(k * 25))) / RATE), Math.sin(turn) * Math.sin(Math.PI * k) ** 1.5));
        put(out, t, note, loud, pan);
        for (const late of [0.06, 0.13, 0.21, 0.34]) put(out, t + late, note, loud * 0.35 * (1 - late * 2), 1 - pan);
        t += long + 0.03 + 0.05 * r();
      }
    }
  }
  return out;
}
/** The same loop twice over, to lie under a longer one. */
const twice = (x: Pair) => x.map((c) => { const all = new Float32Array(c.length * 2); all.set(c), all.set(c, c.length); return all; }) as Pair;

const MAKE: Record<SoundId, { level: number; make: (r: Rnd) => Pair }> = {
  rain: { level: 0.09, make: (r) => rainfall(30, r, [0.62, 0.6, 0.2, 0.045]) },
  thunder: { level: 0.078, make: (r) => strikes(56, r, [[2, 1500, 1], [20, 3200, 0.6], [37, 1000, 0.95]]) },
  waves: {
    level: 0.115,
    make(r) {
      const secs = 52, swell = drift(secs, 14, r);
      const far = () => bed(secs, r, (x) => fade(pass(pass(x, "low", 900), "high", 60), (t) => 0.6 + 0.6 * swell(t)));
      const roar = empty(secs), foam = empty(secs), fizz = empty(secs);
      const pops = Array.from({ length: 200 }, () => bubble(0.00022 + 0.0004 * r() ** 2, 0.1 * r()));
      for (const [at, build, loud] of [[0, 3.6, 1], [9.2, 2.8, 0.6], [17.6, 4, 0.9], [28.7, 3.2, 0.7], [36.5, 2.6, 0.5], [43.4, 3.8, 1.1]]) {
        const long = build + 11, way = r() < 0.5 ? 1 : -1; // it breaks along the beach, from one side to the other
        for (const s of [0, 1]) {
          const breaks = build + 0.55 * (way > 0 ? s : 1 - s), n = noise(Math.ceil(long * RATE), r), p = pink(n);
          const churn = drift(long, 130, r), lap = drift(long, 16, r);
          const since = (t: number) => t - breaks;
          // It draws itself up, topples, and the white water runs out over the sand.
          const push = (t: number) => (since(t) < 0 ? 0.3 * (t / breaks) ** 3 : Math.min(1, 0.3 + since(t) * 0.95) * (0.72 * Math.exp(-since(t) / 1.5) + 0.28 * Math.exp(-since(t) / 4))) * Math.min(1, (long - t) / 3);
          const open = (t: number) => (since(t) < 0 ? 260 + 500 * (t / breaks) ** 4 : 760 + 5400 * Math.min(1, since(t) * 1.2) * Math.exp(-since(t) / 3.2));
          const hiss = (t: number) => (since(t) < 0 ? 0 : Math.min(1, since(t) / 1.1) * Math.exp(-since(t) / 3.4) * (0.65 + 0.7 * lap(t))) * Math.min(1, (long - t) / 3);
          put(roar, at, fade(pass(p, "low", open, 0.6), (t) => push(t) * (0.72 + 0.56 * churn(t))), loud, s ? 0.86 : 0.14);
          put(foam, at, fade(pass(pass(n, "high", 750, 0.5), "low", (t) => 9000 - 5600 * Math.min(1, Math.max(0, since(t)) / 7), 0.5), hiss), loud, s ? 0.86 : 0.14);
          for (let i = 0; i < long * 900; i++) {
            const t = r() * long;
            if (r() < hiss(t)) put(fizz, at + t, pops[Math.floor(r() * pops.length)], loud * Math.min(6, (1 - r()) ** -0.45), s ? 0.55 + 0.4 * r() : 0.05 + 0.4 * r());
          }
        }
      }
      return mix(even(0.2, far(), far()), even(0.8, ...roar), even(0.3, ...foam), even(0.11, ...fizz));
    },
  },
  wind: { level: 0.1, make: (r) => blow(36, r) },
  fire: {
    level: 0.055,
    make(r) {
      const secs = 32, breath = drift(secs, 13, r);
      const side = () => {
        const lick = drift(secs, 260, r);
        const [low] = even(0.6, bed(secs, r, (x) => fade(pass(pass(x, "low", 300), "high", 45), (t) => (0.25 + lick(t) ** 2) * (0.6 + 0.6 * breath(t)))));
        const [gas] = even(0.15, bed(secs, r, (x) => fade(pass(x, "band", 1100, 0.5), (t) => 0.3 + breath(t) ** 2)));
        return add(low, gas);
      };
      const snap = () => {
        const hz = 900 + 2600 * r(), wood = struck(0.03, [[hz, 0.5, 260], [hz * 1.62, 0.3, 420]], r), click = tick(r, 2600 + 5500 * r(), 0.25 + 0.9 * r());
        return wood.map((v, i) => v * 0.5 + (click[i] ?? 0) * 2.2);
      };
      const snaps = scatter(secs, 7, r, snap, 0.5), some = Array.from({ length: 60 }, snap);
      // Wood goes in fits: a pocket of steam bursts, then a handful of small ones after it.
      for (let i = 0; i < 26; i++) {
        const at = r() * secs, pan = 0.2 + 0.6 * r(), loud = 0.6 + 2.2 * r() ** 2;
        if (loud > 1.7) put(snaps, at, struck(0.12, [[150, 0.8, 45], [320, 0.5, 70]], r), loud * 0.6, pan);
        for (let n = 4 + 18 * r(), t = 0; n > 0; n--, t += 0.07 * -Math.log(1 - r())) put(snaps, at + t, some[Math.floor(r() * 60)], loud * Math.exp(-t * 2) * (0.25 + r()), pan);
      }
      return mix([side(), side()], even(0.45, ...snaps));
    },
  },
  night: {
    level: 0.032,
    make(r) {
      const secs = 32, out = empty(secs);
      // Field crickets: three or four strokes of a wing, each a little louder. Two sit near, the others all over the meadow.
      for (let who = 0; who < 17; who++) {
        const near = who < 2, hz = 4100 + 900 * r(), strokes = r() < 0.6 ? 3 : 4, turns = Math.round(secs / (0.36 + 0.5 * r())), pan = near ? [0.24, 0.8][who] : r(), loud = near ? [0.5, 0.32][who] : 0.03 + 0.09 * r() ** 2;
        const chirp = pass(blip(strokes * 0.036, (t) => {
          const n = Math.floor(t / 0.036), k = (t - n * 0.036) / 0.019;
          return k < 1 ? Math.sin(TAU * hz * (t - 0.03 * k * k * 0.0095)) * Math.sin(Math.PI * k) ** 1.5 * (0.55 + 0.15 * n) : 0;
        }), "low", near ? 12000 : 5200);
        const awake = drift(secs, 5, r);
        for (let n = 0; n < turns; n++) {
          const at = ((n + 0.12 * r()) * secs) / turns;
          if (awake(at) < 0.22) continue; // each of them rests now and then
          put(out, at, chirp, loud * (0.8 + 0.4 * r()), pan);
          for (const late of [0.023, 0.051, 0.087]) put(out, at + late, chirp, loud * (near ? 0.07 : 0.3) * (1 - late * 7), 1 - pan); // from the trees around
        }
      }
      // Tree crickets, one long trill in the distance. Whole turns of the wave, so that the loop closes.
      for (const [hz, beat, pan] of [[2870, 41, 0.15], [3120, 47, 0.9]]) {
        const swell = drift(secs, 7, r);
        put(out, 0, blip(secs, (t) => Math.sin(TAU * hz * t) * (0.5 + 0.5 * Math.sin(TAU * beat * t)) ** 2 * (0.2 + swell(t))), 0.008, pan);
      }
      const air = () => bed(secs, r, (x) => pass(x, "low", 500));
      return mix(even(1, ...out), even(0.22, air(), air()));
    },
  },
  train: {
    level: 0.08,
    make(r) {
      const secs = 24, sway = drift(secs, 19, r), hits = empty(secs), bits = empty(secs);
      const side = () => {
        const [low] = even(0.75, bed(secs, r, (x) => fade(pass(pass(x, "low", 210), "high", 40), (t) => 0.7 + 0.5 * sway(t))));
        const [steel] = even(0.2, bed(secs, r, (x) => pass(x, "band", (t) => 380 + 120 * sway(t), 1.2)));
        const [air] = even(0.1, bed(secs, r, (x) => pass(pass(x, "high", 900), "low", 4200)));
        return add(low, steel, air);
      };
      const bang = Array.from({ length: 8 }, () => {
        const body = struck(0.28, [[58, 1, 17], [104, 0.9, 24], [186, 0.55, 38], [415, 0.24, 75], [930, 0.09, 130]], r), edge = tick(r, 1300, 5, 0.7);
        return pass(body.map((v, i) => v + (edge[i] ?? 0) * 0.5), "low", 2600);
      });
      // Two pairs of wheels over each gap in the rail: the last of one carriage, the first of the next.
      for (let at = 0; at < secs - 0.1; at += 1.2) {
        [[0, 0.8, 0.4], [0.105, 1, 0.4], [0.3, 0.62, 0.6], [0.405, 0.78, 0.6]].forEach(([late, loud, pan]) => put(hits, at + late + 0.006 * r(), bang[Math.floor(r() * 8)], loud * (0.8 + 0.4 * r()), pan));
        for (let n = 0; n < 3; n++) put(bits, at + 0.1 + 0.5 * r(), tick(r, 2300 + 2600 * r(), 3 + 4 * r(), 5), r(), r()); // things on the shelf
      }
      return mix([side(), side()], even(0.62, ...hits), even(0.03, ...bits));
    },
  },
  vinyl: {
    level: 0.03,
    make(r) {
      const secs = 18, turns = 10; // 33 1/3 a minute
      const side = () => {
        const [hiss] = even(0.4, bed(secs, r, (x) => pass(pass(x, "high", 700), "low", 8500)));
        const [rumble] = even(0.35, bed(secs, r, (x) => fade(pass(pass(x, "low", 55), "high", 22), (t) => 1 + 0.5 * Math.sin((TAU * turns * t) / secs))));
        return add(hiss, rumble);
      };
      const speck = () => tick(r, 2200 + 6500 * r(), 0.12 + 0.35 * r(), 0.6);
      const dust = scatter(secs, 20, r, speck, 0.5);
      // The same scratches come round with every turn.
      for (let n = 0; n < 7; n++) {
        const at = (r() * secs) / turns, mark = speck(), loud = 1.2 + 3 * r() ** 2, pan = 0.3 + 0.4 * r();
        for (let turn = 0; turn < turns; turn++) if (r() < 0.8) put(dust, at + (turn * secs) / turns, mark, loud * (0.5 + 0.6 * r()), pan);
      }
      return mix([side(), side()], even(0.5, ...dust));
    },
  },
  hum: {
    level: 0.115,
    make(r) {
      // Between pink and brown: deep, with enough air left not to be muffled.
      const side = () => bed(24, r, (x) => { const deep = pass(x, "low", 320, 0.5), air = pass(x, "low", 2400, 0.5); return pass(deep.map((v, i) => v + air[i] * 0.3), "high", 40, 0.6); });
      return [side(), side()];
    },
  },
  forest: {
    level: 0.085,
    make(r) {
      const secs = 32, breeze = drift(secs, 8, r);
      // The rain itself is up in the crowns. Down here big drops fall off the leaves, on leaves and moss.
      const drip = () => { const leaf = tick(r, 700 + 2300 * r(), 2.5 + 5 * r(), 1.4), thud = tick(r, 220 + 260 * r(), 9, 1); return thud.map((v, i) => v * 0.7 + (leaf[i] ?? 0)); };
      const crowns = () => bed(secs, r, (x) => fade(pass(pass(x, "high", 1100), "low", 5200), (t) => 0.35 + breeze(t) ** 2));
      return mix(rainfall(secs, r, [0.6, 0.34, 0.2, 0.04], 0.55), even(0.22, crowns(), crowns()), even(0.3, ...scatter(secs, 13, r, drip, 0.42)), even(0.075, ...birds(secs, r)));
    },
  },
  storm: {
    level: 0.105,
    make: (r) => mix(even(0.62, ...twice(rainfall(28, r, [0.8, 0.6, 0.2, 0.02]))), even(0.5, ...twice(blow(28, r))), even(0.62, ...strikes(56, r, [[3, 1300, 1], [22, 2600, 0.6], [38, 900, 1.05]]))),
  },
  stream: {
    level: 0.07,
    make(r) {
      const secs = 32, out = empty(secs), wash = () => bed(secs, r, (x) => pass(pass(x, "high", 330), "low", 2600, 0.5));
      // Water over stones: each of a few spots has bubbles of its own size, and babbles in its own fits.
      for (let spot = 0; spot < 9; spot++) {
        const size = 0.0011 + 0.0034 * r() ** 1.5, fits = drift(secs, 90, r), pan = 0.1 + 0.8 * r();
        const some = Array.from({ length: 50 }, () => { const own = size * (0.6 + 0.9 * r()); return bubble(own, 0.12 * r()).map((v) => v * (own / size)); });
        for (let i = 0; i < secs * 75; i++) {
          const at = r() * secs;
          if (r() < fits(at) ** 3) put(out, at, some[Math.floor(r() * 50)], Math.min(4, (1 - r()) ** -0.35), pan);
        }
      }
      const spray = scatter(secs, 260, r, () => tick(r, 2500 + 4500 * r(), 0.6 + r()), 0.35);
      return mix(even(0.6, wash(), wash()), even(0.62, ...out), even(0.14, ...spray));
    },
  },
};

/** One sound as a loop to play at RATE: left and right. */
export function makeSound(id: SoundId): Pair {
  const { level, make } = MAKE[id];
  const out = make(random(SOUND_IDS.indexOf(id) + 1));
  for (const ch of out) {
    const mean = ch.reduce((n, v) => n + v, 0) / ch.length;
    ch.forEach((v, i) => (ch[i] = v - mean));
  }
  const loud = Math.sqrt((out[0].reduce((n, v) => n + v * v, 0) + out[1].reduce((n, v) => n + v * v, 0)) / (2 * out[0].length));
  for (const ch of out) ch.forEach((v, i) => (ch[i] = Math.tanh((v / loud) * level))); // no click may jump out
  return out;
}

/** How far down the sounds go to stay under a song, from the song's strength at full volume: a quiet piano would drown in rain that suits a loud song. */
export const under = (strength: number) => 10 ** (Math.min(0, Math.max(-14, 0.8 * (10 * Math.log10(strength + 1e-9) + 9))) / 20);

/** Zen's timer when you pause or play. `until`: when it ends, `kept`: the ms it had left when you paused. 0 is no timer. */
export const zenTurn = (z: { going: boolean; until: number; kept: number }, now: number) =>
  z.going ? { going: false, until: 0, kept: z.until && Math.max(1, z.until - now) } : { going: true, until: z.kept && now + z.kept, kept: 0 };
