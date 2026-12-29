// The top of Home, a listening room on the live background: what kind of day it is, the sleeve of an artist you play a lot,
// records to put on, your listening in numbers, and a crate with what you played last.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { lastWeek, stats, usualDay } from "../library/insights";
import { useLibrary } from "../library/store";
import { loadPicture, picture } from "../lib/picture";
import { usePlayer } from "../player/store";
import { isBlank } from "../theme/accent";
import { motionOf, useSettings } from "../theme/settings";
import type { ArtistPage, Track } from "../yt/types";
import { Art, trackMenu, useMenu } from "./common";
import { IPlay } from "./icons";
import { cut, useColoursOf, Wide } from "./marquee";
import { useNav } from "./nav";

export type Star = { name: string; id: string; songs: Track[]; page?: ArtistPage };
export type Start = { label: string; note?: string; thumb?: string; icon?: ReactNode; go: () => void };

/** How far today is on the way to a usual day, as a waveform that fills, and a button that starts music for you. */
export function Today({ play }: { play?: () => void }) {
  const { plays, known } = useLibrary();
  const today = lastWeek(plays, known).today;
  const usual = usualDay(plays, known);
  return (
    <section className="hm-today" aria-label="Today">
      {play && <button className="hm-go" title="Play music for you" aria-label="Play music for you" onClick={play}><IPlay size={24} /></button>}
      <div>
        <p><b>{today} min</b> today{usual > 0 && (today < usual ? `, usually ${usual}` : ", more than usual")}</p>
        <div className="hm-wave" aria-hidden="true"><i style={{ width: `${usual ? Math.min(100, (today / usual) * 100) : 0}%` }} /></div>
      </div>
    </section>
  );
}

/** Records with your own covers on them. They turn while you point at them. */
export const Starts = ({ list }: { list: Start[] }) => (
  <div className="hm-starts">
    {list.map((s) => <button key={s.label} onClick={s.go}><span className="hm-disc">{s.icon ? <i>{s.icon}</i> : <Art small round src={s.thumb} />}</span><span className="ellipsis">{s.label}</span>{s.note && <small>{s.note}</small>}</button>)}
  </div>
);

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
  return <>{layers.map((l, i) => <div key={`${l.id}${l.src}`} className={`mq-slide ${i ? "in" : ""}`}><Wide src={l.src} of={PART} /></div>)}</>;
}
const PART = { w: 0.25, h: 0.42 };

/** Loaded, or given up on: then the picture can change without a gap. */
const loaded = (src: string | undefined) => loadPicture(src && cut(src, PART), 5000);

/** "It's an Adele kind of evening." Without its "The", as the sentence has an article of its own. */
const plain = (name: string) => name.replace(/^the\s+/i, "") || name;

/**
 * What kind of day it is by an artist you play a lot, and their sleeve with the record half out of it: it turns while they
 * play. The small pictures change who, and it goes on by itself: the ring around the small picture is the clock, a CSS
 * animation, so what pauses it is all in home.css. With "No motion" it never starts.
 */
export function Room({ stars, part, children }: { stars: Star[]; part: string; children: ReactNode }) {
  const [at, setAt] = useState(lastStar);
  const plays = useLibrary((s) => s.plays);
  const known = useLibrary((s) => s.known);
  const star = stars.find((s) => s.id === at) ?? stars[0] as Star | undefined;
  // An artist without a picture of their own shows the cover of a song.
  const [blank, setBlank] = useState<string[]>([]);
  useEffect(() => {
    for (const { page } of stars) if (page?.thumb) void isBlank(picture(page.thumb, 60)!).then((yes) => yes && setBlank((b) => [...b, page.thumb!]));
  }, [stars]);
  const picOf = (s: Star | undefined) => (s?.page?.thumb && !blank.includes(s.page.thumb) ? s.page.thumb : s?.songs[0]?.thumb);
  const pic = picOf(star);
  const moves = useSettings((s) => motionOf(s) !== "off");
  const slides = useSettings((s) => s.slides) && moves && stars.length > 1;
  const show = (s: Star) => setAt((lastStar = s.id));
  const shown = useRef<string>(undefined);
  shown.current = star?.id;
  const following = star && stars[(stars.indexOf(star) + 1) % stars.length];
  const nextPic = slides ? picOf(following) : undefined;
  useEffect(() => void loaded(nextPic), [nextPic]); // ready before its turn
  const onward = async () => {
    const from = shown.current;
    await loaded(nextPic);
    if (document.hidden) await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
    if (following && shown.current === from) show(following); // not if you picked one meanwhile
  };
  useColoursOf(pic);
  const all = useMemo(() => plays.filter((p) => known[p.id]?.artists.some((a) => a.id === star?.id)).length, [plays, known, star?.id]);
  const go = useNav((s) => s.go);
  const on = usePlayer((s) => s.playing && !!star && !!s.queue[s.index]?.artists.some((a) => a.id === star.id));
  const date = <p className="hm-date">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>;
  if (!star) return <div className="hm-top"><div className="hm-left">{date}<h1>Good {part}</h1>{children}</div></div>;
  const name = plain(star.name);
  const songs = star.page?.topSongs.length ? star.page.topSongs : star.songs;
  const open = () => go({ name: "artist", id: star.id });
  return (
    <div className="hm-top">
      <div className="hm-left">
        {date}
        <h1 className={name.length > 30 ? "xs" : name.length > 15 ? "sm" : ""}>It's {/^[aeiou]/i.test(name) ? "an" : "a"} <button key={star.id} title={`Open ${star.name}`} onClick={open}>{name}</button> kind of {part}</h1>
        {children}
      </div>
      <section className="hm-room" aria-label={star.name}>
        <div className={`hm-out ${on && moves ? "on" : ""}`} key={star.id}><span className="hm-disc"><Art small round src={pic} size={120} /></span></div>
        <button className="hm-sleeve" title={`Open ${star.name}`} aria-label={`Open ${star.name}`} onClick={open}><Slides id={star.id} src={pic} /></button>
        {all >= 10 && <span className="hm-sticker" key={`${star.id}-n`}><b>{all}</b>plays</span>}
        <button className="hm-go" title={`Play ${star.name}`} aria-label={`Play ${star.name}`} disabled={!songs.length} onClick={() => usePlayer.getState().playList(songs, 0, { radio: true })}><IPlay size={20} /></button>
        <div className="hm-who">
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
        </div>
      </section>
    </div>
  );
}

/** Where a sleeve stands when it is `d` places from the one in front. In between counts too: that is what makes it one movement. */
export function pose(d: number, sway: number) {
  const near = Math.max(0, 1 - Math.abs(d)), front = near * near * (3 - 2 * near);
  const out = Math.max(0, (front - 0.6) / 0.4); // the record waits until its sleeve has nearly turned
  const x = d <= 0 ? Math.max(d, -1) * 6 : d < 1 ? d * 34 : Math.max(4, 43 - 9 * d);
  const lean = (d < 0 ? 46 : 34) * (1 - front) + sway * Math.exp(-Math.abs(d) / 2.5);
  return {
    sleeve: `perspective(900px) translate(${x}px, ${-14 * front}px) rotateY(${lean}deg) scale(${0.93 + 0.09 * front})`,
    record: `translate(${x + 32 * out}px, ${-14 * front}px) rotate(${out * 150}deg) scale(0.96)`,
    out: out > 0,
  };
}

/** Flicks through the crate to `on` like a hand would: the sleeves have weight, and lean along with the speed. */
function useFlick(on: number, tracks: Track[]) {
  const box = useRef<HTMLDivElement>(null);
  const at = useRef({ p: Math.min(7, tracks.length - 1), v: 0, first: true }); // it begins further back and comes to the newest
  const still = useSettings((s) => motionOf(s) === "off") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  useLayoutEffect(() => {
    const s = at.current, sleeves = [...box.current!.children] as HTMLElement[];
    const draw = () => sleeves.forEach((el, i) => {
      const [record, sleeve] = el.children as unknown as HTMLElement[];
      const to = pose(i - s.p, Math.max(-18, Math.min(18, s.v * 1.3)));
      sleeve.style.transform = to.sleeve;
      record.style.transform = to.record;
      record.style.opacity = to.out ? "1" : "0";
      el.style.zIndex = i === Math.round(s.p) ? "1" : "";
    });
    if (still) Object.assign(s, { p: on, v: 0 });
    draw();
    let raf = 0, last = 0;
    const step = (now: number) => {
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.008);
      last = now;
      for (let k = 0; k < 4; k++) {
        s.v += ((on - s.p) * 170 - s.v * 21) * (dt / 4);
        s.p += s.v * (dt / 4);
      }
      if (Math.abs(on - s.p) < 0.002 && Math.abs(s.v) < 0.02) return Object.assign(s, { p: on, v: 0 }), draw();
      draw();
      raf = requestAnimationFrame(step);
    };
    const wait = setTimeout(() => {
      s.first = false;
      if (s.p !== on) raf = requestAnimationFrame(step);
    }, s.first && !still ? 380 : 0); // once they have risen
    return () => (clearTimeout(wait), cancelAnimationFrame(raf));
  }, [on, tracks, still]);
  return box;
}

/** What you played last, standing in a crate. Move over the sleeves to flick through them. */
export function Crate({ tracks }: { tracks: Track[] }) {
  const [at, setAt] = useState(0);
  const on = Math.min(at, tracks.length - 1), now = tracks[on];
  const box = useFlick(on, tracks);
  const play = (t: Track) => usePlayer.getState().playTrack(t);
  return (
    <section className="hm-crate" aria-label="Played last">
      <div ref={box} onContextMenu={(e) => useMenu.getState().show(e, trackMenu(now))}>
        {tracks.map((t, i) => (
          <button key={t.id} style={{ "--i": i } as CSSProperties} aria-label={`${t.title}, ${t.artists.map((a) => a.name).join(", ")}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => play(t)}><i /><Art src={t.thumb} /></button>
        ))}
      </div>
      <p className="ellipsis"><span key={now.id}><b>{now.title}</b> {now.artists.map((a) => a.name).join(", ")}</span></p>
    </section>
  );
}

/** The hours of a day around a clock, midnight at the top, longer the more you listened. */
export const Clock = ({ hours }: { hours: number[] }) => {
  const max = Math.max(1, ...hours), now = new Date().getHours();
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      {hours.map((n, h) => <g key={h} transform={`rotate(${h * 15})`}><path d="M0 -17V-46" />{n > 0 && <path className={h === now ? "now" : "on"} d={`M0 -17V${-20 - (n / max) * 26}`} />}</g>)}
      <circle r="4" />
    </svg>
  );
};
export const hourName = (h: number) => new Date(2026, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });

/** Your last seven days in one line. It opens your stats. */
export function Summary() {
  const { plays, known } = useLibrary();
  const go = useNav((s) => s.go);
  const { minutes, hours, days } = lastWeek(plays, known);
  const most = Math.max(1, ...days.map((d) => d.plays));
  const run = stats(plays, known).streak;
  return (
    <button className="hm-sum" title="All your stats" onClick={() => go({ name: "stats" })}>
      <Clock hours={hours} />
      <p><b>{minutes} min</b><small>this week</small></p>
      {minutes > 0 && <p><b>{hourName(hours.indexOf(Math.max(...hours)))}</b><small>your usual hour</small></p>}
      {run > 1 && <p><b>{run} days</b><small>in a row</small></p>}
      <span aria-hidden="true">{days.map((d) => <i key={d.at} className={d.plays ? "on" : ""}><s style={{ scale: d.plays ? 0.5 + (d.plays / most) * 0.5 : 0.3 }} />{new Date(d.at).toLocaleDateString(undefined, { weekday: "narrow" })}</i>)}</span>
    </button>
  );
}
