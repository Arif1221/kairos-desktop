// Paints and shows the background behind the app (backdrop.tsx) away from the page: one painting is up to a second of work.

import { draw, type DrawnId } from "./crayonArt";
import { isLive, live, ready, type LiveId } from "./liveArt";
import { isStill, type StillId } from "./stillArt";
import { isPixel, loop, type PixelId } from "./pixelArt";

/** The background that's wanted. A pixel-art loop also says how many `dots` it has, across and down; your own GIF comes as a `file`. */
export type Want = { id: DrawnId | PixelId | LiveId | StillId | "own"; file?: Blob; w: number; h: number; dots: [number, number]; accent: [number, number, number]; day: boolean; blur: number };
/** The music, and how fast it moves now: 0 is still. While it moves, one comes at least every second. */
export type Tick = { speed: number; level: number; kick: number };

const FADE = 0.9;
let g: OffscreenCanvasRenderingContext2D;
let want: Want | null = null;
type Frame = (g: OffscreenCanvasRenderingContext2D, t: number, p: { level: number; kick: number }) => unknown; // false: the same picture as before
let frame: Frame | null = null;
let free: (() => void) | undefined; // of the one that's shown
let old: ImageBitmap | null = null;
let left = 0;
let smooth = false; // a live wallpaper or a GIF; the hand-made ones have fewer frames
let haze = 0; // the blur of each frame; a crayon drawing has it painted in
let now: Tick = { speed: 0, level: 0, kick: 0 };
let t = 4, pace = 0; // the drawing's own time, and how fast that goes
let asked = 0, turn = 0, shown = 0, heard = 0, rested = 0, gap = 1000 / 60; // ms between two turns of the screen

/** Frames keep step with the screen, or some would stay longer than others: that looks like a stutter, however many there are. */
function step(at: number) {
  asked = 0;
  if (turn && at - turn < 40) gap += (at - turn - gap) * 0.1;
  turn = at;
  const each = Math.max(1, Math.ceil(1000 / (smooth ? 61 : 25) / gap - 0.3)); // smooth: 48 to 75 a second, whatever the screen has
  if (at - shown < (each - 0.5) * gap) return wake();
  const dt = shown ? Math.min(0.1, (at - shown) / 1000) : 0;
  shown = at;
  const speed = at - heard > 1500 ? 0 : now.speed; // nobody is looking
  pace += (speed - pace) * (1 - Math.exp(-dt / 0.3));
  if (Math.abs(speed - pace) < 0.004) pace = speed;
  t += dt * pace;
  rested = pace ? 0 : rested + dt;
  show(dt);
  if (old || rested < 1) wake(); // some more of the same moment: a live one is made in parts (liveArt.ts)
  else (shown = turn = 0);
}
function wake() {
  asked ||= requestAnimationFrame(step);
}

function show(dt: number) {
  if (!frame) return;
  if (frame(g, t, now) === false) return;
  if (haze) {
    // A little bigger than the window, or its edges would blur into black.
    const { width: w, height: h } = g.canvas, over = haze * 2;
    g.filter = `blur(${haze}px)`;
    g.drawImage(g.canvas, -over, -over, w + over * 2, h + over * 2);
    g.filter = "none";
  }
  if (!old) return;
  left -= dt / FADE;
  g.globalAlpha = Math.max(0, left);
  g.drawImage(old, 0, 0, g.canvas.width, g.canvas.height);
  g.globalAlpha = 1;
  if (left <= 0) old.close(), (old = null);
}

/** Plays a GIF by the background's own time, so it goes faster, slower and rests like the others. One frame is in memory at a time. */
async function play(file: Blob, day: boolean): Promise<{ frame: Frame; free: () => void }> {
  const film = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type });
  await film.completed;
  await film.tracks.ready;
  const count = film.tracks.selectedTrack?.frameCount ?? 1;
  let { image: now } = await film.decode();
  let at = 0, until = NaN, busy = false, fresh = true, gone = false;
  const long = () => ((now.duration ?? 0) > 1e4 ? now.duration! / 1e6 : 0.1); // a GIF that names no time means this, as in browsers
  return {
    free: () => ((gone = true), now.close(), film.close()),
    frame: (g, t) => {
      if (count > 1 && !busy) {
        if (!(t - until < 2)) until = t + long(); // the first time, or after a long rest
        else if (t >= until) {
          for (; t >= until; until += long()) at = (at + 1) % count; // late: some are left out
          busy = true;
          void film.decode({ frameIndex: at }).then(({ image }) => {
            if (gone) return image.close();
            now.close();
            (now = image), (fresh = true);
          }, () => {}).finally(() => (busy = false));
        }
      }
      if (!fresh && !old) return false;
      fresh = false;
      const { width: w, height: h } = g.canvas, by = Math.max(w / now.displayWidth, h / now.displayHeight), [pw, ph] = [now.displayWidth * by, now.displayHeight * by];
      g.fillStyle = day ? "#eee" : "#101014"; // behind a see-through one
      g.fillRect(0, 0, w, h);
      g.drawImage(now, (w - pw) / 2, (h - ph) / 2, pw, ph);
    },
  };
}

/** A still wallpaper: worked out once, and forgotten when it has melted in. */
function hold(id: StillId, { w, h, accent, day }: Want): Frame {
  let pic: OffscreenCanvas | null = null, done = false;
  return (g, t, p) => {
    if (done) return false;
    if (!pic) live(id, w, h, accent, day)((pic = new OffscreenCanvas(w, h)).getContext("2d", { alpha: false })!, t, p);
    g.drawImage(pic, 0, 0);
    if (!old) (pic = null), (done = true);
  };
}

async function paint(mine: Want) {
  if (mine.id !== "own" && (isLive(mine.id) || isStill(mine.id))) await ready(mine.id);
  if (want !== mine) return;
  const own = mine.id === "own" ? await play(mine.file!, mine.day) : null;
  const drawn = mine.id === "own" || isPixel(mine.id) || isLive(mine.id) || isStill(mine.id) ? null : draw(mine.id, mine.w, mine.h, mine.accent, mine.day, mine.blur);
  for (;;) {
    const part = drawn?.painting.next() ?? { done: true as const, value: own ? own.frame : isStill(mine.id) ? hold(mine.id, mine) : isLive(mine.id as LiveId) ? live(mine.id as LiveId, mine.w, mine.h, mine.accent, mine.day) : loop(mine.id as PixelId, ...mine.dots, mine.accent, mine.day) };
    if (part.done) {
      if (frame) {
        const now = await createImageBitmap(g.canvas);
        old?.close();
        (old = now), (left = 1);
      }
      if (want !== mine) return (own ?? drawn)?.free();
      (g.canvas.width = mine.w), (g.canvas.height = mine.h);
      frame = part.value;
      free?.();
      free = (own ?? drawn)?.free;
      haze = drawn ? 0 : mine.blur;
      smooth = mine.id === "own" || isLive(mine.id);
      show(0);
      (rested = 0), wake();
      return self.postMessage("done");
    }
    await new Promise((r) => setTimeout(r)); // the old picture goes on in between
    if (want !== mine) return (own ?? drawn)?.free(); // something else is wanted by now
  }
}

self.onmessage = ({ data }: MessageEvent<{ canvas?: OffscreenCanvas; want?: Want; tick?: Tick }>) => {
  if (data.canvas) g = data.canvas.getContext("2d", { alpha: false })!;
  if (data.want) void paint((want = data.want));
  if (data.tick) (now = data.tick), (heard = performance.now()), (rested = 0), wake();
};
