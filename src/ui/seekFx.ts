// Effects on top of any seek bar: small things that fly off the playhead while the song plays, more of
// them on a beat, and a burst where you let go after dragging.

import type { Frame } from "./seekArt";

export type SeekFx = "off" | "sparks" | "comet" | "notes" | "bubbles" | "rings";
type Bit = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; turn: number; white: boolean };

const MOST = 110;
const PER_SECOND = { off: 0, sparks: 16, comet: 55, notes: 1.4, bubbles: 7, rings: 0 };
const ON_BEAT = { off: 0, sparks: 13, comet: 9, notes: 1, bubbles: 5, rings: 1 };
const ON_DROP = { off: 0, sparks: 32, comet: 24, notes: 4, bubbles: 10, rings: 3 };
const any = (a: number, b: number) => a + Math.random() * (b - a);

export class Effects {
  private bits: Bit[] = [];
  private owed = 0;
  private lastBeat = 9;
  constructor(private kind: SeekFx, private much = 1) {}

  /** Still something in the air, so the bar has to keep drawing. */
  get busy() {
    return this.bits.length > 0;
  }

  private some = (n: number) => (n ? Math.max(1, Math.round(n * this.much)) : 0);

  private add(f: Frame, n: number, force: number) {
    const s = f.big ? 1 : 0.7;
    for (let i = 0; i < n && this.bits.length < MOST * this.much; i++) {
      const b: Bit = { x: f.x, y: f.h / 2, vx: 0, vy: 0, age: 0, life: 1, size: 1, turn: 0, white: Math.random() < 0.35 };
      if (this.kind === "sparks") {
        const way = any(0, Math.PI * 2);
        const speed = any(45, 150) * s * force;
        Object.assign(b, { vx: Math.cos(way) * speed - 12, vy: Math.sin(way) * speed * 0.75 - 10, life: any(0.4, 0.95), size: any(1.1, 2.5) * s });
      } else if (this.kind === "comet") {
        Object.assign(b, { y: f.h / 2 + any(-5, 5) * s, vx: -any(40, 210) * s * force, vy: any(-9, 9) * force, life: any(0.5, 1.2), size: any(1.1, 3.4) * s });
      } else if (this.kind === "notes") {
        Object.assign(b, { x: f.x + any(-5, 5) - i * 9, y: f.h / 2 - 5, vx: -any(8, 30), vy: -any(20, 30) * s, life: any(1.2, 1.6), size: any(14, 19) * s, turn: any(-0.3, 0.3) });
      } else if (this.kind === "bubbles") {
        Object.assign(b, { x: f.x + any(-7, 4), vx: any(-34, 14) * force, vy: -any(16, 38) * s, life: any(0.7, 1.4), size: any(2, 5.4) * s });
      } else {
        Object.assign(b, { age: -i * 0.13, life: 0.75, size: 30 * s * force }); // one ring after the other
      }
      this.bits.push(b);
    }
  }

  /** `dt`: seconds since the last drawing. `dropped`: the playhead has just landed somewhere else. */
  draw(f: Frame, dt: number, dropped: boolean) {
    if (this.kind === "off") return;
    if (f.going) {
      this.owed += PER_SECOND[this.kind] * this.much * dt;
      this.add(f, Math.floor(this.owed), 0.7);
      this.owed %= 1;
      if (f.beat.since < this.lastBeat) this.add(f, this.some(ON_BEAT[this.kind]), 1);
    }
    this.lastBeat = f.beat.since;
    if (dropped) this.add(f, this.some(ON_DROP[this.kind]), 1.35);
    const { g, look } = f;
    g.save();
    for (const b of this.bits) {
      b.age += dt;
      if (b.age < 0 || b.age >= b.life) continue;
      const k = b.age / b.life; // 0 new, 1 gone
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (this.kind === "sparks") {
        b.vx *= 1 - 2.2 * dt;
        b.vy += 60 * dt; // they fall
      }
      const colour = b.white ? look.knob : look.accent2;
      g.beginPath();
      if (this.kind === "rings") {
        g.strokeStyle = `rgb(${look.accent2} / ${0.75 * (1 - k)})`;
        g.lineWidth = 2.6 * (1 - k) + 0.5;
        g.arc(b.x, b.y, 5 + b.size * (1 - (1 - k) ** 2), 0, 7);
        g.stroke();
      } else if (this.kind === "bubbles") {
        const sway = Math.sin(b.age * 6 + b.size * 9) * 2;
        g.strokeStyle = `rgb(${colour} / ${0.85 * (1 - k)})`;
        g.lineWidth = 1.4;
        g.arc(b.x + sway, b.y, b.size * (0.6 + k * 0.5), 0, 7);
        g.stroke();
      } else if (this.kind === "notes") {
        g.save();
        g.translate(b.x + Math.sin(b.age * 5) * 2.5, b.y);
        g.rotate(b.turn + Math.sin(b.age * 4) * 0.16);
        g.fillStyle = `rgb(${colour} / ${Math.min(1, k * 6) * (1 - k ** 2)})`;
        const s = b.size;
        g.ellipse(-s * 0.16, s * 0.34, s * 0.23, s * 0.17, -0.35, 0, 7); // head
        g.rect(s * 0.02, -s * 0.5, s * 0.1, s * 0.84); // stem
        g.moveTo(s * 0.06, -s * 0.5); // flag
        g.quadraticCurveTo(s * 0.44, -s * 0.28, s * 0.34, s * 0.06);
        g.quadraticCurveTo(s * 0.3, -s * 0.16, s * 0.06, -s * 0.2);
        g.fill();
        g.restore();
      } else {
        g.fillStyle = `rgb(${colour} / ${1 - k})`;
        g.arc(b.x, b.y, b.size * (1 - k * 0.6), 0, 7);
        g.fill();
      }
    }
    g.restore();
    this.bits = this.bits.filter((b) => b.age < b.life);
  }
}
