// Live wallpapers: smooth scenes that the graphics chip works out dot by dot, in the colours of the cover.

import { PLACE_HEAD, PLACE_NAMES, PLACE_STILLS, PLACES } from "./placeArt";
import { paint } from "./sceneArt";
import { isStill, STILLS, type StillId } from "./stillArt";

type G = OffscreenCanvasRenderingContext2D;
type Frame = (g: G, t: number, p: { level: number; kick: number }) => void;
type Colour = readonly [light: number, rich: number, turn: number];

// R: the size, T: seconds, L and K: how loud, and the beat, D: 1 in the light theme, C: the scene's colours, dark to light.
const HEAD = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T, L, K, D; uniform vec3 C[7]; out vec4 o;
// A loop whose length the driver can't know ahead isn't written out in full by it: that alone took seconds.
#define UPTO(n) (R.x > 0. ? n : 0)
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
const mat2 TURN = mat2(.8, .6, -.6, .8);
float clouds(vec2 p, int n) { float v = 0., a = .5; for (int i = 0; i < UPTO(n); i++) { v += a * noise(p); p = TURN * p * 2.03 + 17.; a *= .5; } return v; }
// Light on dark adds up; on the pale paper of the light theme it has to tint instead.
vec3 lay(vec3 under, vec3 c, float a) { return mix(under + c * a, mix(under, c, clamp(a, 0., 1.)), D); }
float stars(vec2 p, float size, float few) {
  vec2 i = floor(p), f = fract(p) - .5, h = hash2(i);
  if (h.x < few) return 0.;
  float d = length(f - (h - .5) * vec2(0., .6) - vec2(hash(i + 9.) - .5, 0.) * .6);
  return smoothstep(size, 0., d) * (.45 + .55 * sin(T * (.6 + h.y * 2.) + h.y * 60.)) * (.4 + .6 * h.y);
}
`;
const TAIL = `
void main() {
  vec2 uv = gl_FragCoord.xy / R, p = vec2((uv.x - .5) * R.x / R.y, uv.y);
  vec2 v = uv - .5; // the corners a little darker
  o = vec4(look(uv, p) * (1. - (1. - D) * .55 * smoothstep(.12, .56, dot(v, v))) + (hash(gl_FragCoord.xy) - .5) / 160., 1); // the grain hides the steps in soft colours
}`;
// A still one is painted once, so every dot can be worked out four times, for smooth edges.
const ONCE = `
void main() {
  vec3 c = vec3(0); vec2 v = gl_FragCoord.xy / R - .5;
  for (int i = 0; i < 4; i++) { vec2 uv = (gl_FragCoord.xy + vec2(i % 2, i / 2) * .5 - .25) / R; c += look(uv, vec2((uv.x - .5) * R.x / R.y, uv.y)) * .25; }
  o = vec4(c * (1. - (1. - D) * .4 * smoothstep(.12, .56, dot(v, v))) + (hash(gl_FragCoord.xy) - .5) / 110., 1);
}`;

// A sheet: what doesn't move in a scene, painted once and see-through where the rest shows.
const SHEET = `
void main() {
  vec4 all = vec4(0);
  for (int i = 0; i < 4; i++) { vec2 uv = (gl_FragCoord.xy + vec2(i % 2, i / 2) * .5 - .25) / R; vec4 c = sheet(N, uv, vec2((uv.x - .5) * R.x / R.y, uv.y)); all += vec4(clamp(c.rgb, 0., 1.) * c.a, c.a) * .25; }
  o = all;
}`;
// Places keep their own colours, so the light theme gets them paler.
const LOOK = `
vec3 look(vec2 uv, vec2 p) {
  vec3 c = scene(uv, p);
#ifdef PLACE
  c = clamp(c, 0., 1.); c = mix(c, mix(sqrt(c), vec3(1), .5), D);
#endif
  return c;
}`;

const LIVE = {
  ...PLACES,
  silk: {
    colours: [[7, 55, -26], [17, 60, -16], [32, 64, 0], [48, 68, 16], [62, 66, 30], [90, 40, 16], [40, 66, -50]],
    code: `
float fold(vec2 p) {
  float a = clouds(p * .7 + vec2(T * .035, 3.), 3), b = clouds(p * .9 + vec2(9., -T * .03), 3), s = p.x * .55 + p.y * 1.15 + a * 2.1;
  return .5 * sin(s * 2.6 + T * .12) + .24 * sin(s * 6.1 + b * 6. - T * .1) + .07 * sin(s * 14. + a * 12. + T * .16) + .012 * sin(s * 47. + b * 30.);
}
vec3 scene(vec2 uv, vec2 p) {
  p *= 1.25;
  float h = fold(p), e = .006;
  vec3 n = normalize(vec3(h - fold(p + vec2(e, 0)), h - fold(p + vec2(0, e)), e * 2.6)), l = normalize(vec3(-.55, .6, .58));
  float lit = max(dot(n, l), 0.), shine = pow(max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), 26.), edge = pow(1. - n.z, 2.);
  float where = clouds(p * .5 + T * .02, 3);
  vec3 cloth = mix(C[2], C[3], smoothstep(.3, .7, where));
  cloth = mix(cloth, C[6], smoothstep(.45, .8, clouds(p * .45 + 40. - T * .015, 3)) * .8);
  vec3 c = mix(C[0], cloth, smoothstep(0., .9, lit) * (.75 + .25 * h));
  c = mix(c, C[4], edge * .35 * lit);
  float back = max(dot(n, normalize(vec3(.7, -.45, .4))), 0.); // a cool light from the other side finds the folds the first one leaves dark
  c = lay(c, C[6], pow(back, 3.) * .3);
  c *= 1. + (.022 * sin(dot(p, vec2(620., 300.))) + .05 * noise(p * 240.)) * lit * (1. - D * .6); // the weave
  return lay(c, C[5], shine * (.42 + L * .3 + K * .12));
}`,
  },
  aurora: {
    colours: [[4, 60, -20], [11, 60, -10], [24, 56, 6], [58, 78, 46], [50, 76, -60], [92, 40, 10], [8, 46, -10]],
    code: `
const float SHORE = .25;
float fir(vec2 p, float at, float high, float seed) {
  float y = p.y / high; if (y < 0. || y > 1.) return 0.;
  float tier = fract(y * 7.), wide = (1. - y) * .25 * (.42 + .75 * (1. - tier)) + .006 + (noise(vec2(p.x * 90. + seed, p.y * 160.)) - .5) * .05 * (1. - y);
  return smoothstep(.012, -.008, abs(p.x - at + .004 * y * sin(T * .6 + seed)) / high - wide);
}
float woods(vec2 p) { // close by, at both sides
  float side = R.x / R.y * .5, a = 0.;
  for (int i = 0; i < 5; i++) { float f = float(i), h = hash(vec2(f, 3.)); a = max(a, max(fir(p, -side + f * .085 + h * .03, .62 - f * .115 + h * .06, f), fir(p, side - f * .075 - h * .04, .5 - f * .085 + h * .08, f + 9.))); }
  return a;
}
float peaks(float x, float seed) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * (1. - abs(noise(vec2(x, seed)) * 2. - 1.)); x = x * 2.1 + 3.7; a *= .46; } return v; }
vec3 sky(vec2 p) {
  vec3 c = mix(C[2], C[1], smoothstep(SHORE, .6, p.y)); c = mix(c, C[0], smoothstep(.5, 1., p.y));
  c = lay(c, C[5], stars(p * 46., .11, .72) + stars(p * 24. + 7., .07, .8));
  for (int i = 0; i < 3; i++) {
    float f = float(i), x = p.x * (1.1 + f * .25) + f * 2.7;
    float low = .47 + f * .085 + .075 * sin(x * 2.1 + T * .13 + f * 2.) + .22 * (clouds(vec2(x * 1.3, T * .05 + f * 7.), 3) - .45), d = p.y - low;
    float ray = noise(vec2(x * 22. + 4. * noise(vec2(x * 3., T * .16)), T * .3 + f * 9.)) * .6 + noise(vec2(x * 60., T * .5 + f)) * .4;
    float high = .13 + .3 * noise(vec2(x * 2.6, T * .1 + f * 3.)) + L * .08;
    float a = smoothstep(-.03, .02, d) * exp(-max(d, 0.) / high * 1.9) * (.3 + .9 * ray) * (.25 + 1.1 * smoothstep(.2, .8, noise(vec2(x * 1.4, T * .07 + f * 5.))));
    c = lay(c, mix(C[4], C[3], smoothstep(.25, 1.1, d / high)), a * (.72 - f * .1 + K * .12));
  }
  // Rows of mountains, each darker than the one behind it, with mist at their feet.
  for (int i = 0; i < 3; i++) {
    float f = float(i), top = SHORE + (.2 - f * .065) * peaks(p.x * (1.1 + f * .6) + 4. + f * 9., 2. + f * 3.) * (.45 + .75 * noise(vec2(p.x * 1.3 + f * 5., 9.))) + (i == 2 ? .006 * noise(vec2(p.x * 170., 1.)) : 0.);
    vec3 rock = mix(mix(C[2], C[3], .12), C[6], f * .5);
    c = mix(c, mix(rock, mix(C[2], C[3], .22), smoothstep(.09, 0., p.y - SHORE) * (.55 - f * .22)), smoothstep(top + .0015, top - .0015, p.y));
  }
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  float d = SHORE - p.y, ripple = noise(vec2(p.x * 9. / (d + .12), (1. / (d + .06)) * 3. + T * .5)) - .5;
  vec3 c = p.y > SHORE ? sky(p) : sky(vec2(p.x + ripple * .05 * d, SHORE + d * 1.5 + ripple * .11 * (d + .04)));
  if (p.y <= SHORE) c = mix(c, C[1], .12 + d * .7) + (1. - D) * C[4] * .16 * smoothstep(.016, 0., d) + (1. - D) * C[4] * .1 * smoothstep(.62, .9, noise(vec2(p.x * 26., d * 190. + T * .8))) * (1. - d * 3.);
  return mix(c, C[0] * mix(.55, .9, D), woods(p) * (1. - D * .4));
}`,
  },
  ocean: {
    colours: [[4, 62, -16], [12, 60, -8], [26, 56, 4], [46, 58, 20], [68, 60, 30], [94, 50, 24], [7, 66, -20]],
    code: `
const float HOR = .5; const vec2 MOON = vec2(.36, .74);
vec3 sky(vec2 p, float soft) {
  float y = clamp((p.y - HOR) / (1. - HOR), 0., 1.), d = length(p - MOON);
  vec3 c = mix(C[3], C[2], smoothstep(0., .3, y)); c = mix(c, C[1], smoothstep(.2, .65, y)); c = mix(c, C[0], smoothstep(.6, 1.1, y));
  c = lay(c, C[4], .5 * exp(-d * 5.) + .25 * exp(-d * 16.));
  c = lay(c, C[5], stars(p * 40., .09, .8) * smoothstep(.1, .4, d) * (1. - soft));
  float m = smoothstep(.066 + soft * .05, .062 - soft * .05, d);
  c = mix(c, C[5] * (.82 + .22 * clouds(p * 26., 3)), m);
  vec2 q = vec2(p.x * 1.3 + T * .012, p.y * 5. - T * .003);
  float v = smoothstep(.42, .8, clouds(q + clouds(q * 1.7, 3) * .6, 5)) * smoothstep(1.02, .6, p.y);
  c = mix(c, mix(C[2], C[4], .25 + .75 * exp(-d * 3.4)), v * .72);
  // An island far out, with a lighthouse that turns.
  float x = p.x + .52, top = HOR + .034 * exp(-pow(x * 6., 2.)) * (.7 + .6 * noise(vec2(p.x * 26., 2.))) + .016 * exp(-pow((x + .13) * 9., 2.));
  c = mix(c, mix(C[1], C[2], .45), smoothstep(top + .0015, top - .0015, p.y));
  vec2 l = p - vec2(-.463, HOR + .052); c = mix(c, C[0], step(abs(l.x), .0022) * step(l.y, 0.) * step(HOR, p.y));
  float turn = pow(max(sin(T * .8), 0.), 24.);
  c = lay(c, vec3(1., .82, .5), (.0009 / (length(l) + .0012)) * (.35 + turn) + turn * .1 * exp(-abs(l.y) * 130.) * exp(-abs(l.x) * 3.));
  return c;
}
float swell(vec2 p) {
  float v = 0., a = .5; vec2 way = vec2(.8, .6);
  for (int i = 0; i < 5; i++) { float s = dot(p, way) + T * (.55 + float(i) * .22); v += a * (1. - abs(sin(s + noise(p * .7 + float(i) * 3.) * 2.4))); p = p * 1.75 + 5.; way = TURN * way; a *= .5; }
  return v;
}
vec3 scene(vec2 uv, vec2 p) {
  if (p.y > HOR) return sky(p, 0.);
  float d = HOR - p.y, far = .32 / (d + .012), e = .012 + far * .012;
  vec2 q = vec2(p.x * far * 9., far * 9. + 2.); q += (vec2(noise(q * .35 + T * .05), noise(q * .35 + 9.)) - .5) * 3.;
  float h = swell(q), gx = (swell(q + vec2(e, 0)) - h) / e, gy = (swell(q + vec2(0, e)) - h) / e, calm = .62 / (1. + far * .32);
  vec2 g = vec2(gx, gy) * calm;
  float skim = pow(1. - clamp(d * 1.7, 0., 1.), 3.);
  vec3 back = sky(vec2(p.x + g.x * .16, HOR + .02 + d * .8 + abs(g.y) * .13), 1.);
  vec3 c = mix(mix(C[6], C[1], h * .8), back, .2 + .62 * skim + .22 * clamp(g.y, 0., 1.));
  float path = exp(-pow((p.x - MOON.x) / (.05 + d * .42), 2.)), glint = smoothstep(.25, .95, h * (.62 + .6 * noise(q * vec2(5., 2.) + T)) + g.y * .22);
  c = lay(c, C[5], path * glint * (.5 + L * .4 + K * .15));
  c = lay(c, C[4], path * .12);
  c = lay(c, C[3], .16 * smoothstep(.72, 1., h) * (1. - skim)); // the crests
  c = mix(c, C[3], exp(-d * 60.) * .55);
  return lay(c, vec3(1., .74, .42), .5 * exp(-d * 26.) * smoothstep(.012, 0., abs(p.x + .463 + (noise(vec2(T, d * 90.)) - .5) * .02)));
}`,
  },
  nebula: {
    colours: [[3, 60, -16], [13, 66, -40], [34, 72, -20], [54, 78, 16], [66, 80, 56], [95, 40, 10], [40, 74, -76]],
    code: `
vec3 scene(vec2 uv, vec2 p) {
  p.y -= .5; float a = T * .006, ca = cos(a), sa = sin(a);
  vec2 q = mat2(ca, sa, -sa, ca) * p * 1.7 + vec2(4.2, 1.7);
  vec2 w = vec2(clouds(q + T * .012, 3), clouds(q + vec2(5.2, 1.3) - T * .009, 3));
  vec2 v = vec2(clouds(q + 2.6 * w + vec2(1.7, 9.2), 4), clouds(q + 2.6 * w + vec2(8.3, 2.8) + T * .01, 4));
  float gas = clouds(q + 2.2 * v, 5), band = exp(-pow(dot(p, vec2(-.42, .9)) * 1.9 + (w.x - .5) * 1.1, 2.));
  float body = smoothstep(.22, .92, gas) * (.14 + band * .9); body = min(body, .8);
  vec3 c = mix(C[0], C[1], .35 + band * .5);
  c = lay(c, mix(C[2], C[6], smoothstep(.35, .7, v.y)), body * .8);
  c = lay(c, mix(C[3], C[4], smoothstep(.35, .65, w.y)), pow(body, 2.4) * (.8 + L * .4));
  c = lay(c, C[5], pow(body, 6.) * .3);
  vec2 heart = p - vec2(.18, .02); c = lay(c, mix(C[4], C[5], .5), (.3 + L * .2) * exp(-dot(heart, heart) * 16.) * (.35 + gas)); // where stars are born
  float dust = smoothstep(.5, .72, clouds(q * 1.8 + 2.4 * w + 30., 4)) * band;
  c = mix(c, C[0], dust * .72 * (1. - D * .5));
  float s = stars(p * 60. + T * .02, .1, .62) * .7 + stars(p * 32. + 11. + T * .015, .075, .74) + stars(p * 90. + 31., .14, .5) * .4 * (.3 + band);
  c = lay(c, mix(mix(C[5], C[4], hash(floor(p * 32.)) * .5), vec3(1., .78, .58), step(.72, hash(floor(p * 60. + T * .02))) * .6), s * (1. - dust * .7));
  for (int i = 0; i < 6; i++) { // a few near ones with rays
    vec2 h = hash2(vec2(float(i) * 3.7, 8.)), d = p - (h - .5) * vec2(R.x / R.y, 1.) * .95;
    float r = length(d), on = .7 + .3 * sin(T * (.5 + h.x) + h.y * 40.) + K * .3;
    c = lay(c, C[5], on * (.0011 / (r + .0016) * smoothstep(.16, 0., r) + .35 * exp(-abs(d.x) * 420.) * exp(-abs(d.y) * 38.) + .35 * exp(-abs(d.y) * 420.) * exp(-abs(d.x) * 38.)));
  }
  return c;
}`,
  },
  glass: {
    colours: [[5, 56, -20], [12, 56, -10], [22, 56, 4], [40, 64, 20], [60, 74, 34], [92, 40, 20], [54, 74, -60]],
    code: `
// The street far behind the glass, out of focus.
vec3 street(vec2 p, float sharp) {
  vec3 c = mix(C[2], C[0], smoothstep(.1, .95, p.y)); c = lay(c, C[3], .34 * exp(-pow((p.y - .34) * 3.4, 2.)));
  for (int i = 0; i < 4; i++) {
    float f = float(i), many = 2.6 + f * 2.1; vec2 q = p * many + vec2(f * 13.1 + (i == 1 ? T * .07 : i == 3 ? -T * .1 : 0.), f * 5.3), id = floor(q), h = hash2(id + f * 31.);
    float high = (id.y + .5 - f * 5.3) / many, r = .2 + .2 * h.y;
    if (h.x < .4 + smoothstep(.36, .8, high) * .6 + smoothstep(.24, .1, high) * .5) continue;
    float d = length(fract(q) - (r + (1. - 2. * r) * hash2(id + 7.))), soft = mix(.09, .03, sharp);
    float disc = smoothstep(r, r - soft, d) * (.62 + .38 * smoothstep(r * .5, r, d)), kind = hash(id + 3.);
    vec3 lamp = kind < .42 ? vec3(1., .72, .36) : kind < .62 ? vec3(1., .42, .34) : kind < .82 ? C[4] : C[6];
    c = lay(c, lamp, disc * (.2 + .32 * h.x) * (.85 + .15 * sin(T * .7 + h.y * 50.)) * (1. + L * .35) * (1. - f * .1));
  }
  float low = smoothstep(.3, .0, p.y); // the wet street: every light drawn out downwards
  for (int i = 0; i < 2; i++) {
    float many = 9. + float(i) * 8., x = p.x * many + float(i) * 4.3, id = floor(x), h = hash(vec2(id, float(i) + 40.)); if (h < .45) continue;
    float line = smoothstep(.46, .1, abs(fract(x) - .5)) * low * (.55 + .45 * noise(vec2(id, p.y * 34. - T * .4)));
    c = lay(c, h < .7 ? vec3(1., .7, .36) : h < .85 ? C[4] : C[6], line * .26 * (1. + L * .4));
  }
  return c;
}
// Water on the glass: which way it bends the light (xy), and how much water there is (z).
vec3 beads(vec2 p, float many, float seed) {
  vec2 q = p * many, id = floor(q), h = hash2(id + seed), at = fract(q) - .5 - (h - .5) * .8;
  float life = fract(T * .03 * (.5 + h.x) + h.y), r = (.05 + .17 * h.x * h.x) * smoothstep(0., .1, life) * smoothstep(1., .75, life), d = length(at * vec2(1., .88));
  return hash(id + seed + 5.) < .58 ? vec3(0) : vec3(at / max(r, .01), 1.) * smoothstep(r, r * .72, d);
}
vec3 runner(vec2 p, float many, float seed) {
  float col = floor(p.x * many), h = hash(vec2(col, seed)), h2 = hash(vec2(col, seed + 9.));
  float x = (fract(p.x * many) - .5) - (h - .5) * .5 - .1 * sin(p.y * 17. + h * 30.) * h2;
  float go = T * (.035 + .05 * h2) + h * 9., turn = fract(go), y = 1.15 - 1.4 * (turn + .035 * sin(turn * 40.)), dy = (p.y - y) * many;
  if (h2 < .3) return vec3(0);
  float r = .13 + .09 * h, d = length(vec2(x, dy * (dy > 0. ? .62 : .95)));
  vec3 w = vec3(vec2(x, dy * .8) / r, 1.) * smoothstep(r, r * .75, d);
  float up = clamp(dy / (many * .55), 0., 1.), tr = r * .62 * (1. - up); // the trail breaks up into beads
  if (dy > 0. && up < 1.) {
    float cell = fract(p.y * many * 2.2) - .5, b = length(vec2(x, cell * .42)), rr = tr * (.55 + .6 * hash(vec2(col, floor(p.y * many * 2.2))));
    w += vec3(vec2(x, cell * .42) / max(rr, .01), 1.) * smoothstep(rr, rr * .6, b) * (1. - w.z);
    w.z = max(w.z, .35 * smoothstep(r * .8, 0., abs(x)) * (1. - up));
  }
  return w;
}
vec3 scene(vec2 uv, vec2 p) {
  vec3 w = runner(p, 7., 1.); if (w.z < .5) w += runner(p + 3.3, 11., 4.) * (1. - w.z); if (w.z < .5) w += beads(p, 15., 2.) * (1. - w.z); if (w.z < .5) w += beads(p + 1.7, 30., 8.) * (1. - w.z);
  float wet = clamp(w.z, 0., 1.); vec2 n = clamp(w.xy, -1., 1.);
  vec3 fog = mix(street(p, 0.), C[2], .22 + .1 * clouds(p * 3., 3));
  vec3 c = mix(fog, street(p - n * .16, 1.) * (1.15 - .3 * dot(n, n)) + C[3] * .12 * (1. - D), wet);
  float glint = smoothstep(.45, .1, length(n - vec2(-.42, .5))) * step(.6, wet);
  return lay(c, C[5], glint * .5);
}`,
  },
  snow: {
    colours: [[5, 52, -14], [13, 50, -6], [34, 44, 4], [7, 40, -10], [52, 34, 0], [95, 30, 6], [22, 44, -4]],
    code: `
float hill(float x, float f) { return noise(vec2(x * 1.4 + f * 7., f * 3.)) * .7 + noise(vec2(x * 3.7 + f * 11., 5.)) * .3; }
// Firs along a hill: how much tree there is (x), and how much of that is snow (y).
vec2 firs(vec2 p, float f, float many, float tall, float base, float rise) {
  vec2 all = vec2(0);
  for (int j = -1; j <= 1; j++) {
    float id = floor(p.x * many) + float(j), h = hash(vec2(id, f)), h2 = hash(vec2(id, f + 4.));
    float at = (id + .5 + (h2 - .5) * .7) / many;
    if (h < .45 || abs(at + .05) < f * .31) continue; // the near ones stand at the sides, and leave the middle open
    float high = tall * (.5 + .65 * h2), y = (p.y - base - rise * hill(at, f) + .012) / high;
    if (y < 0. || y > 1.) continue;
    float x = (p.x - at) / high - .012 * y * sin(T * .7 + h * 30.), tier = fract(y * (5. + 3. * h));
    float wide = (1. - y) * .27 * (.5 + .7 * (1. - tier)) + .004 + (noise(p * many * 12.) - .5) * .07 * (1. - y), d = abs(x) - wide;
    float a = smoothstep(.014, -.008, d);
    all = mix(all, vec2(1, smoothstep(-.085, -.015, d + .03 * noise(p * many * 9.)) * smoothstep(.95, .25, tier) + smoothstep(.9, 1., y)), a);
  }
  return all;
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 moon = vec2(.4, .8); float m = length(p - moon);
  vec3 c = mix(C[2], C[1], smoothstep(.3, .66, p.y)); c = mix(c, C[0], smoothstep(.55, 1.05, p.y));
  c = lay(c, C[4], .55 * exp(-m * 5.5)); c = mix(c, C[5], smoothstep(.05, .046, m) * (m < .05 ? .8 + .22 * clouds(p * 34., 3) : 1.));
  if (p.y > .32) c = mix(c, C[4], .3 * smoothstep(.45, .85, clouds(vec2(p.x * 1.1 + T * .008, p.y * 3.2), 4)) * smoothstep(1., .5, p.y));
  if (p.y > .32 && p.y < .62) for (int i = 0; i < 2; i++) { // mountains a long way off
    float f = float(i), v = 0., a = .5, x = p.x * (1.5 + f) + 3. + f * 7.; for (int k = 0; k < 5; k++) { v += a * (1. - abs(noise(vec2(x, f * 5. + 2.)) * 2. - 1.)); x = x * 2.1 + 3.7; a *= .46; }
    float top = .4 + (.2 - f * .06) * v * (.5 + .6 * noise(vec2(p.x * 1.6 + f * 3., 4.))), h = top - p.y;
    c = mix(c, mix(mix(C[2], C[4], .2 + .35 * smoothstep(.05, 0., h - .03 * noise(vec2(p.x * 60., p.y * 24.)))), C[2], smoothstep(0., .2, h) * .6), smoothstep(top + .002, top - .002, p.y) * (.55 + f * .25));
  }
  float hut = 0.; vec2 q = vec2(9);
  if (p.y < .78) for (int i = 0; i < 3; i++) { // nothing but sky above
    float f = float(i), base = .33 - f * .15, rise = .13 + f * .02, top = base + rise * hill(p.x, f), near = f * .5;
    vec2 t = firs(p, f, 15. - f * 5.2, .13 + f * .1, base, rise);
    c = mix(c, mix(mix(C[2], C[3], .45 + near * .55), mix(C[4], C[5], .25 + near * .5), clamp(t.y, 0., 1.) * .85), t.x);
    float on = smoothstep(top + .002, top - .002, p.y), deep = top - p.y;
    vec3 snow = mix(C[5], C[4], clamp(.2 + deep * 3.4 + (noise(vec2(p.x * 5. + f * 9., p.y * 16.)) - .5) * .5 - near * .1, 0., 1.));
    snow = mix(snow, C[6], clamp(deep * 2.2 - .12, 0., .62)); // blue shadows in the hollows
    float path = -.42 + .3 * deep + .5 * deep * deep + (i == 2 ? .33 : 0.) + .02 * sin(deep * 40.);
    if (i > 0) snow = mix(snow, C[6], .5 * smoothstep(.012 + deep * .05, 0., abs(p.x - path)) * (.6 + .4 * sin(deep * 260. / (1. + deep * 6.)))); // someone walked home
    c = mix(c, mix(snow, C[2], .4 - near * .4), on);
    if (on > 0.) c = lay(c, vec3(1), on * step(.985, hash(floor(p * 260.))) * pow(max(sin(T * 1.3 + hash(floor(p * 260.) + 3.) * 60.), 0.), 6.) * .7 * smoothstep(.0, .05, deep));
    c = mix(c, C[4], .3 * exp(-abs(deep) * 26.) * (1. - near));
    if (i == 1) {
      q = (p - vec2(-.42, base + rise * hill(-.42, f) - .008)) / .088;
      float wall = step(abs(q.x), .62) * step(-.1, q.y) * step(q.y, .56), roof = step(abs(q.x), .86 * (1.12 - q.y) / .6) * step(.5, q.y), chimney = step(abs(q.x - .36), .09) * step(.6, q.y) * step(q.y, 1.2);
      c = mix(c, C[3], max(wall, chimney)); c = mix(c, C[5], max(roof, step(abs(q.x - .36), .12) * step(1.16, q.y) * step(q.y, 1.25)));
      hut = step(abs(abs(q.x) - .3), .13) * step(abs(q.y - .26), .13) * (1. - .75 * step(abs(abs(q.x) - .3), .015)) * (1. - .75 * step(abs(q.y - .26), .015));
      float up = q.y - 1.25, drift = .36 + up * .22 + .22 * up * (noise(vec2(up * 1.1 - T * .35, 3.)) - .4), thick = .1 + up * .13;
      c = mix(c, C[4], step(0., up) * smoothstep(3.4, 0., up) * smoothstep(thick, 0., abs(q.x - drift)) * (.3 + .4 * noise(vec2(q.x * 3., up * 2. - T * .6))));
    }
  }
  c = mix(c, dot(c, vec3(.3, .6, .1)) * vec3(.7, .96, 1.36), .72); // cold, whatever the cover's colour is
  c = mix(c, vec3(1., .76, .38), hut * step(.0, q.y));
  c = lay(c, vec3(1., .62, .28), (.5 + L * .25) * exp(-length((q - vec2(0, .1)) * vec2(.8, 1.1)) * 1.5) * (1. - hut));
  for (int i = 0; i < 4; i++) { // the snow, from far and small to near and soft. Few flakes: words lie over it
    float f = float(i), many = 15. - f * 2.9; vec2 s = p * many + vec2(T * .1 + sin(T * .21 + f) * .3 + f * 9., T * (.42 + f * .05)), id = floor(s), h = hash2(id + f * 17.);
    if (h.x < .7) continue;
    float r = (.03 + .04 * h.y) * (1. + f * .2), d = length(fract(s) - .5 - (h - .5) * .5 - .1 * vec2(sin(T * (.7 + h.x) + h.y * 40.), 0));
    c = lay(c, vec3(1), smoothstep(r, r * (.4 - f * .1), d) * (.25 + .35 * h.y) * (1. + K * .25));
  }
  return c;
}`,
  },
} as const satisfies Record<string, { colours: readonly Colour[]; code: string; sheets?: number }>;

export type LiveId = keyof typeof LIVE;
export const LIVE_NAMES: Record<LiveId, string> = { ...PLACE_NAMES, silk: "Silk", aurora: "Northern sky", ocean: "Moonlit sea", nebula: "Nebula", glass: "Rain on glass", snow: "Winter night" };
export const LIVE_IDS = Object.keys(LIVE) as LiveId[];
export const isLive = (id: string): id is LiveId => id in LIVE;

/** "hsl(20 50% 40% / 1)" as red, green and blue from 0 to 1. */
export function rgbOf(hsl: string): number[] {
  const [h, s, l] = hsl.match(/[\d.]+/g)!.map(Number), a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
}

let gl: WebGL2RenderingContext | null = null;
const shader = (id: LiveId | StillId): { colours: readonly Colour[]; code: string; sheets?: number } => (isStill(id) ? STILLS[id] : LIVE[id]);
const made = new Map<string, WebGLProgram>();
let sheets: WebGLTexture[] = [], owner: object | null = null; // the sheets of the scene that's shown
/** The graphics chip, asked for again when it was lost (a driver that restarted). */
function chip() {
  if (gl && !gl.isContextLost()) return gl;
  made.clear();
  (sheets = []), (owner = null);
  return (gl = new OffscreenCanvas(1, 1).getContext("webgl2", { alpha: false, antialias: false, depth: false }));
}
function program(gl: WebGL2RenderingContext, id: LiveId | StillId, sheet = -1) {
  const old = made.get(id + sheet);
  if (old) return old;
  const all = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }"], [gl.FRAGMENT_SHADER, HEAD + (id in PLACES || id in PLACE_STILLS ? "#define PLACE\n" + PLACE_HEAD : "") + shader(id).code + (sheet >= 0 ? `const int N = ${sheet};` + SHEET : LOOK + (isStill(id) ? ONCE : TAIL))]] as const) {
    const part = gl.createShader(kind)!;
    gl.shaderSource(part, code);
    gl.compileShader(part);
    gl.attachShader(all, part);
  }
  gl.linkProgram(all);
  made.set(id + sheet, all);
  return all;
}

/** Has the driver prepare a wallpaper on its own time. Drawing at once would hold up the whole app for up to half a second. */
export async function ready(id: LiveId | StillId) {
  const gl = chip(), later = gl?.getExtension("KHR_parallel_shader_compile");
  if (!gl) return;
  for (const all of Array.from({ length: 1 + (shader(id).sheets ?? 0) }, (_, n) => program(gl, id, n - 1))) {
    while (later && !gl.isContextLost() && !gl.getProgramParameter(all, later.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 15));
    if (!gl.getProgramParameter(all, gl.LINK_STATUS) && !gl.isContextLost()) console.error(id, ...gl.getAttachedShaders(all)!.map((part) => gl.getShaderInfoLog(part)));
  }
}

/** Draws in strips: one long drawing would hold up everything else on the screen. */
function strips(gl: WebGL2RenderingContext, w: number, h: number, many = 24) {
  gl.enable(gl.SCISSOR_TEST);
  for (let i = 0; i < many; i++) {
    const from = Math.floor((h * i) / many);
    gl.scissor(0, from, w, Math.floor((h * (i + 1)) / many) - from);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.flush();
  }
  gl.disable(gl.SCISSOR_TEST);
}

/** Paints the sheets of a scene, in place of the ones of the scene before it. */
function lay(gl: WebGL2RenderingContext, id: LiveId | StillId, w: number, h: number) {
  sheets.forEach((s) => gl.deleteTexture(s));
  const to = gl.createFramebuffer(), count = shader(id).sheets ?? 0;
  sheets = Array.from({ length: count }, (_, n) => {
    const s = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + n);
    gl.bindTexture(gl.TEXTURE_2D, s);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [what, how] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, n ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, what, how);
    return s;
  });
  if (!count) return void gl.deleteFramebuffer(to);
  gl.bindFramebuffer(gl.FRAMEBUFFER, to);
  sheets.forEach((s, n) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s, 0);
    const all = program(gl, id, n);
    gl.useProgram(all);
    gl.uniform2f(gl.getUniformLocation(all, "R"), w, h);
    strips(gl, w, h);
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(to);
}

/** Starts a live wallpaper, or a still one, of `w` by `h` dots. `day`: for the light theme. */
export function live(id: LiveId | StillId, w: number, h: number, accent: [number, number, number], day: boolean): Frame {
  const { c } = paint(w, h, accent);
  const inks = shader(id).colours.map(([l, s, turn]) => (day ? c(82 + l * 0.17, s * 1.1, turn) : c(l, s, turn)));
  const colours = new Float32Array(inks.flatMap(rgbOf));
  const me = {};
  return (g, t, p) => {
    const gl = chip();
    if (!gl) { // no graphics chip to ask: just its colours
      const f = g.createLinearGradient(0, 0, 0, g.canvas.height);
      inks.slice(0, 4).forEach((ink, i) => f.addColorStop(i / 3, ink));
      g.fillStyle = f;
      return g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    }
    if (gl.canvas.width !== w || gl.canvas.height !== h) (gl.canvas.width = w), (gl.canvas.height = h);
    gl.viewport(0, 0, w, h);
    if (owner !== me) lay(gl, id, w, h), (owner = me);
    const all = program(gl, id), at = (name: string) => gl.getUniformLocation(all, name);
    gl.useProgram(all);
    gl.uniform2f(at("R"), w, h);
    gl.uniform1f(at("T"), t);
    gl.uniform1f(at("L"), p.level);
    gl.uniform1f(at("K"), p.kick);
    gl.uniform1f(at("D"), Number(day));
    gl.uniform3fv(at("C"), colours);
    sheets.forEach((_, n) => gl.uniform1i(at("AB"[n]), n));
    if (isStill(id)) strips(gl, w, h);
    else gl.drawArrays(gl.TRIANGLES, 0, 3);
    g.drawImage(gl.canvas as OffscreenCanvas, 0, 0, g.canvas.width, g.canvas.height);
  };
}
