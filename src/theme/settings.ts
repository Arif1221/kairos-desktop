import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light" | "black";

type Settings = {
  theme: Theme;
  followArt: boolean; // accent colour taken from the playing cover
  blur: "soft" | "strong" | "off"; // blurred cover behind the app
  lyricsSize: "s" | "m" | "l";
  set: (patch: Partial<Omit<Settings, "set">>) => void;
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      theme: "light",
      followArt: true,
      blur: "soft",
      lyricsSize: "m",
      set: (patch) => set(patch),
    }),
    { name: "kairos.settings.v2" },
  ),
);
