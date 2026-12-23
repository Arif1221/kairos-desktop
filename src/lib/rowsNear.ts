/** The rows to draw: those on screen and some on both sides, in steps so that most scrolling changes nothing. */
export function rowsNear(above: number, view: number, height: number, count: number, spare = 16, step = 8) {
  const from = Math.floor((above / height - spare) / step) * step;
  const to = Math.ceil(((above + view) / height + spare) / step) * step;
  return { from: Math.min(Math.max(0, from), Math.max(0, count - step)), to: Math.max(Math.min(count, to), Math.min(count, step)) };
}
