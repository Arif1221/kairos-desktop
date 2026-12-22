// Sound engine: a 10-band equaliser, bass boost and loudness levelling, built
// on Web Audio between the <audio> element and the speakers.
//
// The graph is only built once the user turns the sound engine on, because a
// MediaElementSource takes over the element's output for good.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { players } from "./engine";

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
  "Late night": [-3, -2, 0, 1, 2, 2, 1, 0, -2, -4],
};

type Sound = {
  on: boolean;
  preset: string; // a PRESETS name, or "Custom"
  gains: number[]; // dB per band, -12..12
  bass: number; // extra low shelf, 0..12 dB
  level: boolean; // even out loud and quiet songs
  set: (p: Partial<Omit<Sound, "set">>) => void;
};

export const useSound = create<Sound>()(
  persist(
    (set) => ({ on: false, preset: "Flat", gains: PRESETS.Flat, bass: 0, level: false, set: (p) => set(p) }),
    { name: "kairos.sound.v1" },
  ),
);

type Graph = { ctx: AudioContext; ear: AnalyserNode; filters: BiquadFilterNode[]; bass: BiquadFilterNode; pre: GainNode; comp: DynamicsCompressorNode; out: GainNode };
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
    b.Q.value = 1.1;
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
  comp.connect(out);
  out.connect(ctx.destination);
  return { ctx, ear, filters, bass, pre, comp, out };
}

function apply() {
  const s = useSound.getState();
  if (!s.on && !graph) return; // never built: the element plays directly
  graph ??= build();
  const g = graph;
  const t = g.ctx.currentTime;
  g.filters.forEach((f, i) => f.gain.setTargetAtTime(s.on ? s.gains[i] ?? 0 : 0, t, 0.05));
  g.bass.gain.setTargetAtTime(s.on ? s.bass : 0, t, 0.05);
  const peak = s.on ? Math.max(0, ...s.gains, 0) + s.bass * 0.6 : 0;
  g.pre.gain.setTargetAtTime(Math.pow(10, -peak / 20), t, 0.05);
  // Levelling: squeeze loud parts and lift the result a little. Off = a pass-through.
  const lv = s.on && s.level;
  g.comp.threshold.setTargetAtTime(lv ? -24 : 0, t, 0.05);
  g.comp.ratio.setTargetAtTime(lv ? 4 : 1, t, 0.05);
  g.comp.knee.setTargetAtTime(lv ? 12 : 0, t, 0.05);
  g.out.gain.setTargetAtTime(lv ? 1.6 : 1, t, 0.05);
  if (g.ctx.state === "suspended") void g.ctx.resume();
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
    if (useSound.getState().on) apply();
    else if (graph?.ctx.state === "suspended") void graph.ctx.resume();
  });
