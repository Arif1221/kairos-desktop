// Places: skies, hills, a forest, a farm. They keep their own colours; only small things take the cover's.
// What stands still in a moving one (grass, leaves, houses) is painted once, with great care, on up to two sheets (A and B). Wind and light then move over it cheaply.
// Small things that fly (petals, leaves, a mill's vanes) are the `bits`: spot() says where each one is (its middle and half its size; v is passed on), bit() draws it there.

import { MORE, MORE_NAMES } from "./moreArt.ts";

type Colour = readonly [light: number, rich: number, turn: number];
type Place = { colours: readonly Colour[]; code: string; sheets?: number; bits?: number };

export const PLACE_HEAD = `
#define MAIN 6.2831853
float ink(float d) { return smoothstep(.0009, -.0009, d); }
float seg(vec2 p, vec2 a, vec2 b, float r, float s) { vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(r, s, h); }
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
mat2 spin(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float puff(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d = 1.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), at = g + hash2(i + g) - f; d = min(d, dot(at, at)); }
  return 1. - sqrt(d);
}
float billow(vec2 p, int n) { float v = 0., a = .5; for (int i = 0; i < UPTO(n); i++) { v += a * puff(p); p = TURN * p * 2.07 + 11.; a *= .5; } return v; }
// Heaped clouds, bright where the sun gets in. few: how much sky is left open. The sheet joins up at its left and right ends, so it can drift for ever.
float mass(vec2 q) { return clouds(q * 1.5, 3) * 1.25 + billow(q * 3.4 + .25 * noise(q * 9.), 6) * .95; }
// Everything here and in foliage() is called from one place only: the driver copies the code out for every call, and that took it up to 20 seconds.
float heap(vec2 q) { float wide = HALF * 2., s = smoothstep(.72, 1., q.x / wide), v = 0.; for (int i = 0; i < UPTO(2); i++) { float part = i == 0 ? 1. - s : s; if (part > 0.) v += part * mass(q + 31. - vec2(wide * float(i), 0.)); } return v; }
vec4 cumulus(vec2 q, vec2 sun, float few, vec3 shade, vec3 lit) {
  float f = 0., in_ = 0.; for (int i = 0; i < UPTO(7); i++) { float v = heap(q + sun * float(i) * .028) - few; if (i == 0) { f = v; if (f < 0.) break; } else in_ += clamp(v, 0., .5); }
  if (f < 0.) return vec4(0);
  float light = exp(-in_ * 1.3), rim = smoothstep(.12, .0, f);
  return vec4(mix(shade, lit, clamp(light * 1.35 + rim * .3, 0., 1.)), smoothstep(0., .055, f));
}
// Grass on a slope, d below its crest: how far up its blade (x), which blade (y), is there any (z). Blades get bigger towards you by \`grow\`.
vec3 grass(float x, float d, float size, float grow) {
  vec3 g = vec3(0., 0., step(0., d)); float step_ = grow * .3 * size, first = max(floor(log(1. + grow * max(d, 0.)) / step_), 0.);
  for (int i = 0; i < UPTO(8); i++) {
    float row = first + float(i), at = (exp(row * step_) - 1.) / grow, big = size * (1. + grow * at), wide = big * .2, col = floor(x / wide + hash(vec2(row, 3.)) * 7.);
    for (int j = -1; j <= UPTO(1); j++) {
      float id = col + float(j), h = hash(vec2(id, row)), y = (at - d) / (big * (.45 + .95 * h)); if (y < 0. || y > 1.) continue;
      float lean = (hash(vec2(id, row + 40.)) - .5) * 3.4 + .5, mid = (id + .5 - hash(vec2(row, 3.)) * 7.) * wide;
      if (abs(x - mid - lean * wide * y * y) < wide * .42 * (1. - y * .9)) g = vec3(y, h, 1.);
    }
  }
  return g;
}
// The grass that stands in front of whatever is on it: how high it comes. Nothing meets the ground in a straight line.
float tuft(float x, float size) { float v = 0.; for (int i = 0; i < 2; i++) { float w = x / size * (3.2 + float(i) * 1.7) + float(i) * 5.3, k = floor(w); v = max(v, size * (.25 + .75 * hash(vec2(k, 60.))) * pow(1. - abs(fract(w) * 2. - 1.), .7)); } return v; }
// Flower heads in that grass: how round (x), which one (y), is there one (z).
vec3 heads(float x, float d, float size, float grow, float few) {
  vec3 g = vec3(0); float step_ = grow * .9 * size, first = max(floor(log(1. + grow * max(d - size, 0.)) / step_), 0.);
  for (int i = 0; i < UPTO(5); i++) {
    float row = first + float(i), at = (exp(row * step_) - 1.) / grow, big = size * (1. + grow * at), col = floor(x / big + hash(vec2(row, 13.)) * 5.);
    for (int j = -1; j <= UPTO(1); j++) {
      float id = col + float(j); vec2 h = hash2(vec2(id, row + 70.)); if (hash(vec2(id, row + 20.)) < few) continue;
      vec2 q = vec2(x - (id + .2 + .6 * h.x - hash(vec2(row, 13.)) * 5.) * big, at - d - big * (.6 + .5 * h.y)) / (big * (.2 + .16 * h.x)); q.y *= 1.5;
      float r = length(q), petals = .62 + .38 * pow(abs(cos(atan(q.y, q.x) * 2.5 + h.y * 9.)), .55);
      if (r < petals) g = vec3(1. - r, h.x, 1.);
    }
  }
  return g;
}
// Leaves over each other, from the dark ones inside to the ones the sun is on. body: above 0 inside the crown.
vec4 foliage(vec2 p, float body, float many, vec3 dark, vec3 light, vec2 sun) {
  vec4 c = vec4(0); if (body < -.08) return c;
  float lump = many * .13, lit = 0.; for (int i = 0; i < UPTO(2); i++) lit += (i == 0 ? 1.7 : -1.7) * billow(p * lump + sun * .32 * float(i), 3); lit = clamp(lit + .47, 0., 1.);
  for (int k = 0; k < UPTO(7); k++) {
    float f = float(k); vec2 q = spin(f * 1.3) * p * many * (1. + f * .06) + f * 7.7, i = floor(q), u = fract(q);
    float full = smoothstep(-.06, .07, body - f * .004) * (1. - f * .05);
    for (int y = -1; y <= UPTO(1); y++) for (int x = -1; x <= UPTO(1); x++) {
      vec2 g = vec2(x, y), h = hash2(i + g + f * 3.); if (hash(i + g + f * 9. + 5.) > full) continue;
      vec2 l = spin(h.x * MAIN) * (u - g - .2 - .6 * h); l.x *= .62; float w = .3 * (1. - l.x * l.x * 7.); if (abs(l.x) > .38 || abs(l.y) > w) continue;
      float on = lit * (.35 + f * .13) + (h.y - .5) * .3 + (l.y > 0. ? .05 : -.05);
      c = vec4(mix(dark, light, clamp(on, 0., 1.)), 1.);
    }
  }
  return c;
}
// Someone on a chair, seen from the side, as high as 1. With a book, or just looking.
vec4 sitter(vec2 q, vec3 shirt, vec3 legs, vec3 skin, float book) {
  vec4 c = vec4(0); float e = .012;
  #define PUT(d, col) { float on = smoothstep(e, -e, d); c = vec4(mix(c.rgb, col, c.a > 0. ? on : 1.), max(c.a, on)); }
  float chair = min(min(seg(q, vec2(-.2, 0.), vec2(-.17, .4), .012, .012), seg(q, vec2(.2, 0.), vec2(.17, .4), .012, .012)), min(seg(q, vec2(-.19, .4), vec2(.2, .4), .018, .018), min(seg(q, vec2(-.17, .4), vec2(-.25, .84), .013, .013), seg(q, vec2(-.19, .16), vec2(.19, .16), .008, .008))));
  vec3 wood = vec3(.2, .13, .09);
  PUT(chair, wood) PUT(seg(q, vec2(-.23, .74), vec2(-.21, .6), .02, .02), wood)
  PUT(min(seg(q, vec2(.24, .46), vec2(.36, .06), .06, .045), seg(q, vec2(.36, .04), vec2(.46, .02), .035, .022)), legs * .62)
  PUT(min(min(seg(q, vec2(-.08, .47), vec2(.27, .5), .085, .07), seg(q, vec2(.27, .49), vec2(.3, .07), .068, .05)), seg(q, vec2(.3, .035), vec2(.41, .02), .035, .024)), legs)
  float body = seg(q, vec2(-.08, .5), vec2(-.05 + book * .03, .78), .105, .085); vec3 cloth = shirt * (.72 + .4 * smoothstep(-.12, .1, q.x + (q.y - .6) * .3));
  PUT(body, cloth)
  PUT(seg(q, vec2(-.045 + book * .03, .83), vec2(-.03 + book * .06, .92), .036, .034), skin * .8)
  vec2 head = q - vec2(-.015 + book * .07, .975); head = spin(-book * .4) * head;
  PUT(min(length(head * vec2(1.06, .92)) - .068, seg(head, vec2(.05, -.01), vec2(.078, -.018), .012, .006)), skin)
  PUT(max(min(length((head - vec2(-.02, .018)) * vec2(.98, 1.)) - .073, length(head - vec2(.022, .05)) - .045), -(length(head - vec2(.075, -.035)) - .072)), vec3(.06, .045, .05))
  if (book > .5) { PUT(box(spin(-.5) * (q - vec2(.31, .68)), vec2(.085, .012)), vec3(.9, .86, .76)) PUT(box(spin(.75) * (q - vec2(.34, .72)), vec2(.085, .012)), vec3(.42, .3, .2)) }
  PUT(min(seg(q, vec2(-.05 + book * .02, .76), vec2(.05 + book * .05, .56), .042, .034), 9.), shirt * .86)
  PUT(seg(q, vec2(.05 + book * .05, .56), vec2(.22 + book * .06, .55 + book * .1), .032, .024), book > .5 ? shirt * .95 : skin)
  return c;
}
// A flower close by, out of focus: how much of it there is. soft: how far out.
float cosmos(vec2 q, float turn, float soft) { float r = length(q), a = atan(q.y, q.x) + turn; return smoothstep(1. + soft, 1. - soft, r / (.78 + .22 * abs(cos(a * 4.)))); }
float tri(vec2 p, vec2 a, vec2 b, vec2 c) { // less than 0 inside
  vec2 e = b - a, f = c - b, g = a - c; float way = sign(e.x * f.y - e.y * f.x);
  return -min(min(way * (e.x * (p.y - a.y) - e.y * (p.x - a.x)) / length(e), way * (f.x * (p.y - b.y) - f.y * (p.x - b.x)) / length(f)), way * (g.x * (p.y - c.y) - g.y * (p.x - c.x)) / length(g));
}
float wind(vec2 p) { return noise(vec2(p.x * 2.6 - T * .7, p.y * 3. + T * .1)) - .5; }
vec3 rainbow(float x) { vec3 c = exp(-pow((vec3(x) - vec3(.3, .5, .72)) * vec3(4.2, 4.6, 4.4), vec3(2.))); return mix(c, vec3(dot(c, vec3(.33))), .18) * smoothstep(0., .25, x) * smoothstep(1., .75, x); }
// Someone standing with their back to us, as high as 1: how far away their outline is. hem: how wide the coat falls.
float stander(vec2 q, float hem) {
  float coat = max(abs(q.x) - mix(hem, .082, smoothstep(0., .62, q.y)) - .008 * sin(q.x * 60.) * smoothstep(.4, 0., q.y), max(-q.y, q.y - .76)), arms = min(seg(vec2(abs(q.x), q.y), vec2(.092, .73), vec2(.118, .4), .04, .03), seg(q, vec2(-.08, .745), vec2(.08, .745), .05, .05));
  return min(min(coat, arms), min(seg(q, vec2(0., .78), vec2(0., .86), .042, .036), length((q - vec2(0., .895)) * vec2(1.1, .95)) - .082));
}
`;

const PLAIN = [[8, 50, 0], [20, 50, 0], [36, 55, 0], [54, 60, 0], [70, 60, 0], [90, 40, 0], [44, 60, -50]] as const;

export const PLACES = {
  meadow: {
    colours: PLAIN, sheets: 2, bits: 35,
    code: `
float crest(float x) { return .3 + .17 * exp(-pow((x - .04) * 2.3, 2.)) + .012 * sin(x * 9. + 1.) + .02 * noise(vec2(x * 7., 3.)); }
float fore(float x) { return .13 + .22 * smoothstep(.1, .95, x) + .2 * smoothstep(-.15, -.95, x) + .02 * noise(vec2(x * 6., 8.)); }
vec4 lawn(float x, float d, float size, float grow, vec3 dark, vec3 light, float few, float seed) {
  vec3 g = grass(x + seed, d, size, grow), f = heads(x + seed, d, size * 1.25, grow, few); if (g.z + f.z == 0.) return vec4(0);
  float patch_ = clouds(vec2(x * 3. + seed, d * 7.), 4), sun = smoothstep(.28, .66, patch_) * .75 + .5 * exp(-d * 16.);
  vec3 c = mix(dark, light, clamp(g.x * (.45 + sun) + (g.y - .5) * .22, 0., 1.));
  c = mix(c, vec3(.78, .72, .36), step(.88, g.y) * g.x * .7);
  if (f.z > 0.) c = mix(mix(vec3(.72, .22, .5), vec3(.98, .66, .82), f.x + .3 * f.y), vec3(.95, .9, .96), step(.8, f.y)) * (.62 + .5 * sun);
  return vec4(c, 1.);
}
vec4 sheet(int n, vec2 uv, vec2 p) {
  if (n == 1) { vec2 q = vec2(uv.x * HALF * 2., p.y); return cumulus(q * vec2(1., 1.25), normalize(vec2(-.5, .8)), mix(.93, 1.3, smoothstep(.3, .95, p.y)), vec3(.44, .55, .74), vec3(1., .98, .95)); }
  vec4 c = vec4(0); float d = crest(p.x) - p.y;
  vec2 q = (p - vec2(.03, crest(.03) - .012)) / .2; if (abs(q.x) < .7 && q.y < 1.2) { c = sitter(q, vec3(.93, .92, .9) * mix(.16, 1., step(.5, fract(q.y * 17.))), vec3(.17, .18, .22), vec3(.52, .34, .26), 0.); }
  q = (p - vec2(.24, crest(.24) - .012)) / .2; // a gramophone with a flower for a horn
  if (abs(q.x) < .8 && q.y < 1.3 && q.y > -.1) {
    float e = .008; vec3 brass = vec3(.86, .6, .22); vec2 from = vec2(.12, .34), axis = normalize(vec2(-.72, .6)), v = q - from; v = vec2(dot(v, axis), dot(v, vec2(axis.y, -axis.x))); float t = clamp(v.x / .62, 0., 1.), wide = .022 + .31 * pow(t, 2.4);
    PUT(box(q - vec2(.02, .11), vec2(.2, .1)) - .012, vec3(.4, .19, .1) * (.7 + .5 * smoothstep(.0, .22, q.y) + .25 * (noise(q * vec2(9., 90.)) - .5))) PUT(box(q - vec2(.02, .235), vec2(.23, .014)), vec3(.62, .34, .18)) PUT(box(q - vec2(.02, .262), vec2(.17, .009)), vec3(.05, .05, .06))
    PUT(seg(q, vec2(.17, .25), vec2(.21, .33), .016, .016), brass) PUT(seg(q, vec2(.21, .33), from, .018, .02), brass)
    if (v.x > 0. && v.x < .62) PUT(abs(v.y) - wide, mix(vec3(.42, .14, .3), vec3(1., .62, .74), smoothstep(-.9, .9, v.y / wide)) * (.86 + .14 * step(.5, fract(v.y / wide * 3.5))))
    vec2 m = vec2((v.x - .62) * 2.7, v.y); float a = atan(m.y, m.x), lip = length(m) - .3 - .035 * abs(cos(a * 4.)); PUT(lip, mix(vec3(1., .7, .82), vec3(.9, .4, .6), smoothstep(-.02, -.16, lip))) PUT(length(m) - .19, mix(vec3(.2, .04, .12), vec3(.8, .3, .5), smoothstep(.05, .2, length(m))))
  }
  vec4 far = lawn(p.x, d, .02, 4., vec3(.05, .11, .04), vec3(.5, .62, .2), .68, 0.); if (far.a > 0.) c = vec4(far.rgb * (1. - .55 * smoothstep(.02, .22, d) * smoothstep(-.1, .5, p.x + d)), 1.);
  vec4 near = lawn(p.x, fore(p.x) - p.y, .05, 3., vec3(.02, .06, .03), vec3(.3, .44, .12), .62, 7.); return near.a > 0. ? near : c;
}
vec3 scene(vec2 uv, vec2 p) {
  float low = min(crest(p.x), .5) - p.y, still_ = smoothstep(.07, .12, length((p - vec2(.05, crest(.04) + .08)) * vec2(1., .8))), w = wind(p);
  vec4 land = texture(A, uv + vec2(w * .009 * still_ * smoothstep(-.03, .12, low), 0.)); vec3 c = vec3(0);
  if (land.a < .995) {
    c = mix(vec3(.58, .76, .93), vec3(.1, .3, .64), smoothstep(.28, 1.05, p.y)); vec2 roll = vec2(clouds(p * 3. + T * .03, 2), clouds(p * 3. + 9. - T * .025, 2)) - .5;
    c = over(c, texture(B, vec2(uv.x + T * .0035, clamp(uv.y, .002, .998)) + roll * .012));
  }
  if (land.a > 0.) land.rgb *= 1. + (smoothstep(.35, .7, clouds(vec2(p.x * 1.1 + T * .045, p.y * 2.), 2)) - .55) * .5 + w * .22; // shadows of clouds, and wind that turns the blades to the light
  c = over(c, land);
  return c * (.96 + L * .06);
}
vec4 spot(float f, out vec4 v) {
  if (f < 13.) { // flowers right before your eyes
    vec2 h = hash2(vec2(f, 2.)), h2 = hash2(vec2(f, 5.)); float r = .022 + .05 * h.y * h.y;
    vec2 at = vec2((fract(f * .381 + h.x * .2) * 2.3 - 1.15) * HALF, .02 + .32 * h2.x * smoothstep(.0, .8, abs(fract(f * .381 + h.x * .2) - .5) * 2.)); at.x += .016 * sin(T * .9 + f * 2.) + .02 * wind(at * 2.); at.y += .005 * sin(T * 1.3 + f);
    v = vec4(at, r, 0.); float top = at.y + r * 1.4; return vec4(at.x, top * .5 - .01, r * 1.4, top * .5 + .01);
  }
  f -= 13.; float life = T * (.05 + .02 * hash(vec2(f, 1.))) + f * .37, k = fract(life), high = hash(vec2(f, floor(life))); // what it plays: petals, more of them when it's loud
  v = vec4(vec2(.175 - (HALF + .3) * k * (.75 + .4 * high), crest(.24) + .135 + (.02 + .42 * high) * sqrt(k) * (1. - .45 * k) + .035 * sin(k * 11. + f * 2.) * smoothstep(0., .3, k)), k, high);
  return vec4(v.xy, vec2(f > 13. + L * 14. ? 0. : .013));
}
vec4 bit(float f, vec4 v, vec2 p) {
  vec4 b = vec4(0); vec2 q = p - v.xy;
  if (f < 13.) {
    vec2 h = hash2(vec2(f, 2.)), h2 = hash2(vec2(f, 5.)); float r = v.z; b = put(b, vec3(.16, .3, .1), smoothstep(.007, .0, abs(q.x + .02 * q.y)) * step(q.y, 0.) * .35);
    q = spin(h.x * .8 - .4) * q; q.y *= 1.35; float a = cosmos(q / r, h2.y * 6., .34); vec3 pink = mix(mix(vec3(.86, .3, .56), vec3(1., .7, .84), h2.y), C[4], .25);
    b = put(b, mix(pink * .8, pink, smoothstep(-r, r, q.y)), a * .86); b = put(b, vec3(.98, .8, .32), smoothstep(r * .4, 0., length(q)) * .75);
  } else {
    f -= 13.; q = spin(T * .9 + f) * q; q.x *= 1.9 + sin(T * 1.7 + f);
    b = put(b, mix(vec3(1., .74, .86), C[4], .5 * step(.6, v.w)), smoothstep(.0105, .006, length(q)) * smoothstep(0., .05, v.z) * smoothstep(1., .9, v.z) * .95);
  }
  return b * vec4(vec3(.96 + L * .06), 1.);
}`,
  },
  grove: {
    colours: PLAIN, sheets: 1, bits: 26,
    code: `
float ground(float x) { return .2 + .035 * sin(x * 3. + 2.) + .05 * noise(vec2(x * 3., 1.)); }
#define TRUNK (HALF * .34)
float bole(vec2 p) { // the great tree
  vec2 q = p - vec2(TRUNK, .16); float bark = (noise(vec2(q.x * 40. + q.y * 6., q.y * 9.)) - .5) * .014;
  float d = abs(q.x + .03 * sin(q.y * 5.) - .03 * q.y) - (.062 + .13 * exp(-q.y * 11.) + .05 * smoothstep(.3, .75, q.y)) + bark; d = max(d, q.y - .66);
  vec2 k = vec2(TRUNK, .66);
  d = min(d, seg(p, k + vec2(-.01, .02), k + vec2(-.2, .13), .05, .03) + bark); d = min(d, seg(p, k + vec2(-.2, .13), k + vec2(-.46, .1), .03, .015) + bark); d = min(d, seg(p, k + vec2(-.46, .1), k + vec2(-.8, .17), .015, .004) + bark);
  d = min(d, seg(p, k + vec2(-.3, .12), k + vec2(-.52, .27), .014, .004) + bark); d = min(d, seg(p, k + vec2(-.42, .1), k + vec2(-.6, .02), .009, .002) + bark);
  d = min(d, seg(p, k + vec2(.03, .0), k + vec2(.2, .16), .05, .028) + bark); d = min(d, seg(p, k + vec2(.2, .16), k + vec2(.5, .14), .028, .01) + bark); d = min(d, seg(p, k + vec2(.3, .15), k + vec2(.46, .02), .013, .003) + bark);
  d = min(d, seg(p, k, k + vec2(-.06, .4), .05, .04) + bark); return min(d, seg(p, k + vec2(.04, 0.), k + vec2(.1, .4), .04, .03) + bark);
}
vec4 sheet(int n, vec2 uv, vec2 p) {
  vec4 c = vec4(0); vec2 sun = vec2(-.12, .97), to = normalize(sun - p); float near = exp(-length(p - sun) * 2.1);
  float t = bole(p); if (t < .002) { float e = .008; float side = clamp((bole(p + vec2(-e, e * .6)) - t) / e, -1., 1.); vec3 bark = mix(vec3(.022, .035, .03), vec3(.3, .23, .11), smoothstep(-.2, 1., side) * (.18 + near)) * (.6 + .7 * noise(vec2(p.x * 120., p.y * 22.))); c = vec4(bark, ink(t)); }
  float roof = p.y - (.76 - .1 * smoothstep(.1, 1., abs(p.x - TRUNK * .6)) + .2 * (noise(vec2(p.x * 3.4, 4.)) - .5)) + .28 * (clouds(p * 5., 3) - .46);
  float open_ = smoothstep(.05, .3, length((p - sun) * vec2(.8, 1.)));
  float d = ground(p.x) - p.y; vec3 g = grass(p.x, d, .034, 5.);
  if (g.z > 0.) c = vec4(mix(vec3(.012, .03, .022), mix(vec3(.2, .28, .1), vec3(.62, .56, .22), exp(-abs(p.x + .12) * 3.)), g.x * (.35 + .5 * noise(p * vec2(7., 16.)))), 1.);
  for (int i = -1; i < UPTO(10); i++) { // the crown of the tree, then red bushes, the far ones first
    if (i < 0 ? p.y < .45 : p.y > .5) continue; float f = float(max(i, 0)); vec2 h = hash2(vec2(f, 31.)); float x = (fract(f * .618 + .13) * 2.2 - 1.1) * HALF, y = ground(x) + .005 - f * .022, r = .035 + .009 * f + .03 * h.x; if (abs(x + .1) < .17 && f > 3.) x += .3 * sign(x + .1);
    vec2 q = p - vec2(x, y); float body = r * .8 - length(q * vec2(.72, 1.)) + .05 * (noise(p * 24. + f) - .5);
    bool crown = i < 0; vec4 b = foliage(p + f * .37, crown ? roof * 1.1 - (1. - open_) * .1 : body * 1.6 - .02, crown ? 68. : 92. - f * 4.5, crown ? vec3(.02, .035, .024) : vec3(.07, .014, .02), crown ? mix(vec3(.24, .16, .055), vec3(1., .7, .26), near * 1.7) : mix(vec3(.72, .1, .08), vec3(1., .34, .2), h.y * exp(-abs(x) * 1.2)), to); if (b.a > 0.) c = b;
  }
  vec2 q = (p - vec2(-.1, .125)) / .235; // a stag, made of light
  if (abs(q.x) < .8 && q.y < 1.5 && q.y > -.05) {
    float w = min(seg(q, vec2(-.17, .52), vec2(.17, .53), .115, .105), min(seg(q, vec2(-.2, .56), vec2(-.31, .82), .08, .048), seg(q, vec2(-.31, .85), vec2(-.44, .79), .046, .024)));
    w = min(w, min(seg(q, vec2(-.21, .46), vec2(-.23, .24), .045, .022), min(seg(q, vec2(-.23, .24), vec2(-.215, .02), .02, .017), min(seg(q, vec2(-.13, .46), vec2(-.1, .25), .045, .022), seg(q, vec2(-.1, .25), vec2(-.14, .02), .019, .016)))));
    w = min(w, min(seg(q, vec2(.2, .5), vec2(.26, .28), .075, .024), min(seg(q, vec2(.26, .28), vec2(.225, .02), .021, .017), min(seg(q, vec2(.15, .48), vec2(.18, .26), .06, .022), seg(q, vec2(.18, .26), vec2(.14, .02), .019, .016)))));
    w = min(w, min(seg(q, vec2(.265, .58), vec2(.32, .5), .03, .014), seg(q, vec2(-.285, .88), vec2(-.2, .9), .022, .006)));
    for (int i = 0; i < 2; i++) { vec2 k = q - vec2(-.31 + float(i) * .03, .89); k.x -= .02 * float(i); float far = 1. - .1 * float(i); k /= far; w = min(w, min(min(seg(k, vec2(0), vec2(.1, .14), .013, .012), seg(k, vec2(.1, .14), vec2(.12, .3), .012, .01)), min(min(seg(k, vec2(.12, .3), vec2(.04, .46), .01, .004), seg(k, vec2(.03, .05), vec2(-.09, .12), .01, .004)), min(seg(k, vec2(.1, .14), vec2(-.02, .24), .01, .004), seg(k, vec2(.12, .27), vec2(.21, .38), .01, .004))))); }
    float on = smoothstep(.01, -.01, w) * smoothstep(-.02, .1, q.y + .1 * (noise(p * 70.) - .5)); vec3 light = mix(vec3(1., .97, .8), vec3(.72, .66, .42), smoothstep(-.0, -.07, w)) * (.82 + .3 * smoothstep(.2, .9, q.y) + .2 * (noise(q * 14.) - .5)); c = vec4(mix(c.rgb, light, c.a > 0. ? on : 1.), max(c.a, on));
  }
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 sun = vec2(-.12, .97), v = p - sun; float far = length(v), a = atan(v.x, -v.y);
  vec3 c = mix(vec3(.05, .1, .09), vec3(.32, .4, .32), exp(-far * 1.5)); c += vec3(.95, .7, .32) * exp(-far * 5.5) * .9;
  for (int i = 0; i < 3; i++) { float f = float(i), x = p.x * (4.2 - f * .9) + f * 3.7 + .1 * sin(p.y * 4. + f), id = floor(x), h = hash(vec2(id, f + 3.)); c = mix(c, c * (.72 - f * .13), smoothstep(.02, -.01, abs(fract(x) - .3 - h * .4) - (.03 + .05 * h) * (1. + .7 * exp(-max(p.y - .2, 0.) * 9.))) * step(.3, h)); } // more trees, deep in the mist
  float fog = clouds(p * 2.6 + vec2(T * .03, -T * .012), 4); c = mix(c, vec3(.5, .56, .44), smoothstep(.35, .8, fog) * .42 * exp(-far * .9));
  float beams = smoothstep(.36, .8, noise(vec2(a * 9. + T * .02, T * .05)) * .62 + noise(vec2(a * 23. - T * .03, 5. + T * .07)) * .38) * smoothstep(1.35, .1, far) * smoothstep(1.5, .3, abs(a));
  c += vec3(.62, .6, .4) * beams * .42;
  float w = wind(p); vec4 land = texture(A, uv + vec2(w, w * .4) * .006 * (smoothstep(.62, .8, p.y) + smoothstep(.3, .15, p.y) * smoothstep(.12, .2, abs(p.x + .1))));
  land.rgb *= 1. + smoothstep(.55, .85, noise(p * 30. + T * vec2(.3, .5))) * .35;
  c = over(c, land);
  c += vec3(.62, .55, .32) * beams * (.24 + L * .16 + K * .05) * (.6 + .6 * fog); c += vec3(.5, .36, .14) * exp(-far * 3.4) * .55;
  c = mix(c, vec3(.36, .42, .34), .3 * smoothstep(.34, .12, p.y) * smoothstep(.04, .2, p.y) * smoothstep(.3, .75, clouds(vec2(p.x * 2. - T * .04, p.y * 6.), 3)));
  vec2 deer = (p - vec2(-.12, .27)) * vec2(1., .8); c += vec3(1., .86, .5) * (.2 + L * .22 + K * .08) * exp(-length(deer) * 9.);
  for (int i = 0; i < 7; i++) { // lanterns on strings; the music turns them up
    float f = float(i); vec2 h = hash2(vec2(f, 55.)); float x = (fract(f * .381 + .06) * 1.9 - .95) * HALF, y = .5 + .17 * h.x; if (abs(x - TRUNK) < .1) x -= .2; x += (.8 - y) * .09 * sin(T * (.5 + .2 * h.y) + f * 2.); vec2 q = p - vec2(x, y); float r = .015 + .008 * h.y;
    c = mix(c, vec3(.05, .05, .03), smoothstep(.0016, .0004, abs(q.x - q.y * .05)) * step(r, q.y) * step(p.y, .84) * .8); float on = .62 + .2 * sin(T * .8 + f * 2.4) + L * .5 + K * .25; vec3 warm = mix(vec3(1., .66, .24), C[4], .4 * step(.55, h.y));
    c += warm * on * .34 * exp(-length(q) * 17.); c = mix(c, mix(warm, vec3(1., .95, .75), smoothstep(r, 0., length(q))) * min(on + .25, 1.15), smoothstep(.0015, -.0015, box(q, vec2(r * .5, r * .75)) - r * .4)); c = mix(c, vec3(.1, .06, .03), smoothstep(.001, -.001, box(q - vec2(0., r * 1.15), vec2(r * .55, r * .12))));
  }
  float mote = stars(p * 26. + vec2(T * .05, T * .09), .07, .74); return c + vec3(1., .85, .5) * mote * beams * .8;
}
vec4 spot(float f, out vec4 v) { // leaves coming down
  vec2 h = hash2(vec2(f, 77.)); float life = T * (.035 + .03 * h.x) + h.y, k = floor(life);
  v = vec4((hash(vec2(f, k)) * 2. - 1.) * HALF + .06 * sin(T * .7 + f * 4.) + fract(life) * .12, 1.05 - fract(life) * 1.0, h); return vec4(v.xy, vec2(.035));
}
vec4 bit(float f, vec4 v, vec2 p) {
  float big = .006 + .011 * v.w * v.w; vec2 q = spin(T * (.5 + v.z) + f * 3.) * (p - v.xy); q.y *= 1.6 + 1.3 * sin(T * 1.6 + f * 2.);
  return put(vec4(0), mix(vec3(.5, .06, .03), vec3(1., .42, .14), v.z * .5 + .3 * exp(-length(p - vec2(-.12, .97)) * 1.2)), smoothstep(big, big * .55, length(q) + .25 * abs(q.x)) * .95);
}`,
  },
  farm: {
    colours: PLAIN, sheets: 1, bits: 15,
    code: `
const float SKYLINE = .3;
#define HUT vec2(-.12, .262)
#define MILL vec2(.4, .62)
vec4 sheet(int n, vec2 uv, vec2 p) {
  vec4 c = vec4(0); float top = SKYLINE + .008 * noise(vec2(p.x * 5., 2.)), d = top - p.y;
  float woods = SKYLINE + .012 + .03 * noise(vec2(p.x * 8., 7.)) * smoothstep(.1, .7, abs(p.x)) + .008 * noise(vec2(p.x * 90., 3.)); if (p.y < woods) c = vec4(.2, .055, .04, 1.);
  vec2 m = p - vec2(MILL.x, SKYLINE - .02); float up = m.y / (MILL.y - SKYLINE + .02); // the mill's tower
  if (up > 0. && up < 1.) { float wide = mix(.062, .012, up), t = abs(abs(m.x) - wide) - .0022; float rung = fract(up * 6.), z = abs(abs(m.x) - wide * abs(rung * 2. - 1.)) - .0012; t = min(t, min(z, abs(rung - .5) * .055 - .001 + step(wide, abs(m.x)))); t = min(t, abs(m.x) - .0012); float on = ink(t); if (on > 0.) c = vec4(mix(c.rgb, vec3(.09, .03, .025), c.a > 0. ? on : 1.), max(c.a, on)); }
  vec3 g = grass(p.x, d, .013, 9.); if (g.z > 0.) c = vec4(mix(vec3(.045, .02, .018), vec3(.4, .16, .06), g.x * (.3 + .55 * exp(-d * 9.) + .35 * clouds(vec2(p.x * 4., d * 14.), 3)) + (g.y - .5) * .12) + vec3(.62, .25, .06) * smoothstep(.55, 1., g.x) * (.12 + .7 * exp(-d * 11.)) * g.y, 1.);
  c.rgb *= 1. - .6 * exp(-max(HUT.y - p.y, 0.) * 55.) * smoothstep(.36, .2, abs(p.x - HUT.x - .07)); vec4 turf = c;
  vec2 q = (p - HUT) / .3; // the house: a gable towards us, its long side to the right
  float side = box(q - vec2(.44, .27), vec2(.3, .27)), front = max(max(abs(q.x + .17) - .31, -q.y), q.y - .54), gable = max(dot(vec2(abs(q.x + .17), q.y - 1.02), normalize(vec2(.5, .36))), .5 - q.y);
  float sag = .03 * sin((q.x - .1) * 3.4), roof = max(max(q.y - (1.02 - sag - .07 * smoothstep(-.17, .8, q.x)), .5 - q.y), max(-(q.x + .17 - (1.02 - q.y) * .72 * .98), q.x - (.8 + (1. - q.y) * .06)));
  float plank = .82 + .18 * step(.12, fract(q.y * 17.)) + .22 * (noise(vec2(q.x * 7., floor(q.y * 17.) * 3.1)) - .5) + .1 * noise(q * vec2(60., 8.)) - .2 * smoothstep(.55, .8, clouds(q * vec2(5., 34.), 4)) - .3 * smoothstep(.035, .0, length(fract(q * vec2(3.1, 17.)) - .5) * .3) * step(.7, hash(floor(q * vec2(3.1, 17.))));
  if (side < 0.) c = vec4(vec3(.3, .115, .06) * plank * (.55 + .6 * q.x), 1.);
  if (min(front, gable) < 0.) c = vec4(vec3(.16, .062, .045) * plank, 1.);
  if (roof < 0.) c = vec4(mix(vec3(.13, .05, .045), vec3(.62, .25, .1), smoothstep(.55, 1.02, q.y) * .8) * (.62 + .34 * smoothstep(.0, .5, fract(q.y * 26.)) * smoothstep(.0, .1, fract(q.x * 20. + .5 * mod(floor(q.y * 26.), 2.))) + .5 * (hash(floor(vec2(q.x * 20. + .5 * mod(floor(q.y * 26.), 2.), q.y * 26.))) - .4) + .2 * (noise(q * 60.) - .5)), 1.);
  float eave = abs(dot(vec2(abs(q.x + .17), q.y - 1.04), normalize(vec2(.5, .36)))) - .016; if (eave < 0. && q.y > .47 && q.y < 1.06 && abs(q.x + .17) < .42) c = vec4(.5, .2, .09, 1.);
  float porch = seg(q, vec2(-.56, .36), vec2(.12, .43), .022, .022); if (porch < 0.) c = vec4(.42, .17, .08, 1.); for (int i = 0; i < 4; i++) if (abs(q.x + .54 - float(i) * .19) < .011 && q.y < .38 && q.y > -.01) c = vec4(.1, .04, .03, 1.);
  float pipe = min(seg(q, vec2(.52, .9), vec2(.52, 1.16), .022, .022), min(seg(q, vec2(.52, 1.16), vec2(.6, 1.2), .022, .022), seg(q, vec2(.6, 1.2), vec2(.6, 1.28), .022, .03))); if (pipe < 0.) c = vec4(.1, .045, .04, 1.);
  vec2 k = (p - vec2(.17, .205)) / .115; k.x = -k.x; // an old lorry
  float lorry = min(min(box(k - vec2(.0, .42), vec2(.26, .2)), box(k - vec2(-.06, .74), vec2(.17, .14))), min(box(k - vec2(.62, .36), vec2(.36, .16)), box(k - vec2(-.34, .36), vec2(.12, .13)) - .02)); if (lorry < 0.) c = vec4(mix(vec3(.17, .07, .045), vec3(.72, .33, .13), .25 * step(.55, k.y) + smoothstep(.022, .0, -lorry) * smoothstep(.2, .5, k.y) + .3 * smoothstep(.2, .55, k.y) * step(.3, k.x)), 1.);
  if (box(k - vec2(-.06, .75), vec2(.12, .085)) < 0.) c = vec4(.75, .33, .1, 1.);
  float wheel = min(length(k - vec2(-.24, .14)), length(k - vec2(.72, .14))); if (wheel < .16) c = vec4(vec3(.03, .018, .016) + .1 * step(wheel, .06), 1.);
  if (p.y < HUT.y + tuft(p.x, .017) && k.y > 1. || p.y < .205 + tuft(p.x, .02) || p.y < HUT.y + tuft(p.x, .017) && abs(k.x) > 1.05) c = turf;
  return c;
}
vec3 sky(vec2 p) {
  float y = max(p.y - SKYLINE, 0.), deep = .34 / (y + .13); vec2 q = vec2(p.x * deep, deep * 1.7) * 1.55 + vec2(T * .012, T * .02);
  float w = clouds(q * .8, 3), f = clouds(q * vec2(1.3, 1.9) + w * 1.1, 3) * .62 + billow(q * vec2(2.4, 3.1) + w, 4) * .5, under = clouds(q * vec2(1.3, 1.9) + w * 1.1 + vec2(0., .2), 3) * .62 + billow(q * vec2(2.4, 3.1) + w + vec2(0., .3), 3) * .5;
  vec3 c = mix(vec3(1., .72, .2), vec3(.98, .42, .1), smoothstep(0., .22, y)); c = mix(c, vec3(.62, .3, .26), smoothstep(.2, .55, y)); c = mix(c, vec3(.3, .16, .2), smoothstep(.45, .75, y));
  float body = smoothstep(.4, .6, f), glow = clamp((under - f) * 2.8 + .5, 0., 1.);
  vec3 cloud = mix(vec3(.34, .07, .06), mix(vec3(1., .5, .1), vec3(1., .8, .3), exp(-y * 5.)), glow * smoothstep(.75, .05, y)); return mix(c, cloud, body * .88) + vec3(.5, .24, .04) * exp(-y * 13.);
}
vec3 scene(vec2 uv, vec2 p) {
  float w = wind(p); vec4 land = texture(A, uv + vec2(w * .005 * smoothstep(.24, .16, p.y), 0.)); vec3 c = vec3(0); if (land.a < .995) c = sky(p); vec2 h = (p - HUT) / .3;
  float rise = h.y - 1.28, thick = .035 + rise * .11, drift = .6 + rise * .34 + .16 * rise * (noise(vec2(rise * 1.6 - T * .35, 1.)) - .3); // smoke
  c = mix(c, vec3(.34, .15, .12), step(0., rise) * smoothstep(1.4, 0., rise) * smoothstep(thick, 0., abs(h.x - drift)) * (.3 + .5 * noise(vec2(h.x * 5., rise * 4. - T * .7))));
  c = over(c, land);
  float lamp = .88 + .12 * noise(vec2(T * 1.6, 1.)) + L * .12, panes = 0.; // the windows
  for (int i = 0; i < 6; i++) { vec2 at = i == 0 ? vec2(-.17, .77) : i == 1 ? vec2(-.17, .545) : i == 2 ? vec2(-.38, .19) : i == 3 ? vec2(-.17, .2) : i == 4 ? vec2(.03, .19) : vec2(.44, .28), s = i < 2 ? vec2(.038, .062) : i == 5 ? vec2(.05, .065) : vec2(.047, .085), q = h - at; float on = smoothstep(.004, -.004, box(q, s)); on *= 1. - .85 * smoothstep(.007, .003, min(abs(q.x), abs(q.y))); panes = max(panes, on); c += vec3(1., .5, .12) * .16 * lamp * exp(-length(q) * 9.); }
  c = mix(c, mix(vec3(1., .62, .16), vec3(1., .9, .5), noise(h * 9.)) * lamp, panes);
  for (int i = 0; i < 2; i++) { vec2 q = p - vec2(.052 + float(i) * .022, .244); float r = length(q * vec2(1., 1.2)); c += vec3(1., .82, .5) * (.0016 / (r + .0016) * smoothstep(.1, 0., r) + .22 * exp(-r * 22.)) * (.85 + .15 * lamp); }
  c += vec3(.95, .42, .1) * .34 * lamp * exp(-pow((p.y - .222) * 38., 2.)) * exp(-pow((p.x - .1) * 5.4, 2.)) * (.6 + .5 * noise(p * vec2(90., 40.))); // light on the grass
  return c;
}
vec4 spot(float f, out vec4 v) {
  if (f < 1.) { v = vec4(MILL, 0., 0.); return vec4(MILL, vec2(.2)); }
  f -= 1.; float life = T * (.03 + .03 * hash(vec2(f, 4.))) + f * .29; v = vec4((hash(vec2(f, floor(life))) * 2. - 1.) * HALF + .05 * sin(T * .5 + f), .02 + fract(life) * .55, fract(life), 0.); return vec4(v.xy, vec2(.006));
}
vec4 bit(float f, vec4 v, vec2 p) {
  vec2 m = p - v.xy; float r = length(m); vec4 b = vec4(0);
  if (f > .5) return vec4(vec3(1., .6, .22) * smoothstep(.005, 0., r) * .8 * sin(v.z * 3.14), 0.); // sparks
  float a = atan(m.y, m.x) + T * .55, k = 8., s = (fract(a / MAIN * k) - .5) * MAIN / k * r; // the mill's vanes
  float vane = max(abs(s + .004) - (.004 + .1 * r), max(.094 - r, r - .185)), arm = max(abs(s) - .002, r - .18); b = put(b, (vec3(.11, .035, .03) + vec3(.2, .06, .01) * step(0., s)) * (.7 + .6 * noise(vec2(s * 700., r * 34. + floor(a / MAIN * k) * 9.))), ink(min(vane, arm)));
  float shine = pow(abs(cos(atan(m.y, m.x) - .7)), 14.), groove = .5 + .5 * sin(r * 1500.); b = put(b, vec3(.045, .02, .022) + vec3(.03, .014, .01) * groove + vec3(.75, .36, .14) * shine * (.35 + .4 * groove) * (1. + K * .4), ink(r - .084)); // a record in the middle
  vec3 label = mix(C[3], C[4], step(.0, sin(a * 2.)) * .45) * 1.05; b = put(b, label, ink(r - .03)); b = put(b, vec3(.06, .02, .02), ink(abs(r - .02) - .0008) + ink(r - .004)); return b + vec4(C[4] * .1 * exp(-r * 16.) * (L + K * .5), 0.);
}`,
  },
  above: {
    colours: PLAIN, sheets: 1,
    code: `
const float FAR = .43;
// The room: two sliding doors pushed open, a beam above, mats and a rug on the floor. z: how much sun could fall there.
vec4 sheet(int n, vec2 uv, vec2 p) {
  float l = -HALF * .62, r = HALF * .66, a = 0.; vec3 c = vec3(0);
  float floor_ = .19 - .035 * p.x * .5, beam = .9 + .05 * p.x;
  if (p.y < floor_) { // mats
    float deep = .22 / (floor_ - p.y + .2); vec2 q = vec2(p.x * deep, deep) * 2.2; float straw = .74 + .3 * noise(vec2(q.x * 190., q.y * 9.)) * (.6 + .4 * sin(q.y * 420.)), band = min(abs(fract(q.x * .62 + .28) - .5), 1.);
    c = mix(vec3(.17, .2, .09), vec3(.26, .29, .12), noise(q * 3.)) * straw; c = mix(c, vec3(.045, .04, .03), smoothstep(.022, .016, band));
    vec2 k = spin(.13) * (q - vec2(-1.25, .86)); if (k.x < .55 && k.y < 1.) { vec2 t = abs(fract(k * vec2(3.4, 6.8)) - .5); float pat = step(.24, t.x + t.y) * step(t.x + t.y, .34) + step(t.x + t.y, .09), fringe = step(.49, k.x); c = mix(mix(vec3(.3, .035, .05), vec3(.52, .3, .16), pat * .75), vec3(.08, .05, .1), step(.42, k.x) * step(k.x, .46)) * (.7 + .5 * noise(k * vec2(60., 90.))); c = mix(c, vec3(.4, .32, .2), fringe); }
    c = mix(c, vec3(.11, .06, .04), smoothstep(.028, .024, floor_ - p.y)); a = 1.;
  }
  for (int s = 0; s < 2; s++) { // the doors, in perspective: nearer means bigger
    float sgn = s == 0 ? -1. : 1., edge = s == 0 ? l : r, away = (p.x - edge) * sgn; if (away < 0.) continue;
    float t = away / (HALF - abs(edge) + .02), lo = floor_ - .13 * t - .01, hi = mix(.8, 1.08, t), y = (p.y - lo) / (hi - lo); if (y < 0. || y > 1.) continue;
    float x = t * (1.35 - .35 * t); vec2 cell = vec2(x * 3., (y - .27) / .73 * 7.); float bar = min(min(fract(cell.x), 1. - fract(cell.x)) / 3., min(fract(cell.y), 1. - fract(cell.y)) / 10.);
    vec3 wood = vec3(.12, .062, .04) * (.75 + .5 * noise(vec2(x * 50., y * 6.))), paper = mix(vec3(.2, .3, .52), vec3(.52, .62, .8), smoothstep(.1, 1., y) * (s == 1 ? 1. : .55)) * (.92 + .1 * noise(p * 70.));
    c = y < .27 ? wood * (.8 + .5 * step(.08, fract(x * 9.))) : mix(wood, paper, smoothstep(.007, .012, bar)); float frame = min(min(x, y), 1. - y); c = mix(wood * 1.7, c, smoothstep(.028, .036, min(frame, abs(y - .27) + .012))); a = 1.;
  }
  if (p.y > beam) { float k = p.y - beam; c = vec3(.085, .05, .036) * (.7 + .7 * noise(vec2(p.x * 5., p.y * 90.))) * (1. + 1.6 * smoothstep(.012, .0, k)); if (k > .055) c *= .45; a = 1.; }
  return vec4(c, a);
}
// A whale from the side, its head at -1 and its tail at 1: the colour, and how much of it there is.
vec4 whale(vec2 q) {
  if (abs(q.x) > 1.25 || abs(q.y) > .7) return vec4(0);
  float beat = sin(T * .7), t = clamp((q.x + 1.) * .5, 0., 1.); q.y -= (.12 * beat - .05) * t * t * 2. + .04 * sin(q.x * 2. + T * .7) - .1 * t; float back = .245 * pow(max(sin(3.1416 * pow(t, .5)), 0.), .75) + .022 * smoothstep(1., .8, t), belly = -.27 * pow(max(sin(3.1416 * pow(t, .42)), 0.), .85) - .02 * smoothstep(1., .8, t);
  float d = max(max(q.y - back, belly - q.y), abs(q.x) - 1.); d = min(d, seg(q, vec2(.28, .2), vec2(.42, .27), .03, .008)); vec2 k = q - vec2(.96, .0); k.y -= .16 * beat * k.x; d = min(d, min(seg(k, vec2(0.), vec2(.2, .17 + .05 * beat), .035, .012), seg(k, vec2(0.), vec2(.24, -.03 + .06 * beat), .035, .012)));
  float e = .012; float on = smoothstep(e, -e, d), under = smoothstep(.02, -.1, q.y + .06 + .1 * smoothstep(.0, -1., q.x)); vec3 c = mix(vec3(.09, .19, .36), vec3(.4, .58, .8), smoothstep(.02, .24, q.y) * .75 + .15 * noise(q * 14.));
  c = mix(c, mix(vec3(.6, .72, .86), vec3(.36, .48, .66), smoothstep(.36, .5, abs(fract(q.y * 21. + q.x * 1.4) - .5))), under * smoothstep(.45, -.1, q.x)); c = mix(c, vec3(.02, .04, .08), smoothstep(.02, .012, length(q - vec2(-.62, .0)))); c += vec3(.5, .6, .7) * smoothstep(.035, .0, abs(d)) * step(0., q.y) * .5;
  float fin = seg(q, vec2(-.32, -.12), vec2(-.02 + .06 * beat, -.42 - .05 * beat), .07, .02); c = mix(c, vec3(.13, .25, .44), smoothstep(e, -e, fin)); return vec4(c, max(on, smoothstep(e, -e, fin)));
}
float drift(vec2 q) { return clouds(q * .5, 2) * 1.1 + billow(q * 1.1, 3) * .8; }
vec3 scene(vec2 uv, vec2 p) {
  vec4 room = texture(A, uv); vec3 c = vec3(0); vec2 sun = vec2(-HALF * .27, .72);
  if (room.a < .99) {
    float up = p.y - FAR;
    if (up > 0.) {
      c = mix(vec3(.5, .8, 1.), vec3(.05, .26, .78), smoothstep(0., .24, up)); c = mix(c, vec3(.01, .06, .34), smoothstep(.15, .6, up));
      float deep = .3 / (up + .1); vec2 q = vec2(p.x * deep * 1.5, deep * 2.) + vec2(3. + T * .008, T * .016); float w = clouds(q * .9, 3), f = clouds(q * 1.5 + w * 1.6, 5), g = clouds(q * 1.5 + w * 1.6 + (sun - p) * .3, 4);
      float body = smoothstep(.44, .7, f) * smoothstep(0., .06, up), near = exp(-length(p - sun) * 3.4); c = mix(c, mix(vec3(.2, .36, .66), vec3(1.), clamp((f - g) * -3.2 + .42 + near * .8, 0., 1.)), body * .92);
    } else { // the clouds from above
      c = mix(vec3(.05, .19, .3), vec3(.14, .4, .62), smoothstep(-.3, 0., up));
      vec3 heaps = vec3(0); float open_ = 1.;
      for (int i = 8; i >= 0; i--) { // slices through them, the high ones first, until nothing shows through any more
        float f = float(i), deep = (.62 - f * .026) / (.014 - up); vec2 q = vec2(p.x * deep, deep + T * .07) * 1.15; float k = drift(q) - .74 - f * .045; if (k < 0.) continue;
        float on = smoothstep(0., .05, k); heaps += open_ * on * mix(vec3(.3, .46, .74), vec3(1., 1., 1.), clamp(f / 8. * .85 + k * .5 + .12, 0., 1.)); open_ *= 1. - on; if (open_ < .004) break;
      }
      c = c * open_ + heaps;
      c = mix(vec3(.62, .88, 1.), c, smoothstep(0., .1, -up));
    }
    vec2 v = p - sun; float r = length(v), a = atan(v.y, v.x); c += vec3(.9, .96, 1.) * (smoothstep(.045, .03, r) + .55 * exp(-r * 9.) + .5 * exp(-r * (15. + 9. * sin(a * 16.) * sin(a * 7. + T * .1))) + exp(-abs(up) * 34.) * .3 * exp(-abs(v.x) * 2.));
    for (int i = 0; i < 2; i++) { // a whale and its calf
      float f = float(i), big = i == 0 ? .2 : .085, go = fract(T * .0085 + .56 - f * .035), dive = sin(go * 12.6 + f * 1.3); vec2 at = vec2((1.25 - go * 2.5) * HALF * .95 + f * .12, .5 + .07 * dive - f * .035), q = spin(.22 * cos(go * 12.6 + f * 1.3)) * ((p - at) / big); vec4 w = whale(q);
      float foam = smoothstep(.0, .1, p.y - .37 - f * .015 - .07 * clouds(vec2(p.x * 7. + T * .05, p.y * 5. + f), 3) + .03); c = mix(c, mix(vec3(.62, .84, 1.), w.rgb, .4 + .48 * foam), w.a * foam);
    }
  }
  float leaf = smoothstep(.42, .6, clouds(p * vec2(4.5, 8.) + vec2(sin(T * .35) * .14, T * .02), 3)), patch_ = leaf * smoothstep(.2, .02, p.y) * smoothstep(HALF * 1.1, 0., abs(p.x - .16 - (.2 - p.y) * 1.3)); // sun through leaves, on the floor
  room.rgb *= 1. + vec3(3.4, 3., 1.5) * patch_; room.rgb += vec3(.1, .17, .3) * .32 * room.a * smoothstep(HALF * .35, HALF * .7, abs(p.x)) * smoothstep(1., .4, p.y); c = over(c, room);
  vec2 k = p - vec2(-HALF * .6, .9); float swing = .035 * sin(T * .8) + .014 * sin(T * 1.9); k.x -= swing * -k.y * 1.6; // a wind chime
  c = mix(c, vec3(.05, .035, .03), ink(min(seg(k, vec2(0), vec2(0., -.1), .0012, .0012), box(k + vec2(0., .1), vec2(.03, .003))))); for (int i = 0; i < 5; i++) { float f = float(i) - 2., x = f * .0125 + .003 * sin(T * 1.7 + f * 2.); float d = seg(k, vec2(x, -.105), vec2(x, -.2 - .02 * cos(f * 1.3)), .0028, .0028); c = mix(c, mix(vec3(.24, .26, .32), vec3(.9, .95, 1.), smoothstep(.002, -.001, abs(k.x - x + .001))), ink(d)); }
  c += vec3(1., .95, .8) * stars(p * 24. + vec2(T * .06, -T * .03), .05, .8) * .35 * smoothstep(.55, .1, p.y); return c * (.96 + L * .07);
}`,
  },
  cliff: {
    colours: PLAIN, sheets: 2, bits: 5,
    code: `
float ledge(float x) { return .56 + .02 * sin(x * 7.) - .05 * smoothstep(-.3, -.42, x) + .05 * smoothstep(.1, .7, x) + .008 * noise(vec2(x * 30., 2.)); }
float brink(float y) { float d = .56 - y; return -.4 + .62 * d + .5 * d * d + .05 * (noise(vec2(y * 7., 4.)) - .5) + .03 * (noise(vec2(y * 26., 8.)) - .5); } // where the rock falls away
vec4 sheet(int n, vec2 uv, vec2 p) {
  if (n == 1) { vec2 q = vec2(uv.x * HALF * 2., p.y); return cumulus(q * vec2(1., 1.05) + vec2(0., 5.), normalize(vec2(-.35, .9)), mix(.72, 1.55, smoothstep(.0, .62, p.y)), vec3(.36, .5, .86), vec3(.95, .97, 1.)); }
  vec4 c = vec4(0); vec2 sun = normalize(vec2(-.6, .8));
  float wall = p.x - (HALF * .62 + .16 * smoothstep(1., .5, p.y) * (noise(vec2(p.y * 5., 3.)) - .3) - .16 * smoothstep(.75, .45, p.y) + .03 * noise(vec2(p.y * 22., 6.)) + .1 * smoothstep(.7, 1.05, p.y)); // the mountain behind
  float d = ledge(p.x) - p.y, in_ = p.x - brink(p.y); vec3 stone = vec3(0);
  if (wall > 0. || in_ > 0. && d > 0.) { // layers that lean, cracks, and light on the edges
    vec2 k = crags(vec2(p.x * 13. + p.y * 4., p.y * 9. - p.x * 5.)); float layers = noise(vec2(p.x * 3., p.y * 46. - p.x * 20. + 5. * noise(p * 7.)));
    stone = mix(vec3(.05, .07, .14), vec3(.6, .6, .64), clamp(k.y * .85 + (layers - .5) * .35 + (k.x - .5) * .5, 0., 1.)) * (.86 + .28 * noise(p * 420.)); stone = mix(stone, vec3(.2, .27, .14), .55 * smoothstep(.52, .75, clouds(p * 17. + 3., 3)));
  }
  if (wall > 0.) c = vec4(stone * vec3(.62, .72, .95), 1.);
  vec2 t = p - vec2(-.31, .73); // the tree by the edge
  float stem = min(seg(p, vec2(-.285, .54), vec2(-.3, .64), .01, .007), min(seg(p, vec2(-.3, .64), vec2(-.35, .72), .006, .003), seg(p, vec2(-.3, .63), vec2(-.265, .72), .005, .003))); if (stem < 0.) c = vec4(mix(vec3(.1, .07, .06), vec3(.42, .32, .25), clamp(.5 - (p.x + .292) * 45. + .6 * (noise(p * vec2(420., 60.)) - .5), 0., 1.)), 1.);
  bool ground = in_ > 0. && d > 0.; float leafy = -1., many = 95.; vec3 dark = vec3(.02, .1, .09), light = vec3(.24, .56, .2);
  if (ground) leafy = clouds(p * vec2(14., 7.) + 2., 4) - .53 - d * .2, many = 90.; // moss on the rock
  else if (wall > 0.) leafy = clouds(p * vec2(6., 3.) + 4., 4) - .44 + .35 * smoothstep(.75, .5, p.y), many = 70., dark = vec3(.015, .07, .08), light = vec3(.12, .36, .2); // ivy
  else if (p.x < -.1) leafy = .083 - length(t * vec2(.85, 1.15)) + .06 * (noise(p * 24.) - .5) + .02 * noise(p * 60.), many = 165., dark = vec3(.02, .1, .05), light = vec3(.52, .8, .2); // the tree
  else leafy = .05 - length((p - vec2(.2, .585)) * vec2(.8, 1.)) + .03 * (noise(p * 30.) - .5), many = 165., dark = vec3(.015, .09, .06), light = vec3(.18, .5, .2); // a bush
  vec4 leaves = foliage(p, leafy, many, dark, light, sun); if (leaves.a > 0.) c = leaves;
  vec2 h = p - vec2(-.05, .565); // the house
  float body = box(h - vec2(0., .035), vec2(.1, .042)), roof = max(abs(h.y - .098 + .16 * abs(h.x - .03)) - .0055, abs(h.x - .0) - .135), gable = max(h.y - (.095 - .16 * abs(h.x - .03)), max(.07 - h.y, abs(h.x) - .1));
  if (min(body, gable) < 0.) c = vec4(mix(vec3(.66, .76, .98), vec3(.93, .96, 1.), smoothstep(.02, .035, h.x)) * (.78 + .22 * smoothstep(-.005, .05, h.y)) * (.97 + .06 * clouds(h * 260., 3)) * (1. - .16 * smoothstep(.22, .0, fract(h.y * 150.)) * step(h.y, .078)) * (1. - .25 * smoothstep(.062, .078, h.y)), 1.);
  if (roof < 0.) c = vec4(mix(vec3(.5, .58, .72), mix(vec3(.72, .42, .34), vec3(.93, .62, .48), smoothstep(.0, .2, fract(h.x * 150.))), step(0., h.y - .098 + .16 * abs(h.x - .03))), 1.);
  for (int i = 0; i < 4; i++) { vec2 q = h - (i < 3 ? vec2(-.074 + float(i) * .024, .042) : vec2(.055, .033)), b = i < 3 ? vec2(.008, .016) : vec2(.017, .029); if (box(q, b + .0022) < 0.) c = vec4(.3, .33, .42, 1.); if (abs(q.x) < b.x + .004 && abs(q.y + b.y + .0028) < .0011) c = vec4(.97, .97, 1., 1.); } // frames and sills
  if (h.x < -.1 && h.x > -.135 && abs(h.y - .068) < .003) c = vec4(.8, .88, 1., 1.); if (abs(h.x + .131) < .0018 && h.y > 0. && h.y < .07) c = vec4(.8, .88, 1., 1.);
  if (abs(h.x + .06) < .001 && h.y > .1 && h.y < .19) c = vec4(.3, .38, .6, 1.); if (abs(h.y - .182 - .12 * (h.x + .06)) < .001 && abs(h.x + .06) < .032) c = vec4(.3, .38, .6, 1.);
  if (in_ > 0. && d > -.03) {
    vec3 g = grass(p.x, d, .011, 7.), f = heads(p.x, d, .0085, 7., .42 - .25 * clouds(vec2(p.x * 6., d * 9.), 2)); float shade = smoothstep(-.03, .05, p.x - .42 + d * .62 + .04 * noise(p * 14.)) , turf = smoothstep(.04, -.02, .02 + d * .34 - in_ * .55 + .16 * (clouds(p * vec2(11., 8.), 4) - .5));
    if (d > 0.) c = vec4(stone * (.6 + .5 * smoothstep(.2, .0, d)), 1.);
    if (ground && leaves.a > 0.) c = leaves;
    if (turf > .5 && g.z > 0.) {
      vec3 green = mix(vec3(.04, .2, .08), vec3(.55, .86, .22), clamp(g.x * .7 + .35 * clouds(vec2(p.x * 9., d * 18.), 3) + .3 * exp(-d * 14.), 0., 1.)); if (f.z > 0.) green = mix(vec3(.6, .7, .95), vec3(.97, .98, 1.), f.x + .4);
      float path = abs(p.x - .05 - d * 1.05 - .05 * sin(d * 9.)) - .003 - d * .018 + .012 * (noise(p * 60.) - .5) * (.3 + d); green = mix(green, mix(vec3(.42, .32, .2), vec3(.84, .72, .5), .55 * noise(p * vec2(150., 260.)) + .45 * noise(p * 34.)), smoothstep(.004, -.004, path) * smoothstep(0., .03, d)); c = vec4(mix(green, green * vec3(.2, .34, .62), shade * .8), 1.);
    }
  }
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(vec3(.72, .83, .93), vec3(.2, .43, .72), smoothstep(.1, 1., p.y)); vec2 roll = vec2(clouds(p * 3.4 + T * .04, 2), clouds(p * 3.4 + 9. - T * .03, 2)) - .5;
  vec2 far = p - vec2(HALF * .2, .82); float r = length(far), disc = smoothstep(.1505, .1495, r); vec2 tilt = spin(-.42) * far; // another world, there by day too
  float lit = smoothstep(-.11, .13, dot(far, vec2(-.6, .75))), bands = 0., storm = 0.; if (r < .152) { vec2 z = tilt / .15; z.x = asin(clamp(z.x / sqrt(max(1. - z.y * z.y, .02)), -1., 1.)) + T * .01; float curl = clouds(z * vec2(2.2, 9.), 4); bands = clouds(vec2(z.x * .9 + curl * 1.6, z.y * 7. + curl * 1.5 + 4.), 4); storm = smoothstep(.16, .05, length((z - vec2(.34 + T * .01, -.34)) * vec2(1., 2.1)) + .04 * curl); }
  vec3 world = mix(c, mix(mix(mix(vec3(.56, .5, .66), vec3(.96, .8, .68), smoothstep(.34, .5, bands)), vec3(1., .96, .9), smoothstep(.5, .68, bands)), mix(C[4], vec3(1., .72, .56), .5), storm * .8) * (.62 + .45 * smoothstep(-.08, .13, dot(far, vec2(-.6, .75)))), .16 + .66 * lit); float ringR = length(tilt * vec2(1., 4.6)), ring = smoothstep(.2, .204, ringR) * smoothstep(.285, .28, ringR) * (.12 + .88 * noise(vec2(ringR * 120., 1.)) * (.6 + .4 * noise(vec2(ringR * 420., 4.)))) * smoothstep(.0015, .004, abs(ringR - .257));
  c = mix(c, vec3(.86, .92, 1.), ring * .5 * (1. - disc)); c = mix(c, world, disc); c = mix(c, vec3(.93, .96, 1.), ring * .62 * disc * step(tilt.y, 0.));
  c = over(c, texture(B, vec2(uv.x + T * .003, clamp(uv.y, .002, .998)) + roll * .014)); float w = wind(p * 1.4);
  for (int i = 0; i < 4; i++) { // balloons, in the colours of the cover
    float f = float(i), big = .062 - f * .013; vec2 at = vec2(mod(T * (.006 - f * .001) + f * .53 + .35, HALF * 2.4) - HALF * 1.2, .6 + .1 * sin(f * 2.3 + 1.) + .012 * sin(T * .35 + f * 2.) - f * .03), q = (p - at) / big; if (dot(q, q) > 6.) continue;
    float k = max(-.35 - q.y, 0.), wide = q.y > -.35 ? sqrt(max(1. - q.y * q.y, 0.)) : .937 - .374 * k - .207 * k * k, bag = max(abs(q.x) - wide, -1.55 - q.y), e = .02 / (big * 14.), side = clamp(q.x / max(wide, .05), -1., 1.); if (q.y > .3) bag = length(q) - 1.;
    float gore = asin(side) * 6. + .8, strip = smoothstep(-.12, .12, sin(gore)), fold = abs(sin(gore)); // each strip of cloth bulges between its seams
    vec3 cloth = mix(C[3], mix(C[4], vec3(1., .97, .92), .7), strip) * (.34 + .78 * smoothstep(-1., .9, dot(vec2(side, q.y), vec2(-.62, .6)))) * (.78 + .22 * smoothstep(0., .5, fold)) + vec3(1., .95, .85) * .16 * pow(max(1. - length(q - vec2(-.42, .42)), 0.), 2.); cloth *= 1. - .35 * smoothstep(.03, .0, abs(q.y + 1.28)); // the hem
    c = mix(c, cloth, smoothstep(e, -e, bag)); vec2 o_ = q + vec2(0., 2.08); c = mix(c, mix(vec3(.2, .12, .07), vec3(.66, .45, .26), .5 * step(.5, fract(o_.x * 14. + .5 * floor(o_.y * 22.))) + .5 * smoothstep(.2, -.2, o_.x)) * (.7 + .5 * smoothstep(.1, .13, o_.y)), smoothstep(e, -e, box(o_, vec2(.19 + .1 * o_.y, .14)))); for (int j = 0; j < 4; j++) c = mix(c, vec3(.24, .2, .2), .75 * smoothstep(.028, .006, abs(q.x - (float(j) - 1.5) * mix(.115, .125, (q.y + 1.94) / .4))) * step(q.y, -1.54) * step(-1.95, q.y));
    c += vec3(1., .6, .2) * exp(-length(q + vec2(0., 1.3)) * 3.) * smoothstep(.5, 1., sin(T * .5 + f * 2.)) * .35 * smoothstep(e, -e, bag);
  }
  float leafy = smoothstep(.1, .05, length((p - vec2(-.31, .73)) * vec2(.85, 1.15))), lawn = smoothstep(.52, .4, p.y); vec4 land = texture(A, uv + vec2(w * (.007 * leafy + .004 * lawn), w * .002 * leafy)); land.rgb *= 1. + w * .3 * lawn; c = over(c, land);
  vec2 h = p - vec2(-.05, .565); float glass_ = 0.; for (int i = 0; i < 4; i++) { vec2 q = h - (i < 3 ? vec2(-.074 + float(i) * .024, .042) : vec2(.055, .033)); glass_ = max(glass_, smoothstep(.0012, -.0012, box(q, i < 3 ? vec2(.008, .016) : vec2(.017, .029))) * (i < 3 ? 1. : 1. - .7 * smoothstep(.0022, .0008, min(abs(q.x), abs(q.y - .006))))); }
  c = mix(c, vec3(1., .9, .42) * (.94 + .06 * sin(T * .9)), glass_); c += vec3(.9, .7, .25) * (.1 + L * .1) * exp(-length(h - vec2(0., .03)) * 18.);
  for (int i = 0; i < 3; i++) { // mist that streams over the slope
    float f = float(i); vec2 q = vec2(p.x * (1.5 + f * .4) - T * (.05 + f * .02) + f * 5., (p.y + .24 * p.x) * (3.6 + f) - T * .012); float low = smoothstep(.36 - f * .07, -.02, p.y - .1 * p.x - .02); if (low <= 0.) continue; float m = clouds(q + clouds(q * 1.6 + T * .03, 2), 4);
    c = mix(c, vec3(.88, .94, 1.), smoothstep(.55, 1.05, m + low * .42) * low * .92);
  }
  return c * (.96 + L * .06);
}
vec4 spot(float f, out vec4 v) { v = vec4(mod(T * .022 + f * .045 + .3 * hash(vec2(f, 1.)), HALF * 2.4) - HALF * 1.2, .8 + .035 * sin(f * 2.4) + .012 * sin(T * .4 + f), 0., 0.); return vec4(v.xy, vec2(.0135)); } // gulls
vec4 bit(float f, vec4 v, vec2 p) { vec2 q = (p - v.xy) / .013; float flap = .55 * sin(T * 4.6 + f * 1.7); return put(vec4(0), vec3(.95, .97, 1.) * (.96 + L * .06), smoothstep(.16, .04, abs(q.y - abs(q.x) * flap + .12 * q.x * q.x)) * step(abs(q.x), 1.)); }`,
  },
  ribbon: {
    colours: [[8, 50, 0], [20, 50, 0], [36, 55, 0], [58, 74, 0], [74, 72, 30], [90, 40, 0], [56, 66, -60]], sheets: 1, bits: 16,
    code: `
float down(float x) { return .19 + .12 * smoothstep(-1., 1., x) + .012 * sin(x * 4.); }
vec4 sheet(int n, vec2 uv, vec2 p) {
  vec4 c = vec4(0); vec2 at = vec2(-.06, down(-.06) - .006), q = (p - at) / .25; if (abs(q.x) < .7 && q.y < 1.2) c = sitter(q, mix(vec3(.24, .27, .15), vec3(.7, .66, .4), step(.55, fract(q.x * 22. + q.y * 5.))), vec3(.07, .07, .08), vec3(.7, .45, .3), 1.);
  float d = down(p.x) - p.y; vec3 g = grass(p.x, d, .008, 14.); if (g.z == 0.) return c;
  float roll = clouds(vec2(p.x * 2.2, d * 6. + p.x), 3); vec3 grassy = mix(vec3(.13, .1, .02), vec3(.78, .56, .16), clamp(g.x * .55 + roll * .65 + .35 * exp(-d * 20.) - d * .8, 0., 1.)); grassy = mix(grassy, vec3(.3, .36, .1), .35 * noise(p * vec2(5., 9.)));
  float fall = smoothstep(.075, .0, abs(d - .012 - (p.x + .06) * .04) * (1.6 + 2. * step(d, .012))) * smoothstep(-.12, -.02, p.x) * smoothstep(.32, .05, p.x); return vec4(grassy * (1. - .72 * fall), 1.);
}
// The ribbon's threads at s across it (-1 to 1): their colour, and how much of them there is.
vec4 threads(float x, float s, float tilt) {
  float run = x * .7 - T * .05, fold = s + .22 * sin(x * 2.1 + s * 2.2 + T * .08), silk = 0., hue = 0.;
  for (int i = 0; i < 4; i++) { float k = float(i), n = noise(vec2(fold * (6. * pow(2.7, k)) + k * 7., run * (.5 + k * .3) + k * 3.)); silk += n * pow(.8, k); if (i < 2) hue += n * (.62 - k * .2); }
  silk /= 2.95; hue = fract(hue * 1.25 + fold * .32 + T * .008);
  vec3 a = vec3(1., .82, .26), b = vec3(1., .56, .38), d = vec3(.93, .6, .82), e = vec3(.6, .54, .86), g = vec3(.98, .92, .68), m = vec3(.46, .74, .74); a = mix(a, C[4], .4); e = mix(e, C[6], .4); b = mix(b, C[3], .3);
  float z = hue * 6.; vec3 col = mix(a, b, smoothstep(0., 1., z)); col = mix(col, d, smoothstep(1., 2., z)); col = mix(col, e, smoothstep(2., 3., z)); col = mix(col, m, smoothstep(3., 4., z)); col = mix(col, g, smoothstep(4., 5., z)); col = mix(col, a, smoothstep(5., 6., z));
  col *= .7 + .62 * silk + .12 * tilt; col += .2 * smoothstep(.62, .85, silk) * (1. + K * .5); return vec4(col, smoothstep(1.02, .82 - .3 * silk, abs(s)) * (.72 + .28 * smoothstep(.25, .55, silk)));
}
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(vec3(.46, .66, .68), vec3(.1, .32, .42), smoothstep(.25, 1., p.y));
  vec2 q = vec2(p.x * 1.1 - T * .01, p.y * 3.4 - p.x * .7); float f = clouds(q * 1.7 + 1.6 * clouds(q * 1.3 + 4., 3), 5); c = mix(c, mix(vec3(.86, .6, .46), vec3(1., .9, .74), smoothstep(.5, .8, f)), smoothstep(.52, .84, f) * smoothstep(.55, .85, p.y) * .85);
  float x = p.x, mid = .5 + .15 * sin(x * 3. + 2.6 + T * .06) + .05 * sin(x * 5.4 - T * .09) + .1 * x + L * .012, wide = .2 + .05 * sin(x * 2.3 + T * .07), tilt = cos(x * 3. + 2.6 + T * .06) * .45;
  float s = (p.y - mid) / wide; s += .07 * sin(x * 7. + s * 3. - T * .16); // where we are across the ribbon, -1 to 1
  if (abs(s) < 1.25) { vec4 k = threads(x, s, tilt); c = mix(c, k.rgb, k.a); }
  vec2 book = vec2(.028, down(-.06) + .172); float out_ = x - book.x; // the story leaves the book, and joins it
  c += vec3(1., .85, .5) * .3 * exp(-length(p - book) * 26.) * (1. + L * .6);
  if (out_ > 0.) {
    float t = smoothstep(0., .62, out_), y = mix(book.y + out_ * .25 + .05 * sin(out_ * 9. - T * .5) * smoothstep(0., .2, out_), mid - wide * .25, t * t), thin = .005 + .115 * pow(t, 1.35); float s2 = (p.y - y) / thin; if (abs(s2) < 1.25) { vec4 k = threads(x + .7, s2 * .9 + .3, .2); k.a *= smoothstep(1., .7, abs(s2)) * smoothstep(0., .015, out_) * smoothstep(1., .75, t); c = mix(c, k.rgb * 1.08, k.a); }
  }
  float still_ = smoothstep(.1, .18, abs(p.x + .02)), w = wind(p); vec4 land = texture(A, uv + vec2(w * .004 * still_ * smoothstep(.3, .1, p.y), 0.)); land.rgb *= 1. + w * .25 * smoothstep(.02, -.02, p.y - down(p.x));
  c = over(c, land); return c + vec3(1., .82, .5) * .05 * exp(-abs(p.y - down(p.x)) * 16.);
}
vec4 spot(float f, out vec4 v) { float k = fract(T * (.06 + .04 * hash(vec2(f, 2.))) + f * .31); v = vec4(vec2(.028, down(-.06) + .172) + vec2(k * .55, .17 * k * (hash(vec2(f, 6.)) * 1.7 - .35) + .02 * sin(k * 12. + f)), k, 0.); return vec4(v.xy, vec2(.012)); } // and some of its pages
vec4 bit(float f, vec4 v, vec2 p) { float k = v.z; vec2 q = spin(T * .8 + f) * (p - v.xy); return put(vec4(0), mix(vec3(1., .97, .86), C[4], .4 * step(.6, hash(vec2(f, 8.)))), smoothstep(.0012, -.0012, box(q, vec2(.0052, .0035) * (.6 + k))) * smoothstep(0., .06, k) * smoothstep(1., .8, k)); }`,
  },
  cafe: {
    colours: [[8, 50, 0], [20, 50, 0], [40, 80, 0], [58, 90, 0], [72, 90, 30], [92, 50, 0], [56, 86, -70]], sheets: 1,
    code: `
#define POST (HALF * .3)
const float SILL = .27;
#define CUP vec2(-HALF * .2, .16)
vec4 sheet(int n, vec2 uv, vec2 p) {
  vec4 c = vec4(0); float grain = noise(vec2(p.x * 160., p.y * 7.)), grainH = noise(vec2(p.x * 7., p.y * 190.));
  float post = abs(p.x - POST) - .042, side = HALF * .93 - abs(p.x), top = .95 - p.y; // the window's frame
  if (post < 0. || side < 0.) { float x = post < 0. ? post : side; c = vec4(vec3(.17, .066, .04) * (.55 + .6 * grain) * (1. + 1.4 * smoothstep(-.007, -.002, x) * step(x, 0.)) * (1. - .55 * smoothstep(-.012, -.018, x) * smoothstep(-.03, -.022, x)), 1.); }
  if (top < 0.) c = vec4(vec3(.13, .05, .033) * (.6 + .5 * grainH), 1.);
  if (p.y < SILL + .045) { float k = SILL + .045 - p.y; c = vec4(vec3(.2, .08, .045) * (.6 + .6 * grainH) * (1. + 1.7 * smoothstep(.006, .0, k)) * (1. - .6 * smoothstep(.014, .03, k)), 1.); }
  if (p.y < SILL) { float deep = .2 / (SILL - p.y + .1); vec3 wood = mix(vec3(.13, .042, .022), vec3(.34, .125, .05), clouds(vec2(p.x * deep * 2.2, deep * 34.), 4)); c = vec4(wood * (.55 + .5 * smoothstep(SILL, 0., p.y)) * (1. + .9 * smoothstep(.008, .0, SILL - p.y)), 1.); }
  vec2 cat = (p - vec2(HALF * .62, SILL - .035)) / .24; // a cat that looks out
  { float w = min(length((cat - vec2(0., .2)) * vec2(.92, 1.)) - .23, seg(cat, vec2(0., .24), vec2(.01, .6), .2, .105)); w = min(w, length((cat - vec2(.02, .74)) * vec2(.86, 1.06)) - .13); vec2 k = vec2(abs(cat.x - .02), cat.y); w = min(w, tri(k, vec2(.03, .82), vec2(.147, .74), vec2(.122, .945))); w = max(w, -.03 - cat.y);
    float on = smoothstep(.008, -.008, w); vec3 fur = vec3(.028, .018, .026) + mix(vec3(.5, .13, .07), vec3(.22, .16, .4), smoothstep(-.15, .15, -cat.x)) * smoothstep(-.035, .004, w) * smoothstep(.1, .5, cat.y); c = vec4(mix(c.rgb, fur, c.a > 0. ? on : 1.), max(c.a, on)); }
  vec2 q = (p - CUP) / .17; float shade = length((q - vec2(.06, -.13)) * vec2(.62, 2.1)); if (p.y < SILL) c.rgb *= 1. - .62 * smoothstep(.62, .3, shade); // the cup and its saucer
  float dish = length((q - vec2(0., -.02)) * vec2(1., 3.3)) - .66, lip = length((q - vec2(0., .02)) * vec2(1., 3.3)) - .62; if (dish < 0.) c = vec4(vec3(.62, .52, .5) * (.55 + .35 * smoothstep(.6, -.6, q.x)), 1.);
  if (lip < 0.) c = vec4(mix(vec3(.93, .84, .78), vec3(.55, .42, .42), smoothstep(-.5, .6, q.x + .2 * q.y)) * (1. - .45 * smoothstep(-.12, -.3, lip) * smoothstep(-.4, .3, q.x)), 1.);
  vec2 k = q - vec2(.44, .37); float ear = abs(length(k * vec2(1., .92)) - .15) - .034; if (ear < 0. && q.x > .3) c = vec4(mix(vec3(.9, .8, .75), vec3(.42, .3, .32), smoothstep(-.02, .034, abs(length(k * vec2(1., .92)) - .15)) * .6 + .3 * smoothstep(.1, -.2, k.y)), 1.);
  float y = clamp((q.y - .02) / .6, 0., 1.), w = .24 + .2 * pow(y, .55), bowl = max(abs(q.x) - w, max(.62 - q.y > 0. ? -1. : length(q * vec2(1., 3.6) - vec2(0., 2.23)) - w, -(q.y - .02 + .05 * (1. - q.x * q.x * 12.)))); if (bowl < 0. && q.y > -.03 && q.y < .75) { float x = q.x / w; c = vec4(mix(vec3(.98, .9, .84), vec3(.36, .25, .3), smoothstep(-.5, 1.05, x)) * (.82 + .18 * y) + vec3(.35, .08, .06) * pow(max(x, 0.), 5.), 1.); }
  float rim = length((q - vec2(0., .62)) * vec2(1., 3.6)); if (rim < .445) c = vec4(mix(vec3(1., .94, .88), vec3(.62, .48, .46), smoothstep(-.4, .5, q.x)), 1.); if (rim < .4) c = vec4(mix(vec3(.6, .5, .47), vec3(.8, .7, .64), smoothstep(-.4, .4, q.x)), 1.); if (length((q - vec2(0., .605)) * vec2(1., 3.8)) < .375) c = vec4(mix(vec3(.09, .03, .018), vec3(.36, .15, .06), smoothstep(.2, .4, rim) * smoothstep(.4, -.3, q.x)), 1.);
  return c;
}
float tube(float d) { return .0024 / (abs(d) + .0024) * smoothstep(.09, 0., abs(d)) ; }
vec3 street(vec2 p) {
  vec3 c = mix(vec3(.06, .035, .09), vec3(.015, .02, .06), smoothstep(.3, .95, p.y));
  for (int i = 0; i < 3; i++) { // houses across the street, their windows out of focus
    float f = float(i); vec2 q = vec2(p.x * (3.2 - f * .5) + f * 3.3, p.y); float id = floor(q.x), high = .62 + .36 * hash(vec2(id, f)) - f * .1; if (p.y > high) continue; c = mix(c, vec3(.035, .024, .055) * (1. + f * .4), .75); vec2 g = vec2(fract(q.x) * 5., p.y * 17.), at = floor(g); float on = step(.66, hash(at + id * 9. + f * 5.)) * step(.5, at.x) * step(at.x, 3.5); vec2 u = (fract(g) - .5) / vec2(5. * 1.05, 17. / (3.2 - f * .5) * 1.05); float r = length(u) * 15.; c += on * mix(vec3(1., .6, .24), vec3(.3, .5, .95), step(.8, hash(at + id + 2.))) * smoothstep(.46, .34, r) * .2;
    vec2 v = p * (5. + f * 2.4) + f * 7.3, cell = floor(v), h = hash2(cell + f); if (h.x > .72 && p.y < .68) c += (h.y < .4 ? vec3(1., .5, .2) : h.y < .7 ? C[3] : C[6]) * smoothstep(.3, .24, length(fract(v) - .5)) * (.16 + .06 * sin(T * .6 + h.y * 40.));
  }
  float buzz = .9 + .1 * sin(T * 31.) * step(.93, noise(vec2(T * 1.4, 2.))) + L * .25;
  vec2 q = p - vec2(HALF * .64, .74); float s = min(abs(box(q, vec2(.13, .052)) - .018), 9.); vec3 red = mix(vec3(1., .22, .1), C[3], .35), blue = mix(vec3(.15, .55, 1.), C[6], .35); // a sign with a record on it
  float disc = min(abs(length(q + vec2(.075, 0.)) - .038), abs(length(q + vec2(.075, 0.)) - .012)), wave = 9.; for (int i = 0; i < 6; i++) wave = min(wave, seg(q, vec2(-.012 + float(i) * .024, -.016 - .014 * sin(float(i) * 1.9 + 1. + T * 1.6)), vec2(-.012 + float(i) * .024, .016 + .014 * sin(float(i) * 1.9 + 1. + T * 1.6)), .0025, .0025));
  c += (red * tube(s) * 1.5 + vec3(1., .7, .3) * tube(disc) * 1.2 + blue * tube(wave)) * buzz + red * .22 * exp(-length(q * vec2(.7, 1.2)) * 7.) * buzz;
  q = p - vec2(-HALF * .52, .7); float cup = min(abs(box(q + vec2(.01, 0.), vec2(.034, .028)) - .008), abs(length(q - vec2(.045, .0)) - .017) + step(q.x, .036)), up = 9.; for (int i = 0; i < 3; i++) { float x = q.x + .034 - float(i) * .023 - .005 * sin(q.y * 95. - T * 2.4); up = min(up, length(vec2(x, max(abs(q.y - .075) - .018, 0.)))); }
  c += (blue * tube(cup) * 1.5 + mix(blue, vec3(1.), .5) * tube(up) * .8) * (.92 + .08 * sin(T * 1.1)) + blue * .16 * exp(-length(q) * 9.);
  for (int i = 0; i < 2; i++) { float f = float(i), go = f < .5 ? 1. : -1., x = fract(T * (.055 + f * .02) + f * .43) * 3.4 - 1.7; vec2 at = vec2(x * go * HALF, .36 + f * .02), k = p - at; for (int j = 0; j < 2; j++) { float r = length(k - vec2(float(j) * .05, 0.)); c += (f < .5 ? vec3(1., .88, .66) : vec3(1., .14, .08)) * (smoothstep(.034, .016, r) * .5 + .2 * exp(-r * 13.)); } } // cars go by
  for (int i = 0; i < 4; i++) { // carp, as if the rain were a river
    float f = float(i), go = mod(f, 2.) < .5 ? 1. : -1., big = .1 - f * .014, k = fract(T * (.016 + f * .004) + f * .27 + .1); vec2 at = vec2((k * 2.6 - 1.3) * HALF * go, .52 + .09 * sin(f * 2.6) + .035 * sin(T * .4 + f * 2.)), v = (p - at) / big; v.x *= go; if (abs(v.x) > 1.5 || abs(v.y) > .8) continue; // v.x: 1 at the nose
    v.y -= .1 * sin(v.x * 3. + T * 2.6 + f) * smoothstep(1., -1.2, v.x); float t = clamp((1. - v.x) * .5, 0., 1.), body = abs(v.y) - .23 * pow(max(sin(3.1416 * pow(t, .6)), 0.), .8) - .02; body = max(body, abs(v.x) - 1.); vec2 u = v + vec2(.9, 0.); float tail = max(max(abs(u.y) - .05 + u.x * .62, u.x), -.55 - u.x + .3 * abs(u.y)), fin = min(tri(v, vec2(.3, .14), vec2(-.3, .14), vec2(-.25, .4)), tri(v, vec2(.35, -.12), vec2(.05, -.14), vec2(.0, -.4)));
    vec3 tint = mod(f, 2.) < .5 ? mix(vec3(1., .42, .14), C[3], .3) : mix(vec3(.4, .7, 1.), C[6], .3); float patch_ = smoothstep(.45, .55, noise(v * 2.6 + f * 7.)), scale = .92 + .08 * sin(v.x * 40.) * sin(v.y * 40.), on = smoothstep(.04, -.04, body), veil = max(smoothstep(.05, -.05, tail), smoothstep(.04, -.04, fin)) * (.45 + .3 * sin(u.y * 40.));
    c = mix(c, mix(vec3(1., .93, .86), tint, patch_) * scale * (.72 + L * .3), on * .85); c += tint * veil * .6 * (1. - on) + tint * .15 * exp(-max(body, 0.) * 5.) * (1. + K * .6);
  }
  float wet = smoothstep(.42, .3, p.y); return c + wet * (red * .16 * exp(-pow((p.x - HALF * .64) * 6., 2.)) + blue * .14 * exp(-pow((p.x + HALF * .52) * 7., 2.))) * (.5 + noise(vec2(p.x * 24., p.y * 60. - T * .5)));
}
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = vec3(0); vec4 room = texture(A, uv);
  if (room.a < .99) {
    vec2 bend = vec2(0); float glint = 0.; for (int i = 0; i < 2; i++) { float f = float(i), many = 13. + f * 11.; vec2 q = vec2(p.x * many, p.y * many * .55 + T * (.05 + .22 * hash(vec2(floor(p.x * many), f)))), id = floor(q), h = hash2(id + f * 9.); if (h.x < .45) continue; vec2 k = (fract(q) - .5 - (h - .5) * .5) * vec2(1., 1.8); float r = .1 + .13 * h.y, d = length(k), on = smoothstep(r, r * .6, d); bend += k / r * on; glint += on * smoothstep(.5, .1, length(k / r - vec2(-.35, .45))); }
    c = street(p - bend * .07) + vec3(.7, .75, .9) * glint * .16;
  }
  float buzz = .9 + L * .25; c = over(c, room);
  if (p.y < SILL + .04) { float d = SILL - p.y; vec3 back = mix(vec3(1., .22, .1), C[3], .35) * exp(-pow((p.x - HALF * .64) * 3.4, 2.)) + mix(vec3(.15, .55, 1.), C[6], .35) * exp(-pow((p.x + HALF * .52) * 4.4, 2.)) * .8; vec2 q = (p - CUP) / .17; float cup = smoothstep(.6, .75, length((q - vec2(0., .1)) * vec2(1., 1.4))) * smoothstep(.052, .066, length((p - vec2(HALF * .62, SILL + .014)) * vec2(.92, 1.))); c += back * .24 * buzz * cup * smoothstep(.3, .0, d) * (.35 + .9 * noise(vec2(p.x * 9., d * 70.))); }
  c += vec3(1., .55, .22) * .05 * smoothstep(1.1, 0., length(p - vec2(-HALF * .5, .05))); // the lamp inside
  vec2 u = p - vec2(HALF * .62 + .05, SILL - .03); float along = clamp(u.x / .13, 0., 1.), curl = sin(T * .9) * .6 + .4 * sin(T * .37), tail = abs(u.y - .006 - .05 * along * along * curl - .012 * sin(along * 5. + T * .9)) - .0085 * (1. - .35 * along); // its tail
  c = mix(c, vec3(.035, .02, .03) + vec3(.2, .05, .04) * smoothstep(-.004, .001, tail), smoothstep(.0015, -.0015, tail) * step(0., u.x) * step(u.x, .13));
  vec2 q = p - CUP - vec2(0., .11); // steam
  if (q.y > 0. && q.y < .46) { float up = q.y / .46, a = 0.; for (int i = 0; i < 2; i++) { float f = float(i), x = q.x - .022 * (f * 2. - 1.) - .07 * up * (noise(vec2(up * 2.6 - T * .3, f * 5. + 1.)) * 2. - 1.) - .02 * up * sin(up * 9. - T * .9 + f * 2.); a += smoothstep(.014 + .055 * up, 0., abs(x)) * (.4 + .7 * noise(vec2(q.x * 26., up * 6. - T * .75 + f * 3.))); } c += vec3(.86, .76, .82) * a * .3 * smoothstep(0., .12, up) * pow(1. - up, 1.3); }
  return c;
}`,
  },
  dandelion: {
    colours: [[8, 50, 0], [20, 50, 0], [36, 55, 0], [58, 60, 0], [74, 60, 30], [92, 40, 0], [50, 60, -60]], sheets: 2, bits: 16,
    code: `
#define HEAD_ vec2(HALF * .3, .56)
vec3 soft(vec2 p) { // a night far out of focus, lit by the clock itself
  float r = length(p - HEAD_); vec3 c = mix(vec3(.03, .05, .13), vec3(.012, .016, .05), p.y); c = mix(c, vec3(.11, .1, .27), .75 * smoothstep(.4, .8, clouds(p * 2.1 + 3., 4)) * smoothstep(-.1, .5, p.y)); c += vec3(.2, .27, .42) * exp(-r * 3.4);
  for (int i = 0; i < 40; i++) { float f = float(i); vec2 h = hash2(vec2(f, 3.)), at = vec2((h.x * 2.2 - 1.1) * HALF, h.y * h.y * .42 - .03); float near = exp(-length(at - HEAD_) * 1.7), k = .012 + .042 * hash(vec2(f, 9.)), d = length(p - at); float disc = smoothstep(k, k * .84, d) * (.55 + .45 * smoothstep(k * .4, k, d)); c += mix(vec3(.12, .32, .34), vec3(.75, .8, 1.), near) * disc * (.06 + .3 * near); }
  for (int k = 0; k < 3; k++) { float f = float(k), d = .12 + .04 * noise(vec2(p.x * 5. + f * 4., f)) - f * .045 - p.y; vec3 g = grass(p.x + f * 3., d, .06 + f * .035, 2.); if (g.z > 0.) c = mix(vec3(.008, .02, .035), vec3(.2, .33, .38) * (.5 + 1.7 * exp(-abs(p.x - HEAD_.x) * 2.4)) * (.6 + .8 * g.y), g.x * (.35 + .65 * g.x) * (.85 - f * .2)); }
  return c;
}
vec4 sheet(int n, vec2 uv, vec2 p) {
  if (n == 1) return vec4(soft(p), 1.);
  vec2 q = p - vec2(HALF * .3, .56); float r = length(q), a = atan(q.y, q.x); vec4 c = vec4(0);
  float stem = abs(q.x + .1 * q.y * q.y - .02 * q.y) - .0085; if (q.y < 0. && stem < 0.) c = vec4(mix(vec3(.08, .14, .16), vec3(.5, .62, .6), smoothstep(-.008, .008, q.x)) * (.35 + .75 * exp(q.y * 3.)), 1.);
  float glow = 0., thread = 0.; // the clock: rings of little umbrellas, each on its thread
  for (int k = 0; k < 6; k++) { float f = float(k), many = 15. + f * 6., out_ = .068 + f * .0245, u = a / MAIN * many + f * .37, id = floor(u); vec2 h = hash2(vec2(id, f)); if (f > 3. && h.x < .2 && a > .1 && a < 1.7) continue; // some have flown already
    float ang = (id + .5 + (h.x - .5) * .5 - f * .37) / many * MAIN, len = out_ * (.94 + .12 * h.y); vec2 dir = vec2(cos(ang), sin(ang)), v = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
    if (v.x > .018 && v.x < len) thread += .5 * smoothstep(.0014, .0004, abs(v.y)); vec2 t = v - vec2(len, 0.); float tr = length(t), ta = atan(t.y, t.x); if (tr < .036) thread += (.35 + .65 * step(0., t.x)) * smoothstep(.36, .1, abs(fract(ta * 2.9) - .5)) * smoothstep(.036, .024, tr) * smoothstep(0., .005, tr) * .85; }
  thread = min(thread, 1.); float ball = smoothstep(.225, .1, r); float seas = clouds(q * 11. + 4., 4); vec3 white = mix(vec3(.6, .68, .9), vec3(1., .98, .9), smoothstep(.2, .02, r) * .7 + .3 * seas); white *= .8 + .4 * smoothstep(.35, .6, seas); float all = max(thread * .92, ball * (.3 + .25 * smoothstep(.35, .62, seas))); c = vec4(mix(c.rgb, white, c.a > 0. ? all : 1.), max(c.a, all));
  float core = length(q * vec2(1., 1.15)) - .021; if (core < 0.) c = vec4(mix(vec3(.2, .15, .06), vec3(.62, .5, .26), noise(q * 260.)), 1.); return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 calm = vec2(sin(T * .21), cos(T * .17)) * .006; vec3 c = texture(B, clamp(uv + calm + vec2(wind(p * .6), 0.) * .02 * smoothstep(.0, .3, p.y), .002, .998)).rgb; c += vec3(.8, .88, 1.) * (stars(p * 34. + 3., .075, .8) + .7 * stars(p * 58., .1, .8)) * smoothstep(.2, .5, p.y) * .8;
  float ringy = length(p - HEAD_); c += vec3(.62, .72, 1.) * (.16 + L * .2 + K * .1) * exp(-ringy * 4.6); c += rainbow(clamp((ringy - .37 - L * .02) / .09, 0., 1.)) * (.11 + L * .1 + K * .05); // a halo, as around the moon
  float sway = .035 * sin(T * .55) + .018 * sin(T * 1.27 + 1.); vec2 foot = vec2(HALF * .3, -.5), q = spin(sway) * (p - foot) + foot; vec2 at = vec2(q.x / (HALF * 2.) + .5, q.y);
  if (at.x > 0. && at.x < 1. && at.y > 0. && at.y < 1.) c = over(c, texture(A, at));
  return c;
}
vec4 spot(float f, out vec4 v) { // seeds that let go, and turn into stars
  vec2 h = hash2(vec2(f, 21.)); float life = T * (.028 + .018 * h.x) + h.y, k = fract(life), big = .55 + 1.3 * h.x * h.x; vec2 from = HEAD_ + vec2(.12, .1) * (h - .2);
  v = vec4(from + vec2(-1.5 * HALF * k * (.7 + .6 * h.y), .42 * k * (h.x - .1) + .05 * sin(k * 9. + f * 3.)), k, big); return vec4(v.xy, vec2(.06 * big));
}
vec4 bit(float f, vec4 v, vec2 p) {
  float k = v.z, big = v.w; vec2 w = (p - v.xy) / big, s = spin(.45 * sin(T * .7 + f) - .5) * w; float r = length(s); if (r > .06) return vec4(0);
  float blur_ = .0012 + .0035 * abs(big - 1.), a = atan(s.y, s.x), on = smoothstep(blur_, 0., abs(s.x) - .0004) * step(-.04, s.y) * step(s.y, 0.) * .6 + step(0., s.y) * smoothstep(.36, .05, abs(fract(a * 3.2) - .5)) * smoothstep(.03, .018, r) * .8 + smoothstep(.0045, .002, length((s + vec2(0., .04)) * vec2(1.5, .6))) * .7;
  float star = smoothstep(.45, .85, k); vec4 b = put(vec4(0), vec3(1., .98, .9), clamp(on, 0., 1.) * smoothstep(0., .08, k) * (1. - star) * .9);
  return b + vec4(mix(vec3(1., .95, .8), C[4], .35) * star * smoothstep(1., .92, k) * (.7 + .3 * sin(T * 2. + f * 3.)) * (.0016 / (r + .0018) * smoothstep(.05, 0., r) + .5 * (exp(-abs(w.x) * 900. - abs(w.y) * 90.) + exp(-abs(w.y) * 900. - abs(w.x) * 90.))), 0.);
}`,
  },
  study: {
    colours: PLAIN, sheets: 2, bits: 90,
    code: `
#define PANE vec4(-.42, .38, .4, .97)
#define LAMP vec2(.5, .6)
float inside(vec2 p) { return min(min(p.x - PANE.x, PANE.z - p.x), min(p.y - PANE.y, PANE.w - p.y)); }
vec3 wood(vec2 p, float run) { float g = clouds(vec2(p.x * run, p.y * 26.) + 1.4 * noise(p * vec2(3., 9.)), 5); return mix(vec3(.13, .062, .03), vec3(.5, .28, .14), g) * (.86 + .28 * noise(vec2(p.x * run * 5., p.y * 230.))); }
vec4 sheet(int n, vec2 uv, vec2 p) { // B: the evening outside, out of focus. A: the room, with a hole where the glass is
  if (n == 1) {
    vec3 c = mix(vec3(.38, .4, .5), vec3(.13, .19, .32), smoothstep(.5, .95, p.y)) * (.8 + .4 * clouds(p * vec2(2., 5.), 4));
    for (int i = 0; i < UPTO(3); i++) { float f = float(i), top = .72 - f * .075 + .09 * clouds(vec2(p.x * (3. + f * 2.) + f * 9., 2.), 3) - .04; c = mix(c, mix(vec3(.2, .27, .36), vec3(.05, .09, .11), f / 2.), smoothstep(.012, -.012, p.y - top)); }
    for (int i = 0; i < UPTO(26); i++) { vec2 h = hash2(vec2(float(i), 12.)); float r = .009 + .017 * hash(vec2(float(i), 4.)), d = length(p - vec2(mix(-.42, .42, h.x), .44 + .19 * h.y)); c += mix(vec3(1., .62, .26), vec3(1., .86, .6), h.y) * (smoothstep(r, r * .8, d) * (.2 + .16 * smoothstep(.5, 1., d / r))); }
    return vec4(c, 1.);
  }
  vec4 c = vec4(mix(vec3(.21, .17, .145), vec3(.27, .225, .19), clouds(p * vec2(9., 7.), 4)), 1.); float in_ = inside(p), glow = exp(-length((p - LAMP) * vec2(1., 1.1)) * 2.3); vec2 bar = abs(vec2(p.x + .01, p.y - .72));
  if (in_ > 0.) { c = vec4(0); if (min(bar.x, bar.y) < .0085) c = vec4(vec3(.42, .3, .2) * (.7 + .5 * smoothstep(.008, .0, min(bar.x, bar.y))), 1.);
    else { vec2 g = p * 34., id = floor(g), h = hash2(id), at = fract(g) - .5 - (h - .5) * .6; float r = .05 + .17 * h.y * h.y, d = length(at * vec2(1., .82)); if (h.x > .5 && d < r) c = put(vec4(0), mix(vec3(.2, .26, .34), vec3(.86, .9, .95), smoothstep(-.6, .7, dot(at, vec2(-.4, -.8)) / r)), .5 * smoothstep(r, r * .6, d)); } } // beads of rain
  else if (in_ > -.03) c = vec4(wood(p.yx, 3.) * (.95 + .4 * smoothstep(-.03, 0., in_)), 1.);
  if (p.y < .4 && p.y > .352 && abs(p.x + .01) < .47) c = vec4(wood(p, 3.) * mix(.6, 1.5, smoothstep(.368, .376, p.y)), 1.); // the sill
  for (int k = 0; k < 2; k++) { // curtains
    float s = k == 0 ? -1. : 1., edge = s * (p.x + .01) - .34 - .05 * smoothstep(1., .42, p.y) * (1. + .3 * sin(p.y * 5.)), out_ = s * (p.x + .01) - .52; if (edge > 0. && out_ < 0. && p.y > .3) { float fold = .5 + .5 * sin(edge * 170. + 1.5 * noise(vec2(p.y * 3., s))); c = vec4(mix(vec3(.1, .13, .13), vec3(.36, .42, .37), fold) * (.92 + .1 * noise(p * 500.)), 1.); } }
  if (p.x < -.55 || (p.x > .66 && p.y > .5)) { // shelves of books
    float side = p.x < 0. ? 0. : 1., high = .19, row = floor((p.y - .27) / high), y = fract((p.y - .27) / high) * high, x = p.x * 34.; c = vec4(vec3(.045, .03, .022), 1.);
    float id = floor(x), h = hash(vec2(id, row + side * 9.)), tall = .1 + .06 * hash(vec2(id, row + 3.)), wide = fract(x); if (h < .07) tall = .05;
    if (y < tall + .02 && y > .02) { vec3 dye = h < .2 ? vec3(.42, .12, .09) : h < .4 ? vec3(.1, .2, .24) : h < .55 ? vec3(.5, .36, .16) : h < .7 ? vec3(.13, .22, .13) : h < .85 ? vec3(.55, .48, .38) : vec3(.2, .11, .2);
      float up = (y - .02) / tall; c.rgb = dye * (.35 + .9 * sin(clamp(wide, .02, .98) * 3.14)) * (.85 + .25 * noise(p * vec2(300., 90.))); if (abs(up - .84) < .02 || abs(up - .16) < .016) c.rgb = mix(c.rgb, vec3(.8, .62, .3), .55); if (abs(up - .55) < .15 && abs(wide - .5) < .14 && h > .3) c.rgb = mix(c.rgb, vec3(.85, .7, .45), .4 * step(.45, noise(vec2(id, up * 60.)))); }
    if (y < .02) c = vec4(wood(p, 3.) * mix(.6, 1.25, smoothstep(.012, .018, y)), 1.); }
  if (abs(p.x + .555) < .009 || (abs(p.x - .665) < .009 && p.y > .5) || (p.x > .66 && abs(p.y - .5) < .009)) c = vec4(wood(p.yx, 3.) * 1.1, 1.);
  vec2 q = p - vec2(-.3, .376); // a plant on the sill
  if (q.y < .13) for (int i = 0; i < UPTO(13); i++) { float f = float(i), a = (f / 12. - .5) * 2.6, l = .1 + .06 * hash(vec2(f, 2.)); vec2 r = q - vec2(0., .05), d = vec2(sin(a), cos(a)); float t = clamp(dot(r, d) / l, 0., 1.); r.y += .05 * t * t * abs(sin(a)); float across = abs(dot(r, vec2(d.y, -d.x))), w = .013 * sin(3.14 * pow(clamp(dot(r, d) / l, 0., 1.), .7)); if (across < w) c = vec4(mix(vec3(.04, .1, .05), vec3(.27, .42, .2), t * .8 + .2 * step(.0015, across)), 1.); }
  if (q.y > 0. && q.y < .058 && abs(q.x) < .027 + q.y * .22) c = vec4(vec3(.62, .33, .2) * (1.05 - .6 * smoothstep(-.03, .04, -q.x)) * (q.y > .046 ? 1.15 : .9), 1.);
  if (p.y < .27) { // the desk
    float deep = p.y / .27; vec2 g = vec2(p.x / (1.25 - .45 * deep), deep * .4); c = vec4(wood(g, 2.2) * (.8 + .25 * deep), 1.); c.rgb *= 1. - .55 * smoothstep(.02, .0, .27 - p.y);
    c.rgb *= 1. - .45 * exp(-length((p - vec2(.7, .1)) * vec2(4., 14.)) * 1.3) - .45 * exp(-length((p - vec2(-.37, .115)) * vec2(9., 24.)) * 1.2) - .4 * exp(-pow(length((p - vec2(-.0, .075)) * vec2(3.4, 13.)), 4.));
  }
  q = (p - vec2(0., .125)); float w = .285 - q.y * .55, x = q.x / w, bow = .013 * sin(min(abs(x), 1.) * 3.14) - .004; // an open book
  if (abs(x) < 1.03 && q.y > -.068 && q.y < .072) c = vec4(.2, .07, .05, 1.);
  if (abs(x) < 1. && q.y - bow > -.062 && q.y - bow < .066) {
    float y = (q.y - bow + .062) / .128, line = pow(y, .86) * 15.; c = vec4(vec3(.93, .87, .74) * (.7 + .3 * smoothstep(0., .22, abs(x))) * (.95 + .07 * noise(p * 300.)), 1.); if (y < .05) c.rgb *= .8 + .2 * step(.5, fract(y * 60.));
    float in2 = min(abs(x) - .12, .9 - abs(x)); if (in2 > 0. && y > .13 && y < .9 && fract(line) < .36 && noise(vec2(x * 46., floor(line) * 7.)) > .3 && !(x > 0. && y < .3)) c.rgb = mix(c.rgb, vec3(.2, .16, .15), .62); }
  if (seg(p, vec2(.15, .105), vec2(.3, .152), .0042, .0042) < 0.) c = vec4(mix(vec3(.85, .55, .14), vec3(.55, .3, .07), step(0., (p.y - .105) - (p.x - .15) * .313)), 1.); if (seg(p, vec2(.138, .101), vec2(.15, .105), .0006, .004) < 0.) c = vec4(.75, .58, .4, 1.); // a pencil
  for (int i = 0; i < 4; i++) { float f = float(i), y0 = .1 + f * .036, m = .7 + .02 * sin(f * 4.), hw = .125 - f * .008; vec2 r = p - vec2(m, y0 + .018); if (box(r, vec2(hw, .0175)) < 0.) { vec3 dye = i == 0 ? vec3(.12, .2, .26) : i == 1 ? vec3(.46, .15, .1) : i == 2 ? vec3(.2, .27, .16) : vec3(.55, .4, .2); c = vec4(dye * (.75 + .5 * smoothstep(-.018, .014, r.y)) * (.88 + .2 * noise(p * vec2(80., 400.))), 1.); if (abs(abs(r.x) - hw * .74) < .003) c.rgb = mix(c.rgb, vec3(.85, .68, .36), .7); } } // and more of them
  q = p - vec2(-.37, .115); float rim = length(q * vec2(1., 3.4) - vec2(0., .1 * 3.4)); if (abs(length((q - vec2(-.06, .055)) * vec2(1., .9)) - .026) < .0065) c = vec4(vec3(.24, .33, .36), 1.); // a mug
  if (abs(q.x) < .054 - .006 * smoothstep(.03, 0., q.y) && q.y > -.012 * sqrt(max(0., 1. - q.x * q.x / .003)) && q.y < .1) c = vec4(mix(vec3(.11, .17, .2), vec3(.46, .57, .58), smoothstep(-.05, .05, q.x) * (.8 + .2 * noise(p * 90.))), 1.);
  if (rim < .054) c = vec4(rim < .047 ? vec3(.17, .08, .035) + .16 * smoothstep(.03, .0, length(q - vec2(.015, .1))) : vec3(.56, .65, .66), 1.);
  q = p - LAMP; if (length((p - vec2(.52, .2)) * vec2(1., 3.2)) < .062) c = vec4(vec3(.36, .25, .1) * (.7 + smoothstep(.17, .22, p.y)), 1.); if (abs(p.x - .52) < .0065 && p.y > .2 && p.y < .63) c = vec4(vec3(.72, .52, .22) * (.55 + .7 * smoothstep(.007, 0., abs(p.x - .518))), 1.);
  q.x -= .02; float shade = .1 - q.y * .55; if (abs(q.y) < .068 && abs(q.x) < shade) { float s = q.x / shade; c = vec4(mix(vec3(.95, .6, .26), vec3(1., .86, .56), exp(-length(vec2(s, (q.y + .02) * 11.)) * 1.2)) * (.9 + .1 * noise(vec2(asin(clamp(s, -1., 1.)) * 34., 2.))), 1.); if (abs(abs(q.y) - .064) < .004) c.rgb *= .72; return c; }
  if (c.a > .9) { float pool = exp(-length((p - vec2(.4, .13)) * vec2(1.5, 2.6)) * 1.5) * smoothstep(.29, .24, p.y); c.rgb *= vec3(.42, .42, .5) + vec3(1.35, .95, .56) * (glow * .95 + pool * .85); }
  return c;
}
vec4 spot(float f, out vec4 v) { // rain past the window, and drops that run down it
  vec2 h = hash2(vec2(f, 31.)); if (f >= 70.) { float life = T * (.03 + .03 * h.x) + h.y, y = fract(life); y += .03 * sin(y * 40.); v = vec4(mix(PANE.x, PANE.z, hash(vec2(f, floor(life)))), mix(PANE.w, PANE.y, y), 1., 0.); return vec4(v.xy, .0045, .02); }
  float life = T * (1.1 + .7 * h.x) + h.y * 7.; v = vec4(mix(PANE.x, PANE.z, hash(vec2(f, floor(life)))), mix(PANE.w, PANE.y, fract(life)), 0., h.x); return vec4(v.xy, .001, .016 + .02 * h.x);
}
vec4 bit(float f, vec4 v, vec2 p) {
  float on = step(0., inside(p)) * step(.0085, min(abs(p.x + .01), abs(p.y - .72))) * step(abs(p.x + .01), .34); if (on == 0.) return vec4(0);
  if (v.z > .5) { vec2 q = (p - v.xy) / vec2(.0045, .02); float head = length((p - v.xy + vec2(0., .013)) / vec2(.0042, .006)); return put(put(vec4(0), vec3(.75, .82, .9), .13 * smoothstep(1., .2, abs(q.x) * 1.7) * step(-.6, q.y) * smoothstep(1., -.5, q.y)), vec3(.85, .9, .95), .55 * smoothstep(1., .6, head)); }
  vec2 q = (p - v.xy) / vec2(.001, .016 + .02 * v.w); return put(vec4(0), vec3(.74, .82, .92), smoothstep(1., .2, abs(q.x)) * smoothstep(1., .3, abs(q.y)) * .2);
}
vec3 scene(vec2 uv, vec2 p) {
  vec4 room = texture(A, uv); vec3 c = texture(B, uv).rgb * (.94 + .08 * noise(vec2(T * .15, 3.))); c = over(c, room);
  vec2 s = p - vec2(-.37, .225); float up = s.y / .2, sway = (noise(vec2(up * 2.6 - T * .35, 4.)) - .5) * .07 * up, puff = noise(vec2((s.x - sway) * 34., up * 3. - T * .55)); c += vec3(.75, .72, .7) * .17 * puff * smoothstep(.0, .12, up) * smoothstep(1., .25, up) * smoothstep(.034 + .02 * up, 0., abs(s.x - sway));
  return c + vec3(1., .62, .27) * (.17 + .02 * noise(vec2(T * .8, 1.)) + L * .06) * exp(-length((p - LAMP) * vec2(1., 1.15)) * 4.2);
}`,
  },
  camp: {
    colours: PLAIN, sheets: 2, bits: 330,
    code: `
#define FALL 270.
#define WET .22
#define LIT vec3(.72, .84, .9)
#define TENT vec2(-.03, .17)
float floor_(float x) { return .235 + .012 * noise(vec2(x * 4., 1.)) + .004 * noise(vec2(x * 30., 2.)); }
vec4 sheet(int n, vec2 uv, vec2 p) { // B: the wood, row behind row in the mist. A: what's close by, and the tent
  vec4 c = vec4(0); float ground = floor_(p.x) - p.y; vec2 q = p - TENT; bool cloth = false;
  if (n == 0 && ground > 0.) { // needles, moss and wet earth
    vec2 g = vec2(p.x * 60. * (.5 + WET / (ground + .12) * .25), ground * 210.); float moss = smoothstep(.42, .66, clouds(vec2(p.x * 7., ground * 22.), 4)), bits_ = clouds(g, 4);
    c = vec4(mix(mix(vec3(.018, .022, .02), vec3(.13, .115, .085), bits_), mix(vec3(.02, .05, .025), vec3(.16, .27, .12), bits_ * bits_ * 1.5), moss) * (.65 + .7 * exp(-ground * 9.)), 1.);
    float pool = smoothstep(.6, .66, clouds(vec2(p.x * 4.5 + 9., ground * 15.), 3)) * smoothstep(.02, .05, ground); c.rgb = mix(c.rgb, mix(vec3(.16, .23, .24), vec3(.3, .4, .41), noise(vec2(p.x * 30., ground * 120.))), pool * .6);
    c.rgb += vec3(1., .52, .18) * .5 * exp(-length((p - vec2(TENT.x - .02, TENT.y - .02)) * vec2(3.4, 11.))) * (.35 + bits_); // the tent's light
  }
  for (int i = 0; i < UPTO(n == 1 ? 12 : 15); i++) {
    float f = float(i), at, high, foot, seed, row = 0.;
    if (n == 1) { row = floor(f / 3.); float many = 15. - row * 2.6, id = floor(p.x * many + row * 3.3) + mod(f, 3.) - 1.; seed = id + row * 40.; at = (id + .5 + .8 * (hash(vec2(id, row)) - .5) - row * 3.3) / many; high = (.42 + row * .13) * (.7 + .55 * hash(vec2(id, row + 7.))); foot = .235 - row * .004; }
    else { seed = f + 90.; float side = mod(f, 2.) * 2. - 1., k = floor(f / 2.), h = hash(vec2(f, 3.)); at = side * (HALF * 1.04 - k * .066 - h * .04); high = (1.02 - k * .085) * (.8 + .35 * hash(vec2(f, 8.))); foot = .24 - .05 * h - (7. - k) * .008; }
    vec2 t = fir((p - vec2(at, foot)) / high, seed * 3.7); if (t.x == 0.) continue;
    if (n == 1) c = vec4(mix(mix(vec3(.05, .085, .08), vec3(.14, .21, .17), t.y), vec3(.36, .45, .45), (.78 - row * .19) + .2 * smoothstep(.5, .22, p.y)), 1.);
    else { c = vec4(mix(vec3(.006, .014, .012), vec3(.13, .21, .12), t.y * t.y * (.5 + .5 * noise(p * 240.))), 1.); c.rgb += vec3(1., .5, .16) * .26 * t.y * exp(-length((p - TENT - vec2(0., .08)) * vec2(2.6, 3.6)) * 1.6); }
  }
  if (n == 1) return c;
  float up = q.y / .2, wide = .15 * (1. - up), sag = .006 * sin(up * 3.14); // the front: cloth over a pole, lit from inside
  float back = clamp((q.x - wide) / (.17 - .035 * up), 0., 1.); if (q.y > -.004 && up < 1. - .16 * back && q.x > wide - sag && back < 1.) { // its long side
    float fold = clouds(vec2(back * 9. + up * 2., up * 3.), 4), weave = .92 + .08 * noise(p * vec2(900., 900.)); c = vec4(mix(vec3(.2, .13, .06), vec3(.92, .5, .17), exp(-back * 2.1) * (.35 + .75 * fold)) * weave * (.55 + .5 * up), 1.); c.rgb += vec3(.2, .27, .28) * smoothstep(.55, .75, fold) * up * .6; }
  if (q.y > -.004 && up < 1. && abs(q.x) < wide - sag) {
    float x = q.x / max(wide, .001), fold = clouds(vec2(x * 5. + up * 2.5, up * 1.6 + 4.), 4), glow = exp(-length(vec2(q.x * 1.2, q.y - .05)) * 9.);
    c = vec4(mix(vec3(.55, .25, .08), vec3(1., .74, .36), clamp(glow * 1.25 + .5 * (fold - .5), 0., 1.)) * (.94 + .06 * noise(p * 800.)), 1.); c.rgb *= 1. - .45 * smoothstep(.022, .0, abs(abs(x) - .97) * .3); // seams at the edge
    float gap = abs(q.x - .004) - .036 * (1. - up * 1.12) * step(up, .88); if (gap < 0.) c = vec4(mix(vec3(1., .86, .56), vec3(.95, .6, .26), up * 1.1) * (.9 + .15 * noise(q * 60.)), 1.); // open, with a lamp in it
    c.rgb = mix(c.rgb, vec3(.34, .15, .06), .8 * smoothstep(.0022, .0006, abs(gap)));
  }
  if (seg(q, vec2(-.0, .198), vec2(-.23, -.014), .0008, .0008) < 0. || seg(q, vec2(.17, .168), vec2(.4, -.004), .0008, .0008) < 0.) c = vec4(.42, .4, .32, 1.); // its ropes
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec4 near = texture(A, uv + vec2(wind(p) * .0022 * smoothstep(.32, .8, p.y), 0.)); if (near.a > .998) { float lamp = .5 + .5 * noise(vec2(T * .9, 2.)); return near.rgb * (1. + (.1 * lamp + L * .08) * smoothstep(.12, .5, near.r - near.b)); }
  vec3 c = mix(vec3(.4, .49, .49), vec3(.2, .27, .29), smoothstep(.3, 1.05, p.y)) * (.8 + .4 * clouds(p * vec2(1.6, 3.) + vec2(T * .015, 0.), 4)); vec4 far = texture(B, clamp(uv + vec2(wind(p * .7) * .0012, 0.), .001, .999)); c = over(c, far);
  float mist = clouds(vec2(p.x * 1.7 - T * .03, p.y * 5.) + .7 * clouds(p * 3. + T * .02, 2), 4); c = mix(c, vec3(.46, .55, .55), smoothstep(.34, .8, mist) * smoothstep(.85, .24, p.y) * .62);
  c += vec3(1., .55, .2) * (.2 + .06 * noise(vec2(T * .9, 2.)) + L * .06) * exp(-length((p - TENT - vec2(0., .08)) * vec2(1., 1.25)) * 6.); return over(c, near);
}
// Rain, near and far, and the rings it makes on the ground: the last RINGS of them.
vec4 spot(float f, out vec4 v) {
  vec2 h = hash2(vec2(f, 31.)); float far = hash(vec2(f, 8.));
  if (f >= FALL) { float life = T * (1.1 + h.x * .6) + h.y * 9., k = fract(life); vec2 at = hash2(vec2(f, floor(life))); float deep = at.y * at.y; v = vec4((at.x * 2. - 1.) * HALF, WET * (1. - deep) - .01, k, deep); return vec4(v.xy, vec2(.004 + .02 * deep) * vec2(1., .4)); }
  float life = T * (.95 + .75 * far) + h.y * 7.; v = vec4((hash(vec2(f, floor(life))) * 2. - 1.) * HALF, 1.08 - fract(life) * 1.25, far, 0.); return vec4(v.xy, .0007 + .0011 * far, .012 + .034 * far);
}
vec4 bit(float f, vec4 v, vec2 p) {
  if (f >= FALL) { vec2 q = (p - v.xy) / (vec2(.004 + .02 * v.w) * vec2(1., .4)); float d = abs(length(q) - v.z * .85); return put(vec4(0), LIT, smoothstep(.16, .02, d) * (1. - v.z) * .32); }
  vec2 q = (p - v.xy) / vec2(.0007 + .0011 * v.z, .012 + .034 * v.z); return put(vec4(0), LIT, smoothstep(1., .2, abs(q.x)) * smoothstep(1., -.8, q.y) * smoothstep(-1., -.9, q.y) * (.07 + .17 * v.z));
}`,
  },
  thunder: {
    colours: PLAIN, sheets: 2, bits: 200,
    code: `
#define FALL 160.
#define WET .16
#define LIT vec3(.66, .76, .92)
const float EDGE = .27;
vec4 sheet(int n, vec2 uv, vec2 p) { // B: a tower of cloud. A: the country under it
  if (n == 1) { // one heavy ceiling: its folds get flatter and closer together towards the horizon
    float far = 1. / (p.y - EDGE + .16); vec2 q = vec2(p.x * far * .62, far * 1.15); q += .55 * (vec2(clouds(q * 1.1 + 3., 4), clouds(q * 1.1 + 17., 4)) - .5);
    float a = clouds(q * 1.7, 6), b = clouds(q * 1.7 + vec2(.05, .16), 6), fold = clamp(.5 + (a - b) * 3.4, 0., 1.);
    vec3 c = mix(vec3(.05, .065, .11), vec3(.42, .45, .56), clamp(fold * .75 + (a - .5) * 1.1, 0., 1.)); c = mix(c, vec3(.8, .58, .44), .5 * fold * smoothstep(EDGE + .3, EDGE + .06, p.y));
    return vec4(c, smoothstep(EDGE + .05, EDGE + .24, p.y + .16 * (a - .5))); }
  vec4 c = vec4(0);
  for (int i = 0; i < UPTO(2); i++) { float f = float(i), top = EDGE + (.06 - f * .035) * noise(vec2(p.x * (2.2 + f * 2.) + f * 7. + 2., 3.)) + .012 * clouds(vec2(p.x * 26., f), 3) - .012; if (p.y < top) { vec2 k = crags(p * vec2(9., 22.) + f * 4.); c = vec4(mix(vec3(.07, .09, .13), vec3(.15, .18, .23), k.y * (1. - f * .4)) * (1. - f * .38), 1.); } }
  float d = EDGE - .018 + .02 * sin(p.x * 2.1 + .6) - p.y; vec3 g = grass(p.x, d, .015, 8.);
  if (d > -.02 && g.z > 0.) { c = vec4(mix(vec3(.02, .03, .03), vec3(.32, .35, .23), g.x * (.4 + .8 * exp(-d * 8.) + .4 * clouds(vec2(p.x * 5., d * 18.), 3))) + .05 * (g.y - .5) * g.x, 1.);
    float lane = abs(p.x - .16 + d * .9 + .09 * sin(d * 11.)) - .004 - d * .13; if (lane < .012 * (noise(p * 50.) - .3)) { float rut = smoothstep(1., .0, abs(abs(lane / (.004 + d * .13) + 1.) - .5) * 3.4); c = vec4(mix(mix(vec3(.07, .06, .055), vec3(.24, .2, .17), clouds(p * vec2(60., 130.), 4)), mix(vec3(.3, .33, .4), vec3(.62, .5, .42), exp(-d * 14.)), rut * smoothstep(.3, .75, clouds(vec2(p.x * 8., d * 26.), 3)) * .6), 1.); } }
  for (int i = 0; i < UPTO(7); i++) { float f = float(i), at = i < 4 ? -.62 + f * .052 : .5 + (f - 4.) * .085, high = (.15 + .1 * hash(vec2(f, 5.))) * (i < 4 ? .8 : 1.); vec2 t = fir((p - vec2(at, EDGE - .035)) / high, f * 5.3); if (t.x > 0.) c = vec4(mix(vec3(.01, .014, .018), vec3(.1, .13, .14), t.y * t.y), 1.); }
  c.rgb *= 1. - .55 * exp(-max(EDGE - .035 - p.y, 0.) * 70.) * smoothstep(.16, .08, abs(p.x + .32)) * step(p.y, EDGE - .03); vec4 turf = c;
  vec2 q = (p - vec2(-.33, EDGE - .035)) / .11; // a farmhouse, someone's up
  float gable = max(abs(q.x + .42) - .4, max(-q.y, q.y - 1.05 + abs(q.x + .42) * 1.1)), side = box(q - vec2(.45, .3), vec2(.48, .3)), roof = max(max(.56 - q.y, q.y - 1.05), max(-.42 + (1.05 - q.y) * .9 - q.x, q.x - .98));
  float board = .8 + .25 * step(.14, fract(q.y * 15.)) - .25 * noise(vec2(q.x * 4., floor(q.y * 15.))); if (side < 0.) c = vec4(vec3(.2, .19, .2) * board, 1.); if (gable < 0.) c = vec4(vec3(.36, .33, .32) * board, 1.);
  if (roof < 0.) c = vec4(vec3(.15, .14, .17) * (.7 + .5 * hash(floor(vec2(q.x * 15. + .5 * mod(floor(q.y * 22.), 2.), q.y * 22.)))), 1.); if (box(q - vec2(.6, 1.12), vec2(.07, .17)) < 0.) c = vec4(.09, .08, .09, 1.);
  if (q.y > .5 && q.y < 1.1 && abs(q.y - 1.08 + abs(q.x + .42) * 1.1) < .035) c = vec4(.5, .45, .42, 1.);
  if (p.y < EDGE - .035 + tuft(p.x, .012)) c = turf;
  float post = abs(fract(p.x * 13.) - .5) / 13.; if (p.y < EDGE - .02 && p.y > EDGE - .075 && abs(p.x - .13) > .07 && abs(p.x + .33) > .13) if (post < .0018 || abs(p.y - EDGE + .036) < .0013 || abs(p.y - EDGE + .053) < .0013) c = vec4(vec3(.24, .22, .21) * (.6 + .7 * noise(p * vec2(200., 60.))), 1.); // a fence
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec4 land = texture(A, uv + vec2(wind(p) * .0035 * smoothstep(EDGE, .1, p.y), 0.)); vec2 roll = vec2(clouds(p * 3. + T * .03, 2), clouds(p * 3. + 9. - T * .02, 2)) - .5; vec3 c = vec3(0); float all = 0., veil = 0.;
  c = mix(vec3(.74, .55, .42), vec3(.33, .36, .47), smoothstep(EDGE - .02, EDGE + .17, p.y)); c = mix(c, vec3(.1, .13, .22), smoothstep(.36, .9, p.y)); c *= .82 + .36 * clouds(vec2(p.x * 1.3 + T * .01, p.y * 9.), 4);
  vec4 cloud = texture(B, vec2(uv.x * .92 + .04 + .03 * sin(T * .025), clamp(uv.y, .01, .99)) + roll * .01); float thick = cloud.a * (.35 + 1.7 * cloud.b); c = over(c, cloud);
  for (int i = 0; i < 3; i++) { // far away, soft, and never often: light from inside the clouds
    float f = float(i), pause = 11. + f * 5., life = T / pause + f * .37, id = floor(life), u = fract(life) * pause; vec2 h = hash2(vec2(id, f + 3.)), at = vec2((h.x * .95 - .1) * HALF, .5 + .22 * h.y); // over the hills, not the house
    float on = smoothstep(0., .12, u) * exp(-u * 1.7) * (.8 + .2 * sin(u * 23.)); all += on; if (on < .004) continue;
    c += vec3(.62, .68, 1.) * on * thick * 1.5 * exp(-length((p - at) * vec2(1., 1.5)) * 4.2);
    if (h.y > .45 && p.y > EDGE - .01 && p.y < at.y) { float x = p.x - at.x - .12 * (clouds(vec2(p.y * 7., id * 3. + f), 4) - .45) - .03 * (noise(vec2(p.y * 60., id)) - .5); c += vec3(.8, .84, 1.) * on * exp(-u * 3.) * (smoothstep(.0022, .0, abs(x)) + .12 * exp(-abs(x) * 60.)); }
  }
  veil = noise(vec2(p.x * 2.1 - T * .02 + .25 * p.y, 5.)); c = mix(c, vec3(.25, .28, .36) * (1. + all * .5), smoothstep(.45, .8, veil) * smoothstep(.62, .3, p.y) * (.55 + .3 * noise(vec2(p.x * 60. + p.y * 12., T * .3)))); // rain over the hills
  c = over(c, vec4(land.rgb * (1. + all * 1.1), land.a));
  vec2 q = (p - vec2(-.33, EDGE - .035)) / .11; float pane = 0.; for (int i = 0; i < 3; i++) { vec2 z = q - (i == 0 ? vec2(-.42, .3) : i == 1 ? vec2(.2, .3) : vec2(.66, .3)); pane = max(pane, step(max(abs(z.x) - .1, abs(z.y) - .13), 0.) * (1. - .7 * step(min(abs(z.x), abs(z.y)), .012))); }
  c = mix(c, vec3(1., .72, .34), pane); return c + vec3(1., .6, .24) * (.16 + L * .05) * exp(-length((q - vec2(.1, .25)) * vec2(.8, 1.2)) * 1.7);
}
// Rain, near and far, and the rings it makes on the ground: the last RINGS of them.
vec4 spot(float f, out vec4 v) {
  vec2 h = hash2(vec2(f, 31.)); float far = hash(vec2(f, 8.));
  if (f >= FALL) { float life = T * (1.1 + h.x * .6) + h.y * 9., k = fract(life); vec2 at = hash2(vec2(f, floor(life))); float deep = at.y * at.y; v = vec4((at.x * 2. - 1.) * HALF, WET * (1. - deep) - .01, k, deep); return vec4(v.xy, vec2(.004 + .02 * deep) * vec2(1., .4)); }
  float life = T * (.95 + .75 * far) + h.y * 7.; v = vec4((hash(vec2(f, floor(life))) * 2. - 1.) * HALF, 1.08 - fract(life) * 1.25, far, 0.); return vec4(v.xy, .0007 + .0011 * far, .012 + .034 * far);
}
vec4 bit(float f, vec4 v, vec2 p) {
  if (f >= FALL) { vec2 q = (p - v.xy) / (vec2(.004 + .02 * v.w) * vec2(1., .4)); float d = abs(length(q) - v.z * .85); return put(vec4(0), LIT, smoothstep(.16, .02, d) * (1. - v.z) * .32); }
  vec2 q = (p - v.xy) / vec2(.0007 + .0011 * v.z, .012 + .034 * v.z); return put(vec4(0), LIT, smoothstep(1., .2, abs(q.x)) * smoothstep(1., -.8, q.y) * smoothstep(-1., -.9, q.y) * (.07 + .17 * v.z));
}`,
  },
  ...MORE,
} as const satisfies Record<string, Place>;

export type PlaceId = keyof typeof PLACES;
export const PLACE_NAMES: Record<PlaceId, string> = { meadow: "Petal gramophone", grove: "Lantern stag", farm: "Record mill", above: "Cloud whales", cliff: "Balloon cliff", ribbon: "Endless story", cafe: "Carp café", dandelion: "Dandelion moon", study: "Desk by the window", camp: "Tent in the rain", thunder: "Distant thunder", ...MORE_NAMES };

/** The ones that stay still. */
export const PLACE_STILLS = {
  field: {
    colours: PLAIN,
    code: `
vec3 scene(vec2 uv, vec2 p) {
  const float far = .47; float up = p.y - far; vec3 c;
  if (up > 0.) { // clouds that all run towards one point
    c = mix(vec3(1., .8, .36), vec3(.98, .56, .3), smoothstep(0., .22, up)); c = mix(c, vec3(.5, .3, .56), smoothstep(.2, .6, up)); float deep = .25 / (up + .07); vec2 q = vec2(p.x * deep * 1.7, deep * 1.5) + 7.; float w = clouds(q * 1.2, 3), f = clouds(q * vec2(1.7, 1.) + w * 1.5, 6), g = clouds(q * vec2(1.7, 1.) + w * 1.5 + vec2(0., .2), 5), body = smoothstep(.33, .56, f);
    c = mix(c, mix(mix(vec3(.5, .24, .34), vec3(.32, .2, .44), smoothstep(.1, .5, up)), mix(vec3(1., .86, .42), vec3(1., .6, .28), smoothstep(.05, .5, up)), clamp((g - f) * 4. + .42, 0., 1.)), body * .9); c += vec3(.4, .26, .06) * exp(-up * 11.);
    float hill = far + .03 * noise(vec2(p.x * 3., 1.)) * smoothstep(.0, .8, abs(p.x)) + .006 * noise(vec2(p.x * 60., 4.)); if (p.y < hill + .004) c = mix(vec3(.42, .24, .3), c, .25);
  } else {
    float d = -up; vec3 g = grass(p.x, d, .012, 13.), f = heads(p.x, d, .015, 11., .0), f2 = heads(p.x + 5., d + .004, .014, 11., .0); c = mix(vec3(.09, .11, .02), vec3(.42, .42, .08), g.x * .8 + .1); vec3 far_ = vec3(.93, .64, .12); float sun = .72 + .4 * noise(vec2(p.x * 3., d * 14.));
    if (f2.z > 0.) c = mix(vec3(.7, .42, .03), vec3(1., .76, .16), f2.x + .3 * f2.y) * sun; if (f.z > 0.) c = mix(vec3(.8, .5, .03), vec3(1., .86, .28), f.x * 1.2 + .3 * f.y) * sun; c = mix(far_, c, smoothstep(0., .09, d)); c *= 1. - .35 * smoothstep(.2, .5, d);
  }
  float x = p.x / HALF, sag = .055 * (x + .12) * (x + .12) + .035 * x; // five wires, and a tune of birds on them
  for (int i = 0; i < 5; i++) { float line = abs(p.y - (.665 + float(i) * .038 + sag)) - .0011; c = mix(c, vec3(.16, .07, .12), smoothstep(.0009, -.0006, line) * .9); }
  for (int i = 0; i < 13; i++) {
    float f = float(i), at = -.86 + f * .142 + .03 * hash(vec2(f, 4.)), on = floor(hash(vec2(f, 19.)) * 4.99), high = .665 + on * .038 + .055 * (at + .12) * (at + .12) + .035 * at, way = hash(vec2(f, 6.)) < .5 ? 1. : -1.; vec2 q = (p - vec2(at * HALF, high)) / .036; q.x *= way; if (dot(q, q) > 3.) continue;
    float d = min(min(length(spin(-.62) * (q - vec2(0., .42)) * vec2(.72, 1.25)) - .36, length(q - vec2(.25, .8)) - .21), min(tri(q, vec2(.42, .85), vec2(.42, .72), vec2(.64, .76)), seg(q, vec2(-.2, .22), vec2(-.52, -.32), .09, .05))); d = min(d, seg(q, vec2(.04, .15), vec2(.04, -.02), .025, .025)); c = mix(c, mix(vec3(.13, .055, .1), vec3(.85, .4, .25), smoothstep(-.09, .0, d) * smoothstep(.75, .1, q.y)), smoothstep(.03, -.03, d));
  }
  float pole = abs(p.x + HALF * .9) - .011; if (p.y < .9 && p.y > .3) { c = mix(c, vec3(.17, .075, .11), smoothstep(.001, -.001, pole)); for (int i = 0; i < 5; i++) c = mix(c, vec3(.17, .075, .11), smoothstep(.001, -.001, box(p - vec2(-HALF * .9, .66 + float(i) * .038), vec2(.026, .0035)))); }
  for (int i = 0; i < 2; i++) { float y = p.y - (i == 0 ? .25 : .07) - .012 * p.x; float d = abs(y) - .034; c = mix(c, c * .45, smoothstep(.035, 0., d) * step(y, 0.) * .7); if (d < 0.) c = mix(mix(vec3(.58, .42, .42), vec3(.96, .84, .74), smoothstep(-.03, .034, y)), vec3(.42, .3, .32), .55 * smoothstep(.62, .8, noise(vec2(p.x * 9., p.y * 190.)))) * (.86 + .16 * noise(vec2(p.x * 30., y * 200.))); } // a white fence
  float post = abs(p.x - HALF * .62) - .032; if (post < 0. && p.y < .335) c = mix(vec3(.5, .36, .38), vec3(1., .86, .74), smoothstep(.032, -.03, p.x - HALF * .62)) * (.86 + .2 * noise(vec2(p.x * 200., p.y * 11.)));
  return c;
}`,
  },
  prism: {
    colours: PLAIN,
    code: `
#define DOOR vec2(HALF * .16, .64)
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(vec3(.74, .73, .74), vec3(.2, .25, .28), smoothstep(.62, 1.02, p.y)); c = mix(c, vec3(.4, .43, .46), .7 * smoothstep(.42, .7, clouds(p * vec2(1.5, 3.4) + 3., 5)) * smoothstep(.6, .85, p.y));
  for (int i = 0; i < 5; i++) { // ridges in the mist
    float f = float(i), v = 0., a = .5, x = p.x * (1.1 + f * .32) + f * 5.3; for (int k = 0; k < 6; k++) { v += a * (1. - abs(noise(vec2(x, f * 3.)) * 2. - 1.)); x = x * 2.05 + 3.1; a *= .47; }
    float top = .7 - f * .135 + .17 * (v - .45), d = top - p.y + (i > 3 ? .02 * noise(vec2(p.x * 95., 2.)) : 0.); vec3 near = mix(vec3(.55, .54, .56), vec3(.05, .06, .07), f / 4.); near *= .84 + .32 * clouds(vec2(p.x * 7. + d * 9., d * 11. + f), 4); c = mix(c, mix(near, vec3(.62, .61, .63), smoothstep(.0, .2, d) * (.55 - f * .11)), smoothstep(-.001, .0015, d));
    if (i == 1) { // it stands behind the third ridge
      vec2 q = p - DOOR; float r = length(q), in_ = smoothstep(.251, .249, r); vec2 w = q * 3.2 + 4.; float gas = clouds(w + 1.6 * clouds(w * 1.3, 3), 5); vec3 sky = mix(C[0], mix(C[2], C[6], gas), .45 + .5 * smoothstep(.2, -.25, q.y)); sky += C[3] * .75 * smoothstep(.42, .72, gas) + C[4] * .5 * exp(-pow((q.y + .2) * 6., 2.));
      sky += vec3(1.) * (stars(q * 60. + 9., .1, .55) + stars(q * 30., .08, .6)) * 1.3 + C[5] * smoothstep(.034, .032, length(q - vec2(.08, .1))) * smoothstep(.030, .036, length(q - vec2(.094, .108))); c = mix(c, sky, in_);
      float edge = r - .25; c = mix(c, vec3(.97), smoothstep(.0045, .001, abs(edge))); c = 1. - (1. - c) * (1. - rainbow(clamp(edge / .075, 0., 1.)) * (.55 + .4 * smoothstep(-.2, .2, dot(q, vec2(.7, .7))))) * (1. - .22 * C[4] * exp(-max(edge, 0.) * 9.) * (1. - in_));
    } else if (i > 1) c += C[4] * .16 * smoothstep(-.001, .0015, d) * exp(-length((p - DOOR + vec2(0., .2)) * vec2(1.6, 3.4)) * 1.9) * (1. - f * .14);
  }
  for (int i = 0; i < 9; i++) { if (i != 0 && i != 5) continue; // light broken by glass that was held before the lens
    float f = float(i); vec2 h = hash2(vec2(f, 12.)), at = vec2((fract(f * .618 + .1) * 2.2 - 1.1) * HALF, f < 5. ? .86 + .16 * h.y : .02 + .22 * h.y); if (f > 7.) at = vec2(sign(f - 7.5) * HALF * .98, .5 + .1 * h.y);
    vec2 q = spin(h.x * 2.4 - 1.2) * (p - at); q.y += q.x * q.x * (h.y - .3) * 1.6; float len = .11 + .16 * h.y, wide = .05 + .09 * h.x, fall = exp(-pow(q.x / len, 2.)) * smoothstep(1.4, .2, abs(q.y) / wide); vec3 col = rainbow(clamp(q.y / wide * .5 + .5, 0., 1.)); c = 1. - (1. - c) * (1. - clamp(col * fall * .72, 0., 1.)); c += vec3(1., .96, .9) * .7 * exp(-dot(q, q) / (.0002 + .0006 * h.x)) + mix(vec3(.4, .5, 1.), vec3(1., .62, .25), h.y) * .22 * exp(-length(q) * 9.);
  }
  return c;
}`,
  },
  sunup: {
    colours: PLAIN,
    code: `
vec3 scene(vec2 uv, vec2 p) {
  vec2 sun = vec2(-HALF * .3, .66); float r = length(p - sun); vec3 c = mix(vec3(.86, .8, .78), vec3(.24, .42, .66), smoothstep(.45, 1.05, p.y)); c += vec3(1., .82, .55) * (.32 * exp(-r * 5.) + .5 * exp(-r * 22.) + smoothstep(.04, .026, r));
  for (int i = 0; i < 3; i++) { float f = float(i), v = 0., a = .5, x = p.x * (.8 + f * .35) + 2. + f * 4.; for (int k = 0; k < 6; k++) { v += a * (1. - abs(noise(vec2(x, f * 7. + 1.)) * 2. - 1.)); x = x * 2.1 + 3.7; a *= .45; } float top = .5 - f * .06 + (.3 - f * .07) * (v - .38) + .12 * smoothstep(.0, 1., p.x) * (1. - f * .3), d = top - p.y; vec3 rock = mix(vec3(.4, .46, .58), vec3(.1, .16, .19), f / 2.); rock *= .85 + .3 * clouds(vec2(p.x * 9. + d * 6., d * 12.), 4); c = mix(c, mix(rock, vec3(.92, .72, .56), (.25 + .55 * exp(-r * 2.6)) * smoothstep(.0, .22, d + .06 - f * .02)), smoothstep(-.001, .0015, d)); }
  for (int i = 0; i < 15; i++) { // paper cranes on their way to the sun
    float f = float(i), k = (f + .6) / 15.; vec2 h = hash2(vec2(f, 61.)), at = mix(vec2(.14, .47), vec2(HALF * .8, .86), pow(k, .8)) + vec2(-.3 * sin(k * 5.2), .06 * sin(k * 9.)) * k + (h - .5) * .05, q = spin(-.25 + .5 * (h.x - .5)) * (p - at) / (.015 + .062 * k * k); if (dot(q, q) > 2.4) continue;
    float up = .5 + .5 * h.y; vec3 paper = mix(vec3(1., .97, .92), mix(C[4], vec3(1.), .35), step(.5, hash(vec2(f, 7.)))); float e = .03;
    #define FOLD(d, shade) c = mix(c, paper * shade, smoothstep(e, -e, d));
    FOLD(tri(q, vec2(-.12, .05), vec2(.3, .0), vec2(.34, .3 + .75 * up)), .74) FOLD(tri(q, vec2(-.2, .06), vec2(-1., .32), vec2(-.1, -.12)), .82) FOLD(tri(q, vec2(.2, .06), vec2(.85, .42), vec2(.15, -.12)), .9) FOLD(tri(q, vec2(-.3, .08), vec2(.32, .08), vec2(.02, -.26)), .7) FOLD(tri(q, vec2(-.22, .04), vec2(.26, .06), vec2(-.05, .35 + .8 * up)), 1.)
  }
  float low = .36 + .03 * sin(p.x * 2.2 + 1.) - p.y;
  vec2 who = (p - vec2(.1, .235)) / .24; float dress = stander(who, .17), hair = min(length((who - vec2(0., .895)) * vec2(1.05, .95)) - .088, box(who - vec2(0., .8), vec2(.045, .08)) - .025), body = min(dress, hair);
  if (low > -.02) { // the meadow, drawn out by movement: many looks along the way to the sun
    vec3 sum = vec3(0); float n = 0.; vec2 way = (p - vec2(.1, .42)); for (int i = 0; i < 9; i++) { vec2 q = p - way * (float(i) + hash(p * 900.) - .5) * .009 * smoothstep(.05, .7, length(way)); float d = .36 + .03 * sin(q.x * 2.2 + 1.) - q.y; vec3 g = grass(q.x, d, .02, 6.), f = heads(q.x, d, .024, 6., .3); if (g.z + f.z == 0.) continue;
      vec3 k = mix(vec3(.05, .08, .03), vec3(.6, .54, .2), g.x * (.4 + .7 * exp(-abs(q.x - sun.x) * 1.6))); if (f.z > 0.) k = mix(vec3(.55, .2, .42), vec3(1., .72, .84), f.x + .35 * f.y) * (.6 + .55 * exp(-abs(q.x - sun.x) * 1.3)); sum += k; n += 1.; }
    c = mix(c, sum / max(n, 1.), n / 9.);
  }
  float on = smoothstep(.012, -.012, body) * smoothstep(.02, .16, who.y + .1 * noise(p * 60.)); vec3 cloth = mix(vec3(.1, .08, .08), vec3(.95, .66, .42), smoothstep(-.035, .008, body) * smoothstep(.1, -.12, who.x)); c = mix(c, hair < 0. ? cloth * vec3(.75, .55, .45) : cloth, on);
  for (int i = 0; i < 16; i++) { // flowers close by, blurred
    float f = float(i); vec2 h = hash2(vec2(f, 41.)); float side = fract(f * .618) * 2. - 1.; vec2 at = vec2(side * HALF * 1.08, .01 + .3 * h.y * smoothstep(.05, .8, abs(side))), q = p - at, way = normalize(at - vec2(.1, .42)); q -= way * dot(q, way) * .42; float big = .035 + .06 * h.x * h.x; q.y *= 1.25; float a = cosmos(q / big, h.y * 7., .42); vec3 pink = mix(vec3(.74, .28, .56), vec3(1., .7, .82), smoothstep(-big, big, q.y) * .7 + .3 * h.x); c = mix(c, pink, a * .78); c = mix(c, vec3(1., .82, .4), .55 * smoothstep(big * .4, 0., length(q)));
  }
  float flare = dot(p - sun, normalize(vec2(.62, -.42))), off = dot(p - sun, normalize(vec2(.42, .62))); c += rainbow(clamp(off / .05 + .5, 0., 1.)) * .22 * smoothstep(.15, .5, flare) * smoothstep(1.3, .6, flare); return c + vec3(1., .7, .4) * .12 * exp(-r * 1.8);
}`,
  },
} as const satisfies Record<string, Place>;
export const PLACE_STILL_NAMES: Record<keyof typeof PLACE_STILLS, string> = { field: "Birdsong", prism: "The other sky", sunup: "Paper cranes" };
