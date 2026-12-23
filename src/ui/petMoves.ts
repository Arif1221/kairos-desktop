// How pets move. Each is a jointed figure (petArt.tsx): every beat it goes from the pose it is in to
// the next one, so nothing snaps back to standing in between. Joints are separate layers that only get
// a new transform, which the graphics card does alone: a dancing pet doesn't slow the page down.
// No stores in here, so the desktop widget can use it as well.

import type { Trick } from "../lib/petCues";
import type { Pet } from "../theme/settings";

type Joint = "root" | "upper" | "back" | "tail" | "head" | "armL" | "armR" | "legL" | "legR";
/** Turn in degrees, shift in % of the figure's size, scale, and a turn on its own axis. */
type Bend = { r?: number; x?: number; y?: number; sx?: number; sy?: number; ry?: number };
/** Arms and legs count outwards from the body: 0 hangs down, 90 points sideways, below 0 crosses the body. */
type Pose = { root?: Bend; lean?: number; head?: number; nod?: number; L?: number; R?: number; mic?: boolean; legL?: number; legR?: number; tail?: number };

const SOFT = "cubic-bezier(.45,.05,.25,1)";
const SNAP = "cubic-bezier(.2,.9,.25,1)";
const LOOSE = "cubic-bezier(.3,1.5,.5,1)"; // swings a little too far, for tails
const css = ({ r = 0, x = 0, y = 0, sx = 1, sy = 1, ry = 0 }: Bend) => `translate(${x}%, ${y}%) rotateY(${ry}deg) rotate(${r}deg) scale(${sx}, ${sy})`;

const joints = new WeakMap<HTMLElement, Map<string, HTMLElement[]>>();
const running = new WeakMap<HTMLElement, Animation[]>();
function parts(body: HTMLElement, joint: Joint): HTMLElement[] {
  let map = joints.get(body);
  const known = map?.get(joint);
  if (known?.[0]?.isConnected) return known;
  if (!map) joints.set(body, (map = new Map()));
  const found = [...body.querySelectorAll<HTMLElement>(`[data-j="${joint}"]`)];
  map.set(joint, found);
  return found;
}

type Step = Bend & { at?: number; ease?: string };
/**
 * Moves a joint through these bends, starting from wherever it is now, and leaves it at the last.
 * The one before stays underneath, because that is where this one starts from; older ones go. All of
 * it happens as a move starts: tidying up as each one ends would wake the page on many extra frames.
 */
function bend(body: HTMLElement, joint: Joint, steps: Step[], ms: number, ease = SOFT) {
  for (const el of parts(body, joint)) {
    const move = el.animate(
      steps.map((s, i) => ({ transform: css(s), offset: s.at ?? (i + 1) / steps.length, easing: s.ease ?? ease })),
      { duration: ms, easing: steps.length === 1 ? ease : "linear", fill: "forwards" },
    );
    const older = running.get(el) ?? [];
    for (const a of older.slice(0, -1)) a.cancel();
    running.set(el, [...older.slice(-1), move]);
  }
}

/** Lets go of every joint, for movements that come from the styles: walking, and hanging from the pointer. */
export function release(body: HTMLElement | null) {
  for (const el of body?.querySelectorAll<HTMLElement>("[data-j]") ?? []) {
    for (const a of running.get(el) ?? []) a.cancel();
    running.delete(el);
  }
}

const MIC: Bend = { r: 138, sy: 0.62 }; // the right hand in front of the mouth
const arm = (side: "L" | "R", out: number): Bend => ({ r: side === "L" ? out : -out });

/** Goes to a pose. What the pose doesn't name goes back to standing. */
function strike(body: HTMLElement, p: Pose, ms: number, ease = SOFT, skip: Joint[] = []) {
  const { lean = 0, head = 0, nod = 0, L = 6, R = 6, legL = 0, legR = 0 } = p;
  const go = (j: Joint, b: Bend, t = ms, e = ease) => skip.includes(j) || bend(body, j, [b], t, e);
  go("root", p.root ?? {});
  go("upper", { r: lean });
  go("head", { r: head, y: nod });
  go("back", { r: head - lean * 0.25, y: nod }, ms * 1.08); // the hair behind the head goes where the head goes, a touch later
  go("tail", { r: p.tail ?? -lean * 2.2 }, ms * 1.35, LOOSE);
  go("armL", arm("L", L));
  go("armR", p.mic ? MIC : arm("R", R));
  go("legL", { r: legL });
  go("legR", { r: -legR });
}

/** A note, heart or star that floats up from the pet and goes. */
export function puff(body: HTMLElement | null, text: string, delay = 0) {
  if (!body || document.hidden) return;
  const el = document.createElement("span");
  el.className = "pet-puff";
  el.textContent = text;
  el.style.left = `${20 + Math.random() * 60}%`;
  body.parentElement?.append(el);
  const side = (Math.random() - 0.5) * 34;
  const rise = el.animate(
    [{ opacity: 0, transform: "translate(-50%, 0) scale(.5)" }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `translate(calc(-50% + ${side}px), -46px) rotate(${side}deg)` }],
    { duration: 1500, delay, easing: "ease-out", fill: "backwards" },
  );
  rise.onfinish = rise.oncancel = () => el.remove();
}

/** Crouch, up with both arms, and a soft landing. */
function hop(body: HTMLElement, high = 26, ms = 720, extra: Bend = {}) {
  bend(body, "root", [{ sx: 1.06, sy: 0.88, at: 0.2, ease: "cubic-bezier(.15,.7,.4,1)" }, { y: -high, sx: 0.97, sy: 1.04, ...extra, at: 0.52, ease: "cubic-bezier(.6,0,.9,.4)" }, { y: 0, sx: 1.07, sy: 0.88, ry: extra.ry ? extra.ry * 2 : 0, r: extra.r ? extra.r * 2 : 0, at: 0.8, ease: "ease-out" }, { ry: extra.ry ? extra.ry * 2 : 0, r: extra.r ? extra.r * 2 : 0, at: 0.999 }, {}], ms);
  bend(body, "armL", [{ r: -16, at: 0.2 }, { r: 128, at: 0.5 }, { r: 60, at: 0.8 }, { r: 6 }], ms);
  bend(body, "armR", [{ r: 16, at: 0.2 }, { r: -128, at: 0.5 }, { r: -60, at: 0.8 }, { r: -6 }], ms);
  bend(body, "legL", [{ r: 0, at: 0.2 }, { r: 20, at: 0.5 }, { r: 4, at: 0.8 }, {}], ms);
  bend(body, "legR", [{ r: 0, at: 0.2 }, { r: -20, at: 0.5 }, { r: -4, at: 0.8 }, {}], ms);
  for (const j of ["head", "back"] as const) bend(body, j, [{ y: 2, at: 0.2 }, { y: -1, at: 0.5 }, { y: 3, at: 0.82 }, {}], ms);
  bend(body, "tail", [{ r: 12, at: 0.2 }, { r: -22, at: 0.5 }, { r: 14, at: 0.82 }, {}], ms * 1.15);
  bend(body, "upper", [{}], 200);
}

export const TRICKS: Trick[] = ["jump", "spin", "wiggle", "wave", "nod"];

export function act(body: HTMLElement | null, trick: Trick) {
  if (!body) return;
  if (trick === "jump") hop(body);
  else if (trick === "spin") hop(body, 12, 820, { ry: 180 });
  else if (trick === "wiggle") {
    strike(body, {}, 200, SOFT, ["upper", "armL", "armR", "head", "back", "tail"]);
    bend(body, "upper", [{ r: -9 }, { r: 9 }, { r: -8 }, { r: 8 }, {}], 1000);
    bend(body, "head", [{ r: 8 }, { r: -8 }, { r: 7 }, { r: -7 }, {}], 1000);
    bend(body, "back", [{ r: 8 }, { r: -8 }, { r: 7 }, { r: -7 }, {}], 1000);
    bend(body, "tail", [{ r: 16 }, { r: -16 }, { r: 14 }, { r: -14 }, {}], 1120);
    bend(body, "armL", [{ r: 80 }, { r: 30 }, { r: 80 }, { r: 30 }, { r: 6 }], 1000);
    bend(body, "armR", [{ r: -30 }, { r: -80 }, { r: -30 }, { r: -80 }, { r: -6 }], 1000);
  } else if (trick === "wave") {
    strike(body, { lean: 3, head: -7 }, 320, SOFT, ["armR"]);
    bend(body, "armR", [{ r: -128, at: 0.2 }, { r: -98, at: 0.34 }, { r: -130, at: 0.48 }, { r: -98, at: 0.62 }, { r: -128, at: 0.76 }, { r: -6 }], 1500);
    setTimeout(() => strike(body, {}, 420, SOFT, ["armR"]), 1150);
  } else if (trick === "nod") for (const j of ["head", "back"] as const) bend(body, j, [{ y: 3, r: 2 }, { y: -0.5 }, { y: 3, r: 2 }, {}], 900);
  else {
    // Hands to the heart, and a happy sway.
    strike(body, { L: -26, R: -26, head: -6, lean: -3 }, 320, SOFT, ["upper"]);
    bend(body, "upper", [{ r: -4 }, { r: 4 }, { r: -3 }, {}], 1500);
    setTimeout(() => strike(body, {}, 420), 1450);
    [100, 380, 660].forEach((d) => puff(body, "♥", d));
  }
}

/** Startled: a small hop, for a sudden skip or a loud burst. */
export const startle = (body: HTMLElement | null) => body && hop(body, 13, 460);

/** Asleep: head down, arms loose. */
export const doze = (body: HTMLElement | null) => body && strike(body, { head: 9, nod: 2.5, lean: 3, L: 2, R: 2 }, 1400);
export const stand = (body: HTMLElement | null, ms = 320) => body && strike(body, {}, ms);
/** One slow breath in or out, while nothing else happens. */
export const breathe = (body: HTMLElement | null, inward: boolean) =>
  body && strike(body, inward ? { lean: 0.8, head: -1.6, nod: 0.5, L: 7, R: 7, root: { sy: 0.99 } } : { lean: -0.8, head: 1.6, L: 4, R: 4, root: { sy: 1.012 } }, 1900, "ease-in-out");

type Beat = { n: number; side: 1 | -1; ms: number };
type Dance = (b: Beat) => Pose;

// ---- steps everyone knows ----
const step: Dance = ({ side }) => ({ root: { x: side * 5 }, lean: side * 4, head: side * -6, nod: 1, L: side > 0 ? 34 : 14, R: side > 0 ? 14 : 34, legL: side > 0 ? 15 : 0, legR: side > 0 ? 0 : 15 });
const sway: Dance = ({ side }) => ({ root: { x: side * 3 }, lean: side * 7, head: side * -5, L: 126 + side * 14, R: 126 - side * 14 });
const pump: Dance = ({ n, side }) => ({ lean: side * 3, head: side * 4, nod: n % 2 ? 2.5 : 0, L: n % 2 ? 96 : 24, R: n % 2 ? 24 : 96, legL: n % 2 ? 0 : 8, legR: n % 2 ? 8 : 0 });

// ---- each one's own ----
const OWN: Record<Exclude<Pet, "off">, Dance> = {
  // One hand on the headphones, the other scratching.
  dj: ({ n, side }) => ({ R: 142, L: n % 2 ? 46 : 18, lean: side * 3, head: 5 + side * 4, nod: n % 2 ? 3 : 0, legL: side > 0 ? 9 : 0 }),
  // Leans back into it, feet apart, with a kick every fourth beat.
  guitar: ({ n, side }) => ({ root: n % 4 === 3 ? { y: -9 } : { x: side * 2 }, lean: n % 4 === 3 ? -9 : -4 + side * 3, head: side * 8, nod: n % 2 ? 2 : 0, L: -10, R: -18, legL: n % 4 === 3 ? 30 : 11, legR: 11 }),
  // Sings into the microphone and points at the crowd.
  idol: ({ n, side }) => ({ mic: true, root: { x: side * 4 }, L: [140, 95, 140, 60][n % 4], lean: side * 6, head: side * -7, legL: side > 0 ? 13 : 0, legR: side > 0 ? 0 : 13 }),
  // Hardly moves: a slow sway and a nod.
  lofi: ({ n }) => ({ lean: n % 4 < 2 ? 3 : -3, head: n % 4 < 2 ? 7 : -7, nod: n % 2 ? 1.6 : 0, L: 5, R: -16 }),
  // Sharp poses, held.
  ninja: ({ n }) => [
    { root: { x: -6 }, lean: -7, head: 6, L: 98, R: 38, legL: 30, legR: 6 },
    { root: { sy: 0.92 }, L: -30, R: -30, legL: 14, legR: 14, nod: 2 },
    { root: { x: 6 }, lean: 7, head: -6, L: 38, R: 98, legL: 6, legR: 30 },
    { root: { y: -8 }, L: 128, R: 128, legL: 10, legR: 24 },
  ][n % 4],
  cat: ({ n, side }) => ({ lean: side * 5, head: side * -9, L: n % 2 ? 88 : 8, R: n % 2 ? 8 : 88, tail: side * 15, legL: n % 2 ? 0 : 6 }),
  ghost: ({ n, side }) => ({ root: { y: n % 2 ? -9 : -3, x: side * 4 }, lean: side * 7, head: side * -4, L: n % 2 ? 40 : -8, R: n % 2 ? -8 : 40 }),
};

const lastBeat = new WeakMap<HTMLElement, number>();

/** One beat of dancing. The step changes every eight beats, and each pet's own comes back most. */
export function dance(body: HTMLElement, n: number, pet: Pet) {
  if (pet === "off") return;
  const now = performance.now();
  const ms = Math.min(760, Math.max(300, now - (lastBeat.get(body) ?? now - 560)));
  lastBeat.set(body, now);
  const beat: Beat = { n, side: n % 2 ? 1 : -1, ms };
  const part = Math.floor(n / 8) % 4;
  const own = pet === "lofi" || part % 2 === 0;
  if (n % 32 === 31 && pet !== "lofi") return hop(body, pet === "ninja" ? 34 : 16, Math.max(620, ms * 1.4), pet === "ninja" ? { r: 180 } : { ry: 180 });
  const pose = (own ? OWN[pet] : part === 1 ? step : pet === "cat" || pet === "ghost" ? pump : sway)(beat);
  const sharp = pet === "ninja" && own;
  strike(body, pose, sharp ? 230 : ms * 0.92, sharp ? SNAP : SOFT, own && pet === "guitar" ? ["root", "armR"] : ["root"]);
  if (own && pet === "guitar") bend(body, "armR", [{ r: 30 }, { r: 10 }, { r: 32 }, { r: 14 }], ms * 0.95);
  // Knees give a little on the beat, whatever the step: this is what makes it look like dancing to the music.
  const end = pose.root ?? {};
  bend(body, "root", [{ ...end, y: (end.y ?? 0) * 0.4 + (pet === "ghost" ? 0 : 1), sx: 1.03, sy: (end.sy ?? 1) * 0.955, at: 0.32 }, { ...end, at: 1 }], ms * 0.95, SOFT);
}

/** What each does now and then while no music plays. */
export const HABIT: Record<Exclude<Pet, "off">, (body: HTMLElement) => void> = {
  dj: (b) => {
    strike(b, { R: 142, L: 10, lean: 3 }, 420, SOFT, ["head", "back"]);
    for (const j of ["head", "back"] as const) bend(b, j, [{ r: 5, at: 0.15 }, { r: 6, y: 3 }, { r: 5 }, { r: 6, y: 3 }, { r: 5 }, { r: 6, y: 3 }, {}].map((s, i) => ({ ...s, at: (i + 1) / 7 })), 2600);
    setTimeout(() => stand(b, 480), 2300);
  },
  guitar: (b) => {
    strike(b, { lean: -5, head: 7, L: -10, legL: 9 }, 380, SOFT, ["armR"]);
    bend(b, "armR", [{ r: 30 }, { r: 8 }, { r: 32 }, { r: 10 }, { r: 30 }, { r: 8 }, { r: -6 }], 1900);
    puff(b, "♪", 200);
    puff(b, "♫", 800);
    setTimeout(() => stand(b, 480), 1700);
  },
  idol: (b) => {
    strike(b, { mic: true, L: 128, lean: -5, head: 8, legR: 10 }, 460);
    puff(b, "✦", 300);
    setTimeout(() => stand(b, 520), 1700);
  },
  lofi: (b) => {
    strike(b, { mic: true, head: 5, nod: 1 }, 800); // a sip
    setTimeout(() => stand(b, 900), 1900);
  },
  ninja: (b) => {
    puff(b, "●");
    puff(b, "●", 80);
    b.animate([{ opacity: 1 }, { opacity: 0, offset: 0.12 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], 1500);
    strike(b, { L: 98, R: 38, lean: -7, legL: 28 }, 900);
    setTimeout(() => stand(b, 520), 2100);
  },
  cat: (b) => {
    // Washes its face.
    strike(b, { lean: 3, head: 10, nod: 2 }, 420, SOFT, ["armR"]);
    bend(b, "armR", [{ r: 128 }, { r: 112 }, { r: 130 }, { r: 112 }, { r: 130 }, { r: -6 }], 2200);
    setTimeout(() => stand(b, 520), 1900);
  },
  ghost: (b) => {
    b.animate([{ opacity: 1 }, { opacity: 0.15, offset: 0.5 }, { opacity: 1 }], { duration: 2200, easing: "ease-in-out" });
    bend(b, "root", [{ y: -12, r: 5 }, { y: -8, r: -5 }, {}], 2400);
  },
};
