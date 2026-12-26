// Still backgrounds: painted once by the graphics chip in the colours of the cover, like the live ones (liveArt.ts), and then left alone.
// They cost nothing while they show, so each can take its time and have every dot of the screen.

import { PLACE_STILL_NAMES, PLACE_STILLS } from "./placeArt";

type Colour = readonly [light: number, rich: number, turn: number];

export const STILLS = {
  ...PLACE_STILLS,
  satin: {
    colours: [[5, 58, -20], [15, 60, -12], [32, 62, 0], [50, 66, 10], [66, 66, 22], [93, 44, 14], [40, 60, -36]],
    code: `
// Cloth that hangs from a corner: its folds spread out from there.
float drape(vec2 p) {
  vec2 q = p + .3 * (vec2(clouds(p * .9, 3), clouds(p * .9 + 9., 3)) - .5), d = q - vec2(1.25, 1.3);
  float a = atan(d.y, d.x) * 12., r = length(d);
  return (.5 * sin(a + 1.6 * sin(r * 2.1)) + .22 * sin(a * 1.9 + r * 3.1) + .06 * sin(a * 4.3 - r * 5.)) * (.3 + r) * .15;
}
vec3 scene(vec2 uv, vec2 p) {
  float h = drape(p), e = .004;
  vec3 n = normalize(vec3(h - drape(p + vec2(e, 0)), h - drape(p + vec2(0, e)), e * .8)), l = normalize(vec3(-.5, .55, .62));
  float lit = max(dot(n, l), 0.), shine = pow(max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), 18.);
  vec3 cloth = mix(C[2], C[6], smoothstep(.3, .75, clouds(p * .7 + 5., 3)) * .7);
  vec3 c = mix(mix(C[0], C[1], .6), cloth, smoothstep(.0, .8, lit)); c = mix(c, C[3], smoothstep(.55, 1., lit) * .6); c *= 1. - D * .14 * smoothstep(.75, .1, lit);
  c = lay(c, C[4], pow(max(dot(n, normalize(vec3(.8, -.3, .35))), 0.), 4.) * .16);
  return lay(c, C[5], shine * .42);
}`,
  },
  waves: {
    colours: [[5, 60, -24], [14, 64, -16], [30, 68, -4], [48, 72, 10], [64, 78, 26], [94, 50, 20], [38, 70, -54]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(C[1], C[0], uv.y);
  for (int i = 0; i < 9; i++) { // sheets, one before the other, each with its shadow on the one behind
    float f = float(i), top = 1.02 - f * .125 + .13 * sin(p.x * (1.5 + f * .11) + f * .75) + .045 * sin(p.x * 3.3 - f * 1.3);
    float d = (top - p.y) / sqrt(1. + pow(.2 * cos(p.x * 1.6 + f * .75), 2.));
    c *= 1. - (.55 - .3 * D) * exp(-max(-d, 0.) * 13.);
    vec3 lit = mix(mix(C[4], C[3], smoothstep(0., 5., f)), C[6], smoothstep(-.9, .9, p.x * .9 + sin(f * 1.1) * .7) * .75);
    vec3 sheet = mix(lit, mix(C[1], C[0], f / 12.), smoothstep(-.02, .3, d));
    sheet = lay(sheet, C[5], .3 * exp(-max(d, 0.) * 210.) * (.35 + .65 * smoothstep(.9, -.6, p.x)));
    c = mix(c, sheet, smoothstep(-.001, .001, d));
  }
  return c;
}`,
  },
  bloom: {
    colours: [[4, 56, -20], [12, 58, -14], [30, 62, -4], [50, 68, 8], [68, 72, 20], [95, 46, 16], [44, 66, -46]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec2 heart = p - vec2(.42, .16); float far = length(heart);
  vec3 c = mix(C[1], C[0], smoothstep(0., 1.1, far));
  for (int ring = 0; ring < 3; ring++) for (int i = 0; i < 13; i++) { // the petals, the outer ones first
    float f = float(i), k = float(ring), a = f * .4833 + k * .27, len = 1.25 - k * .36, wide = .235 - k * .05;
    vec2 q = vec2(dot(heart, vec2(cos(a), sin(a))), dot(heart, vec2(-sin(a), cos(a)))) / len;
    if (q.x < 0. || q.x > 1.) continue;
    q.y += .09 * sin(q.x * 2.6) * (hash(vec2(f, k)) - .35);
    float w = wide * pow(sin(3.1416 * pow(q.x, .72)), .75), side = q.y / max(w, .001), d = (w - abs(q.y)) * len;
    if (d < -.05) continue;
    float on = smoothstep(-.0012, .0012, d);
    c *= 1. - (.32 - .18 * D) * exp(-max(-d, 0.) * 40.) * (1. - on) * smoothstep(0., .15, q.x) * smoothstep(1., .85, q.x);
    vec3 petal = mix(mix(C[1], C[2], k * .4), mix(C[3], C[6], hash(vec2(f, k + 5.)) * .7), smoothstep(-.7, 1., side) * smoothstep(.0, .75, q.x));
    petal = mix(petal, C[4], .5 * smoothstep(.45, 1., q.x) * smoothstep(-.2, 1., side));
    petal *= 1. + .05 * (noise(vec2(side * 16., q.x * 2.5 + f)) - .5);
    petal = lay(petal, C[5], .22 * exp(-max(d, 0.) * 130.) * smoothstep(.1, .8, q.x));
    c = mix(c, petal, on * .93);
  }
  return lay(c, C[4], .3 * exp(-far * 9.));
}`,
  },
  marble: {
    colours: [[4, 48, -16], [10, 50, -12], [22, 52, -2], [38, 56, 8], [62, 70, 24], [90, 62, 26], [28, 56, -50]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec2 q = TURN * p * 1.3 + 3.; vec2 w = vec2(clouds(q, 5), clouds(q + 5.2, 5)) - .5; vec2 v = q + 1.5 * w;
  float a = clouds(v * 1.1, 6), b = clouds(v * 1.7 + 9., 5), s = dot(v, vec2(.75, 1.)) * 1.7 + b * 1.5;
  vec3 c = mix(C[0], C[2], smoothstep(.3, .72, a)); c = mix(c, C[6], smoothstep(.45, .72, b) * .6);
  c *= mix(.72, .9, D) + mix(.5, .12, D) * pow(.5 + .5 * sin(s * 5.), 2.); // layers in the stone
  c = lay(c, C[3], .16 * smoothstep(.5, .75, clouds(v * 5., 4)));
  float glow = .5 + .5 * sin(dot(p, vec2(5., 8.)) + b * 14.); // the metal catches the light in places
  vec2 u = q + 1.2 * (vec2(clouds(q, 2), clouds(q + 5.2, 2)) - .5); float r = dot(u, vec2(.9, .8)) * 1.5 + clouds(u * 1.4 + 9., 3) * 1.3 + .02 * noise(q * 22.);
  for (int i = 0; i < 2; i++) {
    float f = float(i), run = r * (.6 + f * .9) + f * .37, line = abs(fract(run) - .5) / max(fwidth(run) * R.y, .3), wide = .011 * pow(noise(q * 2.1 + 20. + f * 9.), 2.5) + .0009;
    float there = smoothstep(.32, .6, noise(q * 1.5 + 40. + f * 13.));
    c *= 1. - .3 * exp(-line * 40.) * there * (1. - D * .6);
    c = mix(c, mix(C[4] * (1. - D * .3), C[5], glow), smoothstep(wide + .002, wide, line) * there * (1. - f * .35));
  }
  return c;
}`,
  },
  smoke: {
    colours: [[3, 56, -20], [9, 58, -14], [26, 62, -4], [48, 72, 10], [66, 78, 30], [95, 44, 18], [44, 74, -58]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(C[1], C[0], smoothstep(.1, .95, length(p - vec2(.2, .5))));
  for (int k = 0; k < 3; k++) { // three veils, each made of many threads
    float f = float(k); vec2 q = (p - vec2(0, .5)) * (1.5 + f * .35) + vec2(f * 2.1, f * 1.3);
    for (int i = 1; i < 6; i++) { float n = float(i); q.x += .52 / n * sin(n * 1.7 * q.y + f * 2. + .6); q.y += .46 / n * cos(n * 1.45 * q.x + f * 3.1); }
    float s = q.y * 1.15 + q.x * .35, body = exp(-pow(sin(s * 1.6 + f) * 1.9, 2.)), thread = .5 + .5 * sin(s * 46. + q.x * 5.);
    vec3 ink = mix(mix(C[3], C[6], smoothstep(-.8, .9, sin(q.x * 1.2 + f * 2.))), C[4], body * body * .55);
    ink = mix(ink, ink * ink * .82, D);
    c = lay(c, ink, body * (.2 + .26 * pow(thread, 2.)) * (1. - f * .16) * (1. + D * .5));
    c = lay(c, C[5], .24 * pow(body, 7.) * pow(thread, 3.));
  }
  return c;
}`,
  },
  reeded: {
    colours: [[4, 60, -20], [14, 62, -12], [32, 68, 0], [52, 76, 14], [66, 84, 34], [96, 50, 24], [44, 74, -62]],
    code: `
vec3 far(vec2 p) { // the lights behind the glass
  vec3 c = mix(C[1], C[0], smoothstep(.1, 1., p.y));
  vec2 a = p - vec2(-.38, .3), b = p - vec2(.42, .72), d = p - vec2(.12, .02);
  c = lay(c, C[6], .85 * exp(-dot(b, b) * 6.)); c = lay(c, C[3], .8 * exp(-dot(d, d) * 5.)); c = mix(c, C[4], .95 * smoothstep(.36, .16, length(a)));
  return mix(c, C[5], .55 * smoothstep(.3, .0, length(a - vec2(-.04, .06))));
}
vec3 scene(vec2 uv, vec2 p) {
  float many = 17., x = p.x * many, u = fract(x) - .5; // round rods of glass, side by side
  float bend = u * abs(u) * 2.; vec3 c = far(vec2((floor(x) + .5) / many - bend * .62, p.y + .02 * u));
  c *= 1. - (.6 - .35 * D) * pow(abs(u) * 2., 5.);
  return lay(c, C[5], .1 * smoothstep(.09, .0, abs(u + .27)) + .035 * smoothstep(.05, 0., abs(u - .33)));
}`,
  },
  dunes: {
    colours: [[6, 50, -22], [16, 54, -14], [36, 58, -4], [54, 62, 6], [70, 64, 14], [92, 50, 18], [24, 50, -44]],
    code: `
vec3 scene(vec2 uv, vec2 p) { // sand from high above, late in the day: one side of every dune lies in the shade
  vec2 q = p + .16 * (vec2(clouds(p * 1.6 + 2., 3), clouds(p * 1.6 + 12., 3)) - .5);
  float s = q.y * 3.1 - q.x * .9 + .62 * sin(q.x * 2.3 + 1.) + .75 * clouds(q * 1.7 + 6., 3), id = floor(s), t = fract(s), crest = .66 + .1 * sin(q.x * 4. + id * 2.3);
  float up = clamp(t / crest, 0., 1.), down = clamp((t - crest) / (1. - crest), 0., 1.), shade = smoothstep(-.012, .012, t - crest);
  float ripple = sin((s * 34. + 7. * noise(q * vec2(5., 9.))) * 2.);
  vec3 sun = mix(C[2], C[4], pow(up, 1.5)); sun = mix(sun, C[3], .35 * noise(q * 4.)); sun *= 1. + .045 * ripple * smoothstep(0., .3, up) * (1. - .5 * D);
  sun = lay(sun, C[5], .2 * exp(-abs(t - crest) * 46.));
  vec3 dark = mix(mix(C[0], C[6], .55), C[2], pow(down, 1.6)); dark *= 1. + .02 * ripple;
  return mix(sun, dark, shade) * (.8 + .3 * smoothstep(1., -.6, p.x - p.y * .4));
}`,
  },
  aura: {
    colours: [[4, 60, -24], [13, 66, -14], [34, 74, 0], [54, 82, 16], [66, 86, 42], [95, 50, 24], [46, 76, -66]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec2 q = p + .24 * vec2(sin(p.y * 3.4 + 1.), cos(p.x * 2.7)) + .2 * (vec2(clouds(p * 1.1, 2), clouds(p * 1.1 + 7., 2)) - .5);
  vec3 c = mix(C[1], C[0], smoothstep(.0, 1., p.y));
  c = mix(c, C[6], .9 * exp(-pow(length((q - vec2(.55, .78)) * vec2(1., 1.5)) * 1.9, 2.)));
  c = mix(c, C[2], .9 * exp(-pow(length((q - vec2(-.55, .7)) * vec2(1.1, 1.2)) * 2.1, 2.)));
  c = mix(c, C[3], .95 * exp(-pow(length((q - vec2(-.15, .22)) * vec2(.8, 1.5)) * 2.2, 2.)));
  c = mix(c, C[4], .85 * exp(-pow(length((q - vec2(.28, .3)) * vec2(1.1, 1.5)) * 2.9, 2.)));
  return mix(c, C[5], .5 * exp(-pow(length((q - vec2(.1, .26)) * vec2(1., 2.1)) * 4.6, 2.)));
}`,
  },
} as const satisfies Record<string, { colours: readonly Colour[]; code: string }>;

export type StillId = keyof typeof STILLS;
export const STILL_NAMES: Record<StillId, string> = { ...PLACE_STILL_NAMES, satin: "Satin", waves: "Paper waves", bloom: "Bloom", marble: "Marble", smoke: "Smoke", reeded: "Ribbed glass", dunes: "Dunes", aura: "Aura" };
export const STILL_IDS = Object.keys(STILLS) as StillId[];
export const isStill = (id: string): id is StillId => id in STILLS;
