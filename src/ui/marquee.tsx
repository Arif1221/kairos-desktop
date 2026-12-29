// The Marquee look's own parts: the big artist picture, the artist page and the split player.

import { useEffect, useRef, useState } from "react";
import { useSettings } from "../theme/settings";
import { useMood } from "./nav";
import { isMissing, picture } from "../lib/picture";

export const useMarquee = () => useSettings((s) => s.template === "marquee");

/** While nothing has been played yet, Marquee takes its colours from the open page's picture. */
export function useColoursOf(thumb: string | undefined) {
  const on = useMarquee();
  useEffect(() => {
    if (!on || !thumb) return;
    useMood.setState({ thumb });
    return () => {
      if (useMood.getState().thumb === thumb) useMood.setState({ thumb: undefined });
    };
  }, [on, thumb]);
}

/** How much of the window a picture covers. */
type Part = { w: number; h: number };
export const HERO: Part = { w: 1, h: 0.78 };
export const cut = (url: string, { w, h }: Part) => picture(url, innerWidth * w, innerHeight * h)!;
/** Its colours, melted into each other. Blurred once while tiny, then only stretched, so it costs nothing to scroll. */
export function Soft({ src, fade = false }: { src: string; fade?: boolean }) {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      const g = at.current?.getContext("2d");
      if (!g) return;
      g.filter = "blur(9px) saturate(1.25)";
      g.drawImage(img, -24, -40, 144, 144); // well over the edges, which the blur would make see-through
      if (!fade) return;
      // Out at the top and bottom. In the picture, as a mask over one this large costs more than everything else on the page.
      const out = g.createLinearGradient(0, 0, 0, 64);
      [0, 1, 1, 0].forEach((a, i) => out.addColorStop([0, 0.22, 0.62, 1][i], `rgb(0 0 0 / ${a})`));
      g.filter = "none";
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = out;
      g.fillRect(0, 0, 96, 64);
    };
    img.src = src;
    return () => void (img.onload = null);
  }, [src, fade]);
  return <canvas ref={at} className="mq-soft" width={96} height={64} />;
}

/** A wide picture at the right, melting into its own colours at the left, where the words are: they stay off faces. */
export function Wide({ src: full, of }: { src?: string; of: Part }) {
  const [poor, setPoor] = useState<string>(); // has no big copy
  const big = full && cut(full, of);
  const src = big === poor ? full : big;
  // Kept with its address: a picture that is already here loads at once, before any effect could reset this.
  const [known, setKnown] = useState<{ src?: string; shape: "wide" | "soft" | "none" }>({ shape: "none" });
  const shape = !src ? "none" : known.src === src ? known.shape : "wait";
  const setShape = (shape: "wide" | "soft" | "none") => setKnown({ src, shape });
  const failed = () => (src === full ? setShape("none") : setPoor(src));
  return (
    <div className={`mq-pic ${shape}`} aria-hidden="true">
      {src && <Soft src={picture(full, 96, undefined, 1)!} />}
      {src && shape !== "none" && (
        <img key={src} src={src} alt="" draggable={false} referrerPolicy="no-referrer" onError={failed}
          onLoad={({ currentTarget: i }) => (isMissing(i) ? failed() : setShape(i.naturalWidth > i.naturalHeight * 1.25 && i.naturalWidth >= innerWidth * of.w * 0.45 ? "wide" : "soft"))} />
      )}
    </div>
  );
}

/** Long names are set smaller. */
export const nameSize = (name: string) => (name.length > 20 ? "xs" : name.length > 11 ? "sm" : "");
