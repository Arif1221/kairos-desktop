import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light" | "black";
export type Quality = "high" | "normal" | "low";
export type Template = "kairos" | "meadow" | "midnight" | "mono";
export type SeekScene = "starry" | "waves" | "sunset" | "aurora" | "rain" | "pulse" | "classic";
export type Motion = "off" | "slow" | "normal" | "fast";

type Settings = {
  theme: Theme;
  followArt: boolean; // accent colour taken from the playing cover
  blur: "soft" | "strong" | "off"; // blurred cover behind the app
  lyricsSize: "s" | "m" | "l";
  quality: Quality; // which audio stream to pick
  cacheMb: number; // keep songs you play, up to this size (0 = off)
  template: Template; // overall look: colours, corners, mood
  seekScene: SeekScene; // the picture inside the big seek bar
  motion: Motion; // how fast scene animations run
  videoSubs: boolean; // lyrics as subtitles over the video
  videoHeight: number; // best video quality to ask for (480, 720 or 1080)
  smartShuffle: boolean; // spread artists and albums out when shuffling
  gapless: boolean; // get the next song ready before this one ends
  set: (patch: Partial<Omit<Settings, "set">>) => void;
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      theme: "light",
      followArt: true,
      blur: "soft",
      lyricsSize: "m",
      quality: "high",
      cacheMb: 1024,
      template: "kairos",
      seekScene: "starry",
      motion: "normal",
      videoSubs: true,
      videoHeight: 720,
      smartShuffle: true,
      gapless: true,
      set: (patch) => set(patch),
    }),
    { name: "kairos.settings.v2" },
  ),
);
