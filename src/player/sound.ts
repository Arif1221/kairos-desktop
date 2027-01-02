// Sound engine: a 10-band equaliser, bass boost, loudness levelling, reverbs and the lofi and next-room sounds, built
// on Web Audio between the <audio> element and the speakers.
//
// The graph is only built once the user turns the sound engine on, because a
// MediaElementSource takes over the element's output for good.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { players } from "./engine";
import { ASIDE, hearing, moodName, renew, ring, savedAside, SPACES, wear, type Air, type Mix, type Saved, type Space, type Tone } from "./sounds";

export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

/** Small steps that leave the middle alone, where the voices are; what a curve adds below or above should not hollow them out. */
export const PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  "Bass boost": [5, 5, 3, 0, 0, 0, 0, 0, 0, 0],
  "Treble boost": [0, 0, 0, 0, 0, 0, 1, 2, 4, 5],
  Vocal: [-3, -2, -1, -1, 0, 1, 3, 2, 1, 1],
  Pop: [2, 2, 1, -1, 0, 0, 1, 1, 2, 2],
  Rock: [3, 3, 1, -1, 0, 0, 1, 2, 2, 2],
  Electronic: [4, 4, 1, -1, -1, 0, 0, 1, 3, 4],
  "Hip-hop": [5, 4, 2, -1, 0, 0, 1, 1, 2, 2],
  Acoustic: [1, 2, 1, 0, 0, 0, 1, 2, 2, 3],
  Classical: [1, 1, 0, 0, 0, 0, 0, 1, 2, 3],
  Jazz: [2, 2, 1, 0, 0, 0, 0, 1, 2, 2],
  "R&B": [4, 4, 2, 0, 0, 0, 1, 1, 2, 3],
  Loudness: [5, 4, 1, 0, 0, 0, 0, 1, 3, 4],
  "Small speakers": [-8, -4, 2, 3, 0, 0, 1, 1, 2, 2],
  "Late night": [-5, -3, 0, 1, 1, 1, 1, 0, -2, -3],
};

type Sound = {
  on: boolean;
  preset: string; // the name of one in PRESETS or `mine`, or "Custom"
  mine: Record<string, number[]>; // curves you saved
  gains: number[]; // dB per band, -12..12
  bass: number; // extra low shelf, 0..12 dB
  level: boolean; // even out loud and quiet songs
  soft: boolean; // the singer turned down, to sing along
  tone: Tone; // how the song itself sounds
  space: Space; // the reverb
  wet: number; // how much of it, 5 to 100
  mix: Mix; // the sounds beside it (mood.ts)
  mixes: Saved; // the ones you saved; Zen mode has them too
  blend: number; // how loud they are against the song, 10 to 100; 50 is even
  feel: boolean; // a mood changes the song too
  own: Air | null; // how the song sounded before a mood did
  set: (p: Partial<Omit<Sound, "set">>) => void;
};

export const useSound = create<Sound>()(
  persist(
    (set) => ({ on: false, preset: "Flat", gains: PRESETS.Flat, bass: 0, level: false, soft: false, tone: "normal", space: "off", wet: 40, mix: {}, blend: 50, feel: false, own: null, mine: {}, mixes: {}, set: (p) => set(p) }),
    {
      name: "kairos.sound.v1", version: 7, migrate: (old, from) => {
        const s = old as Sound, mix = renew(s.mix ?? {}), { space = "off", wet = 40 } = s;
        // Moods used to change the song by themselves, which cost it its highs. Now you ask for that, so your own sound comes back.
        const own = from >= 4 ? s.own : Object.keys(mix).length && moodName({ mix }, ASIDE) ? { tone: "normal" as const, space, wet } : null;
        return { ...s, mix, ...(from < 5 && { ...own, own: null, feel: false }), ...(s.on && Object.hasOwn(PRESETS, s.preset) && { gains: PRESETS[s.preset] }) }; // 6 has better curves
      },
    },
  ),
);
/** Turns on a mood or one of your mixes beside the song, or Off. */
export const pickMood = (name: string) => useSound.setState((s) => (Object.hasOwn(ASIDE, name) ? wear(s, name) : { ...wear(s, s.mixes[name].scene), mix: savedAside(s.mixes)[name].mix }));
/** Whether moods change the song too. The one that's on starts or stops doing so. */
export const setFeel = (feel: boolean) => useSound.setState((s) => {
  const { scene } = hearing(s);
  return { feel, ...(scene ? { ...wear({ ...s, feel }, scene), mix: s.mix } : !feel && s.own ? { ...s.own, own: null } : {}) };
});

type Toned = { gain: AudioParam; drop: () => void };
type Graph = { ctx: AudioContext; ear: AnalyserNode; after: AnalyserNode; filters: BiquadFilterNode[]; bass: BiquadFilterNode; pre: GainNode; comp: DynamicsCompressorNode; out: GainNode; tone: Tone; toned: Toned; dry: GainNode; limit: DynamicsCompressorNode; end: AudioNode; space: Space; echo: Toned | null; input: AudioNode; duck: Toned | null };
let graph: Graph | null = null;

function build(): Graph {
  const ctx = new AudioContext({ latencyHint: "playback" }); // a bigger buffer: the shortest one crackles while the PC is busy
  // Both elements (see engine.ts: they take turns for gapless) feed the same chain.
  const input = ctx.createGain();
  for (const el of players) ctx.createMediaElementSource(el).connect(input);
  const src = input;
  const ear = ctx.createAnalyser(); // for beat effects; hears the song before the equaliser
  ear.fftSize = 1024;
  ear.smoothingTimeConstant = 0.5;
  input.connect(ear);
  const filters = BANDS.map((f, i) => {
    const b = ctx.createBiquadFilter();
    b.type = i === 0 ? "lowshelf" : i === BANDS.length - 1 ? "highshelf" : "peaking";
    b.frequency.value = i === 0 ? 45 : i === BANDS.length - 1 ? 11000 : f; // a shelf is only half as strong at its own pitch
    b.Q.value = 1.4; // an octave wide
    return b;
  });
  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 110;
  const pre = ctx.createGain(); // lowers the level when bands are boosted, so it doesn't clip
  const comp = ctx.createDynamicsCompressor();
  const out = ctx.createGain();
  let node: AudioNode = src;
  for (const f of filters) {
    node.connect(f);
    node = f;
  }
  node.connect(bass);
  bass.connect(pre);
  pre.connect(comp);
  const dry = ctx.createGain();
  // Boosts and echoes add up to more than the speakers take: the loudest moments are held back, and what still slips through is rounded, not cut off.
  const limit = new DynamicsCompressorNode(ctx, { threshold: 0, ratio: 1, knee: 0, attack: 0.002, release: 0.14 });
  const round = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 4097 }, (_, i) => { const v = (i - 2048) / 1024, a = Math.abs(v); return a < 0.88 ? v : Math.sign(v) * (0.88 + 0.12 * Math.tanh((a - 0.88) / 0.12)); }) });
  const after = new AnalyserNode(ctx, { fftSize: 4096 }); // hears the song as you do
  limit.connect(after);
  out.connect(dry).connect(limit).connect(new GainNode(ctx, { gain: 0.5 })).connect(round).connect(ctx.destination);
  return { ctx, ear, after, filters, bass, pre, comp, out, tone: "normal", toned: toned(ctx, "normal", comp, out, 1), dry, limit, end: limit, space: "off", echo: null, input, duck: null };
}

/** Rings like one of the spaces. */
function convolver(ctx: AudioContext, space: keyof typeof SPACES): ConvolverNode {
  const sides = ring(space, ctx.sampleRate);
  const buffer = ctx.createBuffer(2, sides[0].length, ctx.sampleRate);
  sides.forEach((d, i) => buffer.getChannelData(i).set(d));
  return new ConvolverNode(ctx, { buffer });
}

/** Only the echo of a space; the song itself goes beside it. */
function echo(ctx: AudioContext, space: keyof typeof SPACES, source: AudioNode, to: AudioNode): Toned {
  const from = new BiquadFilterNode(ctx, { type: "highpass", frequency: 210 }), soft = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 6500, Q: -3 }); // a ringing bass is only mud, and ringing cymbals only hiss
  const end = new GainNode(ctx, { gain: 0 });
  source.connect(from).connect(soft).connect(convolver(ctx, space)).connect(end).connect(to);
  return { gain: end.gain, drop: () => (source.disconnect(from), end.disconnect()) };
}

const DUCK = 0.88; // of the voice's range in the middle; the rest keeps the song whole
/** Takes the singer down. A voice is nearly always mixed to the middle, so what both sides share between 180 Hz and 7 kHz is laid over the song upside down. Bass, air and the sides stay. */
function ducked(ctx: AudioContext, source: AudioNode, to: AudioNode): Toned {
  const middle = new GainNode(ctx, { channelCount: 1, channelCountMode: "explicit", channelInterpretation: "speakers" });
  const end = new GainNode(ctx, { gain: 0 });
  source.connect(middle);
  middle.connect(new GainNode(ctx, { gain: -1 })).connect(end);
  middle.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 180, Q: -3 })).connect(end);
  middle.connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: 7000, Q: -3 })).connect(end);
  end.connect(to);
  return { gain: end.gain, drop: () => (source.disconnect(middle), end.disconnect()) };
}

/** The song through one of the tones, from `source` to `to`. */
function toned(ctx: AudioContext, tone: Tone, source: AudioNode, to: AudioNode, gain: number): Toned {
  const from = new GainNode(ctx);
  const end = new GainNode(ctx, { gain });
  source.connect(from);
  end.connect(to);
  const sways: OscillatorNode[] = [];
  const filter = (type: BiquadFilterType, frequency: number, Q = 0.7) => new BiquadFilterNode(ctx, { type, frequency, Q });
  const shelf = (type: "lowshelf" | "highshelf", frequency: number, gain: number) => new BiquadFilterNode(ctx, { type, frequency, gain });
  const bell = (frequency: number, gain: number, Q = 0.7) => new BiquadFilterNode(ctx, { type: "peaking", frequency, gain, Q });
  /** Warm and round, like tape or a valve; `push`: how hard. */
  const tape = (push: number) => new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 4097 }, (_, i) => Math.tanh(((i - 2048) / 2048) * push) / push), oversample: "4x" });
  /** The pitch drifts a little, by swings of `hz` and seconds. */
  const drift = (...swings: [number, number][]) => {
    const line = new DelayNode(ctx, { delayTime: 0.012, maxDelayTime: 0.05 });
    for (const [frequency, gain] of swings) {
      const sway = new OscillatorNode(ctx, { frequency });
      sway.connect(new GainNode(ctx, { gain })).connect(line.delayTime);
      sway.start();
      sways.push(sway);
    }
    return line;
  };
  const chain = (first: AudioNode, ...rest: AudioNode[]) => rest.reduce((a, b) => a.connect(b), first);
  if (tone === "lofi") {
    // An old tape: full below, the edge off the voices and cymbals, and a pitch that sways a little.
    chain(from, filter("highpass", 30), shelf("lowshelf", 120, 2.5), tape(1), drift([0.55, 0.0009], [5.3, 0.00005]), bell(3400, -3, 0.5), filter("lowpass", 6800, -3), new GainNode(ctx, { gain: 0.93 }), end);
  } else if (tone === "warm") {
    // A big old loudspeaker: rounder below, clear in the middle, softer on top.
    chain(from, shelf("lowshelf", 130, 2), bell(330, -1.2), tape(0.7), shelf("highshelf", 6500, -2.5), new GainNode(ctx, { gain: 0.97 }), end);
  } else if (tone === "radio") {
    // One small speaker in a wooden box, so there is no left or right.
    chain(from, new GainNode(ctx, { channelCount: 1, channelCountMode: "explicit" }), filter("highpass", 130), bell(240, 1.5, 1), bell(1700, 2, 0.6), tape(1.1), filter("lowpass", 5200), filter("lowpass", 8000), end);
  } else if (tone === "sea") {
    // Water takes the highs, and how many comes and goes with the swell. A little of them stays, so you can still follow the song.
    const water = filter("lowpass", 850, 0), swell = new OscillatorNode(ctx, { frequency: 0.09 }), deep = drift([0.17, 0.0016]);
    swell.connect(new GainNode(ctx, { gain: 260 })).connect(water.frequency);
    swell.start();
    sways.push(swell);
    chain(from, deep, water, shelf("lowshelf", 130, 1.5), end);
    chain(deep, filter("highpass", 700), filter("lowpass", 2600, 0), new GainNode(ctx, { gain: 0.16 }), end);
  } else if (tone === "room") {
    // The wall lets the bass through, and the gap under the door a little of the rest.
    const heard = new GainNode(ctx);
    chain(from, filter("lowpass", 520, 0), shelf("lowshelf", 120, 1.5), heard, new GainNode(ctx, { gain: 0.95 }), end);
    chain(from, filter("highpass", 450), filter("lowpass", 2800, 0), new GainNode(ctx, { gain: 0.2 }), heard);
    chain(heard, convolver(ctx, "room"), new GainNode(ctx, { gain: 0.45 }), end);
  } else from.connect(end);
  const drop = () => {
    source.disconnect(from);
    end.disconnect();
    for (const s of sways) s.stop();
  };
  return { gain: end.gain, drop };
}

const HEARD = [0.01, 0.07, 0.12, 0.15, 0.17, 0.16, 0.14, 0.11, 0.05, 0.02]; // how much each band adds to how loud a song seems
/** How much louder a curve makes a song seem, in dB. */
export function louder(gains: number[], bass: number) {
  const shelf = [1, 0.9, 0.42, 0.08]; // how much of the extra bass each band gets
  return 10 * Math.log10(HEARD.reduce((n, w, i) => n + w * 10 ** ((gains[i] + bass * (shelf[i] ?? 0)) / 10), 0));
}

/** Whether the song has to go through here at all. */
const used = (s: Sound) => s.on || s.soft || s.tone !== "normal" || s.space !== "off";

function apply() {
  const s = useSound.getState();
  if (!used(s) && !graph) return; // never built: the element plays directly
  graph ??= build();
  const g = graph;
  const t = g.ctx.currentTime;
  g.filters.forEach((f, i) => f.gain.setTargetAtTime(s.on ? s.gains[i] ?? 0 : 0, t, 0.05));
  g.bass.gain.setTargetAtTime(s.on ? s.bass : 0, t, 0.05);
  // As loud as before, so that a boost is one. Big ones leave some room for the peaks they make.
  const more = s.on ? louder(s.gains, s.bass) : 0;
  const peak = s.on ? Math.max(0, ...s.gains) + s.bass : 0;
  const lift = used(s) ? 1.1 : 0; // what the limiter adds by itself
  g.pre.gain.setTargetAtTime(10 ** (-(more + lift + 0.15 * Math.max(0, peak - more)) / 20), t, 0.05);
  g.limit.threshold.setTargetAtTime(used(s) ? -2 : 0, t, 0.05);
  g.limit.ratio.setTargetAtTime(used(s) ? 20 : 1, t, 0.05);
  // Levelling: squeeze loud parts and lift the result a little. Off = a pass-through.
  const lv = s.on && s.level;
  g.comp.threshold.setTargetAtTime(lv ? -24 : 0, t, 0.05);
  g.comp.ratio.setTargetAtTime(lv ? 4 : 1, t, 0.05);
  g.comp.knee.setTargetAtTime(lv ? 12 : 0, t, 0.05);
  g.out.gain.setTargetAtTime(lv ? 1.35 : 1, t, 0.05);
  if (s.soft !== !!g.duck) {
    const old = g.duck;
    old?.gain.setTargetAtTime(0, t, 0.1);
    if (old) setTimeout(old.drop, 900);
    g.duck = s.soft ? ducked(g.ctx, g.input, g.filters[0]) : null;
    g.duck?.gain.setTargetAtTime(DUCK, t, 0.1);
  }
  if (g.tone !== s.tone) {
    // The new one comes in as the old one goes, so nothing clicks.
    const old = g.toned;
    g.toned = toned(g.ctx, (g.tone = s.tone), g.comp, g.out, 0);
    g.toned.gain.setTargetAtTime(1, t, 0.2);
    old.gain.setTargetAtTime(0, t, 0.2);
    setTimeout(old.drop, 1500);
  }
  if (g.space !== s.space) {
    const old = g.echo;
    old?.gain.setTargetAtTime(0, t, 0.25);
    if (old) setTimeout(old.drop, 1800);
    g.space = s.space;
    g.echo = s.space === "off" ? null : echo(g.ctx, s.space, g.out, g.end);
  }
  const wet = s.space === "off" ? 0 : s.wet / 100;
  // The echo takes the place of some of the song, so that together they are as loud as it was.
  const part = wet ** 0.8, both = Math.sqrt(1 + part * part);
  g.echo?.gain.setTargetAtTime((part / both) * (s.space === "off" ? 1 : SPACES[s.space].gain), t, 0.2);
  g.dry.gain.setTargetAtTime(1 / both, t, 0.2);
  if (g.ctx.state === "suspended") void g.ctx.resume();
}

const moment = new Float32Array(4096);
/** How strong the song is right now, after all the effects (the mean of its squares). */
export function strength(): number {
  listen();
  graph!.after.getFloatTimeDomainData(moment);
  return moment.reduce((n, v) => n + v * v, 0) / moment.length;
}

/** What the beat effects read. Builds the sound graph the first time. */
export function listen(): AnalyserNode {
  if (!graph) {
    graph = build();
    apply();
  }
  return graph.ear;
}

useSound.subscribe(apply);
// An AudioContext may start suspended until the user presses play.
for (const el of players)
  el.addEventListener("play", () => {
    if (used(useSound.getState())) apply();
    else if (graph?.ctx.state === "suspended") void graph.ctx.resume();
  });
