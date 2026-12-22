const GAP = 240; // ms; faster than this isn't a beat but the same one ringing on

/** Finds beats in loudness readings (dB): a jump above the last second's average. */
export function beatFinder() {
  let avg = -200;
  let last = -200;
  let lastBeat = -1e9;
  return (db: number, now: number): number => {
    if (db < -90) {
      last = db;
      return 0; // silence
    }
    if (avg < -150) avg = db;
    const jump = db - avg;
    const rising = db > last + 0.4;
    avg += (db - avg) * (db > avg ? 0.03 : 0.06);
    last = db;
    if (jump < 3 || !rising || now - lastBeat < GAP) return 0;
    lastBeat = now;
    return Math.min(1, jump / 10);
  };
}
