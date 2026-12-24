// The music as the seek bar feels it, shared by both players: the last kick, and how loud each band is now.

import { onBeat, onSound } from "./beat";
import { BANDS, levels } from "./levels";

/** `kick`: 1 on a beat, then falling. `since`: seconds since that beat, `before`: since the one before it. */
export type Pulse = { kick: number; since: number; before: number; level: number; bands: Float32Array };
export const pulse: Pulse = { kick: 0, since: 9, before: 9, level: 0, bands: new Float32Array(BANDS) };
export const STILL: Pulse = { kick: 0, since: 9, before: 9, level: 0, bands: new Float32Array(BANDS) };

const HZ = 47; // 48 000 / 1024, about the same for 44 100
let users = 0;
let stop: (() => void) | null = null;

/** Keeps it up to date until the returned function is called. */
export function feel(): () => void {
  if (!users++) {
    const read = levels();
    let last = 0;
    const off = [
      onBeat((strength) => {
        pulse.kick = Math.max(pulse.kick, 0.5 + 0.5 * strength);
        pulse.before = pulse.since;
        pulse.since = 0;
      }),
      onSound((spectrum) => {
        const now = performance.now();
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
        last = now;
        pulse.kick *= Math.exp(-dt / 0.17);
        pulse.since += dt;
        pulse.before += dt;
        pulse.bands = read(spectrum, HZ, dt);
        pulse.level = pulse.bands.reduce((n, v) => n + v, 0) / BANDS;
      }),
    ];
    stop = () => off.forEach((f) => f());
  }
  return () => {
    if (--users) return;
    stop?.();
    stop = null;
    Object.assign(pulse, { kick: 0, since: 9, before: 9, level: 0, bands: new Float32Array(BANDS) });
  };
}

const STRENGTH = { off: 0, gentle: 0.55, normal: 1, strong: 1.55 };
// Seconds it takes to follow, and what makes up for the top of the beat that softening takes away.
const SOFT = { crisp: [0, 0, 1], smooth: [0.035, 0.05, 1.25], silky: [0.085, 0.14, 1.7] } as const;

/** The pulse as one seek bar shows it: as strong and as soft as chosen, and even between two readings. */
export function follower(strength: keyof typeof STRENGTH, soft: keyof typeof SOFT) {
  const power = STRENGTH[strength];
  const [kick, band, lift] = SOFT[soft];
  const out: Pulse = { kick: 0, since: 9, before: 9, level: 0, bands: new Float32Array(BANDS) };
  return (from: Pulse, dt: number): Pulse => {
    const near = (now: number, goal: number, slow: number) => (slow ? now + (goal - now) * (1 - Math.exp(-dt / slow)) : goal);
    out.kick = near(out.kick, from.kick * lift * power, kick);
    out.level = near(out.level, from.level * Math.min(1.4, power), band * 2);
    out.since = from.since;
    out.before = from.before;
    for (let i = 0; i < BANDS; i++) out.bands[i] = near(out.bands[i], Math.max(0, 0.45 + (from.bands[i] - 0.45) * power), band);
    return out;
  };
}

/** A made-up song, 112 beats a minute, for the preview in Settings while nothing plays. */
export function demo(t: number): Pulse {
  const beat = 60 / 112;
  const since = t % beat;
  const bands = new Float32Array(BANDS).map((_, i) => 0.45 + 0.45 * Math.sin(t * (2.1 + ((i * 7) % 5)) + i * 1.9) * Math.exp(-since * 2));
  bands[0] = bands[1] = Math.exp(-since * 6);
  return { kick: Math.exp(-since / 0.17) * 0.9, since, before: since + beat, level: 0.4 + 0.3 * Math.exp(-since * 5), bands };
}
