// Turns the spectrum into a few bands that move well: each one is measured against its own recent
// loud and quiet moments, so a low volume or a quiet song dances as much as a loud one.

export const BANDS = 16;
const LOW = 45;
const HIGH = 9000;

export function levels() {
  const top = new Float32Array(BANDS).fill(0.2);
  const low = new Float32Array(BANDS).fill(1);
  const out = new Float32Array(BANDS); // 0..1 each
  /** `hz`: what one step of the spectrum covers. `dt`: seconds since the last reading. */
  return (spectrum: Uint8Array, hz: number, dt: number): Float32Array => {
    for (let b = 0; b < BANDS; b++) {
      const from = Math.max(1, Math.round((LOW * (HIGH / LOW) ** (b / BANDS)) / hz));
      const to = Math.max(from + 1, Math.round((LOW * (HIGH / LOW) ** ((b + 1) / BANDS)) / hz));
      let v = 0;
      for (let i = from; i < to; i++) v = Math.max(v, (spectrum[i] ?? 0) / 255);
      let goal = 0;
      if (v > 0.03) {
        top[b] = v > top[b] ? v : top[b] + (v - top[b]) * Math.min(1, dt * 0.3);
        low[b] = v < low[b] ? v : low[b] + (v - low[b]) * Math.min(1, dt * 0.5);
        goal = Math.min(1, Math.max(0, (v - low[b]) / Math.max(0.14, top[b] - low[b])));
      }
      // Up at once, down gently: that is what looks like dancing and not like flicker.
      out[b] = goal > out[b] ? out[b] + (goal - out[b]) * Math.min(1, dt * 34) : out[b] + (goal - out[b]) * Math.min(1, dt * 8);
    }
    return out;
  };
}
