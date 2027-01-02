// Drawn pictures that move, for behind the app and its player: each slides along its own folds, sways, and catches the light. They have their own colours, or the album's.
// They are drawn once, by art/moving (too fine to work out for every frame), and public/pics/layers has two of each: the picture (A), and which way every part of it slides and how much it shines (B).

/** How far it slides along its folds and how far it sways, in parts of the window; how much its hue turns, in radians; how much its lights swell. `rush`: it comes towards you. */
type Move = { slide: number; sway: number; hue: number; shine: number; pace: number; rush?: boolean };
const MOVES = {
  holo: { slide: 0.09, sway: 0.02, hue: 0.3, shine: 0.3, pace: 1 },
  sweep: { slide: 0.1, sway: 0.04, hue: 0.1, shine: 0.25, pace: 1 },
  morpho: { slide: 0.02, sway: 0.016, hue: 0.35, shine: 0.55, pace: 1 },
  ember: { slide: 0.09, sway: 0.02, hue: 0.1, shine: 0.6, pace: 1 },
  pour: { slide: 0.09, sway: 0.022, hue: 0.12, shine: 0.15, pace: 1 },
  tunnel: { slide: 0.3, sway: 0.004, hue: 0, shine: 0.9, pace: 1, rush: true },
  sash: { slide: 0.09, sway: 0.024, hue: 0.2, shine: 0.2, pace: 1 },
  coils: { slide: 0.08, sway: 0.02, hue: 0.12, shine: 0.55, pace: 1 },
} satisfies Record<string, Move>;

export type PicId = keyof typeof MOVES;
export const PIC_NAMES: Record<PicId, string> = { holo: "Hologram", sweep: "Light sweep", morpho: "Butterfly", ember: "Ember", pour: "Blue pour", tunnel: "Tunnel", sash: "Pink silk", coils: "Coils" };
export const PIC_IDS = Object.keys(MOVES) as PicId[];
export const isPic = (id: string): id is PicId => id in MOVES;

const n = (v: number) => v.toFixed(4);
const code = ({ slide, sway, hue, shine, rush }: Move) => `
vec2 in_(vec2 at) { return 1. - abs(1. - abs(at)); } // past an edge it goes on as in a mirror, so all of it can show
vec3 turned(vec3 c, float a) { vec3 k = vec3(.57735); return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1. - cos(a)); }
// The album's colours, by how light a spot is, and its second one where the picture is warm. Light and shade stay as they are.
vec3 dyed(vec3 c) {
  float y = dot(c, vec3(.3, .59, .11));
  vec3 d = mix(mix(mix(mix(C[0], C[1], smoothstep(.02, .14, y)), C[2], smoothstep(.12, .3, y)), C[3], smoothstep(.28, .5, y)), C[4], smoothstep(.48, .72, y));
  d = mix(d, C[6], .85 * smoothstep(-.1, .35, c.r - c.b)); d *= y / max(dot(d, vec3(.3, .59, .11)), .01);
  return y + (d - y) * min(1., (1. - y) / max(max(d.r, max(d.g, d.b)) - y, .001));
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 at = uv + ${n(sway * 1.35)} * vec2(sin(p.y * 3.3 + T * .42 + 1.4 * sin(p.x * 2.1 + T * .23)), 1.5 * cos(p.x * 2.9 - T * .37 + 1.2 * sin(p.y * 2.4 - T * .19)));
  vec3 way = texture(B, in_(at)).rgb; vec2 v = ${rush ? `-(at - vec2(.4596, .5026)) * ${n(slide * 1.15)}` : `(way.xy - .502) * ${n(slide * 2.3)}`};
  float f = T * ${rush ? ".55" : ".1"}, a = fract(f), b = fract(f + .5); // two copies that slide and start over in turn, each while only the other shows
  vec3 c = mix(texture(A, in_(at - v * (a - .5))).rgb, texture(A, in_(at - v * (b - .5))).rgb, abs(a * 2. - 1.));
  if (C[5].g > 0.) c = dyed(c);
  float drift = ${rush ? "noise(vec2(log(length(uv - vec2(.4596, .5026)) + .02) * 3.2 - T * 1.5, atan(uv.y - .5026, uv.x - .4596) * 1.5 + 9.)) * smoothstep(.03, .22, length(uv - vec2(.4596, .5026))) + .5 * smoothstep(.22, .03, length(uv - vec2(.4596, .5026)))" : "noise(p * 1.7 + vec2(T * .16, -T * .11) + 5.)"} - .5; // light that wanders over it
  c = turned(c, ${n(hue)} * 2. * (noise(p * 1.2 + vec2(-T * .09, T * .12)) - .5)); c *= 1. + ${n(shine)} * drift * (.35 + 1.65 * way.b) + way.b * (L * .16 + K * .08);
  return D > 0. ? dawn(c) : clamp(c, 0., 1.);
}`;

const none = Array.from({ length: 7 }, () => [0, 0, 0] as const); // black: they show their own (liveArt.ts)
export const PICS = Object.fromEntries(Object.entries(MOVES).map(([id, m]) => [id, { colours: none, sheets: 2, pace: m.pace, code: code(m) }])) as unknown as Record<PicId, { colours: typeof none; sheets: number; pace: number; code: string }>;
