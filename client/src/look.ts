// The Look model, transcribed from Kairos 0.9.4.0 (data/Look.kt,
// data/SettingsStore.kt, ui/components/SeekThemes.kt). Values, labels and
// palettes are the Android app's own.

export const SEEK_STYLES = [
  { id: "SAKURA", label: "Sakura Flow", blurb: "Falling petals with flowing waves", tag: "Japanese", motif: "petals" },
  { id: "AURORA", label: "Aurora Drift", blurb: "Aurora lights across the horizon", tag: "Arctic", motif: "aurora" },
  { id: "STARRY", label: "Starry Horizon", blurb: "Moving stars with parallax sky", tag: "Space", motif: "stars" },
  { id: "COSMIC", label: "Cosmic Orbit", blurb: "Orbiting particles and cosmic dust", tag: "Space", motif: "orbit" },
  { id: "WAVE", label: "Minimal Wave+", blurb: "Fluid waves with gentle motion", tag: "Minimal", motif: "waves" },
  { id: "MOUNTAIN", label: "Mountain Dawn", blurb: "Moving clouds over mountain peaks", tag: "Himalayan", motif: "mountains" },
  { id: "RIVERSIDE", label: "Riverside", blurb: "Flowing river with ripples and reflections", tag: "Nature", motif: "river" },
  { id: "FIREFLY", label: "Firefly Grove", blurb: "Floating fireflies in a quiet forest", tag: "Forest", motif: "fireflies" },
  { id: "LANTERN", label: "Lantern Festival", blurb: "Drifting lanterns with warm glow", tag: "East Asian", motif: "lanterns" },
  { id: "COASTAL", label: "Coastal Tide", blurb: "Rolling waves with sunset reflections", tag: "Ocean", motif: "coastal" },
  { id: "DESERT", label: "Desert Dunes", blurb: "Shifting dunes under a night sky", tag: "Desert", motif: "dunes" },
  { id: "RUINS", label: "Ancient Ruins", blurb: "Serene ruins with drifting clouds", tag: "Classical", motif: "ruins" },
  { id: "HIGHWAY", label: "Neon Highway", blurb: "Driving lights with speed lines", tag: "Automotive", motif: "highway" },
  { id: "RAINY", label: "Rainy Window", blurb: "Raindrops with ambient city glow", tag: "Lo-Fi", motif: "rain" },
  { id: "WINTER", label: "Winter Snow", blurb: "Gentle snowfall in a calm night", tag: "Winter", motif: "snow" },
  { id: "AUTUMN", label: "Autumn Leaves", blurb: "Falling leaves with soft breeze", tag: "Seasonal", motif: "leaves" },
  { id: "FIREWORKS", label: "Festival Fireworks", blurb: "Fireworks blooming over the river", tag: "Celebration", motif: "fireworks" },
  { id: "DREAM", label: "Dreamscape", blurb: "A surreal, dreamlike journey", tag: "Fantasy", motif: "dream" },
  { id: "BARS", label: "Classic Bars", blurb: "The original bar waveform", tag: "Classic", motif: "bars" },
] as const;

export type SeekStyleId = (typeof SEEK_STYLES)[number]["id"];

// Fixed per-scene palettes from SeekThemes.kt (sky top→bottom, glow, base, edge).
export const SEEK_THEMES: Record<string, { sky: string[]; glow: string; base: string; edge: string }> = {
  SAKURA: { sky: ["#1B0B3D", "#45177F", "#8A2FC4"], glow: "#FF6AE6", base: "#B44CFF", edge: "#FFD6FA" },
  AURORA: { sky: ["#04122B", "#07304A", "#0A4D5E"], glow: "#2EF2D0", base: "#1BC9B5", edge: "#C9FFF3" },
  STARRY: { sky: ["#070E4A", "#1537A8", "#2F6FEA"], glow: "#5AA2FF", base: "#3B82F6", edge: "#D8E8FF" },
  COSMIC: { sky: ["#0A0620", "#220F52", "#3F1680"], glow: "#C15CFF", base: "#9A3DEB", edge: "#F0D0FF" },
  MOUNTAIN: { sky: ["#2B2266", "#B8437F", "#FFA55C"], glow: "#FFB347", base: "#FF8A3D", edge: "#FFF0C8" },
  RIVERSIDE: { sky: ["#0B4A3A", "#14724A", "#0E5A3A"], glow: "#22E6D2", base: "#14B8C8", edge: "#D0FFF8" },
  FIREFLY: { sky: ["#03141A", "#08302A", "#0E4A2A"], glow: "#7CFF3A", base: "#4CC21E", edge: "#E6FFC8" },
  LANTERN: { sky: ["#16123F", "#5B2A7A", "#E0662B"], glow: "#FF9A3C", base: "#FF7A1F", edge: "#FFE2B0" },
  COASTAL: { sky: ["#1B2F7C", "#D9625A", "#FF9A5C", "#0B2A6B", "#1E7FD0"], glow: "#3BB4FF", base: "#1F7FE0", edge: "#E0F6FF" },
  DESERT: { sky: ["#140A18", "#5A2A18", "#C8661E"], glow: "#FFA43C", base: "#E8872A", edge: "#FFE3B0" },
  RUINS: { sky: ["#0A1A33", "#123A52", "#1C4A5C"], glow: "#9CD8FF", base: "#4E9AC8", edge: "#EAF8FF" },
  HIGHWAY: { sky: ["#1A0838", "#5A1480", "#A81FB0"], glow: "#FF3DD0", base: "#C02AD8", edge: "#FFD0F8" },
  RAINY: { sky: ["#070E26", "#14204F", "#1C2A5C"], glow: "#8C7CFF", base: "#5B6CE0", edge: "#DCE0FF" },
  WINTER: { sky: ["#0B1B58", "#2F58B8", "#6C98E0"], glow: "#9FD0FF", base: "#6FA8F0", edge: "#F0F8FF" },
  AUTUMN: { sky: ["#260808", "#7A230C", "#C8500E"], glow: "#FF8A2A", base: "#F06A12", edge: "#FFE0A0" },
  FIREWORKS: { sky: ["#0A0A38", "#281462", "#3A1A78"], glow: "#B06CFF", base: "#8F4CF0", edge: "#F0DCFF" },
  DREAM: { sky: ["#281868", "#4A3AA8", "#6A58C8"], glow: "#7AB8FF", base: "#6C7CFF", edge: "#E6F0FF" },
  WAVE: { sky: ["#06133A", "#0B2E78", "#0E3C8F"], glow: "#42B8FF", base: "#2C8BFF", edge: "#D0F0FF" },
  BARS: { sky: ["#101014", "#1B1B20", "#232329"], glow: "#BD3657", base: "#BD3657", edge: "#FFFFFF" },
};

export const SEEK_MOTIONS = [
  { id: "STILL", label: "Still", speed: 0, amp: 0.85 },
  { id: "CALM", label: "Calm", speed: 0.55, amp: 0.75 },
  { id: "NORMAL", label: "Normal", speed: 1, amp: 1 },
  { id: "LIVELY", label: "Lively", speed: 1.7, amp: 1.3 },
  { id: "REACTIVE", label: "Reactive", speed: 1, amp: 1 },
] as const;

export const KNOB_STYLES = [
  "Glow", "Ring", "Dot", "Crystal", "Pill", "Star", "Heart", "Orbit", "Moon", "Flower", "Note",
] as const;

export const CONTROL_STYLES = [
  { id: "ROUNDED", label: "Rounded" },
  { id: "CIRCLE", label: "Circle" },
  { id: "OUTLINE", label: "Outline" },
  { id: "GLYPH", label: "Glyph" },
  { id: "MINIMAL", label: "Minimal" },
] as const;

export const EDGE_STYLES = ["Glow", "Solid", "Neon", "Dashed", "None"] as const;
export const OUTLINE_STYLES = ["Glow", "Thin", "Bold", "None"] as const;
export const VISUALIZER_STYLES = [
  { id: "OFF", label: "Off" },
  { id: "BARS", label: "Bars" },
  { id: "MIRROR", label: "Mirror" },
  { id: "CURVE", label: "Curve" },
] as const;
export const BACKGROUND_MODES = [
  { id: "BLUR", label: "Blur" },
  { id: "GRADIENT", label: "Gradient" },
  { id: "ARTWORK", label: "Artwork" },
  { id: "IMAGE", label: "Image" },
] as const;
export const SEEK_SYNCS = [
  { id: "OFF", label: "Theme colours" },
  { id: "BLEND", label: "Blend" },
  { id: "ALBUM", label: "Album colour" },
] as const;

export const APP_FONTS = [
  { id: "URBANIST", label: "Urbanist", stack: "'Urbanist Variable', 'Urbanist', system-ui, sans-serif" },
  { id: "INTER", label: "Inter", stack: "'Inter Variable', 'Inter', system-ui, sans-serif" },
  { id: "OUTFIT", label: "Outfit", stack: "'Outfit Variable', 'Outfit', system-ui, sans-serif" },
  { id: "MANROPE", label: "Manrope", stack: "'Manrope Variable', 'Manrope', system-ui, sans-serif" },
  { id: "RUBIK", label: "Rubik", stack: "'Rubik Variable', 'Rubik', system-ui, sans-serif" },
  { id: "JAKARTA", label: "Plus Jakarta", stack: "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif" },
] as const;

// One-tap presets from Look.kt: seek style, motion, knob, controls, height, edge width.
export const LOOK_PRESETS = [
  { id: "SAKURA", label: "Sakura", seek: "SAKURA", motion: "NORMAL", knob: "Glow", controls: "ROUNDED", height: 84, edgeDp: 1.5 },
  { id: "AURORA", label: "Aurora", seek: "AURORA", motion: "CALM", knob: "Ring", controls: "CIRCLE", height: 88, edgeDp: 2 },
  { id: "NIGHT_DRIVE", label: "Night Drive", seek: "HIGHWAY", motion: "LIVELY", knob: "Crystal", controls: "OUTLINE", height: 80, edgeDp: 2.5 },
  { id: "FOREST", label: "Forest", seek: "FIREFLY", motion: "CALM", knob: "Dot", controls: "GLYPH", height: 84, edgeDp: 1.5 },
  { id: "OCEAN", label: "Ocean", seek: "COASTAL", motion: "NORMAL", knob: "Pill", controls: "ROUNDED", height: 92, edgeDp: 1.5 },
  { id: "SPACE", label: "Space", seek: "COSMIC", motion: "NORMAL", knob: "Glow", controls: "MINIMAL", height: 76, edgeDp: 1.2 },
] as const;

export const ACCENT_SWATCHES = [
  "#BD3657", "#7C4DFF", "#FF7A1F", "#2FA84F", "#00A8C8", "#E8B13C", "#FF5C8A", "#5AA2FF",
];

export interface Look {
  knob: string;
  knobScale: number;
  controls: string;
  seekHeightDp: number;
  edgeDp: number;
  edgeStyle: string;
  outlineStyle: string;
  edgeLighting: boolean;
  frostedGlass: boolean;
  font: string;
  background: string;
  visualizer: string;
  layout: string;
  seekSync: string;
}

/** A radio station the user added themselves (Stream tab → Add station). */
export interface CustomStation {
  name: string;
  url: string;
  genre: string;
}

/** A YouTube video the user played, kept for the "Recently watched" shelf. */
export interface YtRecent {
  videoId: string;
  title: string;
  channel: string;
  url: string;
}

export interface Prefs {
  themeMode: "LIGHT" | "DARK" | "SYSTEM";
  pureBlack: boolean;
  colorFromArt: boolean;
  fixedColor: string;
  backgroundGlow: number;
  seekStyle: string;
  seekMotion: string;
  homeCardStyle: "TIME_OF_DAY" | "MATCH_SEEKBAR";
  autoplay: boolean;
  /** Playback volume 0..1, shared by uploads, radio and YouTube. */
  volume: number;
  smartShuffleDefault: boolean;
  look: Look;
  bgBlobKey?: string;
  /** Streaming: favourite station keys, user-added stations, YouTube recents. */
  favStations: string[];
  customStations: CustomStation[];
  ytRecents: YtRecent[];
}

export const DEFAULT_PREFS: Prefs = {
  themeMode: "SYSTEM",
  pureBlack: false,
  colorFromArt: true,
  fixedColor: "#BD3657",
  backgroundGlow: 0.38,
  seekStyle: "WAVE",
  seekMotion: "NORMAL",
  homeCardStyle: "TIME_OF_DAY",
  autoplay: true,
  volume: 1,
  smartShuffleDefault: false,
  favStations: [],
  customStations: [],
  ytRecents: [],
  look: {
    knob: "Glow",
    knobScale: 1,
    controls: "CIRCLE",
    seekHeightDp: 84,
    edgeDp: 1.5,
    edgeStyle: "Glow",
    outlineStyle: "Glow",
    edgeLighting: true,
    frostedGlass: true,
    font: "URBANIST",
    background: "BLUR",
    visualizer: "OFF",
    layout: "CLASSIC",
    seekSync: "ALBUM",
  },
};

export function parsePrefs(json: string): Prefs {
  try {
    const raw = JSON.parse(json) as Partial<Prefs> & { look?: Partial<Look> };
    return {
      ...DEFAULT_PREFS,
      ...raw,
      favStations: Array.isArray(raw.favStations) ? raw.favStations.filter((x) => typeof x === "string") : [],
      customStations: Array.isArray(raw.customStations)
        ? raw.customStations.filter(
            (s): s is CustomStation =>
              !!s && typeof s.name === "string" && typeof s.url === "string" && typeof s.genre === "string",
          )
        : [],
      ytRecents: Array.isArray(raw.ytRecents)
        ? raw.ytRecents.filter(
            (v): v is YtRecent =>
              !!v && typeof v.videoId === "string" && typeof v.title === "string" && typeof v.url === "string",
          ).map((v) => ({ videoId: v.videoId, title: v.title, channel: typeof v.channel === "string" ? v.channel : "", url: v.url }))
        : [],
      volume:
        typeof raw.volume === "number" && Number.isFinite(raw.volume)
          ? Math.min(1, Math.max(0, raw.volume))
          : DEFAULT_PREFS.volume,
      look: { ...DEFAULT_PREFS.look, ...(raw.look ?? {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

export function fmtHours(sec: number): string {
  if (sec < 60) return `${Math.round(sec)} sec`;
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  const h = sec / 3600;
  return `${h >= 10 ? Math.round(h) : h.toFixed(1)} hrs`;
}

/** Deterministic per-track seed (the Android scenes seed their field from the song id). */
export function seedFromString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Small seeded PRNG so a scene looks the same every time for a given track. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function mixHex(a: string, b: string, k: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex(ca.r + (cb.r - ca.r) * k, ca.g + (cb.g - ca.g) * k, ca.b + (cb.b - ca.b) * k);
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r, g, b } = hexToRgb(hex);
  const mx = Math.max(r, g, b) / 255;
  const mn = Math.min(r, g, b) / 255;
  const d = mx - mn;
  let h = 0;
  if (d > 0.0001) {
    if (mx === r / 255) h = (((g - b) / 255 / d) % 6 + 6) % 6;
    else if (mx === g / 255) h = (b - r) / 255 / d + 2;
    else h = (r - g) / 255 / d + 4;
    h *= 60;
  }
  return { h, s: mx < 0.0001 ? 0 : d / mx, v: mx };
}

function hsvToHex(h: number, s: number, v: number): string {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Rotates a theme colour's hue from the theme glow's hue towards the album
 * accent's hue — the web version of SeekShift in SeekThemes.kt, so SeekSync
 * ALBUM repaints the whole scene in the album's colour family.
 */
export function shiftHueToward(color: string, refGlow: string, accent: string, k: number): string {
  if (k <= 0) return color;
  const c = hexToHsv(color);
  const ref = hexToHsv(refGlow);
  const acc = hexToHsv(accent);
  let dh = acc.h - ref.h;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  const satRatio = ref.s < 0.05 ? 1 : Math.max(0.15, Math.min(1.15, acc.s / Math.max(ref.s, 0.2)));
  const s2 = Math.max(0, Math.min(1, c.s * (1 + (satRatio - 1) * k)));
  return hsvToHex(c.h + dh * k, s2, c.v);
}
