// The lens every scene is seen through. It gives a flat painting its depth: what's near moves past what's far as the view drifts,
// the ground at your feet is out of focus, there's air between you and the hills, lights glow, and something dark is close to your eyes.

/** hor: how high the horizon is. blur: how far out of focus your feet are. haze: how thick the air is. glow: how far light spills. rich: how much colour stays. front: what's close by (FRONT). */
type Lens = { hor: number; blur: number; haze: number; glow: number; rich: number; front: 0 | 1 | 2 | 3 };
const LEAVES = 1, GRASS = 2, FIR = 3;
export const LENS: Record<string, Lens> = {
  meadow: { hor: 0.34, blur: 0.5, haze: 0.3, glow: 0.5, rich: 0.84, front: 0 },
  grove: { hor: 0.24, blur: 0.9, haze: 0.4, glow: 0.8, rich: 0.92, front: GRASS },
  farm: { hor: 0.3, blur: 0.9, haze: 0.45, glow: 0.7, rich: 0.84, front: GRASS },
  above: { hor: 0.2, blur: 0.8, haze: 0, glow: 0.3, rich: 0.58, front: 0 },
  cliff: { hor: 0.3, blur: 0.7, haze: 0.2, glow: 0.5, rich: 0.6, front: 0 },
  ribbon: { hor: 0.24, blur: 0.9, haze: 0.3, glow: 0.25, rich: 0.82, front: GRASS },
  cafe: { hor: 0.27, blur: 0.8, haze: 0, glow: 0.8, rich: 0.95, front: 0 },
  dandelion: { hor: 0.12, blur: 0.6, haze: 0.25, glow: 0.7, rich: 0.95, front: GRASS },
  study: { hor: 0.25, blur: 0.7, haze: 0, glow: 0.7, rich: 0.94, front: 0 },
  camp: { hor: 0.25, blur: 0.9, haze: 0.45, glow: 0.8, rich: 1, front: FIR },
  thunder: { hor: 0.27, blur: 0.9, haze: 0.4, glow: 0.7, rich: 1, front: GRASS },
  rails: { hor: 0.26, blur: 0.7, haze: 0, glow: 0.8, rich: 0.95, front: 0 },
  loft: { hor: 0.3, blur: 0.7, haze: 0, glow: 0.8, rich: 0.95, front: LEAVES },
  cascade: { hor: 0.235, blur: 0.7, haze: 0.12, glow: 0.35, rich: 0.95, front: 0 },
  reef: { hor: 0.2, blur: 0.7, haze: 0.2, glow: 0.6, rich: 1, front: 0 },
  hearth: { hor: 0.24, blur: 0.6, haze: 0, glow: 0.6, rich: 1, front: 0 },
  ocean: { hor: 0.5, blur: 0.7, haze: 0.4, glow: 0.7, rich: 0.85, front: 0 },
  aurora: { hor: 0.27, blur: 0.8, haze: 0.2, glow: 0.6, rich: 0.72, front: FIR },
  snow: { hor: 0.42, blur: 0.8, haze: 0.3, glow: 0.8, rich: 0.95, front: FIR },
};

// near: 0 at the horizon and above, 1 at your feet. seen: where a dot of the screen looks at in the painting. pan: x and y, how much is shown, and the wind.
export const PAN = `
uniform vec4 pan; uniform float hor;
float near(float y) { return .16 + .84 * clamp((hor - y) / max(hor, .01), 0., 1.); }
vec2 seen(vec2 uv, float n) { return .5 + (uv - .5) * pan.z + pan.xy * n; }`;

const TOP = `#version 300 es
precision highp float;
uniform sampler2D S, Z; uniform vec2 R; uniform float D, T, hor; uniform vec4 E; uniform int kind; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
// Out of focus, without the squares that a small picture shows when it's stretched.
vec3 soft(vec2 uv, float l) {
  vec2 n = vec2(textureSize(Z, int(l))), x = uv * n - .5, f = fract(x), i = x - f, a = f * f, b = a * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * a + 3. * b) / 6., w3 = b / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (i + w1 / g0 - .5) / n, h1 = (i + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * textureLod(Z, h0, l).rgb + g1.x * textureLod(Z, vec2(h1.x, h0.y), l).rgb) + g1.y * (g0.x * textureLod(Z, vec2(h0.x, h1.y), l).rgb + g1.x * textureLod(Z, h1, l).rgb);
}`;
/** The picture at a quarter of its size. */
export const DOWN = TOP + `
void main() { vec2 uv = gl_FragCoord.xy / R, e = 1. / R; o = vec4(0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) o += texture(S, uv + vec2(x, y) * e * .5) / 9.; }`;
/** All of the lens that has no fine detail, worked out at that size too: the light close around things, the light that spills far, and the air (a: the mist on the ground). */
export const VEIL = TOP.replace("out vec4 o;", "layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2;") + `
void main() {
  vec2 uv = gl_FragCoord.xy / R; vec3 tight = soft(uv, 2.), wide = soft(uv, 4.), air = soft(vec2(uv.x, min(hor + .05, .98)), 5.); float mist = 0.; // the air has the colour of the sky behind it
  if (E.y > 0.) { float x = (uv.x - .5) * R.x / R.y, low = uv.y - hor + .04, m = mix(noise(vec2(x * 2.2 + T * .022, uv.y * 9.)), noise(vec2(x * 5.3 - T * .03, uv.y * 17. + 4.)), .4); mist = min(E.y * 1.5 * smoothstep(.36, .8, m) * exp(-low * low * 260.), 1.); }
  o = vec4(tight, 1); o1 = vec4(clamp((max(tight - .42, 0.) * .5 + max(wide - .3, 0.) * .55) * E.z * (1. - .7 * D), 0., 1.), 1); o2 = vec4(air, mist);
}`;
export const FINISH = TOP + `
float bright(vec2 uv) { return dot(texture(S, uv).rgb, vec3(.3, .59, .11)); }
vec3 smooth_(vec2 uv) { // steps along an edge are smoothed in the edge's own direction, the rest stays as it is
  vec2 e = 1. / R; float a = bright(uv + e * vec2(-1, 1)), b = bright(uv + e), c = bright(uv - e), d = bright(uv + e * vec2(1, -1)); vec3 m = texture(S, uv).rgb; float k = dot(m, vec3(.3, .59, .11)), lo = min(k, min(min(a, b), min(c, d))), hi = max(k, max(max(a, b), max(c, d)));
  if (hi - lo < max(.03, hi * .09)) return m;
  vec2 w = vec2((c + d) - (a + b), (a + c) - (b + d)); w = clamp(w / (min(abs(w.x), abs(w.y)) + max((a + b + c + d) * .03, .008)), -6., 6.) * e;
  vec3 x = .5 * (texture(S, uv - w / 6.).rgb + texture(S, uv + w / 6.).rgb), y = x * .5 + .25 * (texture(S, uv - w * .5).rgb + texture(S, uv + w * .5).rgb); float l = dot(y, vec3(.3, .59, .11)); return l < lo || l > hi ? x : y;
}
uniform sampler2D V, W, X;
void main() {
  vec2 uv = gl_FragCoord.xy / R; vec3 c = smooth_(uv); float feet = clamp((hor - uv.y) / hor, 0., 1.), out_ = E.x * smoothstep(.45, 1., feet);
  if (out_ > .01) c = mix(c, mix(soft(uv, 0.), soft(uv, 1.), smoothstep(.4, 1., out_)), smoothstep(0., .5, out_));
  vec4 air = texture(X, uv); c = mix(c, max(c, air.rgb), E.y * exp(-abs(uv.y - hor) * (uv.y > hor ? 9. : 7.))); c = mix(c, max(c, air.rgb * 1.12), air.a);
  c += max(texture(V, uv).rgb - c, 0.) * .2; // the light behind a thing creeps around its edges, or it looks cut out
  c = 1. - (1. - c) * (1. - texture(W, uv).rgb); // light runs over its edges
  float grey = dot(c, vec3(.3, .59, .11)); c = mix(vec3(grey), c, mix(E.w, 1., D * .5));
  if (D < .5) { c = mix(c, c * c * (3. - 2. * c), .35); c += vec3(.012, .013, .02) * (1. - grey); } // darker darks, that are never quite black
  o = vec4(c + (hash(gl_FragCoord.xy) - .5) / 120., 1);
}`;
/** What's right before your eyes, far out of focus: 1 leaves, 2 grass, 3 firs. Painted once. */
export const FRONT = TOP + `
float shape(vec2 p) {
  float half_ = .5 * R.x / R.y, on = 0.;
  if (kind == 2) for (int k = 0; k < 90; k++) { // more of it to the sides
    float f = float(k), h = hash(vec2(f, 1.)), g = hash(vec2(f, 2.)), side = f < 52. ? -1. : 1., x = side * half_ * (1.06 - .66 * h * h), tall = (.13 + .3 * g) * (1.1 - .85 * h), y = p.y + .03, u = clamp(y / tall, 0., 1.);
    if (y > tall) continue; float d = abs(p.x - x - (hash(vec2(f, 3.)) - .42) * .26 * u * u * side * -1.), wide = .012 * (1. - u * .85) + .002; on = max(on, smoothstep(wide + .012, wide * .1, d) * smoothstep(1., .75, y / tall));
  }
  if (kind == 3) for (int k = 0; k < 4; k++) { // the edge of the wood you stand in
    float f = float(k), side = k < 2 ? -1. : 1., x = abs(p.x - side * (half_ + .03 - .1 * mod(f, 2.) - .05 * hash(vec2(f, 1.)))), high = 1.35 - .5 * mod(f, 2.) - .15 * hash(vec2(f, 2.)), y = (p.y + .1) / high, row = y * 15. + f * .4 + .5 * noise(vec2(x * 30., y * 6. + f * 9.)); if (y > 1.) continue;
    float reach = (1. - y) * .21 * (.62 + .5 * hash(vec2(floor(row), f))) * (1.05 - .75 * fract(row)); on = max(on, smoothstep(.022, -.022, x - reach + .01));
  }
  if (kind == 1) for (int b = 0; b < 3; b++) { // twigs that hang into view, mostly on one side
    float f = float(b); vec2 from = b < 2 ? vec2(half_ + .06, 1.04 - .2 * f) : vec2(-half_ - .05, 1.07), way = b < 2 ? normalize(vec2(-1., -.3 - .3 * f)) : normalize(vec2(1., -.75)), q = p - from; float long_ = b < 2 ? .56 - .14 * f : .3;
    for (int k = 0; k < 26; k++) {
      float t = (float(k) + .5) / 26.; vec2 h = vec2(hash(vec2(f, float(k) + 5.)), hash(vec2(f, float(k) + 50.))); float s = k % 2 == 0 ? 1. : -1., a = atan(way.y, way.x) + s * (.35 + 1.1 * h.x), len = .026 + .026 * h.y, thin = len * (.34 + .14 * h.x);
      vec2 v = q - way * t * long_ - vec2(0., -.14 * t * t); v = vec2(dot(v, vec2(cos(a), sin(a))), dot(v, vec2(-sin(a), cos(a)))); v.x -= len; on = max(on, smoothstep(1.7, .1, length(vec2(v.x / len, v.y / thin))));
    }
    vec2 e = way * long_; float t = clamp(dot(q, e) / dot(e, e), 0., 1.); on = max(on, smoothstep(.013, .0, length(q - e * t - vec2(0., -.14 * t * t))));
  }
  return on;
}
void main() {
  vec2 uv = gl_FragCoord.xy / R, p = vec2((uv.x - .5) * R.x / R.y, uv.y); float on = 0.;
  for (int i = 0; i < 24; i++) { float f = float(i) + hash(gl_FragCoord.xy); on += shape(p + sqrt(f / 24.) * .011 * vec2(cos(f * 2.4), sin(f * 2.4))) / 24.; } // a disc of light for every dot, as in a camera
  vec3 dark = soft(uv, 4.) * .2 + vec3(.006, .008, .012); on *= .94; o = vec4(dark * on, on);
}`;
