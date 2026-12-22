import { create } from "zustand";
import { persist } from "zustand/middleware";

export const LOOKS = ["sleeve", "studio", "gallery"] as const;

/** Every setting that is a pick from a list. Saved and restored values are checked against these. */
export const CHOICES = {
  theme: ["dark", "light", "black"],
  template: LOOKS, // overall look: layout, corners, type
  blur: ["soft", "strong", "off"], // how much of the blurred cover shows behind the app
  blurDepth: ["clear", "soft", "dreamy"], // how blurred it is
  font: ["look", "urbanist", "segoe", "serif", "mono"],
  corners: ["look", "square", "soft", "round"],
  coverShape: ["cover", "framed", "record"],
  lyricsSize: ["s", "m", "l", "xl"],
  lyricsAlign: ["left", "center", "right"],
  lyricsMotion: ["grow", "slide", "glow", "fade"], // how the sung line stands out in the scrolling list
  lyricsSpacing: ["tight", "normal", "airy"],
  lyricsNow: ["same", "bit", "big", "huge"], // size of the sung line next to the others
  lyricsWord: ["rise", "pop", "glow", "fade"], // how each word lights up
  lyricsDim: ["bright", "soft", "faint"], // the lines that aren't sung
  quality: ["high", "normal", "low"], // which audio stream to pick
  seekScene: ["classic", "thick", "hair", "dashes", "dots", "squiggle", "bars", "glow", "starry", "waves", "sunset", "aurora", "rain", "pulse"],
  motion: ["off", "slow", "normal", "fast"], // how fast scene animations run
  beat: ["off", "gentle", "normal", "strong"], // effects that follow the sound
  visual: ["off", "bars", "wave", "dots"], // moving picture of the sound behind the full player
  pet: ["off", "cat", "dog", "bunny", "fox", "panda", "penguin", "ghost", "robot"],
  petPlace: ["roam", "corner", "seek"],
  petSize: ["s", "m", "l"],
  subSize: ["s", "m", "l"],
  subPlace: ["bottom", "top"],
  videoFit: ["contain", "cover"],
} as const;

type Pick<K extends keyof typeof CHOICES> = (typeof CHOICES)[K][number];
export type Theme = Pick<"theme">;
export type Quality = Pick<"quality">;
export type Template = Pick<"template">;
export type SeekScene = Pick<"seekScene">;
export type Pet = Pick<"pet">;

export type Values = { [K in keyof typeof CHOICES]: Pick<K> } & {
  followArt: boolean; // accent colour taken from the playing cover
  accent: string; // the accent when it doesn't follow the cover, as #rrggbb
  timeLeft: boolean; // seek bar shows time left instead of the length
  beatCover: boolean;
  beatBack: boolean;
  beatLyrics: boolean;
  petName: string;
  petX: number; // the corner pet's place, as a share of the window
  petY: number;
  hidden: string[]; // menu items turned off
  cacheMb: number; // keep songs you play, up to this size (0 = off)
  videoSubs: boolean; // lyrics as subtitles over the video
  subBox: boolean; // dark box behind them
  videoMini: boolean; // keep the video in a corner while you browse
  videoHeight: number; // best video quality to ask for (480, 720 or 1080)
  smartShuffle: boolean; // spread artists and albums out when shuffling
  gapless: boolean; // get the next song ready before this one ends
};

export const DEFAULTS: Values = {
  theme: "light",
  template: "sleeve",
  blur: "soft",
  blurDepth: "clear",
  font: "look",
  corners: "look",
  coverShape: "cover",
  lyricsSize: "m",
  lyricsAlign: "left",
  lyricsMotion: "grow",
  lyricsSpacing: "normal",
  lyricsNow: "big",
  lyricsWord: "rise",
  lyricsDim: "soft",
  quality: "high",
  seekScene: "classic",
  motion: "normal",
  beat: "off",
  visual: "off",
  pet: "off",
  petPlace: "roam",
  petSize: "m",
  subSize: "m",
  subPlace: "bottom",
  videoFit: "contain",
  followArt: true,
  accent: "#f0b13c",
  timeLeft: true,
  beatCover: true,
  beatBack: true,
  beatLyrics: true,
  petName: "",
  petX: 0.94,
  petY: 0.86,
  hidden: [],
  cacheMb: 1024,
  videoSubs: true,
  subBox: false,
  videoMini: true,
  videoHeight: 720,
  smartShuffle: true,
  gapless: true,
};

/** Keeps only the values this version understands, so an old or edited file can't break the app. */
export function clean(raw: Record<string, unknown>): Partial<Values> {
  const out: Record<string, unknown> = {};
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const v = raw[k];
    const ok =
      k in CHOICES ? (CHOICES[k as keyof typeof CHOICES] as readonly unknown[]).includes(v)
      : k === "accent" ? typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)
      : k === "hidden" ? Array.isArray(v) && v.every((x) => typeof x === "string")
      : typeof d === "number" ? Number.isFinite(v)
      : typeof v === typeof d;
    if (ok) out[k] = v;
  }
  return out as Partial<Values>;
}

/** Just the settings, without the store's functions. */
export const values = (): Values => clean(useSettings.getState() as unknown as Record<string, unknown>) as Values;

type Settings = Values & { set: (patch: Partial<Values>) => void };

export const useSettings = create<Settings>()(
  persist((set) => ({ ...DEFAULTS, set: (patch) => set(patch) }), {
    name: "kairos.settings.v2",
    version: 2,
    // Version 0 had other templates (Kairos, Meadow, Midnight, Mono). Midnight was always dark.
    migrate: (old) => {
      const s = (old ?? {}) as Record<string, unknown>;
      return { ...clean(s), ...(s.template === "midnight" && { theme: "dark" }) } as Settings;
    },
  }),
);
