import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light" | "black";
export type Quality = "high" | "normal" | "low";

type Settings = {
  theme: Theme;
  followArt: boolean; // accent colour taken from the playing cover
  blur: "soft" | "strong" | "off"; // blurred cover behind the app
  lyricsSize: "s" | "m" | "l";
  quality: Quality; // which audio stream to pick
  cacheMb: number; // keep songs you play, up to this size (0 = off)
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
      smartShuffle: true,
      gapless: true,
      set: (patch) => set(patch),
    }),
    { name: "kairos.settings.v2" },
  ),
);
