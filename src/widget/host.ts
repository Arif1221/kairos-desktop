// The app's side of what lives outside its window: the desktop widget and the taskbar preview buttons.

import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { inTauri } from "../lib/http";
import { lyricsPlan } from "../lib/lyricsLoad";
import { useLyricsPrefs } from "../lib/lyricsPrefs";
import { useLibrary } from "../library/store";
import { onBeat } from "../player/beat";
import { next, prev, seek, toggle, useSpeed } from "../player/engine";
import { bell, soundsOut, useZen } from "../player/mood";
import { usePlayer } from "../player/store";
import { motionOf, CHOICES, useSettings } from "../theme/settings";
import { spaced, wordsOf } from "../ui/lyrics";
import { VIEWS } from "../ui/sound";
import { toast } from "../ui/toast";
import { NAMES, pick, play } from "../ui/zen";
import { BEAT, COMMAND, PLACE, SIZES, STATE, type Command, type Calm, type Look, type WidgetState } from "./messages";

const player = usePlayer.getState;
const settings = useSettings.getState;
const quiet = (p: Promise<unknown>) => void p.catch((e) => console.warn("[kairos] outside the window", e));

const look = (): Look => {
  const css = document.documentElement.style;
  return { cover: css.getPropertyValue("--cover-deep"), shade: css.getPropertyValue("--shade"), fill: css.getPropertyValue("--accent-fill") };
};
const song = (): WidgetState["song"] => {
  const t = player().current();
  return t ? { title: t.title, artists: t.artists.map((a) => a.name).join(", "), thumb: t.thumb, liked: useLibrary.getState().isLiked(t.id) } : null;
};
const zen = (): Calm => {
  const { on, out, going, mood, breath, plan } = useZen.getState();
  return { mood, pic: VIEWS[mood] ?? "glass", going: (on || out) && going, breath, plan };
};
const all = (): WidgetState => {
  const { playing, position, duration } = player();
  const { widgetTop, widgetLook, pet } = settings();
  return { song: song(), playing, position, duration, rate: useSpeed.getState().rate, lyrics, zen: zen(), top: widgetTop, design: widgetLook, pet, still: motionOf(settings()) === "off", look: look() };
};
let lyrics: WidgetState["lyrics"] = null;
const tell = (part: Partial<WidgetState>) => settings().widget && quiet(emitTo("widget", STATE, part));

let asked = "";
/** Finds the song's timed lines when the design shows them. The player's own search, so nothing is fetched twice. */
async function sing() {
  const { widget, widgetLook } = settings();
  const t = player().current();
  const show = widget && (widgetLook === "lyrics" || widgetLook === "line");
  // shortcut: a video with an intro keeps the song's own times, use useLyricsOf's rule (ui/lyrics.tsx) if that bothers someone.
  const plan = show && t ? lyricsPlan(t) : null;
  const { songs, words } = useLyricsPrefs.getState();
  const offset = (t && songs[t.id]?.offset) ?? 0;
  const key = plan ? `${plan.key} ${offset}` : "";
  if (key === asked) return;
  asked = key;
  tell({ lyrics: (lyrics = plan && "wait") });
  if (!plan) return;
  const lines = (await plan.load().catch(() => null))?.synced ?? null;
  if (asked !== key) return; // another song by now
  if (!lines) asked = ""; // asked again the next time something changes
  const late = <T extends { time: number }>(x: T): T => ({ ...x, time: x.time + offset });
  lyrics = lines && lines.map((l, i) => {
    const each = words && l.text ? spaced(wordsOf(l, lines[i + 1]?.time ?? l.time + 5)) : undefined;
    return { ...late({ time: l.time, text: l.text }), words: each?.map((w) => ({ ...late(w), end: w.end + offset })) };
  });
  tell({ lyrics });
}

const readPlace = (): [number, number] | null => {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE) ?? "null") as unknown;
    return Array.isArray(p) && p.length === 2 && p.every(Number.isInteger) ? (p as [number, number]) : null;
  } catch {
    return null;
  }
};

async function bringUp() {
  const w = getCurrentWindow();
  await w.unminimize();
  await w.setFocus();
}

/** Set while the widget stands in for the window: opened by the button in the player, and gone when Kairos is back. */
const MINI = "kairos.mini";
const mini = () => localStorage.getItem(MINI) !== null;
const endMini = () => {
  if (!mini()) return;
  localStorage.removeItem(MINI);
  settings().set({ widget: false });
};

/** Kairos steps aside for the small player. A widget you keep open anyway stays when you come back. */
export async function miniPlayer() {
  if (!inTauri) return;
  if (!settings().widget) {
    localStorage.setItem(MINI, "1");
    settings().set({ widget: true });
  }
  try {
    await getCurrentWindow().minimize();
  } catch (e) {
    console.warn("[kairos] mini player", e);
  }
}

function obey(c: Command) {
  switch (c.do) {
    case "hello": return void tell(all());
    case "toggle": return toggle();
    case "next": return next();
    case "prev": return prev();
    case "seek": return seek(c.to);
    case "like": {
      const t = player().current();
      return t && useLibrary.getState().toggleLike(t);
    }
    case "top": return settings().set({ widgetTop: !settings().widgetTop });
    case "design": {
      const all = CHOICES.widgetLook;
      return settings().set({ widgetLook: all[(all.indexOf(settings().widgetLook) + 1) % all.length] });
    }
    case "sounds": return useZen.getState().on ? play() : soundsOut(!useZen.getState().out);
    case "mood": return pick(NAMES[(NAMES.indexOf(useZen.getState().mood) + 1) % NAMES.length]);
    case "bell": return bell();
    case "open": return quiet(bringUp());
    case "close":
      localStorage.removeItem(MINI);
      return settings().set({ widget: false });
  }
}

let stopBeat: (() => void) | undefined;
function widget(on: boolean) {
  stopBeat?.();
  stopBeat = undefined;
  void sing();
  if (!on) return quiet(invoke("widget_close"));
  invoke("widget_open", { top: settings().widgetTop, at: readPlace(), size: SIZES[settings().widgetLook] }).catch((e) => {
    if (mini()) quiet(bringUp()); // nothing to stand in for it
    localStorage.removeItem(MINI);
    settings().set({ widget: false });
    toast(`Couldn't open the widget: ${e}`);
  });
  // Only listens to the sound when you turned beat effects on, like the pets in the app.
  if (settings().beat !== "off") stopBeat = onBeat((strength) => quiet(emitTo("widget", BEAT, strength)));
}

if (inTauri) {
  const taskbar = () => quiet(invoke("taskbar_state", { playing: player().playing, song: !!player().current() }));
  quiet(listen<string>("taskbar", ({ payload }) => (payload === "prev" ? prev() : payload === "next" ? next() : toggle())));
  quiet(listen<Command>(COMMAND, ({ payload }) => obey(payload)));

  // Back in Kairos, from the widget, the taskbar or Alt+Tab.
  quiet(getCurrentWindow().onFocusChanged(({ payload: here }) => void (here && endMini())));
  endMini(); // Kairos was closed while it was small

  let sent = 0;
  usePlayer.subscribe((s, p) => {
    const [now, was] = [s.queue[s.index], p.queue[p.index]];
    if (s.playing !== p.playing || !now !== !was) taskbar();
    if (now?.id !== was?.id) void sing();
    if (now?.id !== was?.id || s.seq !== p.seq) tell({ song: song(), position: s.position, duration: s.duration }), (sent = 0);
    // The position in the store can be a moment old here, so the next one is sent too.
    else if (s.playing !== p.playing || s.duration !== p.duration) tell({ playing: s.playing, position: s.position, duration: s.duration }), (sent = 0);
    // The widget counts along by itself; it only needs putting right now and then, and after a jump.
    else if (s.position !== p.position && (Math.abs(s.position - p.position) > 1.5 || Date.now() - sent > 5000)) {
      sent = Date.now();
      tell({ position: s.position });
    }
  });
  useLibrary.subscribe((s, p) => s.liked !== p.liked && tell({ song: song() }));
  useSpeed.subscribe(({ rate }) => tell({ rate, position: player().position }));
  useLyricsPrefs.subscribe(() => void sing());
  useZen.subscribe((z, p) => (z.on !== p.on || z.out !== p.out || z.going !== p.going || z.mood !== p.mood || z.breath !== p.breath || z.plan !== p.plan) && tell({ zen: zen() }));
  useSettings.subscribe((s, p) => {
    if ((!s.widget || s.widgetLook !== "scene") && useZen.getState().out) soundsOut(false); // nothing left to stop them with
    if (s.widget !== p.widget || (s.widget && (s.beat === "off") !== (p.beat === "off"))) widget(s.widget);
    if (s.widgetTop !== p.widgetTop) quiet(invoke("widget_top", { top: s.widgetTop }));
    if (s.widget && p.widget && s.widgetLook !== p.widgetLook) {
      tell({ design: s.widgetLook });
      void sing();
      quiet(invoke("widget_size", { size: SIZES[s.widgetLook] }));
    }
    if (s.widgetTop !== p.widgetTop || s.pet !== p.pet || motionOf(s) !== motionOf(p)) tell({ top: s.widgetTop, pet: s.pet, still: motionOf(s) === "off" });
  });
  // App.tsx puts the cover's colours on <html>.
  new MutationObserver(() => tell({ look: look() })).observe(document.documentElement, { attributeFilter: ["style"] });

  taskbar();
  if (settings().widget) widget(true);
}
