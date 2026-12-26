// Sounds to mix with the music: real recordings (RECORDED), and the rest made here from noise and sine waves.
// Each is one or more stereo loops: beds of noise fade over their own seam, and single sounds run on past the end into the start.
// The loops of one sound have different lengths, so that together they hardly ever repeat.

export const SOUNDS = { rain: "Rain", thunder: "Thunder", waves: "Waves", wind: "Wind", fire: "Fire", night: "Crickets", train: "Train", vinyl: "Vinyl crackle", hum: "Brown noise", forest: "Forest rain", storm: "Storm", stream: "Stream", birds: "Birds", drizzle: "Light rain", window: "Window rain", tent: "Tent rain", white: "White noise", green: "Green noise", piano: "Soft piano", guitar: "Soft guitar", pad: "Warm pads", lofi: "Lofi beats", pines: "Wind in pines", woods: "Woodland", murmur: "Café", boat: "Boat ropes", plane: "Plane cabin" };
export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
/** Real recordings (public/sounds, credits in the settings), with the seconds of each that go round; the second one of a sound is `<id>1`. A file starts LEAD earlier and runs on past the end, so it loops without a gap. */
export const RECORDED: Partial<Record<SoundId, number[]>> = { rain: [50], thunder: [75, 50], waves: [50], wind: [14.839938], fire: [25.537583, 26.496875], night: [49.320625], train: [7.23975], hum: [19.678], storm: [25.663667], stream: [50], birds: [50], drizzle: [26], window: [50], tent: [50], green: [8.971042], piano: [132.413792], guitar: [124.041], pad: [157.607583], lofi: [120.001], pines: [51.935771], woods: [50], murmur: [12.820771], boat: [40.602771], plane: [54.840833] };
export const LEAD = 0.3;
/** How loud each one is by itself (LUFS), between how big and small speakers play it; wind and waves by their gusts. */
const LOUD: Record<SoundId, number> = { rain: -18.5, thunder: -19.1, waves: -12.0, wind: -17.5, fire: -20.7, night: -24.1, train: -19.9, vinyl: -25.6, hum: -21.9, forest: -16.8, storm: -19.1, stream: -19.2, birds: -21.9, drizzle: -22.4, window: -23.1, tent: -20.4, white: -21.6, green: -20.9, piano: -22.9, guitar: -24.3, pad: -23.8, lofi: -22.8, pines: -18.7, woods: -24.1, murmur: -25.2, boat: -22.6, plane: -20.6 };
/** The gain of a sound at `v` percent. The same number is as loud for all of them, and half of it is half as strong. */
export const gainOf = (id: SoundId, v = 0) => (v / 100) * 10 ** ((-9 - LOUD[id]) / 20);
/** These are music, so they are only for Zen mode: beside a song they would clash with it. */
export const TUNES: readonly SoundId[] = ["piano", "guitar", "pad", "lofi"];
/** The sounds in the order to choose them from. */
export const KINDS: readonly (readonly [string, readonly SoundId[]])[] = [
  ["Rain", ["rain", "drizzle", "window", "tent", "forest", "storm", "thunder"]], ["Water and wind", ["waves", "stream", "boat", "wind", "pines"]], ["Nature", ["birds", "woods", "night", "fire"]],
  ["Places", ["train", "plane", "murmur", "vinyl"]], ["Noise", ["white", "green", "hum"]], ["Music", TUNES],
];
export const TONES = { normal: "Normal", warm: "Warm", lofi: "Lofi", radio: "Old radio", room: "Next room", sea: "Underwater" };
export type Tone = keyof typeof TONES;
/** Where the song rings. `secs`: until it has died away, `size`: its width, depth and height in metres, `soft`: how much sound its walls swallow (0 to 1), `air`: how much of the highs is left at the end, `gain`: makes the echo as loud as the song. A plate and a forest have no walls. */
export const SPACES = {
  room: { name: "Room", secs: 0.75, size: [5.2, 6.8, 2.9], soft: 0.32, air: 0.5, gain: 0.95 },
  plate: { name: "Plate", secs: 2.1, size: null, soft: 0, air: 0.72, gain: 0.92 },
  hall: { name: "Concert hall", secs: 2.7, size: [24, 41, 17], soft: 0.2, air: 0.42, gain: 0.88 },
  church: { name: "Church", secs: 5.8, size: [19, 58, 24], soft: 0.09, air: 0.3, gain: 0.72 },
  stadium: { name: "Stadium", secs: 3.6, size: [96, 128, 38], soft: 0.26, air: 0.34, gain: 0.76 },
  woods: { name: "Forest", secs: 1.3, size: null, soft: 0, air: 0.3, gain: 0.9 },
  valley: { name: "Valley", secs: 4.4, size: [64, 118, 52], soft: 0.42, air: 0.24, gain: 0.7 },
} as const;
export type Space = "off" | keyof typeof SPACES;
/** How loud each sound is, 1 to 100. One that's off isn't in it. */
export type Mix = Partial<Record<SoundId, number>>;
export type Mood = { mix: Mix };

/** You hear what you see: a stream where there's water, rain where it falls. No two have the same two loudest sounds, or they can't be told apart, and every sound is in one (test/logic.test.ts). */
export const MOODS: Record<string, Mood> = {
  Off: { mix: {} },
  "Rainy day": { mix: { window: 60 } },
  Study: { mix: { window: 45, piano: 40 } },
  "Late café": { mix: { drizzle: 50, piano: 40, murmur: 20 } },
  Lofi: { mix: { vinyl: 45, lofi: 40, rain: 25 } },
  "Night train": { mix: { train: 55, rain: 30 } },
  "Deep forest": { mix: { tent: 50, forest: 45 } },
  Storm: { mix: { storm: 55, thunder: 40 } },
  "Golden wood": { mix: { birds: 50, pines: 35 } },
  Riverside: { mix: { stream: 55, white: 25 } },
  Hilltop: { mix: { piano: 55, woods: 30 } },
  "Story hill": { mix: { pad: 50, green: 30 } },
  "Farm at dusk": { mix: { guitar: 60, night: 25 } },
  "Cliff house": { mix: { wind: 45, birds: 30 } },
  "Above the clouds": { mix: { pad: 55, plane: 30 } },
  Seaside: { mix: { waves: 60, boat: 25 } },
  "Deep sea": { mix: { hum: 50, waves: 25 } },
  "River of lanterns": { mix: { guitar: 50, stream: 35 } },
  "Night camp": { mix: { night: 60, stream: 25 } },
  "Dandelion night": { mix: { night: 45, pad: 40 } },
  Fireside: { mix: { fire: 65, night: 20 } },
  "Winter cabin": { mix: { wind: 45, fire: 35 } },
};
/** The scenes that are different beside a song: sounds in place of the music that leads them, or softer ones. */
const INSTEAD: Record<string, Mix> = { "Late café": { drizzle: 35, murmur: 10 }, "Night train": { train: 35, rain: 40 }, Hilltop: { woods: 50, wind: 20 }, "Story hill": { green: 45, pines: 25 }, "Farm at dusk": { night: 45, wind: 25 }, "Above the clouds": { plane: 50, wind: 25 }, "River of lanterns": { stream: 45, night: 20 } };
/** The moods as they are beside a song: all of them, without their music. */
export const ASIDE: Record<string, Mood> = Object.fromEntries(Object.entries(MOODS).map(([k, { mix }]) => [k, { mix: INSTEAD[k] ?? Object.fromEntries(Object.entries(mix).filter(([id]) => !TUNES.includes(id as SoundId))) }]));
/** How the song itself sounds: its tone, and the space it rings in. */
export type Air = { tone: Tone; space: Space; wet: number };
const air = (tone: Tone, space: Space = "off", wet = 40): Air => ({ tone, space, wet });
/** What each scene does to the song, as if it played there. */
export const AIRS: Record<string, Air> = {
  "Rainy day": air("warm", "room", 25), Study: air("lofi"), "Late café": air("normal", "room", 20), Lofi: air("lofi", "room", 20), "Night train": air("warm", "plate", 12), "Deep forest": air("warm", "woods", 30), Storm: air("warm", "hall", 25),
  "Golden wood": air("normal", "woods", 35), Riverside: air("normal", "valley", 25), Hilltop: air("normal", "valley", 15), "Story hill": air("normal", "plate", 35), "Farm at dusk": air("radio", "woods", 15), "Cliff house": air("normal", "valley", 40), "Above the clouds": air("warm", "church", 35),
  Seaside: air("warm", "valley", 20), "Deep sea": air("sea", "hall", 40), "River of lanterns": air("normal", "hall", 35), "Night camp": air("normal", "woods", 50), "Dandelion night": air("warm", "plate", 45), Fireside: air("warm", "room", 40), "Winter cabin": air("radio", "room", 25),
};
/** What changes when you pick a mood. `own` keeps how the song sounded before, and Off brings that back. */
export function wear(s: Air & { feel: boolean; own: Air | null }, name: string) {
  const own = s.own ?? { tone: s.tone, space: s.space, wet: s.wet };
  const now = s.feel ? AIRS[name] : undefined;
  return { ...ASIDE[name], ...(now ? { ...now, own } : { ...own, own: null }) };
}
/** The two loudest sounds of a mix, as words. */
export const heard = (mix: Mix) => (Object.entries(mix) as [SoundId, number][]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => SOUNDS[id]).join(" · ");
/** The mixes that changed after 0.11, as they were. */
const OLD: Record<string, Mix> = {
  "Rainy day": { rain: 60, thunder: 40 }, Lofi: { vinyl: 55 }, Study: { rain: 40, hum: 35 }, Fireside: { fire: 65, wind: 25 }, Seaside: { waves: 65, wind: 20 }, "Night camp": { night: 45, fire: 45 }, "Night train": { train: 60, rain: 35 }, "Deep forest": { forest: 65, stream: 25 },
  Storm: { storm: 70 }, Riverside: { stream: 60, wind: 20 }, "Winter cabin": { fire: 55, wind: 45 }, "Golden wood": { forest: 45, night: 25, wind: 15 }, Hilltop: { wind: 40, vinyl: 30 }, "Farm at dusk": { night: 50, wind: 30 }, "Above the clouds": { wind: 50, hum: 25 },
  "Cliff house": { waves: 50, wind: 35 }, "Story hill": { stream: 35, wind: 30 }, "Late café": { rain: 50, vinyl: 30 }, "Dandelion night": { night: 45, stream: 25 },
};
const same = (a: Mix, b: Mix) => SOUND_IDS.every((id) => a[id] === b[id]);
/** A saved mix that was a mood's becomes what that mood is now. One you changed yourself stays. */
export function renew(mix: Mix, scene?: string): Mix {
  const name = Object.keys(OLD).find((k) => same(OLD[k], mix)) ?? (same(mix, { drizzle: 50, murmur: 20 }) ? "Late café" : same(mix, { train: 55, rain: 30 }) ? "Night train" : undefined); // these two as 0.12 had them beside a song
  const now = name && (scene ? MOODS : ASIDE)[name]; // music only in Zen mode
  if (now) return now.mix;
  return Object.keys(mix).every((id) => id in SOUNDS) ? mix : MOODS[scene ?? "Off"]?.mix ?? {}; // it had a sound that's gone
}

/** The name of this mix, or null for one of your own. */
export const moodName = ({ mix }: Mood, among = MOODS) => Object.keys(among).find((k) => same(among[k].mix, mix)) ?? null;

/** An equaliser curve: ten bands of -12 to 12 dB. */
export const isCurve = (g: unknown): g is number[] => Array.isArray(g) && g.length === 10 && g.every((v) => Number.isFinite(v) && Math.abs(v) <= 12);

/** What a backup file says, with anything unknown left out. */
export function cleanMood(x: { tone?: unknown; mix?: unknown; space?: unknown; wet?: unknown; mine?: unknown; blend?: unknown; feel?: unknown; own?: unknown }): Partial<Mood & Air & { mine: Record<string, number[]>; blend: number; feel: boolean; own: Air }> {
  const mix = x.mix && typeof x.mix === "object" ? (x.mix as Record<string, unknown>) : null;
  return {
    ...(typeof x.tone === "string" && Object.hasOwn(TONES, x.tone) && { tone: x.tone as Tone }),
    ...(typeof x.space === "string" && (x.space === "off" || Object.hasOwn(SPACES, x.space)) && { space: x.space as Space }),
    ...(Number.isFinite(x.wet) && { wet: Math.max(5, Math.min(100, Math.round(x.wet as number))) }),
    ...(Number.isFinite(x.blend) && { blend: Math.max(10, Math.min(100, Math.round(x.blend as number))) }),
    ...(typeof x.feel === "boolean" && { feel: x.feel }),
    ...(!!x.own && typeof x.own === "object" && { own: (({ tone = "normal", space = "off", wet = 40 }) => ({ tone, space, wet }))(cleanMood({ ...x.own, own: null })) }),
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
const power = (sides: Float32Array[]) => Math.sqrt(sides.reduce((n, x) => n + x.reduce((m, v) => m + v * v, 0) / x.length, 0) / sides.length);
/** The same sound at a loudness of `to`, so that layers can be weighed against each other. */
function even<T extends Float32Array[]>(to: number, ...sides: T): T {
  const by = to / (power(sides) || 1);
  return sides.map((x) => x.map((v) => v * by)) as T;
}
/** A bed of `secs`, made a second longer so that its end can fade into its start. */
function bed(secs: number, r: Rnd, shape: (x: Float32Array) => Float32Array, colour: (x: Float32Array) => Float32Array = pink) {
  const n = secs * RATE;
  const x = shape(colour(noise(n + SEAM, r)));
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
/** Puts a sound in a place: `secs` until its echo has died, `wet`: how loud that is beside the sound, `hz`: what the air and leaves leave of the highs, `size` 1 is a room.
 *  Eight echoes feed each other (Jot 1991). It goes round once before it counts, so the loop closes. */
function place(x: Pair, secs: number, wet: number, hz: number, size = 1): Pair {
  const n = x[0].length, long = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0791].map((v) => Math.floor(v * size * RATE));
  const lines = long.map((d) => new Float32Array(d)), keep = long.map((d) => Math.exp((-6.91 * d) / RATE / secs)), dull = new Float32Array(8), open = 1 - Math.exp((-TAU * hz) / RATE), out = empty(n / RATE);
  const thick = [0, 1].map((s) => [0.0051, 0.0083, 0.0127].map((v) => new Float32Array(Math.floor(v * Math.sqrt(size) * RATE) + s * 13)));
  const at = new Int32Array(8), on = [new Int32Array(3), new Int32Array(3)], dry = [0, 0];
  for (let i = -Math.min(n, Math.ceil(secs * RATE)); i < n; i++) {
    for (let s = 0; s < 2; s++) { // first it's smeared, or every click would come back as eight
      let v = x[s][i < 0 ? i + n : i];
      for (let k = 0; k < 3; k++) {
        const y = thick[s][k], p = on[s][k], was = y[p], now = v + 0.6 * was;
        y[p] = now, v = was - 0.6 * now;
        on[s][k] = p + 1 === y.length ? 0 : p + 1;
      }
      dry[s] = v;
    }
    let sum = 0;
    for (let k = 0; k < 8; k++) sum += dull[k] += open * (lines[k][at[k]] - dull[k]);
    for (let k = 0; k < 8; k++) {
      lines[k][at[k]] = dry[1 - (k & 1)] + (dull[k] - sum / 4) * keep[k];
      if (++at[k] === long[k]) at[k] = 0;
    }
    if (i < 0) continue;
    out[0][i] = dull[0] - dull[1] + dull[2] - dull[3] + dull[4] - dull[5] + dull[6] - dull[7];
    out[1][i] = dull[0] + dull[1] - dull[2] - dull[3] + dull[4] + dull[5] - dull[6] - dull[7];
  }
  return mix(x, even(wet * power(x), ...out));
}
/** Rounds off what stands out more than `most` times above the rest. */
const tame = (x: Pair, most: number): Pair => { const top = power(x) * most; return x.map((c) => c.map((v) => top * Math.tanh(v / top))) as Pair; };
/** Deep sounds reach both ears alike: what is below `hz` comes from the middle, as loud as it was. */
function together(x: Pair, hz: number): Pair {
  const n = x[0].length, run = RATE >> 2; // a run-up, so the loop still closes
  const low = x.map((c) => { const all = new Float32Array(n + run); all.set(c.subarray(n - run)), all.set(c, run); return pass(all, "low", hz, 0.5).subarray(run); }) as Pair;
  const mid = low[0].map((v, i) => (v + low[1][i]) / 2), by = power(low) / (power([mid, mid]) || 1);
  return x.map((c, s) => c.map((v, i) => v - low[s][i] + mid[i] * by)) as Pair;
}
/** Something small hitting something hard: a tick of noise around a pitch, gone in `ms`. */
const tick = (r: Rnd, hz: number, ms: number, q = 0.8) => even(1, pass(blip((ms * 7) / 1000, (t) => (r() * 2 - 1) * Math.exp((-t * 1000) / ms)), "band", hz, q))[0].map((v) => v * 0.3);
/** An air bubble closing in water. Its size, in metres, sets its pitch and how soon it's still (Minnaert; van den Doel 2005). */
function bubble(size: number, rise: number) {
  const hz = 3 / size, calm = 0.13 / size + 0.0072 * size ** -1.5;
  return blip(6 / calm, (t) => Math.sin(TAU * hz * t * (1 + rise * calm * t)) * Math.exp(-calm * t) * Math.min(1, t * 3000));
}

function rainfall(secs: number, r: Rnd, [wash, drops, near, puddle]: number[], bright = 1): Pair[] {
  const more = drift(secs, 11, r), busy = (t: number) => 0.4 + 0.6 * more(t);
  const own = secs + 7, fits = drift(own, 40, r); // the near drops go round on their own
  // Far away the drops melt into one sound; nearer ones are heard apart, on leaves, stone and now and then a puddle.
  const far = () => bed(secs, r, (x) => fade(pass(pass(x, "high", 210), "low", 7500 * bright), (t) => 0.6 + 0.75 * more(t)));
  return [mix(
    even(wash, far(), far()),
    even(drops, ...scatter(secs, 1700, r, () => tick(r, (1800 + 7500 * r()) * bright, (0.5 + 1.6 * r()) / bright), 0.42, busy)),
  ), place(mix(
    even(near, ...scatter(own, 38, r, () => tick(r, 500 + 1500 * r(), 2 + 5 * r(), 1.1), 0.35)),
    even(puddle, ...scatter(own, 14, r, () => bubble(0.0009 + 0.0016 * r(), 0.05 * r()), 0.3, (t) => fits(t) ** 3)), // a gutter runs over now and then
  ), 0.5, 0.35, 4000)];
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

const MAKE: Partial<Record<SoundId, { level: number; make: (r: Rnd) => Pair[] }>> = {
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
      const dust = scatter(secs, 16, r, speck, 0.34), more = scatter(29, 8, r, speck, 0.42);
      // The same scratches come round with every turn.
      for (let n = 0; n < 7; n++) {
        const at = (r() * secs) / turns, mark = speck(), loud = 1 + 1.7 * r() ** 2, pan = 0.3 + 0.4 * r();
        for (let turn = 0; turn < turns; turn++) if (r() < 0.8) put(dust, at + (turn * secs) / turns, mark, loud * (0.5 + 0.6 * r()), pan);
      }
      return [mix([side(), side()], even(0.46, ...tame(dust, 14))), even(0.24, ...tame(more, 14)) as Pair];
    },
  },
  white: {
    level: 0.045,
    make(r) {
      const side = () => bed(30, r, (x) => pass(x, "low", 7500, 0.5), (x) => x); // the very top would only hiss
      return [[side(), side()]];
    },
  },
  forest: {
    level: 0.085,
    make(r) {
      const secs = 32, own = 43, up = 27, breeze = drift(up, 7, r);
      // The rain itself is up in the crowns. Down here big drops fall off the leaves, on leaves and moss.
      const drip = () => { const leaf = tick(r, 700 + 2300 * r(), 2.5 + 5 * r(), 1.4), thud = tick(r, 220 + 260 * r(), 9, 1); return thud.map((v, i) => v * 0.7 + (leaf[i] ?? 0)); };
      const crowns = () => bed(up, r, (x) => fade(pass(pass(x, "high", 1100), "low", 5200), (t) => 0.35 + breeze(t) ** 2));
      return [...rainfall(secs, r, [0.6, 0.34, 0.2, 0.04], 0.55), even(0.24, crowns(), crowns()), place(mix(even(0.3, ...scatter(own, 13, r, drip, 0.36)), even(0.045, ...birds(own, r))), 0.8, 0.22, 4500, 1.8)];
    },
  },
};

/** One sound as loops to play together at RATE, each left and right. */
export function makeSound(id: SoundId): Pair[] {
  const { level, make } = MAKE[id]!;
  const all = make(random(SOUND_IDS.indexOf(id) + 1)).map((x) => together(x, 250));
  for (const c of all.flat()) {
    const mean = c.reduce((n, v) => n + v, 0) / c.length;
    c.forEach((v, i) => (c[i] = v - mean));
  }
  const loud = Math.sqrt(all.reduce((n, x) => n + power(x) ** 2, 0));
  for (const c of all.flat()) c.forEach((v, i) => (c[i] = Math.tanh((v / loud) * level))); // no click may jump out
  return all;
}

/** How far down the sounds go to stay under a song, from the song's strength at full volume: a quiet piano would drown in rain that suits a loud song. */
export const under = (strength: number) => 10 ** (Math.min(0, Math.max(-6, 0.4 * (10 * Math.log10(strength + 1e-9) + 9))) / 20);

/** Zen's timer when you pause or play. `until`: when it ends, `kept`: the ms it had left when you paused. 0 is no timer. */
export const zenTurn = (z: { going: boolean; until: number; kept: number }, now: number) =>
  z.going ? { going: false, until: 0, kept: z.until && Math.max(1, z.until - now) } : { going: true, until: z.kept && now + z.kept, kept: 0 };
