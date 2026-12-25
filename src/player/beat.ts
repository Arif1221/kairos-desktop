// Listens to the sound that is playing and says when a beat lands.
// It only runs while something asks for it and music is playing.

import { useSettings } from "../theme/settings";
import { usePlayer } from "./store";
import { listen } from "./sound";
import { beatFinder } from "./beatFinder";

type OnBeat = (strength: number) => void; // 0..1
type OnFrame = (spectrum: Uint8Array, wave: Uint8Array) => void;

const beats = new Set<OnBeat>();
const frames = new Set<OnFrame>();
const STEP = 1000 / 60; // often enough for beats, whatever the screen's refresh rate

let on = false;
let raf = 0;
let nap = 0;
let bass = beatFinder();
let spectrum = new Uint8Array(0);
let wave = new Uint8Array(0);
let levels = new Float32Array(0);

/** Loudness of a slice of the spectrum, in dB. */
function loudness(from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += 10 ** (levels[i] / 10);
  return 10 * Math.log10(sum + 1e-20);
}

function soon(wait: number) {
  nap = window.setTimeout(() => {
    // A window nobody sees gets no frames, but the widget dances on.
    if (document.hidden && useSettings.getState().widget) look(performance.now());
    else raf = requestAnimationFrame(look);
  }, wait);
}

function look(now: number) {
  // Sleeps in between: asking for every frame keeps the whole window redrawing, 144 times a second on a fast screen.
  soon(STEP - 3);
  const node = listen();
  if (levels.length !== node.frequencyBinCount) {
    levels = new Float32Array(node.frequencyBinCount);
    spectrum = new Uint8Array(node.frequencyBinCount);
    wave = new Uint8Array(node.fftSize);
  }
  if (beats.size) {
    node.getFloatFrequencyData(levels);
    const hz = node.context.sampleRate / node.fftSize;
    const s = bass(loudness(1, Math.max(2, Math.round(150 / hz))), now);
    if (s) for (const fn of beats) fn(s);
  }
  if (frames.size) {
    node.getByteFrequencyData(spectrum);
    node.getByteTimeDomainData(wave);
    for (const fn of frames) fn(spectrum, wave);
  }
}

function update() {
  const want = usePlayer.getState().playing && beats.size + frames.size > 0;
  if (want && !on) {
    on = true;
    bass = beatFinder();
    soon(0);
  } else if (!want && on) {
    on = false;
    clearTimeout(nap);
    cancelAnimationFrame(raf);
    spectrum.fill(0);
    wave.fill(128);
    for (const fn of frames) fn(spectrum, wave); // settle to a flat line
  }
}

usePlayer.subscribe((s, p) => {
  if (s.playing !== p.playing) update();
});

const join = <T,>(set: Set<T>, fn: T) => {
  set.add(fn);
  update();
  return () => {
    set.delete(fn);
    update();
  };
};
export const onBeat = (fn: OnBeat) => join(beats, fn);
export const onSound = (fn: OnFrame) => join(frames, fn);
