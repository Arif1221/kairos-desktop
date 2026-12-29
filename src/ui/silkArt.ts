// The backgrounds of the app and its player: soft cloth, smoke and light, drawn by the graphics chip in the colours of the cover.
// Nothing in them is sharp, so backdrop.tsx has them drawn small and stretches them: that's what keeps the app smooth. Pictures of places are for Zen (placeArt.ts).

type Colour = readonly [light: number, rich: number, turn: number];

/** `pace`: how fast its time goes, so that all of them move about as much. */
export const SILKS = {
  silk: {
    colours: [[7, 55, -26], [17, 60, -16], [32, 64, 0], [48, 68, 16], [62, 66, 30], [90, 40, 16], [40, 66, -50]],
    code: `
float fold(vec2 p) {
  float a = clouds(p * .7 + vec2(T * .035, 3.), 3), b = clouds(p * .9 + vec2(9., -T * .03), 3), s = p.x * .55 + p.y * 1.15 + a * 2.1;
  return .5 * sin(s * 2.6 + T * .12) + .24 * sin(s * 6.1 + b * 6. - T * .1) + .07 * sin(s * 14. + a * 12. + T * .16);
}
vec3 scene(vec2 uv, vec2 p) {
  p *= 1.25;
  float h = fold(p), e = .006;
  vec3 n = normalize(vec3(h - fold(p + vec2(e, 0)), h - fold(p + vec2(0, e)), e * 2.6)), l = normalize(vec3(-.55, .6, .58));
  float lit = max(dot(n, l), 0.), face = max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), shine = pow(face, 26.), edge = pow(1. - n.z, 2.);
  vec3 cloth = mix(C[2], C[3], smoothstep(.3, .7, clouds(p * .5 + T * .02, 3)));
  cloth = mix(cloth, C[6], smoothstep(.45, .8, clouds(p * .45 + 40. - T * .015, 3)) * .8);
  vec3 c = mix(C[0], cloth, smoothstep(0., .9, lit) * (.75 + .25 * h));
  c = mix(c, C[4], edge * .35 * lit); c *= 1. - D * .1 * smoothstep(.8, .15, lit); // by day the shade in the folds is all that shows them
  float back = max(dot(n, normalize(vec3(.7, -.45, .4))), 0.); // a cool light from the other side finds the folds the first one leaves dark
  c = lay(c, C[6], pow(back, 3.) * .3);
  return lay(lay(c, C[5], shine * (.46 + L * .3 + K * .12)), vec3(1), pow(face, 120.) * .5);
}`,
  },
  satin: {
    colours: [[5, 58, -20], [15, 60, -12], [32, 62, 0], [50, 66, 10], [66, 66, 22], [93, 44, 14], [40, 60, -36]],
    code: `
// Cloth that hangs from a corner: its folds spread out from there, and sway.
float drape(vec2 p) {
  vec2 q = p + .3 * (vec2(clouds(p * .9 + T * .03, 3), clouds(p * .9 + 9. - T * .025, 3)) - .5), d = q - vec2(1.25, 1.3);
  float a = atan(d.y, d.x) * 12. + .5 * sin(T * .11), r = length(d);
  return (.5 * sin(a + 1.6 * sin(r * 2.1 - T * .13)) + .22 * sin(a * 1.9 + r * 3.1 - T * .17) + .06 * sin(a * 4.3 - r * 5. + T * .2)) * (.3 + r) * .15;
}
vec3 scene(vec2 uv, vec2 p) {
  float h = drape(p), e = .004;
  vec3 n = normalize(vec3(h - drape(p + vec2(e, 0)), h - drape(p + vec2(0, e)), e * .8)), l = normalize(vec3(-.5, .55, .62));
  float lit = max(dot(n, l), 0.), face = max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), shine = pow(face, 18.);
  vec3 cloth = mix(C[2], C[6], smoothstep(.3, .75, clouds(p * .7 + 5., 3)) * .7);
  vec3 c = mix(mix(C[0], C[1], .6), cloth, smoothstep(.0, .8, lit)); c = mix(c, C[3], smoothstep(.55, 1., lit) * .6); c *= 1. - D * .14 * smoothstep(.75, .1, lit);
  c = lay(c, C[4], pow(max(dot(n, normalize(vec3(.8, -.3, .35))), 0.), 4.) * .16);
  return lay(lay(c, C[5], shine * (.4 + L * .24 + K * .1)), vec3(1), pow(face, 90.) * .5);
}`,
  },
  velvet: {
    colours: [[4, 60, -22], [13, 64, -14], [30, 68, 0], [46, 70, 12], [62, 70, 26], [90, 42, 16], [40, 68, -46]], pace: 2.4,
    code: `
float pile(vec2 p) { // few, deep folds, falling from the left
  float a = clouds(p * .55 + vec2(T * .025, 5.), 3), s = p.x * 1.05 - p.y * .6 + a * 1.7;
  return .5 * sin(s * 4.6 - T * .1) + .22 * sin(s * 9.4 + a * 6. + T * .08);
}
vec3 scene(vec2 uv, vec2 p) {
  float h = pile(p), e = .006;
  vec3 n = normalize(vec3(h - pile(p + vec2(e, 0)), h - pile(p + vec2(0, e)), e * 2.7)), l = normalize(vec3(.6, .5, .6));
  float lit = max(dot(n, l), 0.), face = max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), side = pow(1. - n.z, 1.6);
  vec3 cloth = mix(C[2], C[6], smoothstep(.35, .75, clouds(p * .5 + 20. + T * .015, 3)) * .75);
  vec3 c = mix(mix(C[0], C[1], .5), cloth, smoothstep(.05, .95, lit)); c *= 1. - D * .1 * smoothstep(.7, .1, lit);
  c = mix(c, C[4], side * lit * .7); // velvet shines where it turns away
  c = lay(c, C[3], pow(max(dot(n, normalize(vec3(-.8, -.2, .4))), 0.), 3.) * .22);
  return lay(lay(c, C[5], pow(face, 14.) * (.26 + L * .22 + K * .1)), vec3(1), pow(face, 80.) * .34);
}`,
  },
  drape: {
    colours: [[5, 58, -20], [15, 60, -12], [33, 64, 0], [50, 68, 12], [66, 68, 24], [94, 44, 14], [42, 64, -48]], pace: 2.7,
    code: `
float swag(vec2 p) { // cloth hung from both sides: its folds sag between, closer at the ends
  vec2 q = p + .22 * (vec2(clouds(p * .8 + T * .025, 3), clouds(p * .8 + 13. - T * .02, 3)) - .5);
  float x = q.x + .12, s = q.y - .55 * x * x + .1 * x, wide = 1. + .55 * x * x;
  return (.5 * sin(s * 8.5 * wide + .5 * sin(x * 2. + T * .1)) + .2 * sin(s * 17. * wide + x * 2.6 - T * .13)) * .13;
}
vec3 scene(vec2 uv, vec2 p) {
  float h = swag(p), e = .004;
  vec3 n = normalize(vec3(h - swag(p + vec2(e, 0)), h - swag(p + vec2(0, e)), e * .85)), l = normalize(vec3(-.35, .65, .62));
  float lit = max(dot(n, l), 0.), face = max(dot(n, normalize(l + vec3(0, 0, 1))), 0.);
  vec3 cloth = mix(C[2], C[6], smoothstep(.3, .75, clouds(p * .6 + 31., 3)) * .7);
  vec3 c = mix(mix(C[0], C[1], .6), cloth, smoothstep(.0, .85, lit)); c = mix(c, C[3], smoothstep(.55, 1., lit) * .55); c *= 1. - D * .12 * smoothstep(.75, .1, lit);
  c = lay(c, C[4], pow(max(dot(n, normalize(vec3(.6, -.6, .4))), 0.), 4.) * .16);
  float glow = .35 + .65 * smoothstep(.25, .7, clouds(p * .9 + 50. + T * .03, 2)); // the light doesn't reach every fold alike
  return lay(lay(c, C[5], pow(face, 18.) * glow * (.42 + L * .24 + K * .1)), vec3(1), pow(face, 90.) * glow * .5);
}`,
  },
  swirl: {
    colours: [[5, 58, -20], [14, 60, -12], [32, 64, 0], [50, 68, 12], [66, 68, 24], [94, 44, 14], [42, 64, -50]], pace: 2.8,
    code: `
float twist(vec2 p) { // satin turned round a point, low on the right
  vec2 q = p + .2 * (vec2(clouds(p * .8 + T * .025, 3), clouds(p * .8 + 21. - T * .02, 3)) - .5), d = q - vec2(.62, .16);
  float r = length(d) + .12, a = atan(d.y, d.x) * 3. + 5.2 * log(r) + T * .05;
  return (.5 * sin(a) + .2 * sin(a * 2. + r * 2.4 - T * .09) + .05 * sin(a * 4. - r * 5.)) * r * .34;
}
vec3 scene(vec2 uv, vec2 p) {
  float h = twist(p), e = .004;
  vec3 n = normalize(vec3(h - twist(p + vec2(e, 0)), h - twist(p + vec2(0, e)), e * .95)), l = normalize(vec3(-.5, .6, .62));
  float lit = max(dot(n, l), 0.), face = max(dot(n, normalize(l + vec3(0, 0, 1))), 0.);
  vec3 cloth = mix(C[2], C[6], smoothstep(.3, .75, clouds(p * .6 + 61., 3)) * .75);
  vec3 c = mix(mix(C[0], C[1], .6), cloth, smoothstep(.0, .85, lit)); c = mix(c, C[3], smoothstep(.55, 1., lit) * .55); c *= 1. - D * .12 * smoothstep(.75, .1, lit);
  c = lay(c, C[4], pow(max(dot(n, normalize(vec3(.7, -.5, .4))), 0.), 4.) * .18);
  float glow = .3 + .7 * smoothstep(.25, .7, clouds(p * .9 + 70. - T * .03, 2));
  return lay(lay(c, C[5], pow(face, 18.) * glow * (.42 + L * .24 + K * .1)), vec3(1), pow(face, 90.) * glow * .5);
}`,
  },
  smoke: {
    colours: [[3, 56, -20], [9, 58, -14], [26, 62, -4], [48, 72, 10], [66, 78, 30], [95, 44, 18], [44, 74, -58]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(C[1], C[0], smoothstep(.1, .95, length(p - vec2(.2, .5))));
  for (int k = 0; k < 3; k++) { // three veils that curl past each other
    float f = float(k); vec2 q = (p - vec2(0, .5)) * (1.5 + f * .35) + vec2(f * 2.1, f * 1.3);
    for (int i = 1; i < 6; i++) { float n = float(i); q.x += .52 / n * sin(n * 1.7 * q.y + f * 2. + .6 + T * (.05 + .012 * n)); q.y += .46 / n * cos(n * 1.45 * q.x + f * 3.1 - T * (.045 + .01 * n)); }
    float s = q.y * 1.15 + q.x * .35, body = exp(-pow(sin(s * 1.6 + f) * 1.9, 2.)), thread = .5 + .5 * sin(s * 24. + q.x * 5.);
    vec3 ink = mix(mix(C[3], C[6], smoothstep(-.8, .9, sin(q.x * 1.2 + f * 2.))), C[4], body * body * .55);
    ink = mix(ink, ink * ink * .82, D);
    c = lay(c, ink, body * (.22 + .2 * thread + L * .1) * (1. - f * .16) * (1. + D * .5));
    c = lay(c, mix(C[5], vec3(1), .4), .42 * pow(body, 7.) * pow(thread, 3.));
  }
  return c;
}`,
  },
  flow: {
    colours: [[4, 58, -20], [14, 62, -12], [33, 66, 0], [50, 70, 12], [66, 70, 24], [94, 44, 14], [42, 68, -52]], pace: 1.3,
    code: `
float sweep(vec2 p) { // long folds in an S, each lapping over the next: they rise slowly and drop at once
  float a = clouds(p * .6 + vec2(T * .02, 40.), 3), u = (p.y * 1.15 - p.x * .5 + .3 * sin(p.x * 1.7 + .9 + T * .05) + a * .55) * 11. - T * .08;
  return (.5 * sin(u + .85 * sin(u)) + .16 * sin(u * .47 + 2. - T * .05) + .1 * sin(u * 2.1 + p.x * 2.2 + T * .08)) * (.06 + .12 * smoothstep(.25, .7, clouds(p * .8 + 80., 2)));
}
vec3 scene(vec2 uv, vec2 p) {
  float h = sweep(p), e = .004;
  vec3 n = normalize(vec3(h - sweep(p + vec2(e, 0)), h - sweep(p + vec2(0, e)), e * .8)), l = normalize(vec3(-.4, .62, .66));
  float lit = max(dot(n, l), 0.), face = max(dot(n, normalize(l + vec3(0, 0, 1))), 0.);
  vec3 cloth = mix(C[2], C[6], smoothstep(-.7, .9, p.x + .6 * sin(p.y * 2.4 + T * .04)) * .85);
  vec3 c = mix(mix(C[0], C[1], .55), cloth, smoothstep(.0, .85, lit)); c = mix(c, C[3], smoothstep(.55, 1., lit) * .55); c *= 1. - D * .12 * smoothstep(.75, .1, lit);
  c = lay(c, C[4], pow(max(dot(n, normalize(vec3(.5, -.65, .4))), 0.), 4.) * .2);
  float glow = .3 + .7 * smoothstep(.25, .7, clouds(p * .9 + 90. + T * .03, 2));
  return lay(lay(c, C[5], pow(face, 22.) * glow * (.46 + L * .24 + K * .1)), vec3(1), pow(face, 110.) * glow * .6);
}`,
  },
  north: {
    colours: [[3, 58, -20], [9, 60, -12], [28, 72, -4], [50, 82, 8], [66, 84, 26], [94, 52, 16], [46, 78, -62]], pace: 2.4,
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(C[1], C[0], smoothstep(-.1, .9, p.y)); c = lay(c, C[2], .28 * exp(-pow((p.y - .3) * 2.2, 2.)));
  for (int i = 0; i < 3; i++) { // curtains of light, from the farthest to the nearest
    float f = float(i), x = p.x * (.9 + f * .12) + .16 * sin(p.y * 2.1 + f * 2. + T * .07) + f * 1.7;
    float foot = .52 - f * .2 + .15 * sin(x * 1.7 + T * .06 + f) + .07 * sin(x * 3.9 - T * .08 + f * 2.), h = p.y - foot, tall = 2.7 - f * .35 + .7 * sin(x * 2.3 - T * .05);
    float rays = .3 + .7 * smoothstep(.25, .7, clouds(vec2(x * 9. + .5 * sin(x * 3.), p.y * .35 + f * 5. + T * .05), 3)), wide = smoothstep(.15, .7, clouds(vec2(x * 1.5 + T * .03, f * 9.), 2));
    float on = smoothstep(-.05, .035, h) * exp(-max(h, 0.) * tall) * (.35 + .65 * wide) * rays;
    vec3 hue = mix(mix(mix(C[3], C[4], .4 * wide), C[5], D * .62), mix(C[6], C[5], D * .3), smoothstep(.04, .5, h + .12 * sin(x * 2. + f)));
    c = lay(c, hue, on * (1. + L * .2 + D * .35) * (1. - f * .1));
    c = lay(c, C[5], (.55 + D * .35) * exp(-pow((h - .02) * 20., 2.)) * wide * rays * (.8 + K * .3)); // the bright hem
  }
  return c;
}`,
  },
  liquid: {
    colours: [[5, 60, -20], [16, 64, -10], [34, 70, 0], [54, 76, 14], [70, 80, 30], [96, 46, 18], [44, 72, -56]],
    code: `
float pool(vec2 p) {
  vec2 q = p * 1.05;
  for (int i = 1; i < 5; i++) { float n = float(i); q += vec2(.55 / n * sin(n * 1.6 * q.y + T * .07 + n), .5 / n * cos(n * 1.4 * q.x - T * .06 + n * 2.)); }
  return .5 * sin(q.x * 1.5 + q.y) + .3 * sin(q.y * 2.2 - q.x * .7);
}
vec3 scene(vec2 uv, vec2 p) {
  float h = pool(p), e = .006;
  vec3 n = normalize(vec3(h - pool(p + vec2(e, 0)), h - pool(p + vec2(0, e)), e * 2.));
  float sky = .5 + .5 * sin(n.y * 3.8 + n.x * 2. + h * 1.4); // what it mirrors: bands of light and dark
  vec3 c = mix(mix(C[0], C[1], .5), mix(C[2], C[6], smoothstep(-.6, .7, n.x)), smoothstep(.1, .75, sky));
  c = mix(c, C[3], smoothstep(.62, .95, sky) * .75); c = mix(c, C[4], pow(1. - n.z, 3.) * .5);
  float a = max(dot(n, normalize(vec3(-.45, .6, .9))), 0.), b = max(dot(n, normalize(vec3(.7, -.35, .8))), 0.);
  c = lay(c, C[5], pow(a, 16.) * (.26 + L * .16) + pow(b, 24.) * .1);
  return lay(c, vec3(1), pow(a, 90.) * (.42 + K * .1));
}`,
  },
} as const satisfies Record<string, { colours: readonly Colour[]; code: string; pace?: number }>;

export type SilkId = keyof typeof SILKS;
export const SILK_NAMES: Record<SilkId, string> = { silk: "Silk", satin: "Satin", velvet: "Velvet", drape: "Drape", swirl: "Swirl", smoke: "Smoke", flow: "Flow", north: "Northern lights", liquid: "Liquid" };
export const SILK_IDS = Object.keys(SILK_NAMES) as SilkId[];
export const isSilk = (id: string): id is SilkId => id in SILKS;

type RGB = [number, number, number];
/** Its hue in degrees, how far from grey, and how light, both from 0 to 1. */
function look([r, g, b]: readonly number[]) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min, light = (max + min) / 2;
  const hue = !d ? 0 : 60 * (max * 255 === r ? ((g - b) / d / 255 + 6) % 6 : max * 255 === g ? (b - r) / d / 255 + 2 : (r - g) / d / 255 + 4);
  return { hue, grey: d, light };
}

/** The one to three colours a cover is made of, the strongest first. A grey one gives its grey. */
export function palette(px: ArrayLike<number>): RGB[] {
  const bins = Array.from({ length: 12 }, () => ({ w: 0, sum: [0, 0, 0] })), all = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) {
    const rgb: RGB = [px[i], px[i + 1], px[i + 2]], { hue, grey, light } = look(rgb), w = grey * (1 - Math.abs(light - 0.5));
    const bin = bins[Math.round(hue / 30) % 12];
    if (grey > 0.08) (bin.w += w), rgb.forEach((v, k) => (bin.sum[k] += v * w));
    rgb.forEach((v, k) => (all[k] += v));
  }
  const best = bins.map((b, at) => ({ ...b, at })).filter((b) => b.w > px.length / 400).sort((a, b) => b.w - a.w), out: typeof best = [];
  for (const b of best) if (out.length < 3 && b.w > best[0].w * 0.08 && out.every((o) => Math.min(Math.abs(o.at - b.at), 12 - Math.abs(o.at - b.at)) > 1)) out.push(b);
  return out.length ? out.map((b) => b.sum.map((v) => Math.round(v / b.w)) as RGB) : [all.map((v) => Math.round((v * 4) / px.length)) as RGB];
}

const FROM = [0, 0, 0, 0, 1, 0, 2]; // which of the album's colours each of the seven is made from
/** The seven colours of a silk, dyed with one to three of an album's: red, green and blue in turn, from 0 to 255. */
export function dye(slots: readonly Colour[], album: number[], day: boolean): string[] {
  const many = Math.floor(album.length / 3);
  return slots.map(([light, rich, turn], i) => {
    const own = FROM[i] < many, at = Math.min(FROM[i], many - 1) * 3, { hue, grey } = look(album.slice(at, at + 3));
    const full = Math.min(1, grey * 2.2); // a grey cover gives grey silk
    return `hsl(${(hue + (own ? 0.15 : 0.6) * turn + 360) % 360} ${Math.min(100, rich * full * 1.15)}% ${day ? 48 + light * 0.48 : light}%)`;
  });
}
