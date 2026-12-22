import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light" | "black";
export type Quality = "high" | "normal" | "low";
export const LOOKS = ["sleeve", "studio", "gallery"] as const;
export type Template = (typeof LOOKS)[number];
export type SeekScene = "starry" | "waves" | "sunset" | "aurora" | "rain" | "pulse" | "classic";
export type Motion = "off" | "slow" | "normal" | "fast";

type Settings = {
  theme: Theme;
  followArt: boolean; // accent colour taken from the playing cover
  blur: "soft" | "strong" | "off"; // how much of the blurred cover shows behind the app
  lyricsSize: "s" | "m" | "l";
  quality: Quality; // which audio stream to pick
  cacheMb: number; // keep songs you play, up to this size (0 = off)
  template: Template; // overall look: layout, corners, type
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
      template: "sleeve",
      seekScene: "classic",
      motion: "normal",
      videoSubs: true,
      videoHeight: 720,
      smartShuffle: true,
      gapless: true,
      set: (patch) => set(patch),
    }),
    {
      name: "kairos.settings.v2",
      version: 1,
      // Version 0 had other templates (Kairos, Meadow, Midnight, Mono). Midnight was always dark.
      migrate: (old) => {
        const s = old as Settings & { template?: string };
        return { ...s, theme: s.template === ("midnight" as string) ? "dark" : s.theme, template: LOOKS.includes(s.template) ? s.template : "sleeve" };
      },
    },
  ),
);
