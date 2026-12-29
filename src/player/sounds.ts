// Sounds to mix with the music, the moods they make, and the spaces a song can ring in.
// Each sound is one or more stereo loops of different lengths, so that together they hardly ever repeat.

export const SOUNDS = { rain: "Rain", thunder: "Thunder", waves: "Waves", wind: "Wind", fire: "Fire", night: "Crickets", train: "Train", vinyl: "Vinyl crackle", hum: "Brown noise", forest: "Forest rain", storm: "Storm", stream: "Stream", birds: "Birds", drizzle: "Light rain", window: "Window rain", tent: "Tent rain", white: "White noise", green: "Green noise", piano: "Soft piano", guitar: "Soft guitar", pad: "Warm pads", lofi: "Lofi beats", pines: "Wind in pines", woods: "Woodland", murmur: "Café", boat: "Boat ropes", plane: "Plane cabin" };
export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
/** The files (public/sounds): recordings, credited in the settings, and three made from noise. With the seconds of each that go round; the second one of a sound is `<id>1`. A file starts LEAD earlier and runs on past the end, so it loops without a gap. */
export const RECORDED: Record<SoundId, number[]> = { white: [30], vinyl: [18, 29], forest: [32, 39, 27, 43], rain: [50], thunder: [75, 50], waves: [50], wind: [14.839938], fire: [25.537583, 26.496875], night: [49.320625], train: [7.23975], hum: [19.678], storm: [25.663667], stream: [50], birds: [50], drizzle: [26], window: [50], tent: [50], green: [8.971042], piano: [132.413792], guitar: [124.041], pad: [157.607583], lofi: [120.001], pines: [51.935771], woods: [50], murmur: [12.820771], boat: [40.602771], plane: [54.840833] };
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
  church: { name: "Church", secs: 5.8, size: [19, 58, 24], soft: 0.09, air: 0.3, gain: 0.85 },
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
  "Rainy day": { mix: { rain: 60 } },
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
/** Without its music. */
const aside = (mix: Mix): Mix => Object.fromEntries(Object.entries(mix).filter(([id]) => !TUNES.includes(id as SoundId)));
/** The moods as they are beside a song: all of them, without their music. */
export const ASIDE: Record<string, Mood> = Object.fromEntries(Object.entries(MOODS).map(([k, { mix }]) => [k, { mix: INSTEAD[k] ?? aside(mix) }]));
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
/** A mix you saved by name, and the scene that goes with it. */
export type Saved = Record<string, { mix: Mix; scene: string }>;
/** Your mixes as they are beside a song: without their music, and without those that have nothing else. */
export const savedAside = (mixes: Saved): Saved => Object.fromEntries(Object.entries(mixes).map(([k, m]) => [k, { ...m, mix: aside(m.mix) }] as const).filter(([, m]) => Object.keys(m.mix).length));
/** The scene that sounds most like this mix. */
export const likest = (mix: Mix) => {
  const sum = (of: (id: SoundId) => number) => SOUND_IDS.reduce((n, id) => n + of(id), 0);
  const near = (k: string) => sum((id) => Math.min(mix[id] ?? 0, MOODS[k].mix[id] ?? 0)) / sum((id) => Math.max(mix[id] ?? 0, MOODS[k].mix[id] ?? 0));
  return Object.keys(MOODS).slice(1).reduce((best, k) => (near(k) > near(best) ? k : best));
};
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
  const name = Object.keys(OLD).find((k) => same(OLD[k], mix)) ?? (same(mix, { drizzle: 50, murmur: 20 }) ? "Late café" : same(mix, { train: 55, rain: 30 }) ? "Night train" : same(mix, { window: 60 }) ? "Rainy day" : undefined); // these as 0.12 had them
  const now = name && (scene ? MOODS : ASIDE)[name]; // music only in Zen mode
  if (now) return now.mix;
  return Object.keys(mix).every((id) => id in SOUNDS) ? mix : MOODS[scene ?? "Off"]?.mix ?? {}; // it had a sound that's gone
}

/** The name of this mix, or null for one of your own. */
export const moodName = ({ mix }: Mood, among = MOODS) => Object.keys(among).find((k) => same(among[k].mix, mix)) ?? null;

/** What you hear beside a song: its name, or null for a mix you haven't saved, and the scene that goes with it. */
export function hearing({ mix, mixes }: { mix: Mix; mixes: Saved }): { name: string | null; scene: string | null } {
  const mood = moodName({ mix }, ASIDE), all = savedAside(mixes), name = mood ?? Object.keys(all).find((k) => same(all[k].mix, mix)) ?? null;
  return { name, scene: mood ?? (name && all[name].scene) };
}

/** An equaliser curve: ten bands of -12 to 12 dB. */
export const isCurve = (g: unknown): g is number[] => Array.isArray(g) && g.length === 10 && g.every((v) => Number.isFinite(v) && Math.abs(v) <= 12);

/** What a backup file says, with anything unknown left out. */
export function cleanMood(x: { tone?: unknown; mix?: unknown; space?: unknown; wet?: unknown; mine?: unknown; blend?: unknown; feel?: unknown; own?: unknown; mixes?: unknown }): Partial<Mood & Air & { mine: Record<string, number[]>; mixes: Saved; blend: number; feel: boolean; own: Air }> {
  const mix = x.mix && typeof x.mix === "object" ? (x.mix as Record<string, unknown>) : null;
  return {
    ...(typeof x.tone === "string" && Object.hasOwn(TONES, x.tone) && { tone: x.tone as Tone }),
    ...(typeof x.space === "string" && (x.space === "off" || Object.hasOwn(SPACES, x.space)) && { space: x.space as Space }),
    ...(Number.isFinite(x.wet) && { wet: Math.max(5, Math.min(100, Math.round(x.wet as number))) }),
    ...(Number.isFinite(x.blend) && { blend: Math.max(10, Math.min(100, Math.round(x.blend as number))) }),
    ...(typeof x.feel === "boolean" && { feel: x.feel }),
    ...(!!x.own && typeof x.own === "object" && { own: (({ tone = "normal", space = "off", wet = 40 }) => ({ tone, space, wet }))(cleanMood({ ...x.own, own: null })) }),
    ...(!!x.mine && typeof x.mine === "object" && { mine: Object.fromEntries(Object.entries(x.mine).filter(([name, g]) => name.length <= 100 && isCurve(g)).slice(0, 50)) }),
    ...(!!x.mixes && typeof x.mixes === "object" && { mixes: Object.fromEntries(Object.entries(x.mixes).flatMap(([name, m]) => {
      const { mix } = cleanMood({ mix: m?.mix });
      return name.length <= 100 && !Object.hasOwn(MOODS, name) && mix && Object.keys(mix).length ? [[name, { mix, scene: Object.hasOwn(MOODS, m.scene) ? m.scene : likest(mix) }] as const] : [];
    }).slice(0, 50)) }),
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
    const deep = pass(x, "low", 220, 0.5, rate), rest = pass(pass(x, "high", 220, 0.5, rate), "low", (t) => 10000 * (air * 0.4) ** (t / secs), 0.55, rate);
    let sum = 0;
    for (let i = from, a = 1, b = 1; i < x.length; i++, a *= drop, b *= slow) sum += (x[i] = rest[i] * a + deep[i] * b) ** 2;
    const loud = (early / Math.sqrt(sum)) * (size ? 2.4 : 1), end = 0.12 * c.length;
    for (let i = from; i < c.length; i++) c[i] = (c[i] + x[i] * loud * Math.min(1, (i - from) / full + (size ? 0 : 0.7))) * Math.min(1, (c.length - i) / end);
  }
  return out;
}


type Rnd = () => number;
const random = (seed: number): Rnd => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A filter of 12 dB an octave, whose pitch can move. "band" leaves its middle as loud as it was. */
function pass(x: Float32Array, kind: "low" | "high" | "band", hz: number | ((t: number) => number), q = 0.7, rate: number) {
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
type Pair = [Float32Array, Float32Array];

/** How far down the sounds go to stay under a song, from the song's strength at full volume: a quiet piano would drown in rain that suits a loud song. */
export const under = (strength: number) => 10 ** (Math.min(0, Math.max(-6, 0.4 * (10 * Math.log10(strength + 1e-9) + 9))) / 20);

/** Zen's timer when you pause or play. `until`: when it ends, `kept`: the ms it had left when you paused. 0 is no timer. */
export const zenTurn = (z: { going: boolean; until: number; kept: number }, now: number) =>
  z.going ? { going: false, until: 0, kept: z.until && Math.max(1, z.until - now) } : { going: true, until: z.kept && now + z.kept, kept: 0 };
