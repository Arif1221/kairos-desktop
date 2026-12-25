// Paints and shows the background behind the app (backdrop.tsx) away from the page: one painting is up to a second of work.

import { draw, type DrawnId } from "./crayonArt";
import { isLive, live, ready, type LiveId } from "./liveArt";
import { isPixel, loop, type PixelId } from "./pixelArt";

/** The background that's wanted. A pixel-art loop also says how many `dots` it has, across and down. */
export type Want = { id: DrawnId | PixelId | LiveId; w: number; h: number; dots: [number, number]; accent: [number, number, number]; day: boolean; blur: number };
/** The next frame: the drawing's own time, and the music. */
export type Tick = { t: number; dt: number; level: number; kick: number };

const FADE = 0.9;
let g: OffscreenCanvasRenderingContext2D;
let want: Want | null = null;
let frame: ((g: OffscreenCanvasRenderingContext2D, t: number, p: { level: number; kick: number }) => void) | null = null;
let free: (() => void) | undefined; // of the one that's shown
let old: ImageBitmap | null = null;
let left = 0;
let haze = 0; // the blur of each frame; a crayon drawing has it painted in
let last: Tick = { t: 0, dt: 0, level: 0, kick: 0 };

function show() {
  if (!frame) return;
  frame(g, last.t, last);
  if (haze) {
    // A little bigger than the window, or its edges would blur into black.
    const { width: w, height: h } = g.canvas, over = haze * 2;
    g.filter = `blur(${haze}px)`;
    g.drawImage(g.canvas, -over, -over, w + over * 2, h + over * 2);
    g.filter = "none";
  }
  if (!old) return;
  left -= last.dt / FADE;
  g.globalAlpha = Math.max(0, left);
  g.drawImage(old, 0, 0, g.canvas.width, g.canvas.height);
  g.globalAlpha = 1;
  if (left <= 0) old.close(), (old = null);
}

async function paint(mine: Want) {
  if (isLive(mine.id)) await ready(mine.id);
  if (want !== mine) return;
  const drawn = isPixel(mine.id) || isLive(mine.id) ? null : draw(mine.id, mine.w, mine.h, mine.accent, mine.day, mine.blur);
  for (;;) {
    const part = drawn?.painting.next() ?? { done: true as const, value: isLive(mine.id) ? live(mine.id, mine.w, mine.h, mine.accent, mine.day) : loop(mine.id as PixelId, ...mine.dots, mine.accent, mine.day) };
    if (part.done) {
      if (frame) {
        const now = await createImageBitmap(g.canvas);
        old?.close();
        (old = now), (left = 1);
      }
      if (want !== mine) return drawn?.free();
      (g.canvas.width = mine.w), (g.canvas.height = mine.h);
      frame = part.value;
      free?.();
      free = drawn?.free;
      haze = drawn ? 0 : mine.blur;
      show();
      return self.postMessage("done");
    }
    await new Promise((r) => setTimeout(r)); // the old picture goes on in between
    if (want !== mine) return drawn?.free(); // something else is wanted by now
  }
}

self.onmessage = ({ data }: MessageEvent<{ canvas?: OffscreenCanvas; want?: Want; tick?: Tick }>) => {
  if (data.canvas) g = data.canvas.getContext("2d", { alpha: false })!;
  if (data.want) void paint((want = data.want));
  if (data.tick) (last = data.tick), show();
};
