// A thrown pet: gravity, and bounces off the walls, the ceiling and whatever it can stand on.

export type Flight = { x: number; y: number; vx: number; vy: number };
export type Room = { left: number; right: number; top: number; floor: (x: number) => number };

const PULL = 2600; // px per second, each second
const BOUNCE = 0.52;

/** Moves it on by `dt` seconds. True once it lies still. */
export function fly(f: Flight, dt: number, room: Room): boolean {
  f.vy += PULL * dt;
  f.x += f.vx * dt;
  const floor = room.floor(f.x);
  const above = f.y <= floor + 1;
  f.y += f.vy * dt;
  if (f.x < room.left || f.x > room.right) {
    f.x = Math.min(room.right, Math.max(room.left, f.x));
    f.vx *= -BOUNCE;
  }
  if (f.y < room.top) {
    f.y = room.top;
    f.vy = Math.abs(f.vy) * BOUNCE;
  }
  if (above && f.vy > 0 && f.y >= floor) {
    f.y = floor;
    f.vx *= 0.7;
    f.vy = f.vy < 220 ? 0 : -f.vy * BOUNCE;
    return f.vy === 0 && Math.abs(f.vx) < 60;
  }
  return false;
}
