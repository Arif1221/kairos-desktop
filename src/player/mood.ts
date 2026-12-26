// Plays the sounds of the mix (sounds.ts) beside the song: they start, pause and fade with the music.
// They have their own way to the speakers, so the song itself isn't touched.

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { pauseNow, players, sleepFade } from "./engine";
import { strength, useSound } from "./sound";
import { gainOf, LEAD, MOODS, RATE, RECORDED, renew, SOUND_IDS, TUNES, under, type Mix, type SoundId } from "./sounds";
import { usePlayer } from "./store";
import type { Breath, Plan } from "./zenTime";

type ZenState = {
  on: boolean;
  out: boolean; // its sounds play from the desktop widget, without Zen mode
  going: boolean;
  mood: string; // the scene
  mix: Mix; // its sounds, which you can change
  volume: number;
  until: number; // when the timer ends, or 0
  kept: number; // the ms it had left when you paused, or 0
  view: number; // one of your own GIFs instead of the mood's scene, or 0
  mode: "rest" | "breathe" | "focus";
  breath: Breath;
  plan: Plan;
  since: number; // when breathing or focus last went on
  gone: number; // the ms it had done before that
  task: string; // what you focus on
  fade: number; // 1 until the timer's last seconds; it goes up and down with your breath
};
/** Zen mode (ui/zen.tsx): only the sounds, with a mix of their own. */
export const useZen = create<ZenState>()(
  persist((): ZenState => ({ on: false, out: false, going: true, mood: "Golden wood", mix: MOODS["Golden wood"].mix, volume: 0.7, view: 0, mode: "rest", breath: "calm", plan: "usual", since: 0, gone: 0, task: "", until: 0, kept: 0, fade: 1 }), {
    name: "kairos.zen", version: 5, migrate: (old, from) => { // 3 and 4 were never released
      const z = old as ZenState;
      return { ...z, mix: from > 2 ? MOODS[z.mood]?.mix ?? z.mix : renew(z.mix ?? {}, z.mood) };
    }, partialize: ({ mood, mix, volume, view, mode, breath, plan, task }) => ({ mood, mix, volume, view, mode, breath, plan, task }),
  }),
);

/** The sounds of Zen mode, but not the mode: for the desktop widget. */
export function soundsOut(out: boolean) {
  if (out) pauseNow();
  useZen.setState(out ? { out, going: true, until: 0, kept: 0, fade: 1 } : { out });
}

type Voice = { gain: GainNode; src: AudioBufferSourceNode[] };
let ctx: AudioContext | null = null;
let sum: GainNode; // all the sounds together
let master: GainNode; // how loud they are
let seat: GainNode; // keeps them under a quiet song
let song = 0; // how strong the song has been lately, at full volume
let follow: ReturnType<typeof setInterval> | undefined;
let worker: Worker | null = null;
let rest: ReturnType<typeof setTimeout> | undefined;
let tidy: ReturnType<typeof setTimeout> | undefined;
const KEEP = 60_000; // ms that a sound stays ready after it's turned off
const voices = new Map<SoundId, Voice>();
const loops = new Map<SoundId, AudioBuffer[]>(); // 10 to 40 MB each, so one that has been off for a while is made again when it's wanted

function start(id: SoundId) {
  const v = voices.get(id);
  if (!v || v.src.length) return;
  v.src = (loops.get(id) ?? []).map((buffer, i) => {
    const real = RECORDED[id]?.[i];
    const src = new AudioBufferSourceNode(ctx!, { buffer, loop: true, ...(real && { loopStart: LEAD, loopEnd: LEAD + real }) });
    src.connect(v.gain);
    src.start(0, real ? LEAD + (TUNES.includes(id) ? 0 : Math.random() * real) : Math.random() * buffer.duration); // not the same thunder first every time, but music from its beginning
    return src;
  });
}

function make(id: SoundId) {
  const real = RECORDED[id];
  if (real) {
    const quick = new OfflineAudioContext(2, 1, RATE); // it only reads them, at a rate that takes a third less memory
    Promise.all(real.map(async (_, i) => quick.decodeAudioData(await (await fetch(`/sounds/${id}${i || ""}.webm`)).arrayBuffer()))).then((all) => {
      loops.set(id, all);
      start(id);
    }, console.error);
    return;
  }
  worker ??= new Worker(new URL("./sounds.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<{ id: SoundId; all: Float32Array<ArrayBuffer>[][] }>) => {
    const { id, all } = e.data;
    loops.set(id, all.map((pair) => {
      const buffer = ctx!.createBuffer(2, pair[0].length, RATE);
      pair.forEach((c, i) => buffer.copyToChannel(c, i));
      return buffer;
    }));
    start(id);
  };
  worker.postMessage(id);
}

/** Listens to the song. A quiet verse isn't a quiet song, so the sounds go down slowly; they come back up with it at once. */
function sit() {
  const { volume } = usePlayer.getState();
  const now = strength() / Math.max(1e-6, (volume * volume * Math.max(0, sleepFade())) ** 2);
  if (now < 1e-5) return; // a pause between songs
  song = song ? song + (now - song) * (now > song ? 0.3 : 0.04) : now;
  seat.gain.setTargetAtTime(under(song), ctx!.currentTime, 0.8);
}

/** A small bronze bell, for when a round of focus begins or ends. */
export function bell() {
  const { volume } = useZen.getState(), air = (ctx ??= build());
  void air.resume();
  const t = air.currentTime + 0.05;
  // The tones of a struck bowl aren't a chord; the high ones die first.
  for (const [ratio, loud, secs] of [[1, 0.5, 5], [2.71, 0.22, 3], [5.18, 0.1, 1.6], [8.2, 0.04, 0.8]]) {
    const tone = new OscillatorNode(air, { frequency: 392 * ratio }), hit = new GainNode(air, { gain: 0 });
    hit.gain.setValueAtTime(0, t);
    hit.gain.linearRampToValueAtTime(loud * 0.5 * Math.max(0.1, volume), t + 0.008);
    hit.gain.exponentialRampToValueAtTime(1e-4, t + secs);
    tone.connect(hit).connect(air.destination);
    tone.start(t);
    tone.stop(t + secs);
  }
  setTimeout(apply, 5000); // rests the sound again if nothing else plays
}

function build() {
  ctx = new AudioContext();
  master = new GainNode(ctx, { gain: 0 });
  // Several sounds at full can add up to more than the speakers take, so the loudest moments are rounded off.
  seat = new GainNode(ctx, { gain: 0.8 });
  sum = new GainNode(ctx, { gain: 0.4 });
  sum.connect(new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i - 1024) / 1024 / 0.4)) })).connect(master).connect(seat).connect(ctx.destination);
  return ctx;
}

function apply() {
  const zen = useZen.getState();
  const calm = zen.on || zen.out;
  const { mix } = calm ? zen : useSound.getState();
  const blend = calm ? 50 : useSound.getState().blend;
  const { playing, volume, muted } = usePlayer.getState();
  const loud = calm ? (zen.going ? zen.volume ** 2 * zen.fade : 0) : playing && !muted ? volume * volume * Math.max(0, sleepFade()) : 0; // the same curve as the song's
  const wanted = SOUND_IDS.some((id) => mix[id]);
  if (!ctx) {
    if (!wanted || !loud) return;
    ctx = build();
  }
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(loud, t, zen.on && zen.going && zen.mode === "breathe" ? 1.2 : 0.35);
  sum.gain.setTargetAtTime((calm ? 0.24 : 0.4) * (blend / 50) ** 1.2, t, 0.1);
  for (const id of SOUND_IDS) {
    let v = voices.get(id);
    if (mix[id] && !v) {
      v = { gain: new GainNode(ctx, { gain: 0 }), src: [] };
      v.gain.connect(sum);
      voices.set(id, v);
      if (loops.has(id)) start(id);
      else make(id);
    }
    v?.gain.gain.setTargetAtTime(gainOf(id, mix[id]), t, 0.5); // one scene goes as the next comes
  }
  clearTimeout(rest);
  clearTimeout(tidy);
  clearInterval(follow);
  if (calm) seat.gain.setTargetAtTime(1, t, 0.35);
  else if (loud && wanted) follow = setInterval(sit, 300);
  if (loud && wanted) void ctx.resume();
  // Silent: let it fade, then stop using the processor and drop the sounds that are off.
  rest = setTimeout(() => {
    const z = useZen.getState();
    const now = (z.on || z.out ? z : useSound.getState()).mix;
    for (const [id, v] of voices) {
      if (now[id]) continue;
      v.src.forEach((s) => s.stop());
      v.gain.disconnect();
      voices.delete(id);
    }
    if (!loud || !wanted) void ctx!.suspend();
  }, 2500);
  tidy = setTimeout(() => {
    for (const id of loops.keys()) if (!voices.has(id)) loops.delete(id);
    worker?.terminate(); // whatever was wanted is long made
    worker = null;
  }, KEEP);
}

useSound.subscribe(apply);
useZen.subscribe(apply);
usePlayer.subscribe((s, was) => {
  if (s.playing && !was.playing && (useZen.getState().on || useZen.getState().out)) useZen.setState({ on: false, out: false }); // you started music, with a media key for example
  if (s.playing !== was.playing || s.volume !== was.volume || s.muted !== was.muted) apply();
});
// The sleep timer fades out over its last seconds; the song reports the time about 4 times a second.
for (const el of players) el.addEventListener("timeupdate", () => { if (ctx && sleepFade() < 1) apply(); });
