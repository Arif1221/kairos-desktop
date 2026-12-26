// Sound engine: a 10-band equaliser, bass boost, loudness levelling, reverbs and the lofi and next-room sounds, built
// on Web Audio between the <audio> element and the speakers.
//
// The graph is only built once the user turns the sound engine on, because a
// MediaElementSource takes over the element's output for good.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { players } from "./engine";
import { ASIDE, moodName, renew, ring, SPACES, wear, type Air, type Mix, type Space, type Tone } from "./sounds";

export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  "Bass boost": [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  "Treble boost": [0, 0, 0, 0, 0, 1, 2, 4, 5, 6],
  Vocal: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1],
  Pop: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2],
  Rock: [4, 3, 2, 0, -1, -1, 1, 3, 4, 4],
  Electronic: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5],
  "Hip-hop": [5, 4, 2, 3, -1, -1, 1, 0, 2, 3],
  Acoustic: [3, 3, 2, 1, 1, 1, 2, 3, 2, 1],
  Classical: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  Jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  "R&B": [3, 6, 5, 1, -2, -1, 2, 2, 2, 3],
  Loudness: [6, 4, 1, 0, -1, -1, 0, 1, 4, 5],
  "Small speakers": [-6, -3, 3, 4, 2, 0, 1, 2, 3, 2],
  "Late night": [-3, -2, 0, 1, 2, 2, 1, 0, -2, -4],
};

type Sound = {
  on: boolean;
  preset: string; // the name of one in PRESETS or `mine`, or "Custom"
  mine: Record<string, number[]>; // curves you saved
  gains: number[]; // dB per band, -12..12
  bass: number; // extra low shelf, 0..12 dB
  level: boolean; // even out loud and quiet songs
  tone: Tone; // how the song itself sounds
  space: Space; // the reverb
  wet: number; // how much of it, 5 to 100
  mix: Mix; // the sounds beside it (mood.ts)
  blend: number; // how loud they are against the song, 10 to 100; 50 is even
  feel: boolean; // a mood changes the song too
  own: Air | null; // how the song sounded before a mood did
  set: (p: Partial<Omit<Sound, "set">>) => void;
};

export const useSound = create<Sound>()(
  persist(
    (set) => ({ on: false, preset: "Flat", gains: PRESETS.Flat, bass: 0, level: false, tone: "normal", space: "off", wet: 40, mix: {}, blend: 50, feel: true, own: null, mine: {}, set: (p) => set(p) }),
    {
      name: "kairos.sound.v1", version: 4, migrate: (old) => {
        const s = old as Sound, mix = renew(s.mix ?? {}), { space = "off", wet = 40 } = s;
        // Until 0.12 a mood set the tone and nothing kept yours: it was a mood's if one is on.
        return { ...s, mix, own: Object.keys(mix).length && moodName({ mix }, ASIDE) ? { tone: "normal", space, wet } : null };
      },
    },
  ),
);
/** Turns on a mood beside the song, or Off. */
export const pickMood = (name: string) => useSound.setState((s) => wear(s, name));
/** Whether moods change the song too. The one that's on starts or stops doing so. */
export const setFeel = (feel: boolean) => useSound.setState((s) => {
  const name = moodName(s, ASIDE);
  return { feel, ...(name ? wear({ ...s, feel }, name) : !feel && s.own ? { ...s.own, own: null } : {}) };
});

type Toned = { gain: AudioParam; drop: () => void };
type Graph = { ctx: AudioContext; ear: AnalyserNode; after: AnalyserNode; filters: BiquadFilterNode[]; bass: BiquadFilterNode; pre: GainNode; comp: DynamicsCompressorNode; out: GainNode; tone: Tone; toned: Toned; dry: GainNode; limit: DynamicsCompressorNode; end: AudioNode; space: Space; echo: Toned | null };
let graph: Graph | null = null;

function build(): Graph {
  const ctx = new AudioContext();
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
    b.frequency.value = f;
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
  return { ctx, ear, after, filters, bass, pre, comp, out, tone: "normal", toned: toned(ctx, "normal", comp, out, 1), dry, limit, end: limit, space: "off", echo: null };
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
  const from = new BiquadFilterNode(ctx, { type: "highpass", frequency: 160 }); // a ringing bass is only mud
  const end = new GainNode(ctx, { gain: 0 });
  source.connect(from).connect(convolver(ctx, space)).connect(end).connect(to);
  return { gain: end.gain, drop: () => (source.disconnect(from), end.disconnect()) };
}

/** The song through one of the tones, from `source` to `to`. */
function toned(ctx: AudioContext, tone: Tone, source: AudioNode, to: AudioNode, gain: number): Toned {
  const from = new GainNode(ctx);
  const end = new GainNode(ctx, { gain });
  source.connect(from);
  end.connect(to);
  const sways: OscillatorNode[] = [];
  const filter = (type: BiquadFilterType, frequency: number, Q = 0.7) => new BiquadFilterNode(ctx, { type, frequency, Q });
  if (tone === "lofi") {
    // An old tape: no deep bass or bright highs, a warm soft clip, and a pitch that sways a little.
    const warm = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.1) / 1.1), oversample: "2x" });
    const tape = new DelayNode(ctx, { delayTime: 0.012, maxDelayTime: 0.05 });
    for (const [hz, depth] of [[0.55, 0.0011], [5.3, 0.00007]]) {
      const sway = new OscillatorNode(ctx, { frequency: hz });
      sway.connect(new GainNode(ctx, { gain: depth })).connect(tape.delayTime);
      sway.start();
      sways.push(sway);
    }
    from.connect(filter("highpass", 90)).connect(warm).connect(tape).connect(filter("lowpass", 3400)).connect(new GainNode(ctx, { gain: 1.25 })).connect(end);
  } else if (tone === "warm") {
    // A big old loudspeaker: rounder below, softer on top.
    const shelf = (type: "lowshelf" | "highshelf", frequency: number, gain: number) => new BiquadFilterNode(ctx, { type, frequency, gain });
    from.connect(shelf("lowshelf", 210, 2.5)).connect(shelf("highshelf", 2600, -6)).connect(filter("lowpass", 9500)).connect(new GainNode(ctx, { gain: 0.95 })).connect(end);
  } else if (tone === "radio") {
    // One small speaker in a wooden box, so there is no left or right.
    const box = new GainNode(ctx, { channelCount: 1, channelCountMode: "explicit" });
    const warm = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.2) / 1.2), oversample: "2x" });
    from.connect(box).connect(filter("highpass", 170)).connect(new BiquadFilterNode(ctx, { type: "peaking", frequency: 1100, gain: 4, Q: 0.8 })).connect(warm).connect(filter("lowpass", 4300)).connect(new GainNode(ctx, { gain: 1.5 })).connect(end);
  } else if (tone === "sea") {
    // Water takes the highs, and how many comes and goes with the swell.
    const water = filter("lowpass", 760, 0.9);
    const swell = new OscillatorNode(ctx, { frequency: 0.09 });
    swell.connect(new GainNode(ctx, { gain: 260 })).connect(water.frequency);
    swell.start();
    sways.push(swell);
    from.connect(water).connect(new GainNode(ctx, { gain: 1.1 })).connect(end);
  } else if (tone === "room") {
    const wall = filter("lowpass", 480);
    from.connect(wall).connect(new GainNode(ctx, { gain: 0.9 })).connect(end);
    wall.connect(convolver(ctx, "room")).connect(new GainNode(ctx, { gain: 0.5 })).connect(end);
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
const used = (s: Sound) => s.on || s.tone !== "normal" || s.space !== "off";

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
