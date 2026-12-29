// Effects that follow the sound: the cover, background and lyrics move on the beat, and a
// moving picture of the sound sits behind the full player. All of it is off until you turn it on.

import { useEffect, useRef, useState, type RefObject } from "react";
import { onBeat, onSound } from "../player/beat";
import { usePlayer } from "../player/store";
import { motionOf, useSettings } from "../theme/settings";
import { loadPicture, playerCover } from "../lib/picture";
import type { Track } from "../yt/types";
import { Art } from "./common";

const POWER = { off: 0, gentle: 0.6, normal: 1, strong: 1.9 };

const BACK = ".backdrop:not(:has(.drawn)), .backdrop .drawn canvas"; // why not the whole of a drawn one: styles.css, .app.now

/** Swells the element on every beat. `amount` is the growth of a normal beat (0.02 = 2%). */
export function useBeat(target: RefObject<Element | null> | string, on: boolean, amount: number) {
  const power = useSettings((s) => (motionOf(s) === "off" ? 0 : POWER[s.beat]));
  useEffect(() => {
    if (!on || !power) return;
    return onBeat((strength) => {
      // Resizing the whole window's picture while the page scrolls over it drops frames.
      if (target === BACK && document.querySelector(".main.scrolling")) return;
      const el = typeof target === "string" ? document.querySelector(target) : target.current;
      // "scale" stacks with "transform", so the sung line stays bigger than the others.
      el?.animate([{ scale: 1 + amount * power * (0.5 + strength) }, { scale: 1 }], { duration: 340, easing: "cubic-bezier(.2,.7,.3,1)" });
    });
  }, [target, on, power, amount]);
}

/** The song on the cover: the last one stays until the picture of the next is here. */
function useShown(track?: Track) {
  const [shown, setShown] = useState(track);
  useEffect(() => {
    let here = true;
    void loadPicture(playerCover(track?.thumb), 1200).then(() => here && setShown(track));
    return () => {
      here = false;
    };
  }, [track?.id]);
  return track?.id === shown?.id ? track : shown; // its details may have been filled in since
}

/** The big cover: plain (shell.tsx puts the record beside it for "sleeve"), in a frame, as a record that turns while music plays, or as a CD case or sleeve in 3D. */
export function Cover({ track }: { track?: Track }) {
  const shape = useSettings((s) => s.coverShape);
  const pulse = useSettings((s) => s.beatCover);
  const playing = usePlayer((s) => s.playing);
  const t = useShown(track);
  const solid = shape === "case" || shape === "vinyl";
  const ref = useRef<HTMLDivElement>(null);
  useBeat(ref, pulse, 0.022);
  return (
    <div ref={ref} className={`cover cover-${shape === "sleeve" ? "cover" : shape} ${playing ? "" : "still"}`}>
      {shape === "record" ? (
        <Art src={track?.thumb} size={900} className="np-art" />
      ) : (
        <div className="pose">
          <div className="half">
            <Art src={t?.thumb} size={900} className="np-art" />
            {solid && <div className="glass" />}
            {solid && <div className="spine" aria-hidden="true"><span>{t?.title}<small>{t?.artists[0]?.name}</small></span></div>}
            {shape === "vinyl" && <div className="disc" aria-hidden="true"><Art src={t?.thumb} size={300} /></div>}
          </div>
          {solid && <><div className="lid" /><div className="lid" /></>}
        </div>
      )}
    </div>
  );
}

export function BeatBackdrop() {
  const on = useSettings((s) => s.beatBack);
  useBeat(BACK, on, 0.016);
  return null;
}

export function Visualiser() {
  const kind = useSettings((s) => (motionOf(s) === "off" ? "off" : s.visual));
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g || kind === "off") return;
    const fit = () => {
      el.width = el.clientWidth;
      el.height = el.clientHeight;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    const N = 56;
    const held = new Float32Array(N);
    const off = onSound((spectrum, wave) => {
      const { width: w, height: h } = el;
      g.clearRect(0, 0, w, h);
      g.fillStyle = g.strokeStyle = "rgb(255 255 255 / 0.34)";
      if (kind === "wave") {
        g.lineWidth = 3;
        g.lineJoin = "round";
        g.beginPath();
        for (let i = 0; i <= 120; i++) {
          const x = i / 120;
          const v = (wave[Math.floor(x * (wave.length - 1))] - 128) / 128;
          g.lineTo(x * w, h * 0.6 - v * h * 0.55 * Math.sin(Math.PI * x)); // fades out at both ends
        }
        g.stroke();
        return;
      }
      const step = w / N;
      for (let i = 0; i < N; i++) {
        // Low notes get as much room as high ones, the way we hear them.
        const from = Math.floor(2 * 160 ** (i / N));
        const to = Math.max(from + 1, Math.floor(2 * 160 ** ((i + 1) / N)));
        let v = 0;
        for (let k = from; k < to; k++) v = Math.max(v, (spectrum[k] ?? 0) / 255);
        held[i] = Math.max(v, held[i] - 0.035); // falls slower than it rises
        const top = held[i] ** 1.6 * h * 0.95;
        if (kind === "bars") g.fillRect(i * step + step * 0.18, h - top, step * 0.64, top);
        else {
          for (let y = 0; y * step < top; y++) {
            g.beginPath();
            g.arc((i + 0.5) * step, h - (y + 0.5) * step, step * 0.24, 0, 7);
            g.fill();
          }
        }
      }
    });
    return () => {
      off();
      watch.disconnect();
    };
  }, [kind]);
  return kind === "off" ? null : <canvas ref={canvas} className="visualiser" aria-hidden="true" />;
}
