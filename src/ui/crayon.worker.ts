// Paints and shows the drawn background (backdrop.tsx) away from the page: one painting is up to a second of work.

import { draw, type DrawnId } from "./crayonArt";

/** The background that's wanted. */
export type Want = { id: DrawnId; w: number; h: number; accent: [number, number, number]; day: boolean; blur: number };
/** The next frame: the drawing's own time, and the music. */
export type Tick = { t: number; dt: number; level: number; kick: number };

const FADE = 0.9;
let g: OffscreenCanvasRenderingContext2D;
let want: Want | null = null;
let frame: ((g: OffscreenCanvasRenderingContext2D, t: number, p: { level: number; kick: number }) => void) | null = null;
let old: ImageBitmap | null = null;
let left = 0;
let last: Tick = { t: 0, dt: 0, level: 0, kick: 0 };

function show() {
  if (!frame) return;
  frame(g, last.t, last);
  if (!old) return;
  left -= last.dt / FADE;
  g.globalAlpha = Math.max(0, left);
  g.drawImage(old, 0, 0, g.canvas.width, g.canvas.height);
  g.globalAlpha = 1;
  if (left <= 0) old = null;
}

async function paint(mine: Want) {
  const painting = draw(mine.id, mine.w, mine.h, mine.accent, mine.day, mine.blur);
  for (;;) {
    const part = painting.next();
    if (part.done) {
      if (frame) (old = await createImageBitmap(g.canvas)), (left = 1);
      if (want !== mine) return;
      (g.canvas.width = mine.w), (g.canvas.height = mine.h);
      frame = part.value;
      show();
      return self.postMessage("done");
    }
    await new Promise((r) => setTimeout(r)); // the old picture goes on in between
    if (want !== mine) return; // something else is wanted by now
  }
}

self.onmessage = ({ data }: MessageEvent<{ canvas?: OffscreenCanvas; want?: Want; tick?: Tick }>) => {
  if (data.canvas) g = data.canvas.getContext("2d", { alpha: false })!;
  if (data.want) void paint((want = data.want));
  if (data.tick) (last = data.tick), show();
};
