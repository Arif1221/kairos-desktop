// More places (placeArt.ts has the first ones, and says how they work): a seat on a night train, a loft with a record on, a waterfall in the mist, a reef, and a fireplace.

const PLAIN = [[8, 50, 0], [20, 50, 0], [36, 55, 0], [54, 60, 0], [70, 60, 0], [90, 40, 0], [44, 60, -50]] as const;

// A city at night, a little out of focus. It joins up at its left and right ends. base: where it stands, tall: how high.
const CITY = `
vec4 city(float x, float y, float base, float tall, float many, float seed) {
  float at = x * many, id = mod(floor(at), many), u = fract(at), h = hash(vec2(id, seed)), top = base + tall * (.3 + .7 * h * h), side = min(u, 1. - u) / many, in_ = smoothstep(-.004, .004, top - y);
  if (in_ == 0.) return vec4(0);
  vec3 c = mix(vec3(.045, .05, .1), vec3(.1, .085, .15), h) * (.7 + .5 * u); vec2 w = vec2(u * (7. + floor(h * 6.)), (y - base) * 105.), k = floor(w), f = fract(w) - .5; float on = hash(k + vec2(id * 7., seed));
  float lit = smoothstep(.46, .2, abs(f.x)) * smoothstep(.46, .22, abs(f.y)) * step(.7 + .2 * step(.7, fract(h * 7.)), on) * step(.004, side); vec3 tone = on > .93 ? vec3(.62, .82, 1.) : on > .86 ? vec3(1., .5, .52) : mix(vec3(1., .6, .24), vec3(1., .86, .58), fract(on * 13.));
  return vec4(c + tone * lit * (.35 + .75 * fract(on * 29.)), in_);
}`;

// Real mountains, for sheets: ground worn down by water, that you look along from its foot until something is in the way.
export const RANGE = `
vec3 slopes(vec2 p) { // noise, and how it slopes
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), du = 6. * f * (1. - f); float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + 1.);
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}
float land(vec2 p, int n) { // steep places stay smooth, so there are ridges and gullies
  float a = 0., b = 1.; vec2 q = p * .62 + 3., d = vec2(0); for (int i = 0; i < UPTO(n); i++) { vec3 v = slopes(q); d += v.yz; a += b * v.x / (1. + dot(d, d)); b *= .5; q = mat2(.8, -.6, .6, .8) * q * 2.; }
  float far = smoothstep(3.2, 6.4, p.y); return a * (.22 + 1.22 * far) * (.62 + .75 * noise(vec2(p.x * .55 + 7., 2.))) - .2;
}
vec4 M; // what it saw last: three looks at a dot are enough for something this far and dear
// p from the horizon, sun: where the light is. x: how lit, y: snow or rock, z: how far, w: is there any.
vec4 range(vec2 p, float at, vec3 sun) {
  vec3 way = normalize(vec3(p.x, p.y, 1.25)), q; if (p.y < -.01 || p.y > .5) return vec4(0);
  // Look along (0), find the very spot (1), how it slopes there (2), what shades it (3): all in one loop, for the driver takes seconds over each place that asks for land().
  float t = 3., was = 3., e = 0., k = 0., shade = 1.; int part = 0; vec3 h = vec3(0), n = vec3(0, 1, 0); vec2 g = vec2(0);
  for (int i = 0; i < UPTO(136); i++) {
    float m = part == 1 ? .5 * (was + t) : t; if (part < 2) { q = way * m; g = q.xz + vec2(at, 0.); }
    vec3 s = q + sun * k * .09; float l = land(part < 2 ? g : part == 2 ? g + vec2(k == 1. ? e : 0., k == 2. ? e : 0.) : s.xz + vec2(at, 0.), part < 2 ? 6 : part == 2 ? 10 : 5);
    if (part == 0) { float up = q.y - l; if (up < .0012 * t) { part = 1; k = 0.; } else { was = t; t += max(up * .42, .012 * t); if (t > 12.) return vec4(0); } }
    else if (part == 1) { if (q.y < l) t = m; else was = m; if (++k == 5.) { part = 2; k = 0.; q = way * t; g = q.xz + vec2(at, 0.); e = .0016 * t; } }
    else if (part == 2) { if (k == 0.) h.x = l; else if (k == 1.) h.y = l; else h.z = l; if (++k == 3.) { part = 3; k = 1.; n = normalize(vec3(h.x - h.y, e, h.x - h.z)); } }
    else { shade = min(shade, .5 + 7. * (s.y - l) / k); if (++k == 12.) break; }
  }
  if (part < 3) return vec4(0);
  float lit = max(dot(n, sun), 0.) * clamp(shade, .0, 1.), snow = smoothstep(.5, .68, n.y + .2 * (noise(g * 21.) - .5) + .12 * smoothstep(.4, 1.6, q.y));
  return vec4(lit + .1 * n.y, snow, t, 1.);
}`;

export const MORE = {
  rails: {
    colours: PLAIN, sheets: 2, bits: 54,
    code: CITY + `
#define SHINE vec2(.47, .36)
float pane(vec2 p) { return -(box(p - vec2(0., .625), vec2(.6, .225)) - .05); }
vec3 oak(vec2 p) { float g = clouds(vec2(p.x * 2.6, p.y * 30.) + 1.5 * noise(p * vec2(3., 9.)), 5); return mix(vec3(.1, .045, .025), vec3(.42, .22, .11), g) * (.86 + .28 * noise(vec2(p.x * 14., p.y * 240.))); }
vec4 sheet(int n, vec2 uv, vec2 p) { // B: the city that goes by. A: the compartment, with a hole where the window is
  if (n == 1) { vec4 c = vec4(0); for (int i = 0; i < UPTO(3); i++) { float f = float(i); vec4 b = city(uv.x, p.y, .3, .36 - f * .08, 17. + f * 9., f * 5. + 2.); b.rgb = mix(b.rgb, vec3(.2, .17, .3), .5 - f * .2); c = mix(c, vec4(b.rgb, 1.), b.a); } return c; }
  float in_ = pane(p), lamp = exp(-length((p - SHINE) * vec2(1., 1.15)) * 2.6); vec4 c;
  if (in_ > 0.) {
    c = vec4(0); vec2 g = p * 38., id = floor(g), h = hash2(id), at = fract(g) - .5 - (h - .5) * .6; float r = .04 + .15 * h.y * h.y, d = length(at * vec2(1., .84));
    if (h.x > .55 && d < r) c = put(vec4(0), mix(vec3(.2, .22, .34), vec3(.9, .9, .98), smoothstep(-.6, .7, dot(at, vec2(-.4, -.8)) / r)), .5 * smoothstep(r, r * .6, d));
    return put(c, vec3(.0, .0, .01), .5 * smoothstep(.03, .0, in_));
  }
  c = vec4(mix(vec3(.2, .13, .1), vec3(.27, .18, .13), clouds(p * vec2(14., 11.), 3)), 1.); if (p.y < .325) c.rgb = oak(p) * (.8 + .4 * step(.004, abs(fract(p.x * 3.2) - .5) * .3));
  if (in_ > -.034) { float e = -in_ / .034; c.rgb = mix(vec3(.62, .44, .22), vec3(.2, .13, .06), abs(e - .4) * 1.5) * (.55 + .75 * noise(vec2(atan(p.y - .62, p.x) * 3., 2.))); } // brass around the glass
  for (int k = 0; k < 2; k++) { float s = k == 0 ? -1. : 1., edge = s * p.x - .555 + .05 * sin(clamp((p.y - .34) / .56, 0., 1.) * 3.1), out_ = s * p.x - .71; if (edge > 0. && out_ < 0. && p.y > .33) { float fold = .5 + .5 * sin(edge * 190. + 1.6 * noise(vec2(p.y * 3., s))); c = vec4(mix(vec3(.13, .025, .03), vec3(.5, .13, .11), fold) * (.92 + .1 * noise(p * 520.)), 1.); if (abs(p.y - .5) < .009) c.rgb = vec3(.62, .45, .2) * (.6 + .5 * fold); } }
  if (p.y > .925) c.rgb = oak(p) * .7;
  for (int k = 0; k < 2; k++) { // the seats that face each other
    float s = k == 0 ? -1. : 1.; vec2 q = vec2(s * p.x - .93, p.y - .27); float d = box(q, vec2(.15, .4)) - .05; if (d < 0.) { float fold = q.x * 7. + .5; vec2 b = vec2(fract(fold + 100.) - .5, fract(q.y * 8.) - .5); float round_ = sqrt(clamp(-d / .06, 0., 1.));
      c = vec4(mix(vec3(.018, .07, .06), vec3(.1, .27, .22), round_ * (.45 + .4 * smoothstep(.5, .0, abs(b.x)))) * (.88 + .16 * noise(p * 460.)), 1.); c.rgb *= 1. - .5 * smoothstep(.12, .03, length(b * vec2(1., 1.1))); if (abs(d + .012) < .003) c.rgb = vec3(.55, .4, .18); } }
  if (p.y < .235) { float deep = p.y / .235, wide = .56 - .1 * deep; if (abs(p.x) < wide) { c = vec4(oak(vec2(p.x / (1.2 - .4 * deep), deep * .36)) * (.9 + .3 * deep), 1.); if (p.y > .226) c.rgb *= 1.5; c.rgb *= 1. - .5 * exp(-length((p - vec2(-.2, .105)) * vec2(9., 24.)) * 1.2) - .4 * exp(-length((p - vec2(.47, .15)) * vec2(9., 24.)) * 1.2); } else c.rgb *= .45; }
  vec2 q = p - vec2(-.2, .11); float rim = length(q * vec2(1., 3.4) - vec2(0., .1 * 3.4)); // a cup of tea
  if (length(q * vec2(1., 3.6) + vec2(0., .02)) < .088) c = vec4(mix(vec3(.4, .36, .33), vec3(.9, .85, .78), smoothstep(-.09, .09, q.x)), 1.);
  if (abs(length((q - vec2(.062, .056)) * vec2(1., .9)) - .025) < .006) c = vec4(.78, .72, .65, 1.);
  if (abs(q.x) < .06 - .022 * smoothstep(.07, -.01, q.y) && q.y > -.008 && q.y < .1) c = vec4(mix(vec3(.34, .32, .34), vec3(.97, .91, .82), smoothstep(-.06, .05, q.x)), 1.);
  if (rim < .06) c = vec4(rim < .053 ? vec3(.36, .14, .04) + .22 * smoothstep(.03, 0., length(q - vec2(.02, .101))) : vec3(.95, .9, .82), 1.);
  q = p - vec2(.05, .085); q.x += q.y * .5; if (box(q, vec2(.115, .045)) < 0.) { c = vec4(vec3(.16, .2, .36) * (.8 + .3 * noise(p * vec2(300., 90.))), 1.); if (abs(box(q, vec2(.1, .033))) < .0016) c.rgb = vec3(.7, .55, .3); } if (box(q + vec2(-.005, .052), vec2(.112, .008)) < 0.) c = vec4(vec3(.86, .79, .64) * (.7 + .3 * step(.4, fract(q.y * 500.))), 1.); // a book
  q = p - SHINE; if (length((p - vec2(.47, .16)) * vec2(1., 3.)) < .045 || (abs(q.x) < .005 && p.y > .16 && q.y < 0.)) c = vec4(vec3(.7, .5, .22) * (.6 + 1.2 * smoothstep(.02, -.02, abs(q.x + .01))), 1.);
  float shade = .062 - q.y * .5; if (abs(q.y) < .045 && abs(q.x) < shade) { float s = q.x / shade; return vec4(mix(vec3(.98, .58, .24), vec3(1., .88, .6), exp(-length(vec2(s, (q.y + .015) * 15.)) * 1.2)), 1.); }
  c.rgb *= vec3(.36, .36, .46) + vec3(1.5, 1., .58) * (lamp + .55 * exp(-length((p - vec2(.4, .12)) * vec2(1.6, 3.)) * 1.6)); return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec4 room = texture(A, uv); float warm = 1. + .025 * noise(vec2(T * .9, 1.)) + L * .06; if (room.a > .998) return room.rgb * warm;
  float ride = T * .055; p.y += .0016 * sin(T * 6.3) * noise(vec2(T * 1.1, 4.)); vec3 c = mix(vec3(.42, .25, .34), vec3(.035, .045, .13), smoothstep(.42, .86, p.y)); c *= .75 + .5 * clouds(vec2(p.x * 1.6 + ride * .3, p.y * 7.), 4);
  float m = length(p - vec2(-.3, .79)); c += vec3(.8, .84, 1.) * (smoothstep(.034, .031, m) * .85 + .22 * exp(-m * 13.));
  float hill = .53 + .1 * clouds(vec2(p.x * 1.7 + ride * .5, 3.), 3) - p.y; c = mix(c, vec3(.17, .13, .24), smoothstep(-.006, .006, hill));
  c = over(c, texture(B, vec2(uv.x * .62 + ride * .42, clamp(p.y, .01, .99)))); // far blocks, then nearer ones
  c = mix(c, vec3(.34, .23, .36), .4 * smoothstep(.62, .36, p.y));
  vec4 close = texture(B, vec2(uv.x * .34 + .3 + ride * 1.05, clamp(.3 + (p.y - .3) * .8, .01, .99))); c = over(c, vec4(close.rgb * 1.15, close.a) * smoothstep(.0, .3, close.a));
  float bank = .385 + .05 * clouds(vec2(p.x * 3. + ride * 16., 7.), 3) - p.y; c = mix(c, vec3(.018, .018, .035), smoothstep(-.02, .02, bank));
  for (int i = 0; i < UPTO(4); i++) { // lights by the track: the closer, the faster
    float f = float(i), fast = .16 + f * f * .13, wide = .3 + .16 * f, x = p.x + T * fast + f * 3.7, id = floor(x / wide); vec2 h = hash2(vec2(id, f + 3.)); if (h.x < .3) continue;
    float r = .010 + .006 * f, d = length(vec2((x - (id + .5) * wide) / (1. + f * .22), p.y - .41 - .12 * h.y * (1. - f * .1)) / r); vec3 tone = h.y > .8 ? vec3(1., .3, .25) : h.y > .62 ? mix(vec3(.4, .8, 1.), C[4], .5) : vec3(1., .72, .38); c += tone * smoothstep(1.1, .6, d) * .34 + tone * .07 * exp(-d * .5);
  }
  float pole = abs(p.x - 3.2 + fract(T * .11) * 9.); c *= 1. - .85 * smoothstep(.05, .012, pole); // a mast, now and then
  c = c * .92 + vec3(1., .66, .34) * (.13 * exp(-length((p - vec2(-.44, .6)) * vec2(3.4, 4.6)) * 2.2) + .018); // the lamp, in the glass
  return over(c, room) * warm;
}
vec4 spot(float f, out vec4 v) { // drops that the wind pulls along the glass
  vec2 h = hash2(vec2(f, 31.)); float life = T * (.05 + .12 * h.x * h.x) + h.y * 9., k = fract(life), n = floor(life); k += .035 * sin(k * 34. + f);
  v = vec4(-.7 + 1.5 * k, .92 - .5 * hash(vec2(f, n)) - .16 * k, .4 + .6 * h.x, 0.); return vec4(v.xy, .03 * v.z, .012);
}
vec4 bit(float f, vec4 v, vec2 p) {
  if (pane(p) < .004) return vec4(0); vec2 q = p - v.xy; float x = q.x / (.03 * v.z), y = (q.y + q.x * .11) / .0026;
  return put(put(vec4(0), vec3(.75, .8, .95), .13 * smoothstep(1., .1, abs(y)) * smoothstep(-1., .3, x) * step(x, .75)), vec3(.6, .64, .8), .3 * smoothstep(1., .5, length(vec2((q.x - .022 * v.z) / .0042, y * .8))));
}`,
  },
  loft: {
    colours: PLAIN, sheets: 2, bits: 34,
    code: CITY + `
#define DISC vec2(-.27, .17)
float hole(vec2 p) { return min(min(p.x + .7, .7 - p.x), min(p.y - .37, .95 - p.y)); }
float bar_(vec2 p) { return min(abs(abs(p.x) - .235), abs(p.y - .74)); }
vec3 oak(vec2 p) { float g = clouds(vec2(p.x * 2.4, p.y * 28.) + 1.4 * noise(p * vec2(3., 9.)), 5); return mix(vec3(.12, .06, .04), vec3(.48, .27, .16), g) * (.86 + .28 * noise(vec2(p.x * 13., p.y * 230.))); }
float wire(float x) { float u = x / .42 + .5, f = fract(u) - .5; return .915 + .25 * f * f; }
vec4 sheet(int n, vec2 uv, vec2 p) { // B: the city, late. A: the loft
  if (n == 1) {
    vec3 c = mix(vec3(.86, .42, .42), vec3(.1, .085, .26), smoothstep(.4, .9, p.y)); c = mix(c, vec3(.98, .62, .46), .45 * smoothstep(.45, .75, clouds(vec2(p.x * 1.5, p.y * 8.), 5)) * smoothstep(.95, .5, p.y));
    for (int i = 0; i < UPTO(4); i++) { float f = float(i); vec4 b = city(uv.x, p.y, .3, .46 - f * .1, 15. + f * 7., f * 5. + 11.); c = mix(c, mix(b.rgb * 1.1, vec3(.5, .27, .38), .62 - f * .2), b.a); }
    return vec4(c, 1.);
  }
  float in_ = hole(p), lamp = exp(-length((p - vec2(-.95, .62)) * vec2(1., 1.1)) * 1.5); vec4 c = vec4(mix(vec3(.19, .12, .16), vec3(.25, .165, .2), clouds(p * vec2(8., 7.), 4)), 1.);
  vec2 brick = vec2(p.x * 9. + .5 * mod(floor(p.y * 26.), 2.), p.y * 26.), bf = fract(brick); if (in_ < 0.) c.rgb = mix(vec3(.09, .055, .07), mix(vec3(.25, .12, .115), vec3(.36, .19, .16), hash(floor(brick))) * (.75 + .5 * noise(p * 130.)), smoothstep(.0, .09, min(bf.x * .35, bf.y * .5 + .02)) * smoothstep(1., .9, bf.y));
  if (in_ > 0.) { c = vec4(0); float b = bar_(p); if (b < .0075) c = vec4(vec3(.1, .085, .1) * (.8 + .9 * smoothstep(.0075, .002, b)), 1.); } else if (in_ > -.03) c = vec4(vec3(.13, .1, .115) * (.8 + .8 * smoothstep(-.03, 0., in_)), 1.);
  if (p.y < .37 && p.y > .325 && abs(p.x) < .76) c = vec4(oak(p) * mix(.55, 1.35, smoothstep(.345, .352, p.y)), 1.);
  vec2 q = p - vec2(.83, .52); // a speaker that stands on the desk
  if (box(q, vec2(.12, .235)) - .008 < 0.) { c = vec4(oak(p.yx * vec2(1., .7)) * .75, 1.); if (box(q, vec2(.105, .22)) < 0.) c.rgb = vec3(.045, .042, .05) * (.8 + .4 * noise(p * 400.)); float w = length(q + vec2(0., .075)), t = length(q - vec2(0., .125)); if (w < .088) c.rgb = mix(vec3(.05), vec3(.17, .16, .18), smoothstep(.02, .088, w)) * (.85 + .15 * sin(w * 420.)); if (abs(w - .088) < .005) c.rgb = vec3(.34, .32, .33); if (w < .026) c.rgb = vec3(.13, .12, .14) + .2 * smoothstep(.02, 0., length(q + vec2(.008, .066))); if (t < .034) c.rgb = mix(vec3(.24), vec3(.07), smoothstep(0., .034, t)); }
  q = p - vec2(.51, .372); // a plant on the sill, that hangs down
  for (int i = 0; i < UPTO(22); i++) { float f = float(i), a = (hash(vec2(f, 1.)) - .5) * 3.5, l = .06 + .09 * hash(vec2(f, 2.)); vec2 r = q - vec2(0., .055), d = vec2(sin(a), cos(a)); r.y += .32 * max(dot(r, d), 0.) * abs(sin(a)); float t = dot(r, d) / l; if (t < 0. || t > 1.) continue; float w = .017 * sin(3.14 * pow(t, .65)), x = abs(dot(r, vec2(d.y, -d.x))); if (x < w) c = vec4(mix(vec3(.03, .08, .06), vec3(.24, .42, .24), t * .6 + .4 * step(.0016, x) * hash(vec2(f, 5.))), 1.); }
  if (q.y > -.0 && q.y < .062 && abs(q.x) < .03 + q.y * .2) c = vec4(mix(vec3(.72, .66, .62), vec3(.32, .28, .33), smoothstep(-.03, .035, q.x)) * (q.y > .05 ? 1.12 : .95), 1.);
  if (p.y < .29) { float deep = p.y / .29; c = vec4(oak(vec2(p.x / (1.25 - .45 * deep), deep * .42)) * (.8 + .25 * deep), 1.); c.rgb *= 1. - .5 * smoothstep(.03, 0., .29 - p.y) * .8; c.rgb *= 1. - .6 * exp(-pow(length((p - DISC + vec2(0., .035)) * vec2(3.1, 7.5)), 4.)) - .5 * exp(-length((p - vec2(.83, .285)) * vec2(5., 16.)) * 1.2) - .4 * exp(-length((p - vec2(.33, .1)) * vec2(9., 24.)) * 1.2); }
  q = p - DISC; float y = (q.y + .1) / .2, wide = .3 - .045 * y; // the record player
  if (y > -.24 && y < 0. && abs(q.x) < .3) c = vec4(oak(p * vec2(1., 1.4)) * (1.1 + .4 * smoothstep(-.03, 0., y)), 1.);
  if (y > 0. && y < 1. && abs(q.x) < wide) { c = vec4(vec3(.23, .21, .235) * (.75 + .4 * y) * (.94 + .08 * noise(p * vec2(500., 90.))), 1.); if (abs(abs(q.x) - wide) < .004 || y > .975) c.rgb += .13; }
  float plate = length((q - vec2(-.045, .0)) * vec2(1., 2.35)); if (plate < .208 && q.y > -.1) c = vec4(mix(vec3(.5, .47, .48), vec3(.16, .15, .17), smoothstep(-.05, .06, q.x + q.y)), 1.);
  if (plate < .2) c = vec4(vec3(.022, .02, .026) * (.75 + .5 * noise(vec2(plate * 900., 1.))) + (abs(plate - .13) < .0016 || abs(plate - .175) < .0014 ? .025 : 0.), 1.);
  if (length((q - vec2(.215, .055)) * vec2(1., 2.)) < .03) c = vec4(mix(vec3(.2), vec3(.66, .62, .62), smoothstep(.0, .07, q.y)), 1.);
  if (min(seg(q, vec2(.215, .068), vec2(.19, -.035), .0055, .0045), seg(q, vec2(.19, -.035), vec2(.1, -.052), .0045, .004)) < 0.) c = vec4(vec3(.74, .7, .7) * (.7 + .5 * step(.0, q.y)), 1.); if (box(spin(.2) * (q - vec2(.095, -.053)), vec2(.017, .007)) < 0.) c = vec4(.3, .28, .3, 1.);
  for (int i = 0; i < 2; i++) if (length((q - vec2(.2 + .035 * float(i), -.078)) * vec2(1., 1.9)) < .012) c = vec4(.6, .55, .52, 1.);
  q = p - vec2(.33, .105); float rim = length(q * vec2(1., 3.4) - vec2(0., .1 * 3.4)); // coffee
  if (abs(length((q - vec2(.064, .05)) * vec2(1., .9)) - .025) < .0065) c = vec4(.5, .24, .22, 1.); if (abs(q.x) < .055 && q.y > -.012 * sqrt(max(0., 1. - q.x * q.x / .003)) && q.y < .1) c = vec4(mix(vec3(.78, .4, .34), vec3(.26, .11, .13), smoothstep(-.05, .055, q.x)), 1.); if (rim < .055) c = vec4(rim < .048 ? vec3(.16, .075, .035) : vec3(.85, .48, .4), 1.);
  for (int i = 0; i < 3; i++) { float f = float(i); vec2 r = p - vec2(.6 + .012 * f, .075 + f * .03); if (box(r, vec2(.105 - f * .008, .0145)) < 0.) c = vec4((i == 0 ? vec3(.2, .24, .38) : i == 1 ? vec3(.58, .3, .24) : vec3(.62, .52, .36)) * (.72 + .5 * smoothstep(-.015, .012, r.y)), 1.); } // books
  if (abs(p.y - wire(p.x)) < .0013) c = vec4(.05, .04, .045, 1.);
  if (c.a > .9) c.rgb *= vec3(.4, .36, .5) + vec3(1.6, .95, .55) * lamp + vec3(.5, .24, .28) * smoothstep(.5, .1, p.y) * smoothstep(.8, .0, abs(p.x)) * .6;
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec4 room = texture(A, uv); vec3 c = texture(B, vec2(uv.x * .97 + .015, uv.y)).rgb; c += vec3(1., .7, .5) * .05 * smoothstep(.35, .7, clouds(vec2(p.x * 1.4 + T * .02, p.y * 6.), 3)) * step(.5, p.y); c = over(c, room);
  vec2 q = p - DISC - vec2(-.045, 0.); q.y *= 2.35; float r = length(q), a = atan(q.y, q.x); // the record turns
  if (r < .2 && room.a > .9 && max(room.r, room.g) < .12) { float sheen = pow(abs(cos(a - .75)), 26.) + .6 * pow(abs(cos(a + .5 + .06 * sin(T * 3.4))), 40.); c += (vec3(.5, .4, .48) * .42 + C[4] * .05) * sheen * smoothstep(.06, .1, r) * smoothstep(.2, .19, r); }
  if (r < .066) { float turn = a + T * 3.5; c = mix(C[4], C[2], step(0., sin(turn))) * (.55 + .3 * smoothstep(.066, .0, r)); if (abs(r - .044) < .003) c *= .7; if (r < .006) c = vec3(.75); }
  q = (p - vec2(-.02, .377)); float breath = 1. + .035 * sin(T * 1.25), body = length((q - vec2(0., .042)) / vec2(.108, .05 * breath)) - 1., head = length((q - vec2(-.094, .044)) / vec2(.04, .034)) - 1., ears = min(tri(q, vec2(-.126, .06), vec2(-.103, .076), vec2(-.122, .098)), tri(q, vec2(-.09, .077), vec2(-.066, .064), vec2(-.069, .1))), tail = seg(q, vec2(.095, .012), vec2(-.05, .008), .011, .008); // a cat, asleep
  float fur = min(min(body * .05, head * .034), min(ears, tail)); if (fur < .002 && q.y > -.004) { float on = smoothstep(.002, -.001, fur), rim = smoothstep(-.018, 0., min(min(body * .05, head * .034), ears)); vec3 coat = mix(vec3(.075, .055, .07), vec3(.12, .085, .1), clouds(q * vec2(90., 160.), 3)) * (.75 + .4 * smoothstep(0., .09, q.y)); coat += vec3(.95, .45, .38) * rim * rim * smoothstep(.01, .08, q.y) * .7; coat *= 1. - .45 * smoothstep(.006, .0, abs(head * .034)) * step(body, 0.); if (tail < .0 && body > -.4) coat *= .8; c = mix(c, coat, on); }
  float u = p.x / .14, id = floor(u), x = (id + .5) * .14; vec2 b = p - vec2(x, wire(x) - .014); float d = length(b), tone = hash(vec2(id, 3.)), glow = .75 + .25 * sin(T * (.5 + tone) + id * 2.) + K * .2; // lights on a wire
  vec3 bulb = mix(vec3(1., .62, .28), vec3(1., .8, .5), tone); c = mix(c, vec3(1., .9, .7), smoothstep(.0105, .008, d)); c += bulb * glow * (.34 * exp(-d * 34.) + .1 * exp(-d * 11.));
  vec2 s = p - vec2(.33, .21); float up = s.y / .2, sway = (noise(vec2(up * 2.6 - T * .35, 4.)) - .5) * .07 * up; c += vec3(.75, .66, .68) * .16 * noise(vec2((s.x - sway) * 34., up * 3. - T * .55)) * smoothstep(0., .12, up) * smoothstep(1., .25, up) * smoothstep(.034 + .02 * up, 0., abs(s.x - sway));
  return c + vec3(1., .5, .25) * (.13 + L * .05) * exp(-length((p - vec2(-.98, .62)) * vec2(1., .9)) * 2.);
}
vec4 spot(float f, out vec4 v) { vec2 h = hash2(vec2(f, 3.)); float k = fract(T * (.012 + .012 * h.x) + h.y); v = vec4((h.x * 2. - 1.) * HALF * .9 + .06 * sin(T * .2 + f), .1 + .75 * k, sin(k * 3.14) * (.4 + .6 * h.y), 0.); return vec4(v.xy, vec2(.004)); } // dust in the light
vec4 bit(float f, vec4 v, vec2 p) { return vec4(vec3(1., .75, .5) * .35 * v.z * smoothstep(1., 0., length((p - v.xy) / .0035)), 0.); }`,
  },
  cascade: {
    colours: PLAIN, sheets: 2, bits: 70,
    code: RANGE + `
#define POOL .235
const float MID = -.06, LIP = .8; // the middle of the fall, and where it starts
float rim(float x) { float s = abs(x - MID); return LIP - .012 + .075 * smoothstep(.1, .5, s) + .06 * clouds(vec2(x * 4.5, 2.), 4) * smoothstep(.1, .3, s) - .16 * smoothstep(.55, 1., s) * step(MID, x) * .6; }
float wall(vec2 q) { // how far the rock comes out: worn like the mountains, in uneven beds
  q += .035 * vec2(noise(q * 6.), noise(q * 5. + 9.)); float bed = q.y + .05 * noise(vec2(q.x * 2.3, 3.)) + .02 * noise(q * 13.), v = .5 * noise(vec2(q.x * 1.6, bed * 19.)) + .3 * noise(vec2(q.x * 3. + 4., bed * 47.));
  float b = 1.4; vec2 g = q * vec2(5.2, 2.7) + 3., d = vec2(0); for (int i = 0; i < UPTO(8); i++) { vec3 k = slopes(g); d += k.yz; v += b * k.x / (1. + dot(d, d)); b *= .52; g = mat2(.8, -.6, .6, .8) * g * 2.; } return v;
}
vec4 sheet(int n, vec2 uv, vec2 p) { // B: the sky and the woods behind, in the mist. A: the rock, the woods on it, and the stones
  vec4 c = vec4(0);
  if (n == 1) {
    c = vec4(mix(vec3(.86, .86, .76), vec3(.36, .53, .66), smoothstep(.72, 1.05, p.y)), 1.); c.rgb = mix(c.rgb, vec3(.95, .95, .9), .55 * smoothstep(.45, .7, clouds(p * vec2(2.2, 6.), 5)));
    for (int i = 0; i < UPTO(9); i++) { float f = float(i), row = floor(f / 3.), many = 42. - row * 6., id = floor(p.x * many + row * 3.3) + mod(f, 3.) - 1.; vec2 h = hash2(vec2(id, row)); float at = (id + .5 + .8 * (h.x - .5) - row * 3.3) / many; vec2 t = fir((p - vec2(at, .775 - row * .012 + .04 * noise(vec2(at * 3., row)))) / (.085 * (.6 + .7 * h.y)), id + row * 30.); if (t.x > 0.) c.rgb = mix(mix(vec3(.08, .16, .14), vec3(.26, .36, .22), t.y), vec3(.72, .77, .72), .78 - row * .2); }
    return c;
  }
  float top = rim(p.x), s = p.x - MID;
  if (p.y < top && p.y > POOL - .03) {
    vec2 e = vec2(.0022, 0.); float h = wall(p), dx = h - wall(p + e), dy = h - wall(p + e.yx), over_ = wall(p + vec2(.0, .02)) - h; vec3 nn = normalize(vec3(dx, dy, .08)); float lit = max(dot(nn, normalize(vec3(-.55, .62, .5))), 0.), dark = smoothstep(.55, -.1, over_);
    c = vec4(mix(vec3(.035, .04, .042), mix(vec3(.27, .27, .27), vec3(.4, .37, .31), noise(p * vec2(5., 9.))), lit * (.35 + .65 * dark)), 1.);
    float moss = smoothstep(.0, .6, nn.y + 1.1 * (clouds(p * vec2(7., 9.) + 4., 4) - .5) + .9 * smoothstep(.09, .0, top - p.y)) * smoothstep(.06, .2, abs(s)); c.rgb = mix(c.rgb, mix(vec3(.035, .075, .03), vec3(.3, .42, .13), (.25 + .75 * lit) * (.3 + .9 * clouds(p * 90., 3)) * (.4 + .6 * dark)), moss * .9);
    float wet = smoothstep(.26, .1, abs(s)); c.rgb *= mix(1., .5, wet); c.rgb += vec3(.2, .23, .23) * wet * smoothstep(.55, .75, clouds(p * vec2(70., 9.), 3)) * lit; c.rgb = mix(c.rgb, vec3(.6, .68, .66), .5 * smoothstep(.55, POOL, p.y) * (.55 + .45 * smoothstep(.8, .1, abs(s)))); } // paler where the spray hangs
  for (int i = 0; i < UPTO(12); i++) { // the woods on the rim: small, so the rock is tall
    float f = float(i), row = floor(f / 4.), many = 26. - row * 4., id = floor(p.x * many) + mod(f, 4.) - 1.5; id = floor(id); vec2 h = hash2(vec2(id, row + 5.)); float at = (id + .5 + .9 * (h.x - .5)) / many; if (abs(at - MID) < .15 + .03 * h.y) continue; vec2 t = fir((p - vec2(at, rim(at) - .012 - row * .012)) / ((.085 + .03 * row) * (.55 + .75 * h.y)), id * 1.7 + row * 31.); if (t.x > 0.) c = vec4(mix(mix(vec3(.02, .045, .035), vec3(.24, .33, .15), t.y * t.y), vec3(.6, .68, .64), .22 - row * .1), 1.); }
  for (int i = 0; i < UPTO(26); i++) { // stones at the edges of the water, bigger close by
    float f = float(i), deep = f / 25.; vec2 h = hash2(vec2(f, 9.)); float size = (.012 + .085 * deep * deep) * (.55 + .8 * h.y), side = mod(f, 2.) * 2. - 1.; vec2 at = vec2(MID * (1. - deep) + side * (.2 + .22 * h.x + deep * (.42 + .3 * h.x)), POOL - .005 - .24 * deep), q = (p - at) / vec2(size * 1.7, size); if (abs(q.x) > 1.4 || abs(q.y) > 1.3) continue;
    float body = 1. - length(q * vec2(1., q.y < 0. ? 2.4 : 1.)) - .5 * (clouds(p / size * .8 + f * 3., 4) - .5); if (body < 0.) continue; float e = size * .05, hh = clouds(p / size * 2.2 + f, 5), lx = hh - clouds((p + vec2(e, 0.)) / size * 2.2 + f, 5), ly = hh - clouds((p + vec2(0., e)) / size * 2.2 + f, 5);
    vec3 nn = normalize(vec3(q.x * .8 + lx * 5., q.y * .9 + ly * 5., .55)); float lit = max(dot(nn, normalize(vec3(-.45, .75, .45))), 0.); c = vec4(mix(vec3(.03, .037, .04), vec3(.42, .42, .39), lit), 1.); c.rgb = mix(c.rgb, mix(vec3(.03, .07, .03), vec3(.3, .4, .12), lit * (.4 + .8 * noise(p * 160.))), smoothstep(.35, .8, nn.y + .5 * (noise(p / size * 2.) - .4)) * .85); c.rgb *= smoothstep(-.42, -.1, q.y) * .8 + .2; }
  for (int i = 0; i < UPTO(6); i++) { float f = float(i), side = mod(f, 2.) * 2. - 1., k = floor(f / 2.); vec2 h = hash2(vec2(f, 21.)), t = fir((p - vec2(side * (HALF * 1.03 - k * .085 - .03 * h.x), .02 + k * .05)) / ((.98 - k * .22) * (.85 + .25 * h.y)), f * 3.3 + 50.); if (t.x > 0.) c = vec4(mix(vec3(.006, .016, .014), vec3(.13, .21, .09), t.y * t.y * (.5 + .5 * noise(p * 220.))), 1.); }
  return c;
}
// Water that falls faster the further it fell: fall says how long it has been on its way.
float strands(float x, float fall) { x += .012 * (noise(vec2(x * 26., fall * 3. - T * 1.1)) - .5); return .42 * noise(vec2(x * 120., fall * 5. - T * 2.1)) + .33 * noise(vec2(x * 52. + 5., fall * 4. - T * 1.9)) + .25 * noise(vec2(x * 250., fall * 9. - T * 2.6)); }
vec3 scene(vec2 uv, vec2 p) {
  vec4 near = texture(A, uv + vec2(wind(p) * .0016 * smoothstep(.75, .95, p.y), 0.)); vec3 c = texture(B, uv).rgb; float s = p.x - MID;
  if (p.y > POOL) {
    c = over(c, near); float fall = sqrt(max(LIP + .012 - p.y, 0.)) * 1.7, w = .112 + .035 * fall * fall;
    if (abs(s) < w * 1.5 && p.y < LIP + .012) { // the curtain: whole at the top, and torn into falling veils further down
      float v = strands(s, fall), veil = noise(vec2(s * 17. + 3., fall * 3.2 - T * 1.7)), edge = w * (.72 + .5 * noise(vec2(sign(s) * 4. + s * 9., fall * 4. - T * 1.8))), thick = smoothstep(edge, edge * .55, abs(s)) * smoothstep(LIP + .012, LIP - .004, p.y + .006 * noise(vec2(s * 60., 1.)));
      float a = thick * clamp(1.15 - .5 * fall + .95 * (v - .42) + .8 * (veil - .5) * fall, 0., 1.) * smoothstep(POOL, POOL + .05, p.y); vec3 water = mix(vec3(.42, .56, .62), vec3(.93, .97, .97), smoothstep(.22, .68, v * .7 + veil * .35 + .08 * fall)); c = mix(c, water * (.86 + .16 * smoothstep(w, -w, s)), a); }
  } else { // the river, pale under the fall and dark at your feet
    float deep = (POOL - p.y) / POOL, z = 1. / (.09 + deep), g = noise(vec2(p.x * z * 5., z * 7. + T * .8)) - .5, g2 = noise(vec2(p.x * z * 11. + 7., z * 17. + T * 1.3)) - .5, wave = g * .65 + g2 * .5; vec2 up = vec2(uv.x + wave * .035, clamp(POOL + .03 + deep * .75 + wave * .16, 0., .99)); vec4 rock = texture(A, up);
    float light = exp(-pow((s + wave * .12) / (.17 + deep * .2), 2.)); c = mix(texture(B, up).rgb, rock.rgb, rock.a) * vec3(.55, .68, .66); c = mix(c, vec3(.04, .12, .125), .35 + .35 * deep); c += vec3(.42, .52, .5) * light * (.8 - .55 * deep) * (.75 + wave);
    c += vec3(.7, .8, .78) * smoothstep(.2, .42, wave) * (.05 + .3 * light) * (1. - .4 * deep); float foam = noise(vec2(p.x * z * 3. + 2., z * 2.6 + T * .5)) * .6 + .4 * noise(vec2(p.x * z * 13., z * 9. + T * .9)); c = mix(c, vec3(.88, .94, .93), smoothstep(.55, .75, foam + .3 * light - .32 * deep) * .6 * (1. - deep)); // foam that drifts this way
    c = over(c, near);
  }
  vec2 m = (p - vec2(MID, POOL + .02)) * vec2(2.7, 4.7); float far = length(m * vec2(1., m.y < 0. ? 2.6 : 1.)); if (far < 2.2) { float puffs = clouds(vec2(p.x * 4.2 + .25 * m.x, p.y * 5. - T * .2) + .5 * noise(p * 6. - T * .1), 5); c = mix(c, vec3(.9, .95, .94), clamp(smoothstep(2., .1, far + 1.5 * (.5 - puffs)) * 1.05, 0., .96) * (1. - .45 * step(.5, near.a) * step(p.y, POOL - .03))); } // the spray that boils up hides where it lands
  float ray = atan(p.x + .75, 1.35 - p.y), beam = smoothstep(.42, .8, noise(vec2(ray * 15. + T * .03, 2.)) * .6 + .4 * noise(vec2(ray * 34. - T * .04, 5.))); c += vec3(1., .9, .62) * beam * (.13 + L * .05) * smoothstep(.12, .75, p.y) * smoothstep(1.15, .1, p.x + .2); // sun through the trees
  return c;
}
vec4 spot(float f, out vec4 v) { // drops that jump out of the spray, and what floats in the sun
  vec2 h = hash2(vec2(f, 4.)); if (f < 48.) { float life = T * (.4 + .3 * h.x) + h.y * 7., k = fract(life); vec2 g = hash2(vec2(f, floor(life))) - .5; v = vec4(MID + g.x * (.2 + .36 * k), POOL + .02 + (.2 + .12 * h.y) * k - .3 * k * k, 0., (1. - k) * .6); return vec4(v.xy, vec2(.003)); }
  v = vec4((h.x * 2. - 1.) * HALF + .05 * sin(T * .21 + f), .32 + .6 * h.y + .03 * sin(T * .3 + f * 2.), 1., .5 + .5 * sin(T * .7 + f * 3.)); return vec4(v.xy, vec2(.006));
}
vec4 bit(float f, vec4 v, vec2 p) { float d = length(p - v.xy); return v.z < .5 ? put(vec4(0), vec3(.95, 1., .98), v.w * smoothstep(.0022, .0004, d)) : vec4(vec3(1., .9, .55) * .4 * v.w * smoothstep(.0055, 0., d), 0.); }`,
  },
  reef: {
    colours: PLAIN, sheets: 2, bits: 150,
    code: `
float ridge(float x, float f) { return .1 + .05 * f + (.2 + .06 * f) * clouds(vec2(x * (1.7 + f * .5) + f * 13., f * 3. + 1.), 5) * (.55 + .75 * smoothstep(.15, .95, abs(x + .1 * f))); }
vec4 sheet(int n, vec2 uv, vec2 p) { // B: rocks a way off, in the blue. A: the reef at your feet, and weed that sways
  vec4 c = vec4(0);
  if (n == 1) { for (int i = 0; i < UPTO(3); i++) { float f = 2. - float(i), top = ridge(p.x, f) + .02 * f; if (p.y < top) { vec2 k = crags(p * vec2(6., 5.) + f * 5.); c = vec4(mix(mix(vec3(.02, .09, .17), vec3(.08, .27, .38), k.y * smoothstep(.22, .0, top - p.y)), vec3(.05, .2, .36), .3 + f * .24), 1.); } } return c; }
  float top = .035 + .22 * clouds(vec2(p.x * 2.3 + 3., 5.), 5) * smoothstep(.05, .95, abs(p.x)) + .025 * clouds(vec2(p.x * 12., 1.), 3);
  for (int i = 0; i < UPTO(16); i++) { // weed: long blades from the bottom, most at the sides
    float f = float(i), side = mod(f, 2.) * 2. - 1.; vec2 h = hash2(vec2(f, 5.)); float x = side * (HALF * 1.02 - .3 * h.x * h.x), tall = .28 + .5 * h.y * (1. - .6 * h.x), u = p.y / tall; if (u > 1. || u < 0.) continue;
    float at = x + .035 * sin(u * 5. + f) * u - side * .05 * u * u, leaf = fract(u * 15. + f * .3), way = mod(floor(u * 15. + f * .3), 2.) * 2. - 1., wide = .0035 * (1. - u) + .0012, d = abs(p.x - at); float reach = (.012 + .034 * sin(3.14 * min(u * 1.1, 1.))) * sin(3.14 * pow(leaf, .7)) * step(0., (p.x - at) * way);
    if (d < max(wide, reach)) c = vec4(mix(vec3(.004, .03, .045), vec3(.03, .19, .17), u * (.5 + .5 * h.x)) * (.7 + .6 * step(wide, d) * smoothstep(reach, 0., d)), 1.); }
  if (p.y < top) { vec2 k = crags(p * 12. + 7.); float bumps = billow(p * 26., 3), deep = top - p.y; vec3 tone = mix(vec3(.1, .2, .26), mix(vec3(.34, .16, .26), vec3(.16, .3, .24), step(.5, noise(p * 6.))), smoothstep(.45, .7, clouds(p * 7. + 9., 3))); c = vec4(tone * (.12 + 1.1 * k.y * (.4 + bumps)) * exp(-deep * 6.) + vec3(.0, .012, .025), 1.); }
  for (int i = 0; i < UPTO(9); i++) { // fans and tubes of coral
    float f = float(i); vec2 h = hash2(vec2(f, 31.)); float side = mod(f, 2.) * 2. - 1., x = side * (.26 + .58 * h.x); vec2 q = (p - vec2(x, .02 + .1 * clouds(vec2(x * 2.3 + 3., 5.), 5))) / (.08 + .07 * h.y); float r = length(q), a = atan(q.x, q.y); if (r > 1.4 || q.y < 0.) continue;
    float net = abs(sin(a * 19. + 2.5 * noise(q * 5.))), fan = 1. + .22 * noise(vec2(a * 6., f)) - r - .5 * smoothstep(.8, 1.5, abs(a)); if (fan > 0. && (net < .42 + .22 * noise(q * 22.) || abs(sin(r * 21. + 3. * noise(q * 6.))) < .3 || r < .2)) c = vec4(mix(vec3(.05, .05, .1), mix(vec3(.5, .2, .32), vec3(.5, .34, .2), h.x), .25 + .55 * r) * (.75 + .3 * h.y), 1.); }
  return c;
}
vec3 jelly(vec2 q, float t, vec3 tint) { // as wide as 1 to each side
  float beat = sin(t), open_ = 1. + .09 * beat; vec2 b = vec2(q.x / open_, q.y / (.82 - .06 * beat)); float r = length(b), hem = -.12 - .05 * abs(sin(asin(clamp(b.x, -1., 1.)) * 7.)) + .1 * b.x * b.x; vec3 c = vec3(0);
  if (q.y > hem && r < 1.) { float round_ = sqrt(1. - r * r), rib = abs(sin(asin(clamp(b.x / sqrt(max(1. - b.y * b.y, .02)), -1., 1.)) * 7.)); // thin skin: brightest where you look along it
    c = tint * (.12 + .75 * pow(1. - round_, 2.2) + .16 * smoothstep(.25, .0, rib) * (.4 + b.y) + .3 * smoothstep(.09, .0, q.y - hem)) + mix(tint, vec3(1.), .5) * (.55 * exp(-length((q - vec2(0., .22)) * vec2(2.4, 3.4)) * 1.7) + .5 * exp(-length(b - vec2(-.42, .58)) * 9.)); c *= smoothstep(1., .965, r) * smoothstep(hem, hem + .03, q.y); }
  float down = max(-q.y - .02, 0.); if (q.y < 0.05) {
    for (int i = 0; i < 4; i++) { float f = float(i), at = (f - 1.5) * .17 * (1. - .1 * down) + .16 * sin(down * 1.7 - t * .7 + f * .8) * min(down, 1.4), frill = .085 * (1. - down / 3.) * (.55 + .8 * noise(vec2(down * 7. - t * .2, f * 5.))); c += tint * .3 * smoothstep(frill, frill * .1, abs(q.x - at)) * smoothstep(2.9, .3, down) * (.5 + .6 * noise(vec2(down * 13., f + q.x * 24.))); }
    for (int i = 0; i < 9; i++) { float f = float(i), at = (f - 4.) * .215 * open_ * (1. - .06 * down) + .2 * sin(down * 1.25 - t * .6 + f * .6) * min(down * .7, 1.3); c += tint * .34 * smoothstep(.026, .0, abs(q.x - at)) * smoothstep(4.3, .4, down) * (.55 + .45 * sin(down * 16. + f)) * step(-.05, down); } }
  return c;
}
vec3 scene(vec2 uv, vec2 p) {
  vec3 c = mix(vec3(.01, .06, .15), vec3(.03, .25, .45), smoothstep(.0, 1.05, p.y + .1 * p.x)); c += vec3(.12, .42, .52) * .55 * exp(-length((p - vec2(-.25, 1.16)) * vec2(1.1, 1.7)) * 2.1);
  float a = (p.x + .28) / (1.75 - p.y), ray = .6 * noise(vec2(a * 17. + T * .05, T * .07)) + .4 * noise(vec2(a * 39. - T * .06, 3. + T * .05)); vec3 beams = vec3(.2, .52, .62) * smoothstep(.45, .95, ray) * smoothstep(.02, 1., p.y) * (.55 + L * .12); c += beams * .8;
  c = over(c, texture(B, uv)); c = mix(c, vec3(.04, .19, .34), .35 * smoothstep(.42, .1, p.y)); c += beams * .3;
  for (int i = 0; i < 26; i++) { float f = float(i); vec2 h = hash2(vec2(f, 61.)); vec2 at = vec2(mod(T * .022 + 1.1, HALF * 2.8) - HALF * 1.4 + .15 * h.x, .57 + .06 * h.y + .015 * sin(T * .5 + h.x * 9.) + .02 * sin(T * .23)), q = (p - at) / .0085; if (dot(q, q) > 9.) continue; float body = length(q * vec2(.55, 1.5)) - .8, tail = max(abs(q.x + 1.75) - .42, abs(q.y) - .42 * (-q.x - 1.1)); c = mix(c, vec3(.16, .4, .5) * (.7 + .5 * h.y), .75 * smoothstep(.25, -.1, min(body, tail))); } // small fish
  for (int i = 0; i < 5; i++) { // the last is the nearest
    float f = float(i), big = i == 4 ? .135 : i == 3 ? .088 : .026 + .013 * f; vec2 home = i == 0 ? vec2(.1, .74) : i == 1 ? vec2(-.62, .6) : i == 2 ? vec2(.72, .8) : i == 3 ? vec2(.52, .52) : vec2(-.3, .62); float t = T * (.75 - big * 1.6) + f * 2.4;
    vec2 at = home + vec2(.05 * sin(T * .06 + f * 2.), .035 * sin(T * .09 + f) + .012 * sin(t - .8) * big * 9.), q = spin(.13 * sin(T * .07 + f * 1.7)) * (p - at) / big; if (abs(q.x) > 1.9 || q.y > 1.6 || q.y < -4.4) continue; float far = i < 3 ? .5 : 1.;
    vec3 tint = i == 4 ? mix(vec3(.45, .7, 1.), C[4], .35) : i == 3 ? vec3(.95, .5, .72) : vec3(.35, .7, .9); c += jelly(q, t, tint) * far * (.92 + K * .15) + tint * .1 * far * exp(-dot(q, q) * .7); }
  vec2 sway = vec2(.007 * sin(T * .45 + p.y * 5. + p.x * 2.) * smoothstep(.12, .7, p.y), 0.); vec4 near = texture(A, uv + sway); float web = pow(noise(p * vec2(20., 34.) + vec2(T * .25, -T * .18)) * noise(p * vec2(27., 41.) - vec2(T * .2, T * .15)), 1.5); near.rgb += near.a * vec3(.12, .36, .4) * web * smoothstep(.0, .25, p.y) * step(p.y, .26); return over(c, near);
}
vec4 spot(float f, out vec4 v) { // what drifts in the water, and bubbles
  vec2 h = hash2(vec2(f, 7.)); if (f < 14.) { float k = fract(T * (.03 + .02 * h.x) + h.y), s = .003 + .004 * h.x; v = vec4(.66 + .05 * h.x + .012 * sin(k * 40. + f), .06 + k * 1.1, s, 1.); return vec4(v.xy, vec2(s)); }
  float big = .0016 + .0045 * h.x * h.x * h.x; v = vec4((fract(h.x * 7.3 + T * .003 * (h.y - .5)) * 2. - 1.) * HALF, fract(h.y * 5.1 - T * .006 * (.4 + h.x)), big, 0.); v.x += .02 * sin(T * .2 + f); return vec4(v.xy, vec2(big));
}
vec4 bit(float f, vec4 v, vec2 p) { float d = length(p - v.xy) / v.z; return v.w > .5 ? vec4(vec3(.5, .85, .95) * (.4 * smoothstep(.55, .85, d) * smoothstep(1., .88, d) + .5 * smoothstep(.3, .0, length((p - v.xy) / v.z - vec2(-.35, .4)))), 0.) : vec4(vec3(.45, .75, .85) * .3 * smoothstep(1., .1, d), 0.); }`,
  },
  hearth: {
    colours: PLAIN, sheets: 1, bits: 42,
    code: `
#define BED vec2(-.02, .245)
float mouth(vec2 p) { vec2 q = p - vec2(-.02, .225); return max(max(abs(q.x) - .245, -q.y), q.y - (.27 + .055 * (1. - q.x * q.x / .06))); } // where the fire is; less than 0 inside
vec4 rock(vec2 p) { // a wall of stones: which one, how far from the gap, how round
  vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; vec2 id = vec2(0), to = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = .16 + .68 * hash2(i + g), r = g + o - f; float d = max(abs(r.x) * .82, abs(r.y)) * .55 + length(r) * .5; if (d < a) { b = a; a = d; id = i + g; to = r; } else b = min(b, d); }
  return vec4(hash(id), b - a, to);
}
vec3 oak(vec2 p) { float g = clouds(vec2(p.x * 2.4, p.y * 28.) + 1.4 * noise(p * vec2(3., 9.)), 5); return mix(vec3(.12, .06, .035), vec3(.46, .27, .15), g) * (.86 + .28 * noise(vec2(p.x * 13., p.y * 230.))); }
vec4 sheet(int n, vec2 uv, vec2 p) {
  float m = mouth(p); vec4 c = vec4(oak(p.yx * vec2(1., .8)) * .5 * (.35 + .65 * smoothstep(.0, .05, abs(fract(p.x * 7. + .2) - .5))), 1.); vec2 q;
  if (abs(p.x + .02) < .46 - .05 * smoothstep(.6, .72, p.y)) { vec4 r = rock(p * vec2(8.5, 11.)); float face = smoothstep(.03, .2, r.y); c = vec4(mix(vec3(.07, .055, .05), mix(vec3(.3, .25, .22), vec3(.46, .4, .34), r.x) * (.55 + .5 * clouds(p * 34. + r.x * 9., 4)) * (.75 + .55 * dot(r.zw, vec2(.3, -.9))), face), 1.); }
  if (m < .062 && m > 0. && p.y > .225) { q = p - vec2(-.02, .36); float a = p.y > .47 ? atan(q.x, q.y) * 5.2 : p.y * 15., gap = abs(fract(a) - .5); c = vec4(vec3(.42, .35, .29) * (.55 + .5 * clouds(p * 40., 4)) * (.75 + .4 * hash(vec2(floor(a), sign(q.x)))) * smoothstep(.5, .45, gap) * (.7 + .5 * smoothstep(.0, .03, m)), 1.); } // dressed stones round it
  if (m < 0.) { vec2 b = vec2(p.x * 14. + .5 * mod(floor(p.y * 26.), 2.), p.y * 26.); c = vec4(vec3(.16, .085, .06) * (.45 + .6 * hash(floor(b))) * smoothstep(.0, .12, min(fract(b.x), fract(b.y))) * (.5 + .7 * clouds(p * 30., 3)) * smoothstep(.0, -.05, m), 1.); }
  q = p - vec2(-.02, .655); if (box(q, vec2(.52, .028)) < 0.) c = vec4(oak(p) * (1. + .7 * smoothstep(.014, .026, q.y)) * (.6 + .5 * smoothstep(-.03, .0, q.y)), 1.); // the mantel, and its shadow
  else if (q.y < -.028 && q.y > -.11 && abs(q.x) < .5) c.rgb *= .4 + .6 * smoothstep(-.03, -.11, q.y);
  for (int i = 0; i < 3; i++) { float f = float(i); q = p - vec2(-.43 + f * .062, .683); float tall = .1 - f * .024; if (abs(q.x) < .017 && q.y > 0. && q.y < tall) c = vec4(vec3(.86, .74, .55) * (.45 + .4 * smoothstep(-.017, .017, q.x) + .5 * smoothstep(tall - .05, tall, q.y)), 1.); if (abs(q.x) < .0012 && q.y >= tall && q.y < tall + .009) c = vec4(.05, .04, .04, 1.); } // candles
  for (int i = 0; i < 7; i++) { float f = float(i), h = hash(vec2(f, 3.)); q = p - vec2(.24 + f * .027, .683); if (abs(q.x) < .0125 && q.y > 0. && q.y < .085 + .045 * h) c = vec4((h < .3 ? vec3(.4, .13, .1) : h < .6 ? vec3(.12, .22, .22) : h < .8 ? vec3(.46, .34, .17) : vec3(.2, .15, .24)) * (.4 + .7 * sin((q.x / .0125 * .5 + .5) * 3.14)) + (abs(q.y - .07) < .003 ? .12 : 0.), 1.); } // books
  q = p - vec2(-.02, .855); if (box(q, vec2(.155, .1)) < 0.) { c = vec4(oak(p * 1.4) * 1.15, 1.); if (box(q, vec2(.135, .08)) < 0.) { float r = .02 * noise(vec2(p.x * 9., 1.)) + .05 * clouds(vec2(p.x * 7. + 2., 3.), 4); c = vec4(mix(vec3(.6, .46, .34), vec3(.24, .3, .36), smoothstep(-.02, .08, q.y)), 1.); if (q.y < r) c = vec4(.18, .23, .26, 1.); if (q.y < r * .7 - .03) c = vec4(vec3(.1, .13, .11) * (.7 + .6 * noise(p * 90.)), 1.); } } // a picture of hills
  if (p.y < .235) { // the floor, and the stone in front of the fire
    float deep = (.235 - p.y) / .235, z = 1. / (1. + deep * 1.3); vec2 g = vec2(p.x * z * 1.5, z * 2.4), plank = vec2(floor(g.y * 11.), 0.); c = vec4(oak(vec2(g.x + hash(plank) * 9., g.y * 2.4)) * (.7 + .4 * hash(plank + 3.)) * smoothstep(.0, .06, fract(g.y * 11.)), 1.);
    if (p.y > .185 && abs(p.x + .02) < .5) c = vec4(vec3(.34, .29, .25) * (.6 + .5 * clouds(p * vec2(20., 60.), 4)) * (p.y < .2 ? .55 : 1.), 1.);
    q = vec2(p.x + .02, (p.y - .062) * 3.3); float r = length(q * vec2(1., 1.)); if (r < .5) { float wool = .75 + .5 * noise(p * vec2(420., 620.)); c = vec4((r > .46 ? vec3(.62, .5, .36) : abs(r - .36) < .035 ? vec3(.52, .2, .13) : abs(r - .23) < .02 ? vec3(.62, .5, .36) : vec3(.3, .1, .09)) * wool, 1.); } // a rug
  }
  for (int i = 0; i < 9; i++) { float f = float(i), row = f < 4. ? 0. : f < 7. ? 1. : 2.; q = p - vec2(-.68 + (row < .5 ? f : row < 1.5 ? f - 3.5 : f - 6.) * .064, .235 + row * .056); float r = length(q) / .034; if (r < 1.) c = vec4(r > .86 ? vec3(.1, .065, .045) * (.7 + .6 * noise(p * 200.)) : mix(vec3(.5, .33, .19), vec3(.34, .2, .11), .5 + .5 * sin(r * 26. + 2. * noise(q * 60.))) * (.85 + .2 * noise(p * 260.)), 1.); } // logs
  q = p - vec2(.72, .2); float seat = min(min(box(q - vec2(.02, -.0), vec2(.15, .06)) - .03, box(spin(-.12) * (q - vec2(.15, .19)), vec2(.05, .22)) - .045), box(q - vec2(-.01, .1), vec2(.13, .022)) - .028); // an armchair
  if (min(abs(q.x + .1), abs(q.x - .17)) < .012 && q.y < -.06 && q.y > -.16) c = vec4(.09, .05, .03, 1.); if (seat < 0.) { float round_ = smoothstep(0., .05, -seat); c = vec4(mix(vec3(.05, .07, .06), vec3(.24, .3, .22), round_ * (.45 + .55 * smoothstep(.22, -.16, q.x))) * (.85 + .3 * noise(p * vec2(330., 330.))), 1.); float b = q.x + .1 * sin(q.y * 9.) - .03; if (b > .0 && b < .13 && q.y > .02) c.rgb = mix(vec3(.62, .5, .38), vec3(.5, .2, .15), step(.5, fract((b + q.y * .3) * 26.))) * (.35 + .5 * round_) * (.8 + .4 * noise(p * vec2(300., 90.))); } // with a blanket
  float near = length((p - vec2(-.02, .33)) * vec2(1., 1.25)); vec3 light = vec3(1.5, .72, .28) * (1.7 * exp(-near * 2.3) + .1) + vec3(.15, .15, .22); if (m < 0.) light = vec3(1.9, .85, .32) * (.25 + 1.3 * exp(-length(p - vec2(-.02, .28)) * 7.)); if (p.y > .655) light = vec3(1.2, .72, .38) * (.36 + .8 * exp(-length(p - vec2(-.37, .79)) * 3.2)) + vec3(.13, .13, .18); c.rgb *= light; return c;
}
float tongue(vec2 q, float at, float high, float t, float seed) { // hot inside, torn at the top
  float y = q.y / high; if (y < -.12 || y > 1.35) return 0.; float n = clouds(vec2(q.x * 15. + seed, q.y * 9. - t * 1.9), 4) - .47, sway = (noise(vec2(y * 1.8 - t * 1.1, seed)) - .5) * .1 * y; float x = (q.x - at - sway + n * .07 * smoothstep(0., .5, y)) / (.062 * (1.15 - y * .75) + .002);
  return min(max(1. - x * x, 0.) * smoothstep(-.1, .1, y) * max(1.12 - y + n * 1.5, 0.), 1.);
}
vec3 scene(vec2 uv, vec2 p) {
  float flick = .86 + .2 * noise(vec2(T * 2.3, 1.)) + .1 * noise(vec2(T * 6., 4.)) + L * .14; vec3 c = texture(A, uv).rgb, dim = c; float near = exp(-length((p - vec2(-.02, .33)) * vec2(1., 1.25)) * 2.); c *= mix(1., flick, .35 + .65 * near); vec2 q = p - BED;
  if (mouth(p) < 0.) {
    float f = 0.; for (int i = 0; i < 5; i++) { float k = float(i); f = max(f, tongue(q, (k - 2.) * .052, (.24 - abs(k - 2.) * .045) * (.85 + .25 * noise(vec2(T * .8, k * 3.))) * (1. + L * .15 + K * .12), T, k * 7.)); }
    c += vec3(1.25 * f, .95 * pow(f, 2.1), .6 * pow(f, 4.6)) * 1.15; c += vec3(.9, .32, .07) * .28 * flick * exp(-length(q * vec2(1.1, 1.)) * 7.);
    for (int i = 0; i < 4; i++) { float k = float(i); vec2 a = i == 0 ? vec2(-.15, -.004) : i == 1 ? vec2(-.12, .032) : i == 2 ? vec2(-.1, .015) : vec2(-.05, .05), b = i == 0 ? vec2(.15, .004) : i == 1 ? vec2(.09, -.004) : i == 2 ? vec2(.13, .038) : vec2(.1, .062); float d = seg(q, a, b, .017, .015); if (d < 0.) { float along = dot(q - a, normalize(b - a)), bark = clouds(vec2(along * 26., d * 190. + k * 9.), 3), hot = smoothstep(.5, .72, clouds(vec2(along * 34. + k * 5., d * 90.) + vec2(0., T * .06), 3)) * (.6 + .5 * noise(vec2(along * 20., T * .8 + k))); c = vec3(.09, .045, .03) * (.4 + bark) + vec3(.5, .2, .06) * smoothstep(-.004, .0, d) * .5 * flick + vec3(1.2, .34, .06) * hot; } }
    float ash = q.y + .016 - .01 * noise(vec2(q.x * 40., 1.)); if (ash < 0.) c = vec3(.1, .07, .06) * (.6 + .6 * noise(p * 160.)) + vec3(1.1, .3, .05) * smoothstep(.55, .8, noise(p * vec2(90., 120.) + T * .1)) * exp(-q.x * q.x * 40.) * flick;
    float iron = min(abs(q.y + .012) - .004, min(abs(abs(q.x) - .165) - .005, 9.)); if (iron < 0. && q.y < .075 && q.y > -.02 && abs(q.x) < .17) c = vec3(.03, .025, .025) + vec3(.4, .17, .05) * .3 * flick;
  }
  if (p.y < .185) { vec2 g = vec2(p.x + .02, p.y); float shine = exp(-g.x * g.x * 9.) * smoothstep(-.02, .185, p.y); c += vec3(.8, .32, .09) * shine * .16 * flick; }
  for (int i = 0; i < 3; i++) { float f = float(i); vec2 k = p - vec2(-.43 + f * .062, .796 - f * .024); k.x += .0025 * (noise(vec2(T * 1.7, f * 5.)) - .5) * max(k.y, 0.) * 60.; float d = length(vec2(k.x * (1. + 26. * max(k.y, 0.)) / .0068, (k.y - .004) / .0165)); c = mix(c, mix(vec3(1., .96, .78), vec3(1., .62, .2), smoothstep(.2, 1., d)), smoothstep(1., .65, d)); c += vec3(1., .6, .25) * (.17 + .03 * noise(vec2(T * 1.9, f * 7.))) * exp(-length(k) * 17.); }
  return c;
}
vec4 spot(float f, out vec4 v) { // sparks
  vec2 h = hash2(vec2(f, 4.)); float life = T * (.22 + .3 * h.x) + h.y * 9., k = fract(life); vec2 g = hash2(vec2(f, floor(life))); v = vec4(BED + vec2((g.x - .5) * .2 * (1. - .4 * k) + .02 * sin(k * 14. + f), .03 + .3 * k * (.5 + .6 * g.y)), 1. - k, step(.45, g.y)); return vec4(v.xy, vec2(.004));
}
vec4 bit(float f, vec4 v, vec2 p) { return mouth(p) > 0. ? vec4(0) : vec4(vec3(1., .55, .16) * v.z * v.w * smoothstep(.0032, .0, length(p - v.xy)) * 1.2, 0.); }`,
  },
};
export const MORE_NAMES: Record<keyof typeof MORE, string> = { rails: "Window seat", loft: "Record night", cascade: "Hidden falls", reef: "Lantern jellies", hearth: "By the fireplace" };
