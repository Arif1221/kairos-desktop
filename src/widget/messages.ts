// What the app and the desktop widget say to each other. The widget is a page of its own: it must
// never load the player or the library, which would play sound twice and overwrite each other's saves.

import type { Pet } from "../theme/settings";

export type Song = { title: string; artists: string; thumb?: string; liked: boolean };
export type Look = { cover: string; shade: string; fill: string };
export type WidgetState = {
  song: Song | null;
  playing: boolean;
  position: number;
  duration: number;
  top: boolean;
  pet: Pet;
  still: boolean; // no motion
  look: Look;
};
export type Command = { do: "hello" | "toggle" | "next" | "prev" | "like" | "top" | "open" | "close" } | { do: "seek"; to: number };

export const STATE = "widget-state"; // app to widget, any part of WidgetState
export const BEAT = "widget-beat";
export const COMMAND = "widget-command"; // widget to app
/** Where the widget was last, in screen pixels. The widget saves it, the app reads it. */
export const PLACE = "kairos.widget";
