// The Marquee look's own parts: Home's big artist picture, the artist page and the split player.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePlayer } from "../player/store";
import { motionOf, useSettings } from "../theme/settings";
import { useLibrary } from "../library/store";
import type { ArtistPage, Track } from "../yt/types";
import { useMood, useNav } from "./nav";
import { isMissing, loadPicture, picture } from "../lib/picture";
import { Art } from "./common";
import { IPlay, IRadio, IShuffle } from "./icons";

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
const cut = (url: string, { w, h }: Part) => picture(url, innerWidth * w, innerHeight * h)!;
/** Its colours, melted into each other. Blurred once while tiny, then only stretched, so it costs nothing to scroll. */
export function Soft({ src }: { src: string }) {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      const g = at.current?.getContext("2d");
      if (!g) return;
      g.filter = "blur(9px) saturate(1.25)";
      g.drawImage(img, -24, -40, 144, 144); // well over the edges, which the blur would make see-through
    };
    img.src = src;
    return () => void (img.onload = null);
  }, [src]);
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

export type Star = { name: string; id: string; songs: Track[]; page?: ArtistPage };
const WEEK = 7 * 86_400_000;

/** Why this artist is up there, from your own listening. */
function whyOf(star: Star): string {
  const { plays, known } = useLibrary.getState();
  const from = Date.now() - WEEK;
  const count = new Map<string, number>();
  for (const p of plays) if (p.at > from && known[p.id]?.artists.some((a) => a.id === star.id)) count.set(p.id, (count.get(p.id) ?? 0) + 1);
  const [top] = [...count].sort((a, b) => b[1] - a[1]);
  const all = [...count.values()].reduce((n, c) => n + c, 0);
  if (top && top[1] >= 4) return `${known[top[0]].title} has been on repeat this week`;
  if (all > 1) return `You played them ${all} times this week`;
  return "One of the artists you play most";
}

/** Long names are set smaller. */
export const nameSize = (name: string) => (name.length > 20 ? "xs" : name.length > 11 ? "sm" : "");

let lastStar = "";
type Layer = { id: string; src?: string };
/** The picture, fading in over the one before it. */
function Slides({ id, src }: Layer) {
  const [layers, setLayers] = useState<Layer[]>([{ id, src }]);
  const top = layers[layers.length - 1];
  if (top.id !== id || top.src !== src) setLayers([...layers.slice(-1), { id, src }]);
  useEffect(() => {
    const t = setTimeout(() => setLayers((l) => (l.length > 1 ? l.slice(-1) : l)), 1300); // the new one covers it by then
    return () => clearTimeout(t);
  }, [id, src]);
  return <>{layers.map((l, i) => <div key={`${l.id}${l.src}`} className={`mq-slide ${i ? "in" : ""}`}><Wide src={l.src} of={HERO} /></div>)}</>;
}

const picOf = (s: Star | undefined) => s?.page?.thumb ?? s?.songs[0]?.thumb;
/** Loaded, or given up on: then the slide can change without a gap. */
const loaded = (src: string | undefined) => loadPicture(src && cut(src, HERO), 5000);

/**
 * Home's top: an artist you play a lot, over the whole width. The small pictures change who, and it goes on by itself.
 * The ring around the small picture is the clock: a CSS animation, so what pauses it (pointing at a button, scrolling away,
 * the open player) is all in marquee.css. With "No motion" it never starts.
 */
export function StarHero({ stars, greeting }: { stars: Star[]; greeting: ReactNode }) {
  const [at, setAt] = useState(lastStar);
  const star = stars.find((s) => s.id === at) ?? stars[0];
  const pic = picOf(star);
  const slides = useSettings((s) => s.slides && motionOf(s) !== "off") && stars.length > 1;
  const show = (s: Star) => setAt((lastStar = s.id));
  const shown = useRef("");
  shown.current = star?.id ?? "";
  const following = stars[(stars.indexOf(star) + 1) % stars.length];
  const nextPic = slides ? picOf(following) : undefined;
  useEffect(() => void loaded(nextPic), [nextPic]); // ready before its turn
  const onward = async () => {
    const from = shown.current;
    await loaded(nextPic);
    if (document.hidden) await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
    if (shown.current === from) show(following); // not if you picked one meanwhile
  };
  useColoursOf(pic);
  const go = useNav((s) => s.go);
  const { playList } = usePlayer.getState();
  if (!star) return <section className="mq-hero plain"><div className="mq-words">{greeting}</div></section>;
  const songs = star.page?.topSongs.length ? star.page.topSongs : star.songs;
  return (
    <section className="mq-hero" aria-label={star.name}>
      <Slides id={star.id} src={pic} />
      <div className="mq-words">
        <h1 key={star.id} className={nameSize(star.name)}><button title={`Open ${star.name}`} onClick={() => go({ name: "artist", id: star.id })}>{star.name}</button></h1>
        <p key={`${star.id}-why`}>{whyOf(star)}</p>
        <div className="mq-row">
          <button className="btn primary" disabled={!songs.length} onClick={() => playList(songs, 0, { radio: true })}><IPlay size={18} /> Play</button>
          <button className="mq-round" title="Shuffle" aria-label={`Shuffle ${star.name}`} disabled={!songs.length} onClick={() => playList(songs, Math.floor(Math.random() * songs.length), { shuffle: true, radio: true })}><IShuffle size={20} /></button>
          <button className="mq-round" title="Radio" aria-label={`Radio from ${star.name}`} disabled={!songs.length} onClick={() => usePlayer.getState().playTrack(songs[0])}><IRadio size={20} /></button>
          {stars.length > 1 && (
            <div className="mq-pick" role="group" aria-label="Pick an artist">
              {stars.map((s) => (
                <button key={s.id} className={s === star ? "on" : ""} aria-pressed={s === star} title={s.name} aria-label={s.name} onClick={() => show(s)}>
                  <Art small round src={picOf(s)} />
                  <svg viewBox="0 0 54 54" aria-hidden="true">
                    <circle cx="27" cy="27" r="25" />
                    {slides && s === star && <circle className="clock" pathLength={1} cx="27" cy="27" r="25" onAnimationEnd={() => void onward()} />}
                  </svg>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
