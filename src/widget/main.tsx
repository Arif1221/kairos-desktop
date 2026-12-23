// The small player on the desktop. It shows what the app tells it and sends clicks back.

import { emitTo, listen } from "@tauri-apps/api/event";
import { StrictMode, useEffect, useRef, useState, type PointerEvent } from "react";
import { createRoot } from "react-dom/client";
import { inTauri } from "../lib/inTauri";
import { time } from "../lib/format";
import { IClose, IExpand, IHeart, IHeartFill, IMusic, INext, IPause, IPlay, IPrev } from "../ui/icons";
import { PetArt } from "../ui/petArt";
import { act, dance, puff, stand, TRICKS } from "../ui/petMoves";
import { BEAT, COMMAND, PLACE, STATE, type Command, type WidgetState } from "./messages";
import "@fontsource-variable/urbanist";
import "../pets.css";
import "./widget.css";

const send = (c: Command) => void (inTauri && emitTo("main", COMMAND, c).catch(() => undefined));
const START: WidgetState = { song: null, playing: false, position: 0, duration: 0, top: true, pet: "off", still: false, look: { cover: "none", shade: "0", fill: "255 255 255" } };

function Bar({ s }: { s: WidgetState }) {
  const [now, setNow] = useState(s.position);
  const [drag, setDrag] = useState<number | null>(null);
  useEffect(() => {
    setNow(s.position);
    if (!s.playing) return;
    const from = performance.now();
    const t = setInterval(() => !document.hidden && setNow(s.position + (performance.now() - from) / 1000), 500);
    return () => clearInterval(t);
  }, [s.position, s.playing, s.song?.title]);
  const at = Math.min(drag ?? now, s.duration || 0);
  const point = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * s.duration;
  };
  const jump = (to: number) => {
    setNow(to);
    send({ do: "seek", to });
  };
  return (
    <div className="w-seek">
      <span>{time(at)}</span>
      <div
        className="w-line" role="slider" tabIndex={0} aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(s.duration)} aria-valuenow={Math.round(at)} aria-valuetext={time(at)}
        style={{ ["--done" as string]: s.duration ? at / s.duration : 0 }}
        onPointerDown={(e) => s.duration && (e.currentTarget.setPointerCapture(e.pointerId), setDrag(point(e)))}
        onPointerMove={(e) => drag !== null && setDrag(point(e))}
        onPointerUp={(e) => drag !== null && (jump(point(e)), setDrag(null))}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 5 : e.key === "ArrowLeft" ? -5 : 0;
          if (by) jump(Math.min(s.duration, Math.max(0, now + by)));
        }}
      />
      <span>{time(s.duration)}</span>
    </div>
  );
}

function Pet({ s }: { s: WidgetState }) {
  const body = useRef<HTMLButtonElement>(null);
  const { pet, playing, still } = s;
  useEffect(() => {
    if (!playing || still || pet === "off") return;
    let [n, last] = [0, 0];
    const step = () => {
      if (!body.current || document.hidden) return;
      last = performance.now();
      dance(body.current, ++n, pet);
      if (n % 4 === 0) puff(body.current, "♪");
    };
    const heard = inTauri ? listen(BEAT, step) : undefined;
    const t = setInterval(() => performance.now() - last > 600 && step(), 640);
    const el = body.current;
    return () => {
      clearInterval(t);
      stand(el, 500);
      void heard?.then((off) => off());
    };
  }, [playing, still, pet]);
  if (pet === "off") return null;
  return (
    <span className={`pet ${playing ? "listening" : ""}`}>
      <button ref={body} className="pet-body" aria-label="Your pet" onClick={() => !still && act(body.current, TRICKS[Math.floor(Math.random() * TRICKS.length)])}>
        <PetArt pet={pet} />
      </button>
    </span>
  );
}

export function Widget({ first = START }: { first?: WidgetState }) {
  const [s, setS] = useState(first);
  useEffect(() => {
    if (!inTauri) return;
    const offs = [
      listen<Partial<WidgetState>>(STATE, ({ payload }) => setS((old) => ({ ...old, ...payload }))),
      listen<{ x: number; y: number }>("tauri://move", ({ payload: { x, y } }) => localStorage.setItem(PLACE, JSON.stringify([x, y]))),
    ];
    void offs[0].then(() => send({ do: "hello" }));
    return () => offs.forEach((o) => void o.then((off) => off()));
  }, []);
  const { song, playing, look } = s;
  return (
    <main className={`card ${s.pet === "off" ? "" : "has-pet"}`} style={{ ["--cover" as string]: look.cover || "none", ["--shade" as string]: look.shade || 0, ["--accent-fill" as string]: look.fill || "255 255 255" }} data-tauri-drag-region onContextMenu={(e) => e.preventDefault()}>
      <button className="w-cover" title="Open Kairos" onClick={() => send({ do: "open" })}>
        {song?.thumb ? <img key={song.thumb} src={song.thumb} alt="" draggable={false} referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} /> : <IMusic size={30} />}
      </button>
      <div className="w-main" data-tauri-drag-region>
        <div className="w-title" data-tauri-drag-region title={song?.title}>{song?.title ?? "Nothing playing"}</div>
        <div className="w-artists" data-tauri-drag-region>{song?.artists ?? "Pick a song in Kairos"}</div>
        <div className="w-buttons" data-tauri-drag-region>
          <button title="Previous" disabled={!song} onClick={() => send({ do: "prev" })}><IPrev size={18} /></button>
          <button className="w-play" title={playing ? "Pause" : "Play"} disabled={!song} onClick={() => send({ do: "toggle" })}>{playing ? <IPause size={18} /> : <IPlay size={18} />}</button>
          <button title="Next" disabled={!song} onClick={() => send({ do: "next" })}><INext size={18} /></button>
          <button title={song?.liked ? "Remove from Liked songs" : "Add to Liked songs"} aria-pressed={!!song?.liked} disabled={!song} onClick={() => send({ do: "like" })}>{song?.liked ? <IHeartFill size={16} /> : <IHeart size={16} />}</button>
        </div>
        <Bar s={s} />
      </div>
      <Pet s={s} />
      <div className="w-tools">
        <button title={s.top ? "Stop keeping on top" : "Keep on top"} aria-pressed={s.top} onClick={() => send({ do: "top" })}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill={s.top ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8l-1 7 4 4H5l4-4zM12 14v7" /></svg>
        </button>
        <button title="Open Kairos" onClick={() => send({ do: "open" })}><IExpand size={12} /></button>
        <button title="Close the widget" onClick={() => send({ do: "close" })}><IClose size={12} /></button>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Widget /></StrictMode>);
