// The clockwork of Zen mode's breathing and focus rounds.

/** Seconds of: in, hold, out, hold. */
export const BREATHS = { calm: [4, 0, 6, 0], box: [4, 4, 4, 4], sleep: [4, 7, 8, 0] } as const;
export type Breath = keyof typeof BREATHS;
/** Minutes of work and rest. */
export const PLANS = { short: [15, 3], usual: [25, 5], long: [50, 10] } as const;
export type Plan = keyof typeof PLANS;

/** Which part of a breath it is after `secs`: 0 in, 1 hold, 2 out, 3 hold, how long that part takes and has left. */
export function breathAt(steps: readonly number[], secs: number) {
  let at = secs % steps.reduce((a, b) => a + b);
  for (let step = 0; ; step++) {
    if (at < steps[step] || step === steps.length - 1) return { step, long: steps[step], left: steps[step] - at };
    at -= steps[step];
  }
}

/** Whether it's time to work or to rest after `secs`, and how much of that is left. */
export function focusAt([work, rest]: readonly [number, number], secs: number) {
  const [w, all] = [work * 60, (work + rest) * 60];
  const at = secs % all, working = at < w;
  return { working, round: Math.floor(secs / all) + 1, long: working ? w : all - w, left: working ? w - at : all - at };
}
