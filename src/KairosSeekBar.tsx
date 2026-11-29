// The Seekbar Collection, redrawn for the web canvas from SeekThemes.kt /
// SeekScenes.kt: a fixed-palette animated scene per style, a glowing played
// wave the knob rides, and the part ahead of the knob muted — the same rules
// as the Android drawing (lowest quarter kept calm, per-song seeded field).

import { useEffect, useMemo, useRef, useState } from "react";
import {
SEEK_STYLES,
SEEK_THEMES,
fmtTime,
mixHex,
mulberry,
shiftHueToward,
} from "./look";

interface Particle {
  x: number;
  y: number;
  v: number;
  s: number;
  ph: number;
}

export interface SceneTheme {
  sky: string[];
  glow: string;
  base: string;
  edge: string;
  motif: string;
}

export function resolveTheme(styleId: string, accent: string, seekSync: string): SceneTheme {
  const style = SEEK_STYLES.find((s) => s.id === styleId) ?? SEEK_STYLES[4];
  const raw = SEEK_THEMES[style?.id ?? "WAVE"] ?? SEEK_THEMES.WAVE;
  const theme: SceneTheme = { sky: [...(raw?.sky ?? [])], glow: raw?.glow ?? "#42B8FF", base: raw?.base ?? "#2C8BFF", edge: raw?.edge ?? "#D0F0FF", motif: style?.motif ?? "waves" };
  if (styleId === "BARS") {
    theme.glow = accent;
    theme.base = accent;
    return theme;
  }
  if (seekSync === "OFF") {
    // ACCENT_MIX in the Android code: the album only nudges the glow.
    theme.glow = mixHex(theme.glow, accent, 0.18);
    theme.base = mixHex(theme.base, accent, 0.18);
  } else {
    const k = seekSync === "BLEND" ? 0.6 : 1;
    const ref = raw?.glow ?? theme.glow;
    theme.sky = theme.sky.map((c) => shiftHueToward(c, ref, accent, k));
    theme.glow = shiftHueToward(theme.glow, ref, accent, k);
    theme.base = shiftHueToward(theme.base, ref, accent, k);
    theme.edge = shiftHueToward(theme.edge, ref, accent, k);
  }
  return theme;
}

function waveY(x: number, w: number, h: number, t: number, amp: number): number {
  const base = h * 0.74;
  const a = h * 0.055 * amp;
  return base + a * (0.7 * Math.sin(x * (5.2 / w) * Math.PI * 2 * 0.16 + t * 1.4) + 0.3 * Math.sin(x * 0.021 + t * 2.3));
}

function drawWavePath(g: CanvasRenderingContext2D, w: number, h: number, t: number, amp: number, close: boolean) {
  g.beginPath();
  const step = Math.max(3, w / 90);
  g.moveTo(0, waveY(0, w, h, t, amp));
  for (let x = step; x <= w; x += step) g.lineTo(x, waveY(x, w, h, t, amp));
  g.lineTo(w, waveY(w, w, h, t, amp));
  if (close) {
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.closePath();
  }
}

function ridge(g: CanvasRenderingContext2D, w: number, h: number, pts: number[], color: string) {
  g.beginPath();
  g.moveTo(0, h);
  for (let i = 0; i + 1 < pts.length; i += 2) g.lineTo((pts[i] ?? 0) * w, (pts[i + 1] ?? 0) * h);
  g.lineTo(w, h);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function glowDot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "transparent");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function drawMotif(
  g: CanvasRenderingContext2D,
  theme: SceneTheme,
  w: number,
  h: number,
  t: number,
  parts: Particle[],
  dark: string,
) {
  const motif = theme.motif;
  const twinkle = (i: number) => 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * (1.1 + (parts[i]?.v ?? 0.5) * 1.5) + (parts[i]?.ph ?? 0)));
  switch (motif) {
    case "stars": {
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p) continue;
        const x = ((p.x + t * 0.004 * p.v) % 1) * w;
        const y = p.y * h * 0.55;
        g.globalAlpha = twinkle(i);
        g.fillStyle = theme.edge;
        g.beginPath();
        g.arc(x, y, Math.max(0.7, p.s * h * 0.016), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case "petals":
    case "leaves":
    case "snow": {
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p) continue;
        const fall = (p.y + t * 0.03 * p.v) % 1;
        const x = (p.x + Math.sin(t * 0.7 + p.ph) * 0.03) * w;
        const y = fall * h * 0.8;
        const r = (0.5 + p.s * 0.7) * h * (motif === "snow" ? 0.02 : 0.035);
        g.save();
        g.translate(x, y);
        g.rotate(p.ph + t * (motif === "snow" ? 0.2 : 0.9) * p.v);
        g.fillStyle = motif === "snow" ? theme.edge : motif === "leaves" ? theme.glow : theme.edge;
        g.globalAlpha = motif === "snow" ? 0.9 : 0.75;
        g.beginPath();
        if (motif === "snow") g.arc(0, 0, r * 0.6, 0, Math.PI * 2);
        else g.ellipse(0, 0, r, r * 0.45, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.globalAlpha = 1;
      break;
    }
    case "fireflies": {
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p) continue;
        const x = (p.x + Math.sin(t * 0.24 * p.v + p.ph) * 0.05) * w;
        const y = (p.y * 0.6 + Math.cos(t * 0.3 * p.v + p.ph) * 0.05) * h + h * 0.08;
        const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * (0.8 + p.v) + p.ph));
        g.globalAlpha = a;
        glowDot(g, x, y, h * 0.09 * p.s + 3, theme.glow);
        g.globalAlpha = 1;
        g.fillStyle = theme.edge;
        g.beginPath();
        g.arc(x, y, Math.max(1, h * 0.014), 0, Math.PI * 2);
        g.fill();
      }
      ridge(g, w, h, [0, 0.86, 0.2, 0.8, 0.42, 0.88, 0.65, 0.8, 0.85, 0.87, 1, 0.82], dark);
      break;
    }
    case "aurora": {
      g.save();
      g.globalCompositeOperation = "lighter";
      for (let band = 0; band < 3; band++) {
        const color = band === 1 ? theme.base : theme.glow;
        g.beginPath();
        const baseY = h * (0.16 + band * 0.13);
        g.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 6) {
          g.lineTo(x, baseY + Math.sin(x * 0.012 + t * (0.5 + band * 0.22) + band * 2) * h * 0.07);
        }
        for (let x = w; x >= 0; x -= 6) {
          g.lineTo(x, baseY + h * 0.16 + Math.sin(x * 0.01 + t * 0.4 + band) * h * 0.05);
        }
        g.closePath();
        const grad = g.createLinearGradient(0, baseY - h * 0.05, 0, baseY + h * 0.22);
        grad.addColorStop(0, color + "00");
        grad.addColorStop(0.5, color + "55");
        grad.addColorStop(1, color + "00");
        g.fillStyle = grad;
        g.fill();
      }
      g.restore();
      break;
    }
    case "orbit": {
      const cx = w * 0.76;
      const cy = h * 0.34;
      const r = h * 0.17;
      glowDot(g, cx, cy, r * 2.6, theme.glow + "");
      g.fillStyle = theme.base;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = theme.glow;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.arc(cx - r * 0.3, cy - r * 0.25, r * 0.55, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = theme.edge;
      g.lineWidth = Math.max(1, h * 0.02);
      g.beginPath();
      g.ellipse(cx, cy, r * 1.7, r * 0.5, -0.35, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 10; i++) {
        const p = parts[i];
        if (!p) continue;
        g.globalAlpha = twinkle(i);
        g.fillStyle = theme.edge;
        g.beginPath();
        g.arc(p.x * w * 0.6, p.y * h * 0.5, Math.max(0.7, p.s * h * 0.014), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case "mountains": {
      glowDot(g, w * 0.8, h * 0.3, h * 0.34, theme.glow);
      g.fillStyle = theme.edge;
      g.beginPath();
      g.arc(w * 0.8, h * 0.3, h * 0.11, 0, Math.PI * 2);
      g.fill();
      ridge(g, w, h, [0, 0.78, 0.16, 0.52, 0.3, 0.7, 0.48, 0.44, 0.64, 0.68, 0.8, 0.55, 1, 0.74], dark);
      ridge(g, w, h, [0, 0.9, 0.24, 0.72, 0.5, 0.86, 0.74, 0.7, 1, 0.88], mixHex(dark, "#000000", 0.35));
      break;
    }
    case "dunes": {
      g.fillStyle = theme.edge;
      g.beginPath();
      g.arc(w * 0.16, h * 0.26, h * 0.1, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 8; i++) {
        const p = parts[i];
        if (!p) continue;
        g.globalAlpha = twinkle(i) * 0.8;
        g.beginPath();
        g.arc(p.x * w, p.y * h * 0.4, Math.max(0.7, p.s * h * 0.012), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      ridge(g, w, h, [0, 0.62, 0.3, 0.5, 0.55, 0.66, 0.8, 0.56, 1, 0.68], mixHex(theme.base, "#000000", 0.25));
      ridge(g, w, h, [0, 0.8, 0.35, 0.66, 0.7, 0.82, 1, 0.74], dark);
      break;
    }
    case "ruins": {
      g.fillStyle = dark;
      const baseY = h * 0.78;
      for (let i = 0; i < 4; i++) {
        const x = w * (0.12 + i * 0.22);
        const colH = h * (0.34 - (i % 2) * 0.1);
        g.fillRect(x, baseY - colH, w * 0.045, colH);
        g.fillRect(x - w * 0.012, baseY - colH, w * 0.069, h * 0.045);
      }
      g.fillRect(w * 0.08, baseY - h * 0.4, w * 0.84, h * 0.05);
      ridge(g, w, h, [0, 0.92, 0.4, 0.84, 1, 0.9], mixHex(dark, "#000000", 0.3));
      break;
    }
    case "river": {
      ridge(g, w, h, [0, 0.66, 0.25, 0.58, 0.5, 0.66, 0.75, 0.56, 1, 0.64], dark);
      g.strokeStyle = theme.edge;
      for (let i = 0; i < 7; i++) {
        const y = h * (0.68 + i * 0.035);
        const off = (t * 14 * (1 + i * 0.13)) % (w * 0.24);
        g.globalAlpha = 0.35;
        g.lineWidth = Math.max(1, h * 0.014);
        g.beginPath();
        for (let x = -w * 0.24 + off; x < w; x += w * 0.24) {
          g.moveTo(x, y);
          g.lineTo(x + w * 0.1, y);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case "lanterns": {
      for (let i = 0; i < Math.min(9, parts.length); i++) {
        const p = parts[i];
        if (!p) continue;
        const rise = (p.y - t * 0.016 * p.v) % 1;
        const y = (rise < 0 ? rise + 1 : rise) * h * 0.62 + h * 0.05;
        const x = (p.x + Math.sin(t * 0.4 + p.ph) * 0.015) * w;
        const rw = h * 0.075 * (0.7 + p.s * 0.6);
        glowDot(g, x, y, rw * 2.2, theme.glow);
        g.fillStyle = theme.glow;
        g.beginPath();
        g.ellipse(x, y, rw * 0.62, rw, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = theme.edge;
        g.globalAlpha = 0.65;
        g.beginPath();
        g.ellipse(x, y, rw * 0.3, rw * 0.72, 0, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
      break;
    }
    case "coastal": {
      glowDot(g, w * 0.5, h * 0.42, h * 0.5, theme.glow);
      g.fillStyle = theme.edge;
      g.beginPath();
      g.arc(w * 0.5, h * 0.42, h * 0.13, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case "highway": {
      g.strokeStyle = theme.glow;
      for (let i = 0; i < 12; i++) {
        const p = parts[i];
        if (!p) continue;
        const speed = 0.25 + p.v * 0.5;
        const x = ((p.x + t * speed) % 1) * (w * 1.2) - w * 0.1;
        const y = p.y * h * 0.6 + h * 0.06;
        g.globalAlpha = 0.25 + p.s * 0.5;
        g.lineWidth = Math.max(1, h * 0.016 * p.s + 0.5);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + w * (0.05 + p.s * 0.09), y);
        g.stroke();
      }
      g.globalAlpha = 1;
      ridge(g, w, h, [0, 0.84, 0.35, 0.76, 0.65, 0.84, 1, 0.78], dark);
      g.strokeStyle = theme.edge;
      g.setLineDash([w * 0.05, w * 0.045]);
      g.lineDashOffset = -t * w * 0.24;
      g.lineWidth = Math.max(1.2, h * 0.022);
      g.beginPath();
      g.moveTo(0, h * 0.885);
      g.lineTo(w, h * 0.885);
      g.stroke();
      g.setLineDash([]);
      break;
    }
    case "rain": {
      g.strokeStyle = theme.edge;
      for (let i = 0; i < Math.min(26, parts.length); i++) {
        const p = parts[i];
        if (!p) continue;
        const fall = (p.y + t * 0.55 * p.v) % 1;
        const x = (p.x + fall * 0.06) * w;
        const y = fall * h;
        g.globalAlpha = 0.16 + p.s * 0.3;
        g.lineWidth = Math.max(0.8, h * 0.012);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - h * 0.05, y + h * 0.11);
        g.stroke();
      }
      g.globalAlpha = 1;
      glowDot(g, w * 0.22, h * 0.85, h * 0.5, theme.glow);
      glowDot(g, w * 0.8, h * 0.8, h * 0.42, theme.base);
      break;
    }
    case "fireworks": {
      for (let b = 0; b < 3; b++) {
        const cx = w * (0.24 + b * 0.26);
        const cy = h * (0.3 + (b % 2) * 0.1);
        const phase = (t * 0.22 + b * 0.37) % 1;
        const maxR = h * (0.3 + b * 0.05);
        const rays = 12;
        g.strokeStyle = b === 1 ? theme.edge : theme.glow;
        g.globalAlpha = Math.max(0, 1 - phase);
        g.lineWidth = Math.max(1, h * 0.016);
        for (let rIdx = 0; rIdx < rays; rIdx++) {
          const ang = (rIdx / rays) * Math.PI * 2 + b;
          const r0 = maxR * phase * 0.35;
          const r1 = maxR * phase;
          g.beginPath();
          g.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
          g.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 + phase * phase * h * 0.08);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
      ridge(g, w, h, [0, 0.9, 0.4, 0.84, 1, 0.9], dark);
      break;
    }
    case "dream": {
      for (let i = 0; i < 6; i++) {
        const p = parts[i];
        if (!p) continue;
        const x = ((p.x + t * 0.008 * p.v) % 1.15) * w - w * 0.07;
        const y = (0.14 + p.y * 0.4) * h;
        const r = h * (0.14 + p.s * 0.16);
        glowDot(g, x, y, r * 1.7, i % 2 === 0 ? theme.glow : theme.base);
      }
      g.fillStyle = theme.edge;
      g.beginPath();
      g.arc(w * 0.84, h * 0.24, h * 0.09, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = theme.sky[0] ?? "#281868";
      g.beginPath();
      g.arc(w * 0.87, h * 0.2, h * 0.075, 0, Math.PI * 2);
      g.fill();
      break;
    }
    default: {
      // waves / minimal: layered drifting sines only.
      for (let layer = 0; layer < 2; layer++) {
        g.beginPath();
        const baseY = h * (0.34 + layer * 0.14);
        g.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 5) {
          g.lineTo(x, baseY + Math.sin(x * 0.014 + t * (0.7 + layer * 0.3) + layer * 2.1) * h * 0.045);
        }
        g.strokeStyle = layer === 0 ? theme.glow : theme.base;
        g.globalAlpha = 0.28;
        g.lineWidth = Math.max(1, h * 0.018);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
}

function drawScene(
  g: CanvasRenderingContext2D,
  theme: SceneTheme,
  w: number,
  h: number,
  t: number,
  amp: number,
  parts: Particle[],
  progress: number | null,
  level: number,
) {
  const sky = theme.sky.length > 0 ? theme.sky : ["#06133A", "#0E3C8F"];
  const grad = g.createLinearGradient(0, 0, 0, h);
  sky.forEach((c, i) => grad.addColorStop(sky.length === 1 ? 0 : i / (sky.length - 1), c));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const dark = mixHex(sky[0] ?? "#000000", "#000000", 0.25);
  if (theme.motif === "bars") {
    // Classic Bars: a seeded waveform of vertical bars, played ones lit.
    const n = 56;
    const bw = w / n;
    const rnd = mulberry(parts.length > 0 ? (parts[0]?.ph ?? 1) * 1000 : 42);
    for (let i = 0; i < n; i++) {
      const seedVal = rnd();
      const pulse = 0.72 + 0.28 * Math.sin(t * 2.1 + i * 0.55) * level;
      const bh = (0.18 + seedVal * 0.6) * h * pulse;
      const played = progress !== null && i / n <= progress;
      g.fillStyle = played ? theme.base : mixHex(theme.base, "#FFFFFF", 0.05);
      g.globalAlpha = played ? 0.95 : 0.3;
      const x = i * bw + bw * 0.22;
      g.beginPath();
      g.roundRect(x, h - bh - h * 0.06, bw * 0.56, bh, bw * 0.28);
      g.fill();
    }
    g.globalAlpha = 1;
    return;
  }
  drawMotif(g, theme, w, h, t, parts, dark);
  // Back wave, full width, dimmer.
  drawWavePath(g, w, h, t + 1.7, amp, true);
  g.fillStyle = mixHex(theme.base, sky[sky.length - 1] ?? "#000000", 0.45);
  g.globalAlpha = 0.5;
  g.fill();
  g.globalAlpha = 1;
  // Front wave.
  drawWavePath(g, w, h, t, amp, true);
  const waveGrad = g.createLinearGradient(0, h * 0.6, 0, h);
  waveGrad.addColorStop(0, mixHex(theme.base, theme.glow, 0.25));
  waveGrad.addColorStop(1, theme.base);
  g.fillStyle = waveGrad;
  g.globalAlpha = progress === null ? 0.85 : 0.96;
  g.fill();
  g.globalAlpha = 1;
}

function drawKnob(
  g: CanvasRenderingContext2D,
  shape: string,
  x: number,
  y: number,
  r: number,
  theme: SceneTheme,
  skyTop: string,
) {
  g.save();
  g.translate(x, y);
  const core = theme.edge;
  switch (shape) {
    case "Ring":
      g.strokeStyle = core;
      g.lineWidth = r * 0.34;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.9;
      g.beginPath();
      g.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      g.stroke();
      break;
    case "Dot":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.7;
      g.beginPath();
      g.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      g.fill();
      break;
    case "Crystal":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.9;
      g.beginPath();
      g.moveTo(0, -r);
      g.lineTo(r * 0.72, 0);
      g.lineTo(0, r);
      g.lineTo(-r * 0.72, 0);
      g.closePath();
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = skyTop;
      g.globalAlpha = 0.5;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-r * 0.72, 0);
      g.lineTo(r * 0.72, 0);
      g.moveTo(0, -r);
      g.lineTo(0, r);
      g.stroke();
      g.globalAlpha = 1;
      break;
    case "Pill":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.8;
      g.beginPath();
      g.roundRect(-r * 1.25, -r * 0.52, r * 2.5, r * 1.04, r * 0.52);
      g.fill();
      break;
    case "Star": {
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.8;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) g.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      g.closePath();
      g.fill();
      break;
    }
    case "Heart":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.8;
      g.beginPath();
      g.moveTo(0, r * 0.85);
      g.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.62, -r * 1.05, 0, -r * 0.38);
      g.bezierCurveTo(r * 0.62, -r * 1.05, r * 1.3, -r * 0.1, 0, r * 0.85);
      g.fill();
      break;
    case "Orbit":
      g.fillStyle = core;
      g.beginPath();
      g.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = core;
      g.lineWidth = r * 0.14;
      g.beginPath();
      g.ellipse(0, 0, r * 1.05, r * 0.42, -0.4, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = theme.glow;
      g.beginPath();
      g.arc(r * 0.92, -r * 0.3, r * 0.2, 0, Math.PI * 2);
      g.fill();
      break;
    case "Moon":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.7;
      g.beginPath();
      g.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      g.fillStyle = skyTop;
      g.beginPath();
      g.arc(r * 0.38, -r * 0.3, r * 0.68, 0, Math.PI * 2);
      g.fill();
      break;
    case "Flower":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.6;
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
        g.beginPath();
        g.arc(Math.cos(ang) * r * 0.52, Math.sin(ang) * r * 0.52, r * 0.42, 0, Math.PI * 2);
        g.fill();
      }
      g.shadowBlur = 0;
      g.fillStyle = theme.glow;
      g.beginPath();
      g.arc(0, 0, r * 0.3, 0, Math.PI * 2);
      g.fill();
      break;
    case "Note":
      g.fillStyle = core;
      g.shadowColor = theme.glow;
      g.shadowBlur = r * 0.6;
      g.beginPath();
      g.ellipse(-r * 0.25, r * 0.55, r * 0.48, r * 0.34, -0.3, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = core;
      g.lineWidth = r * 0.16;
      g.beginPath();
      g.moveTo(r * 0.18, r * 0.45);
      g.lineTo(r * 0.18, -r * 0.8);
      g.quadraticCurveTo(r * 0.75, -r * 0.6, r * 0.72, -r * 0.05);
      g.stroke();
      break;
    default: // Glow
      glowDot(g, 0, 0, r * 2.1, theme.glow);
      g.fillStyle = core;
      g.beginPath();
      g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      g.fill();
  }
  g.restore();
}

export interface SeekBarProps {
  styleId: string;
  accent: string;
  seed: number;
  duration: number;
  value: number;
  playing: boolean;
  animate: boolean;
  motionSpeed: number;
  motionAmp: number;
  reactive: boolean;
  levelRef?: React.RefObject<number>;
  seekSync: string;
  knob: string;
  knobScale: number;
  edgeStyle: string;
  edgeDp: number;
  outlineStyle: string;
  heightDp: number;
  onSeek: (sec: number) => void;
  onScrub: (sec: number | null) => void;
  ariaLabel: string;
}

export function SeekBar(props: SeekBarProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offRef = useRef<HTMLCanvasElement | null>(null);
  const scrubRef = useRef<number | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [, setTick] = useState(0);
  const rerender = () => setTick((n) => n + 1);
  // Smoothed display progress: the knob and played edge glide toward the real
  // playback position instead of stepping with each timeupdate tick.
  const dispProgressRef = useRef(0);
  // The knob swells while scrubbing (and a touch on hover), eased per frame.
  const knobEaseRef = useRef(1);
  const hoverRef = useRef(false);
  // Bumped when the scene's identity changes (track / style) so the canvas
  // remounts and fades the new scene in instead of hard-cutting.
  const [epoch, setEpoch] = useState(0);
  const epochInitRef = useRef(true);
  useEffect(() => {
    if (epochInitRef.current) {
      epochInitRef.current = false;
      return;
    }
    setEpoch((n) => n + 1);
  }, [props.styleId, props.seed]);

  const parts = useMemo<Particle[]>(() => {
    const rnd = mulberry(props.seed * 31 + 7);
    return Array.from({ length: 32 }, () => ({
      x: rnd(),
      y: rnd(),
      v: 0.4 + rnd() * 0.6,
      s: 0.4 + rnd() * 0.6,
      ph: rnd() * Math.PI * 2,
    }));
  }, [props.seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    if (!offRef.current) offRef.current = document.createElement("canvas");
    const off = offRef.current;
    const og = off.getContext("2d");
    if (!og) return;
    let raf = 0;
    let last = performance.now();
    let t = 1.3;
    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(2, Math.round(rect.width * dpr));
      h = Math.max(2, Math.round(rect.height * dpr));
      canvas.width = w;
      canvas.height = h;
      off.width = w;
      off.height = h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      const speed = p.reactive ? p.motionSpeed : p.motionSpeed;
      if (!reduceMotion) t += dt * 0.6 * speed * (p.playing ? 1 : 0.3);
      const level = p.levelRef?.current ?? 0;
      const amp = p.motionAmp * (p.reactive ? 0.55 + level * 1.1 : 1);
      const theme = resolveTheme(p.styleId, p.accent, p.seekSync);
      const targetProgress =
        scrubRef.current ??
        (p.duration > 0 ? Math.max(0, Math.min(1, p.value / p.duration)) : 0);
      // Glide toward the real position; snap on scrub, seeks and track changes.
      let disp = dispProgressRef.current;
      if (scrubRef.current !== null || Math.abs(targetProgress - disp) > 0.04) {
        disp = targetProgress;
      } else {
        disp += (targetProgress - disp) * Math.min(1, dt * 12);
      }
      dispProgressRef.current = disp;
      const progress = disp;
      og.clearRect(0, 0, w, h);
      og.save();
      og.beginPath();
      og.roundRect(0, 0, w, h, h * 0.5);
      og.clip();
      drawScene(og, theme, w, h, t, amp, parts, progress, Math.max(0.15, level));
      og.restore();
      g.clearRect(0, 0, w, h);
      g.drawImage(off, 0, 0);
      // Mute the part ahead of the knob (MUTE_AHEAD / AHEAD_DIM in the Android code).
      if (theme.motif !== "bars") {
        const px = progress * w;
        if (px < w) {
          g.save();
          g.beginPath();
          g.rect(px, 0, w - px, h);
          g.clip();
          g.filter = "saturate(0.45) brightness(0.88)";
          g.drawImage(off, 0, 0);
          g.filter = "none";
          g.restore();
          // Ease the seam so there is no hard edge.
          const seam = g.createLinearGradient(px - w * 0.03, 0, px + w * 0.01, 0);
          seam.addColorStop(0, "rgba(0,0,0,0)");
          seam.addColorStop(1, "rgba(0,0,0,0.10)");
          g.fillStyle = seam;
          g.fillRect(px - w * 0.03, 0, w * 0.04, h);
        }
        // Played edge line along the wave crest.
        if (p.edgeStyle !== "None" && progress > 0) {
          g.save();
          g.beginPath();
          g.rect(0, 0, progress * w + 1, h);
          g.clip();
          drawWavePath(g, w, h, t, amp, false);
          const scale = h / Math.max(1, p.heightDp);
          g.lineWidth = Math.max(1, p.edgeDp * scale * (p.edgeStyle === "Neon" ? 1.5 : 1));
          g.strokeStyle = theme.edge;
          g.lineCap = "round";
          if (p.edgeStyle === "Dashed") g.setLineDash([7 * scale, 6 * scale]);
          if (p.edgeStyle === "Glow" || p.edgeStyle === "Neon") {
            g.shadowColor = theme.glow;
            g.shadowBlur = (p.edgeStyle === "Neon" ? 14 : 8) * scale;
          }
          g.globalAlpha = p.edgeStyle === "Solid" ? 0.9 : 1;
          g.stroke();
          g.restore();
        }
      }
      // Outline around the pill.
      if (p.outlineStyle !== "None") {
        g.save();
        g.beginPath();
        g.roundRect(1, 1, w - 2, h - 2, h * 0.5);
        if (p.outlineStyle === "Glow") {
          g.strokeStyle = theme.glow;
          g.globalAlpha = 0.75;
          g.lineWidth = Math.max(1.2, h * 0.022);
          g.shadowColor = theme.glow;
          g.shadowBlur = h * 0.12;
        } else if (p.outlineStyle === "Bold") {
          g.strokeStyle = theme.glow;
          g.lineWidth = Math.max(2, h * 0.045);
        } else {
          g.strokeStyle = "rgba(255,255,255,0.35)";
          g.lineWidth = 1;
        }
        g.stroke();
        g.restore();
      }
      // Knob rides the crest of the played wave.
      if (theme.motif !== "bars") {
        const px = progress * w;
        const ky = waveY(px, w, h, t, amp);
        const scale = h / Math.max(1, p.heightDp);
        const knobTarget = scrubRef.current !== null ? 1.3 : hoverRef.current ? 1.12 : 1;
        knobEaseRef.current += (knobTarget - knobEaseRef.current) * Math.min(1, dt * 16);
        const r = 11 * scale * p.knobScale * knobEaseRef.current;
        drawKnob(g, p.knob, px, ky, Math.max(5, r), theme, theme.sky[0] ?? "#000000");
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [parts, epoch]);

  const fractionFromEvent = (e: React.PointerEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  };

  const scrubSec = scrubRef.current !== null && props.duration > 0 ? scrubRef.current * props.duration : null;

  return (
    <div className="relative">
      {scrubSec !== null && (
        <div
          className="kairos-bubble pointer-events-none absolute -top-9 z-10 -translate-x-1/2 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap shadow-lg"
          style={{
            left: `${(scrubRef.current ?? 0) * 100}%`,
            background: "var(--ink)",
            color: "var(--ink-fg)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {fmtTime(scrubSec)}
          <span className="opacity-60">
            {" "}
            · {scrubSec >= props.value ? "+" : "−"}
            {fmtTime(Math.abs(scrubSec - props.value))}
          </span>
        </div>
      )}
      <div
        ref={wrapRef}
        role="slider"
        aria-label={props.ariaLabel}
        aria-valuemin={0}
        aria-valuemax={Math.round(props.duration)}
        aria-valuenow={Math.round(scrubSec ?? props.value)}
        aria-valuetext={`${fmtTime(scrubSec ?? props.value)} of ${fmtTime(props.duration)}`}
        tabIndex={0}
        className="w-full cursor-pointer touch-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        style={{ height: props.heightDp, borderRadius: props.heightDp / 2 }}
        onPointerEnter={() => { hoverRef.current = true; }}
        onPointerLeave={() => { hoverRef.current = false; }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          const f = fractionFromEvent(e);
          scrubRef.current = f;
          props.onScrub(f * props.duration);
          rerender();
        }}
        onPointerMove={(e) => {
          if (scrubRef.current === null) return;
          const f = fractionFromEvent(e);
          scrubRef.current = f;
          props.onScrub(f * props.duration);
          rerender();
        }}
        onPointerUp={(e) => {
          if (scrubRef.current === null) return;
          const f = fractionFromEvent(e);
          scrubRef.current = null;
          props.onScrub(null);
          props.onSeek(f * props.duration);
          rerender();
        }}
        onPointerCancel={() => {
          scrubRef.current = null;
          props.onScrub(null);
          rerender();
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 5;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            props.onSeek(Math.min(props.duration, props.value + step));
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            props.onSeek(Math.max(0, props.value - step));
          }
        }}
      >
        <canvas key={epoch} ref={canvasRef} className="kairos-fade block h-full w-full" aria-hidden="true" />
      </div>
    </div>
  );
}

/** Decorative scene (Home hero card, Settings previews): no knob, no scrub. */
export function SceneCanvas({
  styleId,
  accent,
  seed,
  height,
  radius = 24,
  animate = true,
  playing = true,
  motionSpeed = 1,
  motionAmp = 1,
  seekSync = "OFF",
}: {
  styleId: string;
  accent: string;
  seed: number;
  height: number;
  radius?: number;
  animate?: boolean;
  playing?: boolean;
  motionSpeed?: number;
  motionAmp?: number;
  seekSync?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cfgRef = useRef({ styleId, accent, motionSpeed, motionAmp, seekSync, playing });
  cfgRef.current = { styleId, accent, motionSpeed, motionAmp, seekSync, playing };
  const parts = useMemo<Particle[]>(() => {
    const rnd = mulberry(seed * 31 + 7);
    return Array.from({ length: 32 }, () => ({
      x: rnd(),
      y: rnd(),
      v: 0.4 + rnd() * 0.6,
      s: 0.4 + rnd() * 0.6,
      ph: rnd() * Math.PI * 2,
    }));
  }, [seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    let raf = 0;
    let last = performance.now();
    let t = 1.3;
    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(2, Math.round(rect.width * dpr));
      h = Math.max(2, Math.round(rect.height * dpr));
      canvas.width = w;
      canvas.height = h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const draw = () => {
      const cfg = cfgRef.current;
      const theme = resolveTheme(cfg.styleId, cfg.accent, cfg.seekSync);
      g.clearRect(0, 0, w, h);
      g.save();
      g.beginPath();
      g.roundRect(0, 0, w, h, Math.min(h * 0.5, radius * (window.devicePixelRatio || 1)));
      g.clip();
      drawScene(g, theme, w, h, t, cfg.motionAmp, parts, null, 0.6);
      g.restore();
    };
    if (!animate) {
      draw();
      const stop = () => draw();
      ro.disconnect();
      const ro2 = new ResizeObserver(stop);
      ro2.observe(wrap);
      return () => ro2.disconnect();
    }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const cfg = cfgRef.current;
      t += dt * 0.6 * cfg.motionSpeed * (cfg.playing ? 1 : 0.3);
      draw();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [parts, animate, radius]);

  return (
    <div ref={wrapRef} className="w-full overflow-hidden" style={{ height, borderRadius: radius }} aria-hidden="true">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
