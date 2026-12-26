// What Kairos has shown you once: the tour, the news of a version, and Zen mode's welcome.
// Loaded first (main.tsx): it can only tell a new user from an old one before anything is saved.

import { create } from "zustand";
import { persist } from "zustand/middleware";

export const NEWS = "0.11"; // raise it together with the list in ui/welcome.tsx, and everyone sees it once
const old = ["kairos.settings.v2", "kairos.library", "kairos.player"].some((k) => localStorage.getItem(k) !== null);

export const useSeen = create(persist<{ tour: boolean; news: string; zen: boolean }>(() => ({ tour: old, news: old ? "" : NEWS, zen: false }), { name: "kairos.seen" }));
useSeen.setState({}); // saves it: a tour you left halfway comes back
