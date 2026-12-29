// Live wallpapers: smooth scenes that the graphics chip works out dot by dot, in the colours of the cover.

import { DOWN, FINISH, FRONT, LENS, PAN, VEIL } from "./lensArt";
import { RANGE } from "./moreArt";
import { PLACE_HEAD, PLACE_NAMES, PLACE_STILLS, PLACES } from "./placeArt";
import { paint } from "./sceneArt";
import { isStill, STILLS, type StillId } from "./stillArt";

type G = OffscreenCanvasRenderingContext2D;
type Music = { level: number; kick: number };
type Frame = ((g: G, t: number, p: Music) => unknown) & { begin: (t: number, p: Music) => Iterable<void> }; // false: not drawn. begin: paints what it needs first, in small parts; the first frame does what is left of that
type Colour = readonly [light: number, rich: number, turn: number];

// R: the size, T: seconds, L and K: how loud, and the beat, D: 1 in the light theme, C: the scene's colours, dark to light.
const HEAD = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T, L, K, D; uniform vec3 C[7]; out vec4 o;
uniform sampler2D A, B;
int AA = 0; // which of a dot's samples a sheet is at
#define HALF (R.x / R.y * .5)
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
// A place by day, for the light theme: brighter, but still itself. White alone would wash it out.
vec3 dawn(vec3 c) { c = clamp(c, 0., 1.); float y = dot(c, vec3(.3, .59, .11)); return mix(clamp(mix(vec3(y), c, 1.18), 0., 1.) * (pow(y, .56) / max(y, .02)), vec3(1), .1 + .06 * y); }
vec3 over(vec3 c, vec4 top) { return c * (1. - top.a) + top.rgb; }
vec4 put(vec4 b, vec3 c, float a) { return b * (1. - a) + vec4(c, 1.) * a; }
float stars(vec2 p, float size, float few) {
  vec2 i = floor(p), f = fract(p) - .5, h = hash2(i);
  if (h.x < few) return 0.;
  float d = length(f - (h - .5) * vec2(0., .6) - vec2(hash(i + 9.) - .5, 0.) * .6);
  return smoothstep(size, 0., d) * (.45 + .55 * sin(T * (.6 + h.y * 2.) + h.y * 60.)) * (.4 + .6 * h.y);
}
// The moon's face, q from its middle to its edge at 1: dark seas, craters, and a rim that falls away.
float moonface(vec2 q) {
  float v = .98 - .36 * smoothstep(.4, .66, clouds(q * 1.5 + 5.3, 4)) + .1 * (noise(q * 26.) - .5);
  for (int i = 0; i < UPTO(3); i++) {
    vec2 k = q * (2.6 + 2.9 * float(i)) + float(i) * 7., id = floor(k), h = hash2(id); float r = .1 + .24 * h.x * h.y, d = length(fract(k) - .5 - (h - .5) * .4) / r;
    if (h.y > .35) v += .07 * smoothstep(.35, 0., abs(d - 1.)) - .09 * smoothstep(1., .3, d);
  }
  return mix(v * (.68 + .34 * sqrt(max(1. - dot(q, q), 0.))), 1., .72 * D);
}
// These are for sheets: too dear for every frame. Mountain sides and rocks, x: how high, y: how much light they get from the right.
vec2 crags(vec2 q) {
  q += .22 * vec2(noise(q * 2.3), noise(q * 2.3 + 9.)); vec2 v = vec2(0);
  for (int k = 0; k < UPTO(2); k++) { vec2 z = q + float(k) * vec2(.07, .06); float a = .5; for (int i = 0; i < UPTO(6); i++) { v[k] += a * (1. - abs(noise(z) * 2. - 1.)); z = TURN * z * 2.1 + 3.7; a *= .5; } }
  return vec2(v.x, clamp((v.x - v.y) * 4.5 + .45, 0., 1.));
}
// A fir with its branches and needles, q from its foot and 1 high. x: is it there, y: how high on its branch, which is where light and snow lie.
vec2 fir(vec2 q, float seed) { // boughs that hang a little, with pointed twigs under them, and a thin top
  float x = abs(q.x); if (q.y < 0. || q.y > 1. || x > .3) return vec2(0);
  vec2 v = vec2(step(x, .001 + .012 * (1. - q.y)), .1); float side = step(0., q.x), first = floor((1. - q.y) * 27.);
  for (int j = -6; j < UPTO(2); j++) {
    float k = first + float(j), h = hash(vec2(k * 2. + side, seed)), from = 1. - (k + .5 + .6 * h) / 27., low_ = 1. - from, len = (.004 + low_ * .27) * (.5 + .65 * h) * (1. - .25 * smoothstep(.8, 1., low_)), u = x / len; if (k < 0. || from < .05 || u > 1.) continue;
    float d = q.y - from + x * (.42 + .4 * h) - .3 * x * u, w = (x + d * .5) * 95. + k * 3.7, twig = (1. - abs(fract(w) * 2. - 1.)) * (.35 + .65 * hash(vec2(floor(w), k + seed))), thick = .25 + .75 * min(low_ * 2.6, 1.);
    float up = (.003 + .006 * twig) * thick * (1. - u), low = (.005 + .055 * twig * (1. - u * .75)) * thick * (1. - .5 * u * u);
    if (d < up && d > -low) v = vec2(1., smoothstep(-low * 1.1, up, d) * (.5 + .5 * u));
  }
  return v;
}
`;
const TAIL = `
uniform vec3 Q; // one dot of every Q.z by Q.z, and which
void main() {
  vec2 at = floor(gl_FragCoord.xy) * Q.z + Q.xy + .5, uv = at / R, p = vec2((uv.x - .5) * R.x / R.y, uv.y);
  vec2 v = uv - .5; // the corners a little darker
  o = vec4(look(uv, p) * (1. - (1. - D) * .55 * smoothstep(.12, .56, dot(v, v))) + (hash(at) - .5) / 100., 1); // the grain hides the steps in soft colours, and gives them some tooth
}`;
// A still one is painted once, so every dot can be worked out four times, for smooth edges.
const ONCE = `
void main() {
  vec3 c = vec3(0); vec2 v = gl_FragCoord.xy / R - .5;
  for (int i = 0; i < 4; i++) { vec2 uv = (gl_FragCoord.xy + vec2(i % 2, i / 2) * .5 - .25) / R; c += look(uv, vec2((uv.x - .5) * R.x / R.y, uv.y)) * .25; }
  o = vec4(c * (1. - (1. - D) * .4 * smoothstep(.12, .56, dot(v, v))) + (hash(gl_FragCoord.xy) - .5) / 110., 1);
}`;

// A moving one is worked out a slice at a time, a few slices for every frame that's shown, so nothing on the screen ever waits long for it.
// Once a picture is whole, the frames glide to it from the one before; what's small and quick (the bits, placeArt.ts) is drawn on each frame.
const SHOW = `#version 300 es
precision highp float;
uniform sampler2D F, G, H; uniform float a, front; uniform vec2 R; out vec4 o;` + PAN + `
void main() {
  vec2 uv = gl_FragCoord.xy / R, at = seen(uv, near(uv.y)); o = mix(texture(F, at), texture(G, at), a);
  if (front > 0.) { vec4 f = texture(H, .5 + (uv - .5) * .92 + pan.xy * 2.6 + vec2(pan.w * (abs(uv.y - .5) + .2), 0.)) * front; o.rgb = o.rgb * (1. - f.a) + f.rgb; }
}`;
const SPOT = `
flat out vec4 V; flat out float N, W;` + PAN + `
void main() {
  N = float(gl_InstanceID); vec4 s = spot(N, V); vec2 u = vec2(s.x * R.y / R.x + .5, s.y); W = near(u.y); u = (u - .5 - pan.xy * W) / pan.z + .5; vec2 p = vec2((u.x - .5) * R.x / R.y, u.y) + (vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.) * s.zw / pan.z;
  gl_Position = vec4(p.x * R.y / R.x * 2., p.y * 2. - 1., 0, 1);
}`;
const BIT = `
flat in vec4 V; flat in float N, W;` + PAN + `
void main() {
  vec2 v = gl_FragCoord.xy / R - .5, u = seen(v + .5, W) - .5; vec4 b = bit(N, V, vec2(u.x * R.x / R.y, u.y + .5));
  if (D > 0.) { if (b.a > .001) { b.rgb = dawn(b.rgb / b.a) * b.a; } else b.rgb = .86 * (sqrt(.06 + b.rgb) - .245); } // as in LOOK, over something dark
  o = vec4(b.rgb * (1. - (1. - D) * .55 * smoothstep(.12, .56, dot(v, v))), b.a);
}`;
// A big one is also only a quarter of the dots each time: one of each four, in turn. What rests is as sharp as the screen,
// and where a dot has changed since its last turn, the newest quarter is stretched instead.
const TURNS = [[0, 0], [1, 1], [1, 0], [0, 1]];
// Where something changed since that quarter's last turn, looking a little around: something thin may have come past between the dots.
const MOVED = `#version 300 es
precision highp float;
uniform highp sampler2DArray S; uniform int now, old; out vec4 o;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy), last = textureSize(S, 0).xy - 1; float moved = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 n = clamp(q + ivec2(x, y), ivec2(0), last); vec3 d = abs(texelFetch(S, ivec3(n, now), 0).rgb - texelFetch(S, ivec3(n, old), 0).rgb);
    moved = max(moved, max(d.r, max(d.g, d.b)));
  }
  o = vec4(smoothstep(.006, .045, moved));
}`;
const JOIN = `#version 300 es
precision highp float;
uniform highp sampler2DArray S; uniform sampler2D M; uniform vec2 J; uniform int now, turn[4]; out vec4 o; // turn: the layer of each quarter, by x + 2y
void main() {
  ivec2 P = ivec2(gl_FragCoord.xy), q = P / 2, k = P - q * 2; vec2 at = ((gl_FragCoord.xy - J - .5) * .5 + .5) / vec2(textureSize(S, 0).xy);
  o = k == ivec2(J) ? texelFetch(S, ivec3(q, now), 0) : mix(texelFetch(S, ivec3(q, turn[k.x + 2 * k.y]), 0), texture(S, vec3(at, now)), texture(M, at).r);
}`;
// A sheet: what doesn't move in a scene, painted once and see-through where the rest shows.
const SHEET = `
void main() {
  vec4 all = vec4(0);
  const int MANY = N == 1 ? 6 : 9;
  for (int i = 0; i < MANY; i++) { AA = i; float f = float(i); vec2 uv = (gl_FragCoord.xy + sqrt((f + .5) / float(MANY)) * (N == 1 ? 1.5 : .85) * vec2(cos(f * 2.4), sin(f * 2.4))) / R; vec4 c = sheet(N, uv, vec2((uv.x - .5) * R.x / R.y, uv.y)); all += vec4(clamp(c.rgb, 0., 1.) * c.a, c.a) / float(MANY); } // round, so that no edge shows steps; what's further away has softer ones
  o = all;
}`;
// Places keep their own colours, so the light theme gets them paler.
const LOOK = `
vec3 look(vec2 uv, vec2 p) {
  vec3 c = scene(uv, p);
#ifdef PLACE
  if (D > 0.) c = dawn(c);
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
    colours: [[4, 60, -20], [11, 60, -10], [24, 56, 6], [58, 78, 46], [50, 76, -60], [92, 40, 10], [8, 46, -10]], sheets: 2,
    code: RANGE + `
const float SHORE = .25;
vec3 sky(vec2 p) {
  vec3 c = mix(C[2], C[1], smoothstep(SHORE, .6, p.y)); c = mix(c, C[0], smoothstep(.5, 1., p.y));
  c = lay(c, C[5], stars(p * 46., .11, .72) + stars(p * 24. + 7., .07, .8));
  for (int i = 0; i < 3; i++) {
    float f = float(i), x = p.x * (1.1 + f * .25) + f * 2.7;
    float low = .47 + f * .085 + .075 * sin(x * 2.1 + T * .13 + f * 2.) + .22 * (clouds(vec2(x * 1.3, T * .05 + f * 7.), 3) - .45), d = p.y - low; if (d < -.03) continue;
    float ray = noise(vec2(x * 22. + 4. * noise(vec2(x * 3., T * .16)), T * .3 + f * 9.)) * .6 + noise(vec2(x * 60., T * .5 + f)) * .4;
    float high = .13 + .3 * noise(vec2(x * 2.6, T * .1 + f * 3.)) + L * .08;
    float a = smoothstep(-.03, .02, d) * exp(-max(d, 0.) / high * 1.9) * (.3 + .9 * ray) * (.25 + 1.1 * smoothstep(.2, .8, noise(vec2(x * 1.4, T * .07 + f * 5.))));
    c = lay(c, mix(C[4], C[3], smoothstep(.25, 1.1, d / high)), a * (.72 - f * .1 + K * .12));
  }
  return c;
}
float bank(float x) { return .02 + .1 * smoothstep(.45, 1.05, abs(x) / HALF) + .02 * noise(vec2(x * 7., 3.)) + .006 * noise(vec2(x * 40., 5.)); }
vec4 sheet(int n, vec2 uv, vec2 p) { // B: the mountains, which the water shows too. A: the trees close by
  vec4 c = vec4(0); vec3 green = mix(C[2], C[3], .4);
  if (n == 1) {
    if (AA % 2 == 0) M = range(p - vec2(0., SHORE), 1.7, normalize(vec3(-.62, .5, -.42))); vec4 m = M; if (m.w > 0.) {
      vec3 rock = mix(C[0], C[2], .25 + .9 * m.x), white = mix(mix(C[1], C[2], .85), mix(green, C[5], .62), smoothstep(.04, .85, m.x)); c = vec4(mix(rock, white, m.y), 1.);
      c.rgb = mix(c.rgb, mix(C[2], C[3], .12), smoothstep(3., 11., m.z) * .42); c.rgb = mix(c.rgb, mix(C[2], C[3], .2), .8 * smoothstep(.1, .0, p.y - SHORE)); } // blue with distance, and mist at its feet
  } else { // stones and snow at the water
    float d = bank(p.x) - p.y; if (d > 0.) { vec2 k = crags(p * vec2(17., 30.)); float snow = smoothstep(.55, .7, k.x + .22 * exp(-d * 30.) + .12 * noise(p * 60.)); c = vec4(mix(mix(C[0] * mix(.6, 1., D), C[2], k.y * .55), mix(green, C[5], .22 + .2 * k.y), snow * (.25 + .5 * k.y) * exp(-d * 5.)), 1.); }
  }
  for (int i = 0; i < UPTO(n == 1 ? 5 : 14); i++) {
    float f = float(i), at, high, foot, seed;
    if (n == 1) { float id = floor(p.x * 150.) + f - 2.; seed = id; at = (id + .5 + .7 * (hash(vec2(id, 4.)) - .5)) / 150.; high = (.02 + .03 * hash(vec2(id, 6.))) * (.5 + 1.1 * noise(vec2(at * 3., 2.))); foot = SHORE - .001; }
    else { seed = f; float side = mod(f, 2.) * 2. - 1., k = floor(f / 2.), h = hash(vec2(f, 3.)); at = side * (HALF * 1.02 - k * .062 - h * .035); high = (.62 - k * .068) * (.72 + .45 * hash(vec2(f, 8.))); foot = bank(at) - .012; }
    vec2 k = fir((p - vec2(at, foot)) / high, seed * 3.7); if (k.x > 0.) c = vec4(mix(C[0] * mix(.45, .9, D), mix(green, C[5], .12 * k.y), k.y * k.y * (n == 1 ? .3 : .42)), 1.);
  }
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  float d = SHORE - p.y, ripple = noise(vec2(p.x * 9. / (d + .12), (1. / (d + .06)) * 3. + T * .5)) - .5;
  vec2 up = p; if (p.y <= SHORE) up = vec2(p.x + ripple * .05 * d, SHORE + d * 1.5 + ripple * .11 * (d + .04)); vec4 far = texture(B, vec2(up.x / (HALF * 2.) + .5, up.y)); vec3 c = vec3(0); if (far.a < .996) c = sky(up); c = over(c, far);
  if (p.y <= SHORE) c = mix(c, C[1], .12 + d * .7) + (1. - D) * C[4] * .16 * smoothstep(.016, 0., d) + (1. - D) * C[4] * .1 * smoothstep(.62, .9, noise(vec2(p.x * 26., d * 190. + T * .8))) * (1. - d * 3.);
  return over(c, texture(A, uv + vec2(.0011 * sin(T * .6 + p.x * 4.) * smoothstep(.1, .6, p.y), 0.)));
}`,
  },
  ocean: {
    colours: [[4, 62, -16], [12, 60, -8], [26, 56, 4], [46, 58, 20], [68, 60, 30], [94, 50, 24], [7, 66, -20]], sheets: 1,
    code: `
bool box_(vec2 p, vec2 b) { return abs(p.x) < b.x && abs(p.y) < b.y; }
const float HOR = .5; const vec2 MOON = vec2(.36, .74), LAMP = vec2(-.463, HOR + .0745);
vec4 sheet(int n, vec2 uv, vec2 p) { // an island far out, with a lighthouse
  vec4 c = vec4(0); float x = p.x + .52, top = HOR + .05 * exp(-pow(x * 6., 2.)) * (.62 + .6 * noise(vec2(p.x * 22., 2.)) + .12 * noise(vec2(p.x * 90., 4.))) + .024 * exp(-pow((x + .15) * 9., 2.)) * (.6 + .6 * noise(vec2(p.x * 40., 7.))) - .002, d = top - p.y;
  vec2 q = p - vec2(LAMP.x, HOR + .036); float wide = mix(.0062, .0042, q.y / .034);
  if (abs(q.x) < wide && q.y > -.01 && q.y < .034) c = vec4(mix(mix(C[1], C[2], .5), C[5], smoothstep(-.7, .9, q.x / wide) * .8) * (.8 + .2 * step(.5, fract(q.y * 58.))), 1.);
  if (abs(q.x) < .0068 && abs(q.y - .0345) < .0011 || abs(q.x) < .0042 * smoothstep(.052, .044, q.y) && q.y > .0425) c = vec4(mix(C[1], C[3], .3), 1.);
  q.x += .019; if (box_(q - vec2(0., .001), vec2(.0085, .006)) || q.y > .006 && q.y < .013 && abs(q.x) < .011 * (.013 - q.y) / .007) c = vec4(mix(C[1], C[4], q.y > .006 ? .25 : .45 + 24. * q.x), 1.);
  if (box_(q - vec2(.002, .001), vec2(.0016, .0022))) c = vec4(1., .8, .46, 1.);
  if (d > 0.) { vec2 k = crags(vec2(p.x * 26., p.y * 44.)); float grass = smoothstep(.016, .002, d + .012 * noise(p * 70.)); c = vec4(mix(mix(C[0], C[3], k.y * .62), mix(C[1], C[4], .16 + .24 * k.y), grass) + (1. - D) * C[4] * .16 * smoothstep(.0035, .0, d) * noise(p * 160.), 1.); c.rgb = mix(c.rgb, mix(C[2], C[3], .6), .16 + .3 * smoothstep(.012, .0, p.y - HOR)); }
  return c * step(HOR - .001, p.y);
}
vec3 sky(vec2 p, float soft) {
  float y = clamp((p.y - HOR) / (1. - HOR), 0., 1.), d = length(p - MOON);
  vec3 c = mix(C[3], C[2], smoothstep(0., .3, y)); c = mix(c, C[1], smoothstep(.2, .65, y)); c = mix(c, C[0], smoothstep(.6, 1.1, y));
  c = lay(c, C[4], .5 * exp(-d * 5.) + .25 * exp(-d * 16.));
  c = lay(c, C[5], stars(p * 40., .09, .8) * smoothstep(.1, .4, d) * (1. - soft));
  float m = smoothstep(.066 + soft * .05, .062 - soft * .05, d);
  if (m > 0.) c = mix(c, C[5] * mix(moonface((p - MOON) / .064), 1., soft), m);
  vec2 q = vec2(p.x * 1.3 + T * .012, p.y * 5. - T * .003);
  float v = smoothstep(.42, .8, clouds(q + clouds(q * 1.7, 3) * .6, 5)) * smoothstep(1.02, .6, p.y);
  c = mix(c, mix(C[2], C[4], .25 + .75 * exp(-d * 3.4)), v * .72);
  c = over(c, texture(A, vec2(p.x / (HALF * 2.) + .5, p.y)));
  vec2 l = p - LAMP;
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
  c += (1. - D) * C[4] * .07 * (noise(q * vec2(9., 14.) + T * vec2(.6, 1.1)) - .5) * smoothstep(.03, .3, d); c = mix(c, C[3], exp(-d * 60.) * .55);
  return lay(c, vec3(1., .74, .42), .5 * exp(-d * 26.) * smoothstep(.012, 0., abs(p.x - LAMP.x + (noise(vec2(T, d * 90.)) - .5) * .02)));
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
    colours: [[5, 56, -20], [12, 56, -10], [22, 56, 4], [40, 64, 20], [60, 74, 34], [92, 40, 20], [54, 74, -60]], sheets: 1,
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
mat2 spin_(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
vec4 sheet(int n, vec2 uv, vec2 p) { // breath on the glass: thousands of tiny drops, that stay; long smears where water ran before
  float run = noise(vec2(p.x * 16., p.y * .7)) * .6 + noise(vec2(p.x * 47., p.y * 1.3 + 4.)) * .4, damp = clouds(p * 2.3 + 6., 4), dry = smoothstep(.3, .42, run) * smoothstep(.72, .6, run);
  vec4 c = put(vec4(0), C[3], .1 * smoothstep(.35, .75, damp) + .05 * clouds(p * vec2(60., 9.), 3));
  for (int i = 0; i < UPTO(4); i++) {
    float f = float(i), many = 150. / exp2(f * .7); vec2 k = spin_(f * 1.3 + .5) * p * many + f * 7.3 + .9 * vec2(noise(p * 13.), noise(p * 13. + 5.)), id = floor(k), h = hash2(id + f * 13.); if (hash(id + 3.) > (.62 - f * .13) * (.2 + 1.2 * damp) * (.25 + .75 * dry)) continue;
    float r = .16 + .3 * h.x * h.y; vec2 at = (fract(k) - .5 - (h - .5) * (.9 - 2. * r)) / r * vec2(1., .9); float d = length(at); if (d > 1.) continue;
    c = put(c, mix(mix(C[0], C[2], .4), C[4], smoothstep(.2, -1., at.y) * .7 + .1 * h.y), smoothstep(1., .75, d) * .5); c = put(c, C[5], smoothstep(.34, .1, length(at - vec2(-.36, .42))) * .75);
  }
  return vec4(c.rgb / max(c.a, .001), c.a);
}
vec3 scene(vec2 uv, vec2 p) {
  vec3 w = runner(p, 7., 1.); if (w.z < .5) w += runner(p + 3.3, 11., 4.) * (1. - w.z); if (w.z < .5) w += beads(p, 15., 2.) * (1. - w.z); if (w.z < .5) w += beads(p + 1.7, 30., 8.) * (1. - w.z);
  float wet = clamp(w.z, 0., 1.); vec2 n = clamp(w.xy, -1., 1.);
  vec3 fog = mix(street(p, 0.), C[2], .22 + .1 * clouds(p * 3., 3));
  fog = over(fog, texture(A, uv)); vec3 c = fog; if (wet > 0.) c = mix(fog, street(p - n * .16, 1.) * (1.15 - .3 * dot(n, n)) + C[3] * .12 * (1. - D), wet);
  float glint = smoothstep(.45, .1, length(n - vec2(-.42, .5))) * step(.6, wet);
  return lay(c, C[5], glint * .5);
}`,
  },
  snow: {
    colours: [[5, 52, -14], [13, 50, -6], [34, 44, 4], [7, 40, -10], [52, 34, 0], [95, 30, 6], [22, 44, -4]], sheets: 1, bits: 3808,
    code: RANGE + `
float hill(float x, float f) { return noise(vec2(x * 1.4 + f * 7., f * 3.)) * .7 + noise(vec2(x * 3.7 + f * 11., 5.)) * .3; }
vec3 cold(vec3 c) { return mix(c, dot(c, vec3(.3, .6, .1)) * vec3(.7, .96, 1.36), .72); } // whatever the cover's colour is
vec2 hut(vec2 p) { return (p - vec2(-.42, .172 + .15 * hill(-.42, 1.))) / .088; }
vec4 sheet(int n, vec2 uv, vec2 p) {
  vec4 c = vec4(0);
  if (AA % 3 == 0) M = range(p - vec2(0., .36), 9.3, normalize(vec3(.55, .55, -.3))); vec4 m = M; if (m.w > 0.) { // mountains a long way off
    vec3 side = mix(mix(C[0], C[2], .3 + .8 * m.x), mix(mix(C[1], C[2], .9), mix(C[2], C[4], .7), smoothstep(.1, .95, m.x)), m.y);
    c = vec4(mix(side, C[2], .25 + .3 * smoothstep(3., 11., m.z) + .3 * smoothstep(.14, .0, p.y - .36)), 1.); c.rgb *= .72;
  }
  for (int i = 0; i < UPTO(3); i++) {
    float f = float(i), base = .33 - f * .15, rise = .13 + f * .02, top = base + rise * hill(p.x, f), near = f * .5, many = 17. - f * 5.4;
    for (int j = -2; j <= UPTO(2); j++) { // firs, and the snow on their branches
      float id = floor(p.x * many) + float(j), h = hash(vec2(id, f)), h2 = hash(vec2(id, f + 4.)), at = (id + .5 + (h2 - .5) * .7) / many; if (h < .4 || abs(at + .05) < f * .31) continue; // the near ones stand at the sides, and leave the middle open
      vec2 q = (p - vec2(at, base + rise * hill(at, f) - .012)) / ((.14 + f * .13) * (.5 + .65 * h2)), t = fir(q, id * 3.1 + f); if (t.x == 0.) continue;
      float snow = smoothstep(.42, .72, t.y + .3 * (noise(q * 34. + id) - .5)); c = put(c, mix(mix(C[2], C[3], .4 + near * .6) * (.6 + .5 * t.y), mix(C[4], C[5], .15 + near * .3 + .5 * smoothstep(-.12, .16, q.x)), snow * .9), 1.);
    }
    float deep = top - p.y; if (deep > 0.) {
      float far = 1. / (1. + deep * (5. + f * 3.)); vec2 g = vec2(p.x * (7. - f) * (.5 + far), deep * 26. * far) + f * 9.; // drifts, lit from where the moon is
      float drift = clouds(g, 4) - clouds(g - vec2(.16, -.1), 4), rib = noise(vec2(p.x * 21. + 5. * noise(g * .7), deep * 210. * far)) - .5;
      vec3 snow = mix(C[5], C[4], clamp(.3 + deep * 2.6 - drift * 1.3 - rib * .2 - near * .1, 0., 1.)); snow = mix(snow, C[6], clamp(deep * 1.7 - .1 - drift * 1.5 + .1 * rib, 0., .7)); // blue shadows in the hollows
      float path = -.42 + .3 * deep + .5 * deep * deep + (i == 2 ? .33 : 0.) + .02 * sin(deep * 40.), w = .010 + deep * .045, foot = length(vec2((abs(p.x - path) - w * .45) / w * 2.2, (fract(deep * 62. * far + step(path, p.x) * .5) - .5) * 1.9));
      if (i > 0) snow = mix(snow, C[6], .62 * smoothstep(1., .45, foot)); // someone walked home
      snow *= 1. + (hash(floor(p * R.y * .7)) - .5) * .09;
      c = put(c, mix(snow, C[2], .4 - near * .4), 1.); c = put(c, C[5], .55 * smoothstep(.004, 0., deep) * (.4 + near * .6));
    }
    if (i == 1) {
      vec2 q = hut(p); float grain = .75 + .3 * noise(vec2(q.x * 5., floor(q.y * 14.) * 3.)) + .25 * noise(q * vec2(9., 70.)) - .35 * smoothstep(.2, .0, fract(q.y * 14.)); grain = mix(grain, 1., .8 * D);
      if (abs(q.x) < .62 && q.y > -.1 && q.y < .56) c = vec4(mix(C[3], C[2], .3 + .3 * smoothstep(-.6, .6, q.x)) * grain, 1.);
      if (abs(q.x - .36) < .09 && q.y > .6 && q.y < 1.2) c = vec4(mix(C[3], C[2], .5) * (.7 + .5 * step(.15, fract(q.y * 13.)) * hash(floor(vec2(q.x * 16. + .5 * floor(q.y * 13.), q.y * 13.)))), 1.);
      float eave = .06 * noise(vec2(q.x * 9., 1.)) + .05 * pow(noise(vec2(q.x * 34., 6.)), 3.); // snow on the roof, and icicles
      if (abs(q.x) < .86 * (1.12 - q.y) / .6 && q.y > .5 - eave || abs(q.x - .36) < .12 && q.y > 1.16 && q.y < 1.26) c = vec4(mix(C[4], C[5], clamp(.35 + .5 * q.x + .8 * (q.y - .5) + .3 * noise(q * 12.), 0., 1.)), 1.);
    }
  }
  return vec4(cold(c.rgb / max(c.a, .001)), c.a);
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 moon = vec2(.4, .8), q = hut(p); vec4 land = texture(A, uv); vec3 c = vec3(0);
  if (land.a < .996) {
    float m = length(p - moon); c = mix(C[2], C[1], smoothstep(.3, .66, p.y)); c = mix(c, C[0], smoothstep(.55, 1.05, p.y));
    c = lay(c, C[4], .55 * exp(-m * 5.5)); if (m < .05) c = mix(c, C[5] * moonface((p - moon) / .049), smoothstep(.05, .047, m));
    c = mix(c, C[4], .3 * smoothstep(.45, .85, clouds(vec2(p.x * 1.1 + T * .008, p.y * 3.2), 4)) * smoothstep(1., .5, p.y)); c = cold(c);
  }
  c = over(c, land); vec2 spark = floor(p * 260.);
  if (p.y < .4 && hash(spark) > .985) c = lay(c, vec3(1), pow(max(sin(T * 1.3 + hash(spark + 3.) * 60.), 0.), 6.) * .7 * smoothstep(.35, .7, mix(land.g, 1. - land.g, D)));
  float up = q.y - 1.25; if (up > 0. && up < 3.4 && abs(q.x) < 3.) { float drift = .36 + up * .22 + .22 * up * (noise(vec2(up * 1.1 - T * .35, 3.)) - .4), thick = .1 + up * .13; c = mix(c, cold(C[4]), smoothstep(3.4, 0., up) * smoothstep(thick, 0., abs(q.x - drift)) * (.3 + .4 * noise(vec2(q.x * 3., up * 2. - T * .6)))); }
  float hut = step(abs(abs(q.x) - .3), .13) * step(abs(q.y - .26), .13) * (1. - .75 * step(abs(abs(q.x) - .3), .015)) * (1. - .75 * step(abs(q.y - .26), .015));
  c = mix(c, vec3(1., .76, .38) * (.8 + .3 * noise(q * 7.)), hut);
  c = lay(c, vec3(1., .62, .28), (.5 + L * .25) * exp(-length((q - vec2(0, .1)) * vec2(.8, 1.1)) * 1.5) * (1. - hut));
  return c;
}
vec4 spot(float n, out vec4 v) { // the snow, from far and small to near and soft: four layers of 56 x 17 places for a flake. Few have one: words lie over it
  float f = floor(n / 952.), many = 15. - f * 2.9; n = mod(n, 952.);
  vec2 go = vec2(T * .1 + sin(T * .21 + f) * .3 + f * 9., T * (.42 + f * .05)), id = floor(vec2(-.5 * R.x / R.y * many, 0.) + go) + vec2(mod(n, 56.), floor(n / 56.)), h = hash2(id + f * 17.);
  float r = (.03 + .04 * h.y) * (1. + f * .2);
  v = vec4((id + .5 + (h - .5) * .5 + .1 * vec2(sin(T * (.7 + h.x) + h.y * 40.), 0) - go) / many, r / many, (.25 + .35 * h.y) * (1. + K * .25)); return vec4(v.xy, vec2(h.x < .7 ? 0. : v.z));
}
vec4 bit(float n, vec4 v, vec2 p) { return vec4(smoothstep(1., .4 - floor(n / 952.) * .1, length(p - v.xy) / v.z) * v.w * vec4(1., 1., 1., D)); }`,
  },
} as const satisfies Record<string, { colours: readonly Colour[]; code: string; sheets?: number; bits?: number }>;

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

const BITS = -2; // in the place of a sheet's number
const SLICE = 6; // ms of the chip's time for each frame, about
const BIG = 6e5; // dots; a scene of more is drawn a quarter at a time
let gl: WebGL2RenderingContext | null = null;
const shader = (id: LiveId | StillId): { colours: readonly Colour[]; code: string; sheets?: number; bits?: number } => (isStill(id) ? STILLS[id] : LIVE[id]);
const made = new Map<string, WebGLProgram>();
let sheets: WebGLTexture[] = [], owner: object | null = null; // the sheets of the scene that's shown
let busy: WebGLSync[] = []; // the frames that the chip still works on
let parts: WebGLTexture | null = null, moved: WebGLTexture | null = null, into: WebGLFramebuffer | null = null; // its quarters, with room to draw the next, and where it moved
let glass: { raw: WebGLTexture; soft: WebGLTexture; front: WebGLTexture; tight: WebGLTexture; spill: WebGLTexture; air: WebGLTexture } | null = null; // the lens (lensArt.ts): the picture before it, that one out of focus, and what is right before your eyes
let veil: WebGLFramebuffer | null = null; // for the last three of those
let whole: WebGLTexture[] = []; // three pictures: the frames go from the first to the second, and the third is being made
/** The graphics chip, asked for again when it was lost (a driver that restarted). */
function chip() {
  if (gl && !gl.isContextLost()) return gl;
  made.clear();
  (sheets = []), (busy = []), (whole = []), (owner = parts = moved = into = glass = veil = null);
  return (gl = new OffscreenCanvas(1, 1).getContext("webgl2", { alpha: false, antialias: false, depth: false }));
}
function program(gl: WebGL2RenderingContext, id: LiveId | StillId | "join" | "moved" | "show" | "down" | "veil" | "finish" | "front", sheet = -1) {
  const old = made.get(id + sheet);
  if (old) return old;
  const all = gl.createProgram();
  const head = () => HEAD + (id in PLACES || id in PLACE_STILLS ? "#define PLACE\n" + PLACE_HEAD : "") + shader(id as LiveId).code, plain = { join: JOIN, moved: MOVED, show: SHOW, down: DOWN, veil: VEIL, finish: FINISH, front: FRONT }[id as string];
  const over = "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }";
  for (const [kind, code] of [[gl.VERTEX_SHADER, sheet === BITS ? head().replace("out vec4 o;", "") + SPOT : over], [gl.FRAGMENT_SHADER, plain ?? head() + (sheet === BITS ? BIT : sheet >= 0 ? `const int N = ${sheet};` + SHEET : LOOK + (isStill(id as LiveId) ? ONCE : TAIL))]] as const) {
    const part = gl.createShader(kind)!;
    gl.shaderSource(part, code);
    gl.compileShader(part);
    gl.attachShader(all, part);
  }
  gl.linkProgram(all);
  made.set(id + sheet, all);
  return all;
}

let layers: { key: string; pics: ImageBitmap[] } | null = null;
/** These have sheets that come painted (public/pics/layers), for painting them takes seconds. A place needs nothing of the song or the theme for them, and the cabin's snow is blue by any cover; it has one for day. They are 16 by 9, so backdrop.tsx draws these so. */
export const comesPainted = (id: string) => id in PLACES || id === "snow";
async function fetchLayers(id: LiveId | StillId, w: number, h: number, day: boolean) {
  const key = `${id} ${w} ${h} ${day}`, { sheets = 0 } = shader(id);
  if (layers?.key === key) return true;
  if (!comesPainted(id) || !sheets || Math.abs(w / h - 16 / 9) > 0.01) return false;
  try {
    const pics = await Promise.all(Array.from({ length: sheets }, async (_, n) => createImageBitmap(await (await fetch(`/pics/layers/${id}${id === "snow" && day ? "day" : ""}${n}.webp`)).blob(), { imageOrientation: "flipY", premultiplyAlpha: "premultiply", resizeWidth: w, resizeHeight: h, resizeQuality: "high" })));
    layers?.pics.forEach((p) => p.close());
    layers = { key, pics };
    return true;
  } catch (e) {
    console.error(e); // it paints them itself then
    return false;
  }
}

/** Has the driver prepare a wallpaper of `w` by `h` on its own time. Drawing at once would hold up the whole app for up to half a second. */
export async function ready(id: LiveId | StillId, w: number, h: number, day: boolean) {
  const painted = fetchLayers(id, w, h, day);
  const gl = chip(), later = gl?.getExtension("KHR_parallel_shader_compile");
  if (!gl) return;
  const { sheets = 0, bits } = shader(id);
  const all = [-1, ...(bits ? [BITS] : [])].map((n) => program(gl, id, n));
  if (id in LENS) for (const part of ["down", "veil", "finish", "front"] as const) all.push(program(gl, part));
  if (!(await painted)) for (let n = 0; n < sheets; n++) all.push(program(gl, id, n));
  for (const one of all) {
    while (later && !gl.isContextLost() && !gl.getProgramParameter(one, later.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 15));
    if (!gl.getProgramParameter(one, gl.LINK_STATUS) && !gl.isContextLost()) console.error(id, ...gl.getAttachedShaders(one)!.map((part) => gl.getShaderInfoLog(part)));
  }
}

/** Waits, away from the chip, until it has done all it was asked: the rest of the app gets its turn in between. */
export async function rested() {
  const s = gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!gl || !s) return;
  gl.flush();
  while (gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((r) => setTimeout(r));
  gl.deleteSync(s);
}

/** Draws in strips: one long drawing would hold up everything else on the screen. Each is as high as fits in about a frame, going by the one before it. */
function* strips(gl: WebGL2RenderingContext, w: number, h: number) {
  gl.enable(gl.SCISSOR_TEST);
  for (let y = 0, high = 4; y < h; ) {
    const began = performance.now();
    gl.scissor(0, y, w, high);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.flush();
    yield;
    y += high;
    high = Math.max(1, Math.min(Math.ceil(h / 60), Math.round(high * Math.max(0.4, Math.min(1.6, 22 / (performance.now() - began))))));
  }
  gl.disable(gl.SCISSOR_TEST);
}

/** Paints the sheets of a scene, in place of the ones of the scene before it. */
function* lay(gl: WebGL2RenderingContext, id: LiveId | StillId, w: number, h: number, colours: Float32Array, day: boolean) {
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
  if (layers?.key === `${id} ${w} ${h} ${day}`) {
    layers.pics.forEach((pic, n) => (gl.activeTexture(gl.TEXTURE0 + n), gl.bindTexture(gl.TEXTURE_2D, sheets[n]), gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, pic), pic.close()));
    layers = null;
    return void gl.deleteFramebuffer(to);
  }
  if (!count) return void gl.deleteFramebuffer(to);
  gl.bindFramebuffer(gl.FRAMEBUFFER, to);
  for (const [n, s] of sheets.entries()) {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s, 0);
    const all = program(gl, id, n);
    gl.useProgram(all);
    gl.uniform2f(gl.getUniformLocation(all, "R"), w, h);
    gl.uniform1f(gl.getUniformLocation(all, "D"), Number(day));
    gl.uniform3fv(gl.getUniformLocation(all, "C"), colours);
    yield* strips(gl, w, h);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(to);
}

/** Starts a live wallpaper, or a still one, of `w` by `h` dots. `day`: for the light theme. */
export function live(id: LiveId | StillId, w: number, h: number, accent: [number, number, number], day: boolean): Frame {
  const { c } = paint(w, h, accent);
  const inks = shader(id).colours.map(([l, s, turn]) => (day ? c(60 + l * 0.38, s * 1.1, turn) : c(l, s, turn)));
  const colours = new Float32Array(inks.flatMap(rgbOf));
  const me = {}, rest = isStill(id), big = !rest && w * h > BIG, [pw, ph] = big ? [Math.ceil(w / 2), Math.ceil(h / 2)] : [w, h], { bits = 0 } = shader(id);
  const lens = LENS[id], [sw, sh] = [Math.ceil(w / 4), Math.ceil(h / 4)];
  const layers = [0, 1, 2, 3]; // where each quarter is
  let spare = 4, n = 0, old = 0;
  let step = 0, steps = 2, from = 0, to = 0, seen = 0, next: [number, number, number] = [0, 0, 0]; // which slice is next, of how many; the times of the pictures, and of the one that waits for the lens; the time and the music of the one being made
  /** Sets up a program of this scene. */
  const use = (gl: WebGL2RenderingContext, sheet: number, t: number, level: number, kick: number) => {
    const all = program(gl, id, sheet), at = (name: string) => gl.getUniformLocation(all, name);
    gl.useProgram(all);
    gl.uniform2f(at("R"), w, h);
    gl.uniform1f(at("T"), t);
    gl.uniform1f(at("L"), level);
    gl.uniform1f(at("K"), kick);
    gl.uniform1f(at("D"), Number(day));
    gl.uniform3fv(at("C"), colours);
    sheets.forEach((_, n) => gl.uniform1i(at("AB"[n]), n));
    return at;
  };
  /** Where you look from: it drifts a little, and what's near moves past what's far. */
  const pan = (gl: WebGL2RenderingContext, at: (name: string) => WebGLUniformLocation | null, t: number) => {
    gl.uniform4f(at("pan"), lens ? 0.0105 * Math.sin(t * 0.13) : 0, lens ? 0.0035 * Math.sin(t * 0.097 + 1) : 0, lens ? 0.968 : 1, 0.006 * Math.sin(t * 0.6) + 0.004 * Math.sin(t * 1.07));
    gl.uniform1f(at("hor"), lens?.hor ?? 0);
  };
  /** A part of the lens, onto what is bound. */
  const see = (gl: WebGL2RenderingContext, name: "down" | "veil" | "finish" | "front", w: number, h: number) => {
    const all = program(gl, name), at = (x: string) => gl.getUniformLocation(all, x);
    gl.viewport(0, 0, w, h);
    gl.useProgram(all);
    gl.uniform2f(at("R"), w, h);
    [..."SZVWX"].forEach((x, i) => gl.uniform1i(at(x), [7, 8, 10, 11, 12][i]));
    gl.uniform1f(at("D"), Number(day));
    gl.uniform1f(at("T"), seen);
    gl.uniform1f(at("hor"), lens!.hor);
    gl.uniform4f(at("E"), lens!.blur, lens!.haze, lens!.glow, lens!.rich);
    gl.uniform1i(at("kind"), lens!.front);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  /** What the lens needs to know of the raw picture, once it's whole. */
  const look = (gl: WebGL2RenderingContext) => {
    onto(gl, glass!.soft);
    see(gl, "down", sw, sh);
    gl.activeTexture(gl.TEXTURE8);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, veil);
    see(gl, "veil", sw, sh);
  };
  /** Slice `i` of `of` of that picture, as seen through the lens. */
  const finish = (gl: WebGL2RenderingContext, i: number, of: number, bands = of * 3) => {
    onto(gl, whole[2]);
    gl.enable(gl.SCISSOR_TEST);
    for (let b = i; b < bands; b += of) {
      const y = Math.floor((h * b) / bands);
      gl.scissor(0, y, w, Math.floor((h * (b + 1)) / bands) - y);
      see(gl, "finish", w, h);
    }
    gl.disable(gl.SCISSOR_TEST);
  };
  const onto = (gl: WebGL2RenderingContext, pic: WebGLTexture) => (gl.bindFramebuffer(gl.FRAMEBUFFER, into), gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0));
  /** Works out slice `i` of `of` of the next picture: bands from all over it, for some places take longer than others. */
  const slice = (gl: WebGL2RenderingContext, i: number, of: number, bands = of * 4) => {
    const at = use(gl, -1, ...next);
    if (big) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, into);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, parts, 0, spare);
      gl.uniform3f(at("Q"), TURNS[n][0], TURNS[n][1], 2);
    } else onto(gl, lens ? glass!.raw : whole[2]), gl.uniform3f(at("Q"), 0, 0, 1);
    gl.viewport(0, 0, pw, ph);
    gl.enable(gl.SCISSOR_TEST);
    for (let b = i; b < bands; b += of) {
      const y = Math.floor((ph * b) / bands);
      gl.scissor(0, y, pw, Math.floor((ph * (b + 1)) / bands) - y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);
  };
  const turned = () => ((old = layers[n]), (layers[n] = spare), (spare = old));
  /** The picture that's ready is the one to glide to. */
  const turnOver = (time: number) => (whole.push(whole.shift()!), (from = to), (to = time));
  /** Makes the next picture whole. */
  const join = (gl: WebGL2RenderingContext, fresh: boolean) => {
    if (big) {
      if (!fresh) turned();
      onto(gl, moved!);
      gl.viewport(0, 0, pw, ph);
      const look = program(gl, "moved"), join = program(gl, "join"), at = (name: string) => gl.getUniformLocation(join, name);
      gl.useProgram(look);
      gl.uniform1i(gl.getUniformLocation(look, "S"), 2);
      gl.uniform1i(gl.getUniformLocation(look, "now"), layers[n]);
      gl.uniform1i(gl.getUniformLocation(look, "old"), fresh ? layers[n] : old);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      onto(gl, lens ? glass!.raw : whole[2]);
      gl.viewport(0, 0, w, h);
      gl.useProgram(join);
      gl.uniform1i(at("S"), 2);
      gl.uniform1i(at("M"), 3);
      gl.uniform2f(at("J"), TURNS[n][0], TURNS[n][1]);
      gl.uniform1i(at("now"), layers[n]);
      gl.uniform1iv(at("turn"), [0, 2, 3, 1].map((i) => layers[i]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      n = (n + 1) % 4;
    }
    seen = next[0];
    if (lens) look(gl);
  };
  const room = (gl: WebGL2RenderingContext, unit: number, make: "whole" | "moved" | "soft" | "front" | "veil") => {
    const pic = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, pic);
    const [tw, th] = { whole: [w, h], moved: [pw, ph], soft: [sw, sh], front: [Math.ceil(w / 2), Math.ceil(h / 2)], veil: [sw, sh] }[make];
    gl.texStorage2D(gl.TEXTURE_2D, make === "soft" ? 1 + Math.floor(Math.log2(Math.max(sw, sh))) : 1, make === "moved" ? gl.R8 : gl.RGBA8, tw, th);
    for (const what of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, what, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, make === "soft" ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return pic;
  };
  const begin = function* (t: number, p: Music) {
    const gl = chip();
    if (!gl) return;
    if (gl.canvas.width !== w || gl.canvas.height !== h) (gl.canvas.width = w), (gl.canvas.height = h);
    owner = null;
    gl.viewport(0, 0, w, h);
    yield* lay(gl, id, w, h, colours, day);
    gl.deleteTexture(parts), gl.deleteTexture(moved), gl.deleteFramebuffer(veil), [...whole, ...Object.values(glass ?? {})].forEach((pic) => gl.deleteTexture(pic));
    busy.splice(0).forEach((b) => gl.deleteSync(b));
    (parts = moved = glass = veil = null), (whole = []);
    if (!rest) {
      into ??= gl.createFramebuffer();
      whole = [4, 5, 6].map((unit) => room(gl, unit, "whole"));
      if (lens) {
        glass = { raw: room(gl, 7, "whole"), soft: room(gl, 8, "soft"), front: room(gl, 9, "front"), tight: room(gl, 10, "veil"), spill: room(gl, 11, "veil"), air: room(gl, 12, "veil") };
        gl.bindFramebuffer(gl.FRAMEBUFFER, (veil = gl.createFramebuffer()));
        [glass.tight, glass.spill, glass.air].forEach((pic, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, pic, 0));
        gl.drawBuffers([0, 1, 2].map((i) => gl.COLOR_ATTACHMENT0 + i));
      }
      next = [t, p.level, p.kick];
      if (big) {
        moved = room(gl, 3, "moved");
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, (parts = gl.createTexture()));
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, pw, ph, 5);
        for (const what of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, what, gl.CLAMP_TO_EDGE);
        for (n = 0; n < 4; n++) {
          slice(gl, 0, 1, 24), turned(); // all four, so that it starts out sharp
          yield;
        }
        n = 0;
      } else slice(gl, 0, 1, 24);
      // How long a picture takes here says how many slices it needs. Reading a dot waits for it.
      const dot = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
      join(gl, true);
      if (lens?.front) onto(gl, glass!.front), see(gl, "front", Math.ceil(w / 2), Math.ceil(h / 2));
      if (lens) finish(gl, 0, 1);
      turnOver(seen);
      yield;
      onto(gl, whole[1]), wait();
      const began = performance.now();
      slice(gl, 0, 1, 24);
      if (lens) finish(gl, 0, 1);
      wait();
      steps = 1 + Math.max(1, Math.min(5, Math.round((performance.now() - began) / SLICE)));
      join(gl, false);
      if (lens) finish(gl, 0, 1);
      turnOver(seen), (step = 0);
    }
    owner = me;
  };
  const frame = (g: G, t: number, p: Music) => {
    const gl = chip();
    if (!gl) { // no graphics chip to ask: just its colours
      const f = g.createLinearGradient(0, 0, 0, g.canvas.height);
      inks.slice(0, 4).forEach((ink, i) => f.addColorStop(i / 3, ink));
      g.fillStyle = f;
      return g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    }
    const fresh = owner !== me;
    if (fresh) for (const _ of begin(t, p));
    while (busy.length && gl.clientWaitSync(busy[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(busy.shift()!);
    // The chip is two frames behind, with a game for example: this one is left out, and the slices get thinner.
    if (busy.length > 1) return void (step || (steps = Math.min(8, steps + 1))), false;
    if (rest) {
      use(gl, -1, t, p.level, p.kick);
      for (const _ of strips(gl, w, h));
    } else {
      if (!step) next = [t, p.level, p.kick];
      const last = step === steps - 1;
      if (!last) {
        slice(gl, step, steps - 1);
        if (lens) finish(gl, step, steps - 1); // of the picture before that one: no frame has to do it all
      }
      const a = fresh ? 1 : (step + 1) / steps, show = program(gl, "show"), at = (name: string) => gl.getUniformLocation(show, name);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(show);
      whole.slice(0, 2).forEach((pic, i) => (gl.activeTexture(gl.TEXTURE4 + i), gl.bindTexture(gl.TEXTURE_2D, pic), gl.uniform1i(at("FG"[i]), 4 + i)));
      gl.uniform1f(at("a"), a);
      gl.uniform2f(at("R"), w, h);
      gl.uniform1i(at("H"), 9);
      gl.uniform1f(at("front"), lens?.front ? (day ? 0.55 : 1) : 0);
      pan(gl, at, from + (to - from) * a);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (bits) {
        pan(gl, use(gl, BITS, from + (to - from) * a, p.level, p.kick), from + (to - from) * a);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, bits);
        gl.disable(gl.BLEND);
      }
      if (last) {
        if (lens) turnOver(seen);
        join(gl, false);
        if (!lens) turnOver(seen);
      }
      step = last ? 0 : step + 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    busy.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!);
    g.drawImage(gl.canvas as OffscreenCanvas, 0, 0, g.canvas.width, g.canvas.height);
  };
  return Object.assign(frame, { begin });
}
