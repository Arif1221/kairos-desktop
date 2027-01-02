import { create } from "zustand";
import { persist } from "zustand/middleware";
import { COLOURS, PICTURES } from "../lib/profile.ts";

const PETS = ["off", "dj", "guitar", "idol", "lofi", "ninja", "cat", "ghost"] as const;
const GONE = ["kai", "dog", "bunny", "fox", "panda", "penguin", "robot"]; // pets up to 0.4

export const LOOKS = ["marquee", "studio", "sleeve"] as const;

/** Every setting that is a pick from a list. Saved and restored values are checked against these. */
export const CHOICES = {
  theme: ["dark", "light", "black", "system"], // system: light or dark, whichever Windows uses
  template: LOOKS, // overall look: layout, corners, type
  back: ["song", "silk", "satin", "velvet", "drape", "swirl", "smoke", "flow", "north", "liquid", "holo", "sweep", "morpho", "ember", "pour", "tunnel", "sash", "coils", "cover", "mine"], // what is behind the app: one of the silks (each song its own: "song"), a moving picture (picArt.ts), the blurred cover or your own GIF
  blur: ["soft", "strong", "off"], // how much of the blurred cover shows behind the app
  blurDepth: ["clear", "soft", "dreamy"], // how blurred it is
  font: ["look", "urbanist", "segoe", "serif", "mono"],
  corners: ["look", "square", "soft", "round"],
  coverShape: ["sleeve", "cover", "framed", "record", "case", "vinyl"],
  playerLayout: ["own", "split", "stage", "cover", "centre"], // the full player: Marquee's, side by side, a big cover, or the queue's covers in a row. "own": what the look comes with
  lyricsSize: ["s", "m", "l", "xl"],
  lyricsAlign: ["look", "left", "center", "right"],
  lyricsMotion: ["grow", "wave", "slide", "glow", "fade"], // how the sung line stands out in the scrolling list
  lyricsSpacing: ["tight", "normal", "airy"],
  lyricsNow: ["same", "bit", "big", "huge"], // size of the sung line next to the others
  lyricsWord: ["rise", "sweep", "pop", "glow", "fade"], // how each word lights up
  lyricsDim: ["bright", "soft", "faint", "blur"], // the lines that aren't sung
  quality: ["high", "normal", "low"], // which audio stream to pick
  seekScene: ["classic", "thick", "hair", "dashes", "dots", "squiggle", "bars", "waveform", "glow", "starry", "waves", "sunset", "aurora", "rain", "pulse"],
  seekFx: ["off", "sparks", "comet", "notes", "bubbles", "rings"], // what flies off the playhead
  side: ["shelf", "rail", "words"], // the design of the side menu; Sleeve has its own
  seekFxAmount: ["few", "normal", "many"],
  seekBeat: ["off", "gentle", "normal", "strong"], // the seek bar moves with the music, also when the other beat effects are off
  seekSmooth: ["crisp", "smooth", "silky"], // how softly it does that
  motion: ["off", "slow", "normal", "fast"], // how fast scene animations run
  beat: ["off", "gentle", "normal", "strong"], // effects that follow the sound
  perf: ["auto", "on", "off"], // performance mode: nothing moves by itself and nothing is frosted; auto: on for a weak PC
  scene: ["auto", "lanterns", "meadow", "grove", "farm", "above", "cliff", "ribbon", "cafe", "dandelion", "study", "camp", "thunder", "rails", "loft", "cascade", "hearth", "aurora", "ocean", "glass", "snow", "reef", "mine"], // the picture to watch, one of Zen's; auto: each song has its own

  visual: ["off", "bars", "wave", "dots"], // moving picture of the sound behind the full player
  widgetLook: ["card", "slim", "cover", "record", "poster", "tape", "lyrics", "line", "scene", "breathe", "focus"], // the design of the desktop widget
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
  myPic: PICTURES, // your picture in Listen together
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
  mine: number; // which of your own GIFs (library/ownPics.ts); 0: by song
  backBlur: number; // of a drawn background, in pixels
  backSpeed: number; // of backgrounds and scenes, in percent
  backDim: number; // how much of the page's own colour lies over it, in percent
  timeLeft: boolean; // seek bar shows time left instead of the length
  scenes: boolean; // a scene where a song has no lyrics
  backOn: boolean; // off: only the page's own colour is behind the app
  albumBack: boolean; // the silks take the colours of the cover; otherwise your own accent
  sceneBack: boolean; // the picture of the scene you hear (player/sound.ts) is behind the app
  beatCover: boolean;
  beatBack: boolean;
  beatLyrics: boolean;
  slides: boolean; // Marquee's Home goes from artist to artist
  seekTint: boolean; // picture seek bars in the accent colour
  petName: string;
  myName: string; // in Listen together
  dailyCount: "ask" | "on" | "off"; // see ui/dailyCount.ts
  myColour: number;
  petX: number; // its place, as a share of what it stands on (or of the window, where you put it)
  petY: number;
  pet2X: number;
  pet2Y: number;
  widget: boolean; // the small player on the desktop
  widgetTop: boolean; // keep it above other windows
  sideWidth: number; // of the menu, in pixels
  sideMini: boolean; // the side menu as icons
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
  fromKugou: boolean;
  fromNetease: boolean;
  fromYoutube: boolean;
};

/** How wide the menu can be. */
export const SIDE = { least: 204, usual: 268, most: 380 };

export const DEFAULTS: Values = {
  theme: "system",
  template: "marquee",
  back: "song",
  blur: "soft",
  blurDepth: "clear",
  font: "look",
  corners: "look",
  coverShape: "sleeve",
  playerLayout: "own",
  lyricsSize: "m",
  lyricsAlign: "look",
  lyricsMotion: "grow",
  lyricsSpacing: "normal",
  lyricsNow: "big",
  lyricsWord: "rise",
  lyricsDim: "soft",
  quality: "high",
  seekScene: "glow",
  side: "shelf",
  seekFx: "notes",
  seekFxAmount: "few",
  seekBeat: "normal",
  seekSmooth: "silky",
  motion: "normal",
  beat: "off",
  perf: "auto",
  visual: "off",
  scene: "auto",
  scenes: true,
  backOn: true,
  albumBack: true,
  sceneBack: false,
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
  mine: 0,
  backBlur: 4,
  backSpeed: 100,
  backDim: 15,
  timeLeft: true,
  beatCover: true,
  beatBack: true,
  beatLyrics: true,
  slides: true,
  seekTint: true,
  petName: "",
  myName: "",
  dailyCount: "ask",
  myPic: "record",
  myColour: 0,
  petX: 0.94,
  petY: 0.86,
  pet2X: 0.3,
  pet2Y: 0.86,
  widget: false,
  widgetLook: "card",
  widgetTop: true,
  sideWidth: SIDE.usual,
  sideMini: false,
  hidden: [],
  cacheMb: 1024,
  videoSubs: true,
  subBox: false,
  videoMini: true,
  videoHeight: 720,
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
  fromKugou: true,
  fromNetease: true,
  fromYoutube: true,
};

/** Keeps only the values this version understands, so an old or edited file can't break the app. */
export function clean(raw: Record<string, unknown>): Partial<Values> {
  const out: Record<string, unknown> = {};
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const v = k === "pet" && GONE.includes(raw[k] as string) ? "dj" : k === "template" && raw[k] === "gallery" ? "marquee" : raw[k];
    const ok =
      k in CHOICES ? (CHOICES[k as keyof typeof CHOICES] as readonly unknown[]).includes(v)
      : k === "accent" ? typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)
      : k === "country" ? typeof v === "string" && /^([A-Z]{2})?$/.test(v)
      : k === "fade" ? typeof v === "number" && v >= 0 && v <= 12
      : k === "sideWidth" ? typeof v === "number" && v >= SIDE.least && v <= SIDE.most
      : k === "backBlur" ? typeof v === "number" && v >= 0 && v <= 30
      : k === "backSpeed" ? typeof v === "number" && v >= 0 && v <= 300
      : k === "backDim" ? typeof v === "number" && v >= 10 && v <= 90
      : k === "myColour" ? Number.isInteger(v) && !!COLOURS[v as number]
      : k === "dlAtOnce" ? Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5
      : k === "hidden" ? Array.isArray(v) && v.every((x) => typeof x === "string")
      : typeof d === "number" ? Number.isFinite(v)
      : typeof v === typeof d;
    if (ok) out[k] = v;
  }
  return out as Partial<Values>;
}

/** The player layout in use, also while you haven't picked one. */
export const layoutOf = (s: { playerLayout: Values["playerLayout"]; template: Values["template"] }) => (s.playerLayout !== "own" ? s.playerLayout : s.template === "marquee" ? "split" : "stage");

/** Where the lyrics stand, also while you haven't picked it. */
export const alignOf = (s: { lyricsAlign: Values["lyricsAlign"]; template: Values["template"] }) => (s.lyricsAlign !== "look" ? s.lyricsAlign : s.template === "studio" ? "left" : "center");

/** Whether a PC with this many processor threads and GB of memory is better off in performance mode. */
export const weak = (threads: number, gb = 8) => threads <= 4 || gb <= 4;
const WEAK = typeof navigator !== "undefined" && weak(navigator.hardwareConcurrency, (navigator as { deviceMemory?: number }).deviceMemory);
export const lite = (s: { perf: Values["perf"] }) => s.perf === "on" || (s.perf === "auto" && WEAK);
/** The movement in use: whatever moves by itself asks this, and not the setting. */
export const motionOf = (s: { perf: Values["perf"]; motion: Values["motion"] }) => (lite(s) ? "off" : s.motion);

/** Just the settings, without the store's functions. */
export const values = (): Values => clean(useSettings.getState() as unknown as Record<string, unknown>) as Values;

type Settings = Values & { set: (patch: Partial<Values>) => void };

export const useSettings = create<Settings>()(
  persist((set) => ({ ...DEFAULTS, set: (patch) => set(patch) }), {
    name: "kairos.settings.v2",
    version: 26,
    // Version 0 had other templates (Kairos, Meadow, Midnight, Mono). Midnight was always dark.
    // Version 4 took most animals out; clean() gives you another pet instead.
    // Version 5 centres the lyrics; before it "left" was only how they came.
    // Version 6 has Marquee in place of Gallery; clean() moves you over, also from an old backup.
    // Version 7 has Glow as the usual seek bar; before it that was the plain line.
    // Version 8: a few notes, moving silkily. The versions between were never out, so nobody chose the others yet.
    // Version 9: the new side menu wants a little more room.
    // Version 10 lets every look use every player layout. "Stage" was only how it came, and Marquee ignored it.
    // Version 11: drawings are clearer. That was never out, so nobody chose it yet.
    // Version 12: backgrounds are blurred by 4 pixels; 2 was how they came.
    // Version 13: every song has its own background; the cover was only how it came.
    // Version 17: backgrounds are brighter, 15 where 25 was how they came. 16, which was never out, blurred them by 8 pixels.
    // Version 19: Studio starts its lyrics at the left, and the others in the middle; "center" was only how they came.
    // Version 20: videos come in 720p; 1080p was how they came, and 4K in 14, which was never out.
    // Version 21: only silks are behind the app; clean() lets go of the places, which are for Zen now. The scene you hear stays there too, unless you ask for it.
    // Version 26: with no lyrics it's the pictures of Zen; clean() lets go of the silks there.
    migrate: (old, from) => {
      const s = (old ?? {}) as Record<string, unknown>;
      return { ...clean(s), ...(from < 21 && { sceneBack: false }), ...(from < 13 && s.back === "cover" && { back: "song" }), ...(s.template === "midnight" && { theme: "dark" }), ...((from < 20 && s.videoHeight === 1080 || from === 14 && s.videoHeight === 2160) && { videoHeight: 720 }), ...(from < 10 && s.playerLayout === "stage" && { playerLayout: "own" }), ...((from < 5 && s.lyricsAlign === "left" || from < 19 && s.lyricsAlign === "center") && { lyricsAlign: "look" }), ...(from < 7 && s.seekScene === "classic" && { seekScene: "glow" }), ...(from < 8 && { seekFx: "notes", seekFxAmount: "few", seekSmooth: "silky" }), ...(from < 9 && { sideWidth: SIDE.usual }), ...((from < 11 || from < 12 && s.backBlur === 2 || from === 16 && s.backBlur === 8) && { backBlur: 4 }), ...((from < 11 || from < 17 && s.backDim === 25) && { backDim: 15 }), ...(from < 18 && s.coverShape === "cover" && { coverShape: "sleeve" }) } as Settings;
    },
  }),
);
