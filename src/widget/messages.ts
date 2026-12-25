// What the app and the desktop widget say to each other. The widget is a page of its own: it must
// never load the player or the library, which would play sound twice and overwrite each other's saves.

import type { Word } from "../lib/lyrics";
import type { Breath, Plan } from "../player/zenTime";
import type { Pet, Values } from "../theme/settings";

export type Design = Values["widgetLook"];
/** How big the window is for each design. */
export const SIZES: Record<Design, [number, number]> = { card: [372, 124], slim: [344, 68], cover: [236, 236], record: [244, 244], poster: [248, 380], tape: [332, 216], lyrics: [340, 236], line: [640, 104], scene: [312, 180], breathe: [236, 236], focus: [236, 236] };

export type Song = { title: string; artists: string; thumb?: string; liked: boolean };
export type Look = { cover: string; shade: string; fill: string };
/** The timed lines, every one with its words' times unless you turned those off. */
export type Sung = { time: number; text: string; words?: Word[] }[];
/** Zen mode's scene and choices, and whether its sounds are on. */
export type Calm = { mood: string; pic: string; going: boolean; breath: Breath; plan: Plan };
export type WidgetState = {
  song: Song | null;
  playing: boolean;
  position: number;
  rate: number; // the playback speed
  lyrics: Sung | "wait" | null; // only for the designs that show them
  zen: Calm;
  duration: number;
  top: boolean;
  design: Design;
  pet: Pet;
  still: boolean; // no motion
  look: Look;
};
export type Command = { do: "hello" | "toggle" | "next" | "prev" | "like" | "top" | "design" | "open" | "close" | "sounds" | "mood" | "bell" } | { do: "seek"; to: number };

export const STATE = "widget-state"; // app to widget, any part of WidgetState
export const BEAT = "widget-beat";
export const COMMAND = "widget-command"; // widget to app
/** Where the widget was last, in screen pixels. The widget saves it, the app reads it. */
export const PLACE = "kairos.widget";
