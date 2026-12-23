import { create } from "zustand";
import { persist } from "zustand/middleware";

const PETS = ["off", "dj", "guitar", "idol", "lofi", "ninja", "cat", "ghost"] as const;
const GONE = ["kai", "dog", "bunny", "fox", "panda", "penguin", "robot"]; // pets up to 0.4

export const LOOKS = ["studio", "sleeve", "gallery"] as const;

/** Every setting that is a pick from a list. Saved and restored values are checked against these. */
export const CHOICES = {
  theme: ["dark", "light", "black", "system"], // system: light or dark, whichever Windows uses
  template: LOOKS, // overall look: layout, corners, type
  blur: ["soft", "strong", "off"], // how much of the blurred cover shows behind the app
  blurDepth: ["clear", "soft", "dreamy"], // how blurred it is
  font: ["look", "urbanist", "segoe", "serif", "mono"],
  corners: ["look", "square", "soft", "round"],
  coverShape: ["cover", "framed", "record"],
  playerLayout: ["stage", "cover", "centre"], // the full player: side by side, a big cover, or the queue's covers in a row
  lyricsSize: ["s", "m", "l", "xl"],
  lyricsAlign: ["left", "center", "right"],
  lyricsMotion: ["grow", "wave", "slide", "glow", "fade"], // how the sung line stands out in the scrolling list
  lyricsSpacing: ["tight", "normal", "airy"],
  lyricsNow: ["same", "bit", "big", "huge"], // size of the sung line next to the others
  lyricsWord: ["rise", "sweep", "pop", "glow", "fade"], // how each word lights up
  lyricsDim: ["bright", "soft", "faint", "blur"], // the lines that aren't sung
  quality: ["high", "normal", "low"], // which audio stream to pick
  seekScene: ["classic", "thick", "hair", "dashes", "dots", "squiggle", "bars", "glow", "starry", "waves", "sunset", "aurora", "rain", "pulse"],
  motion: ["off", "slow", "normal", "fast"], // how fast scene animations run
  beat: ["off", "gentle", "normal", "strong"], // effects that follow the sound
  visual: ["off", "bars", "wave", "dots"], // moving picture of the sound behind the full player
  pet: PETS,
  pet2: PETS, // a friend for it
  petPlace: ["roam", "corner", "seek"],
  petSize: ["s", "m", "l"],
  petSing: ["words", "mouth", "off"],
  subSize: ["s", "m", "l"],
  subPlace: ["bottom", "top"],
  videoFit: ["contain", "cover"],
  startPage: ["home", "library", "liked", "history", "downloads", "stats"],
  uiSize: ["s", "m", "l", "xl"],
  dlSound: ["high", "normal", "low"], // the sound of downloads: Opus, AAC that plays everywhere, or small
  autoBackup: ["off", "daily", "weekly"],
  awake: ["off", "lyrics", "playing"], // when Kairos keeps the screen from turning off
} as const;

type Pick<K extends keyof typeof CHOICES> = (typeof CHOICES)[K][number];
export type Theme = Exclude<Pick<"theme">, "system">;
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
  petX: number; // its place, as a share of what it stands on (or of the window, where you put it)
  petY: number;
  pet2X: number;
  pet2Y: number;
  widget: boolean; // the small player on the desktop
  widgetTop: boolean; // keep it above other windows
  hidden: string[]; // menu items turned off
  cacheMb: number; // keep songs you play, up to this size (0 = off)
  videoSubs: boolean; // lyrics as subtitles over the video
  subBox: boolean; // dark box behind them
  videoMini: boolean; // keep the video in a corner while you browse
  videoHeight: number; // best video quality to ask for, 480 to 2160
  dlAsk: boolean; // the sheet with choices opens before each download
  dlVideo: boolean; // download the video, not just the sound
  dlHeight: number; // best picture for video downloads
  dlCover: boolean; // put the cover in the file
  dlLyrics: boolean; // and the lyrics
  dlAtOnce: number; // downloads running at the same time, 1 to 5
  dlFolder: string; // where they go, or "" for Music\\Kairos
  prefetch: boolean; // get the next song ready early, not just before this one ends
  smartShuffle: boolean; // spread artists and albums out when shuffling
  gapless: boolean; // get the next song ready before this one ends
  autoplay: boolean; // similar songs when the queue ends
  resume: boolean; // open with the last queue
  fade: number; // seconds of fade between songs (0 = off)
  pauseMuted: boolean;
  offline: boolean; // no internet at all: downloads and files on this PC only
  hideExplicit: boolean;
  hideVideos: boolean;
  country: string; // two letters, or "" for where you are
  lyricsFollow: boolean; // the list scrolls with the song
  fromLrclib: boolean; // where lyrics may come from
  fromNetease: boolean;
  fromYoutube: boolean;
};

export const DEFAULTS: Values = {
  theme: "dark",
  template: "studio",
  blur: "soft",
  blurDepth: "clear",
  font: "look",
  corners: "look",
  coverShape: "cover",
  playerLayout: "stage",
  lyricsSize: "m",
  lyricsAlign: "center",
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
  pet2: "off",
  petPlace: "roam",
  petSize: "m",
  petSing: "words",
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
  pet2X: 0.3,
  pet2Y: 0.86,
  widget: false,
  widgetTop: true,
  hidden: [],
  cacheMb: 1024,
  videoSubs: true,
  subBox: false,
  videoMini: true,
  videoHeight: 1080,
  dlSound: "high",
  autoBackup: "weekly",
  dlAsk: true,
  dlVideo: false,
  dlHeight: 1080,
  dlCover: true,
  dlLyrics: true,
  dlAtOnce: 2,
  dlFolder: "",
  prefetch: true,
  smartShuffle: true,
  gapless: true,
  startPage: "home",
  uiSize: "m",
  awake: "lyrics",
  autoplay: true,
  resume: true,
  fade: 0,
  pauseMuted: false,
  offline: false,
  hideExplicit: false,
  hideVideos: false,
  country: "",
  lyricsFollow: true,
  fromLrclib: true,
  fromNetease: true,
  fromYoutube: true,
};

/** Keeps only the values this version understands, so an old or edited file can't break the app. */
export function clean(raw: Record<string, unknown>): Partial<Values> {
  const out: Record<string, unknown> = {};
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const v = k === "pet" && GONE.includes(raw[k] as string) ? "dj" : raw[k];
    const ok =
      k in CHOICES ? (CHOICES[k as keyof typeof CHOICES] as readonly unknown[]).includes(v)
      : k === "accent" ? typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)
      : k === "country" ? typeof v === "string" && /^([A-Z]{2})?$/.test(v)
      : k === "fade" ? typeof v === "number" && v >= 0 && v <= 12
      : k === "dlAtOnce" ? Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5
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
    version: 5,
    // Version 0 had other templates (Kairos, Meadow, Midnight, Mono). Midnight was always dark.
    // Version 4 took most animals out; clean() gives you another pet instead.
    // Version 5 centres the lyrics; before it "left" was only how they came.
    // Before version 3 videos came at 720p unless you changed it, which looked soft on most screens.
    migrate: (old, from) => {
      const s = (old ?? {}) as Record<string, unknown>;
      return { ...clean(s), ...(s.template === "midnight" && { theme: "dark" }), ...(from < 3 && s.videoHeight === 720 && { videoHeight: 1080 }), ...(from < 5 && s.lyricsAlign === "left" && { lyricsAlign: "center" }) } as Settings;
    },
  }),
);
