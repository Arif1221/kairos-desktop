// My devices, in the Listen together panel: this PC and your phones, drawn. A tap on one moves the music there. While a phone plays,
// its player and its queue are here too.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { time } from "../lib/format";
import { inTauri } from "../lib/inTauri";
import { restoreList, useDeleted } from "../player/inStep";
import { fetchFrom, keepInStep, pair, phonePos, sendTo, stopPairing, tell, unpair, useDevices, useRemote, useSteps, type Device as Paired, type Phone } from "../player/remote";
import { usePlayer } from "../player/store";
import { Art, Grip } from "./common";
import { Toggle } from "./controls";
import { IClose, IHeart, IHeartFill, IMusic, INext, IPause, IPlay, IPlus, IPrev, IRepeat, IRepeatOne, IShuffle, IVolume } from "./icons";
import { useReorder } from "./reorder";
import { Code } from "./qr";
import { toast } from "./toast";

function Device({ kind, name, says, on, playing, art, onClick, title, onRemove }: { kind: "pc" | "phone" | "phone new"; name: string; says: string; on: boolean; playing?: boolean; art?: ReactNode; onClick?: () => void; title: string; onRemove?: () => void }) {
  return (
    <div className={`dv-one ${on ? "on" : ""}`}>
      <button onClick={onClick} disabled={!onClick} title={title}>
        <span className={`dv-pic ${kind}`} aria-hidden="true"><span>{art}{playing && <span className="eq"><i /><i /><i /></span>}</span></span>
        <span><b>{name}</b><small className="ellipsis">{says}</small></span>
      </button>
      {onRemove && <button className="icon-btn dv-off" title={`Remove ${name}`} aria-label={`Remove ${name}`} onClick={onRemove}><IClose size={14} /></button>}
    </div>
  );
}

/** Draws again every so often. */
function useTick(ms: number, on = true) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => tick((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms, on]);
}

/** A bar you drag: it stays where you put it until the phone has answered. */
function Bar({ label, value, most, whileMoving, onSet }: { label: string; value: number; most: number; whileMoving?: boolean; onSet: (v: number) => void }) {
  const [mine, setMine] = useState<number | null>(null);
  const t = useRef(0), sent = useRef(0);
  const shown = Math.min(mine ?? value, most);
  const done = () => { clearTimeout(t.current); t.current = window.setTimeout(() => setMine(null), 900); };
  return <input type="range" aria-label={label} min={0} max={most} step="any" value={shown} style={{ ["--pct" as string]: `${most ? (shown / most) * 100 : 0}%` }}
    onChange={(e) => {
      const v = Number(e.target.value);
      setMine(v);
      if (whileMoving && Date.now() - sent.current > 80) { sent.current = Date.now(); onSet(v); }
    }}
    onPointerUp={(e) => { onSet(Number(e.currentTarget.value)); done(); }} onKeyUp={(e) => { onSet(Number(e.currentTarget.value)); done(); }} />;
}

/** What plays on a phone, and its queue. */
function PhonePlayer({ d, p }: { d: Paired; p: Phone }) {
  useTick(500, p.on);
  const pos = phonePos(p), dur = p.dur ?? 0, index = p.index ?? 0;
  const next = p.queue.slice(Math.max(0, index - p.from + 1)), first = Math.max(index + 1, p.from);
  const idOf = (i: number) => p.queue[i - p.from]?.id ?? "";
  const move = (from: number, to: number) => to >= first && to < p.from + p.queue.length && tell(d, { do: "move", from, to, id: idOf(from) });
  const { handle, mark } = useReorder(move);
  const Repeat = p.rep === "one" ? IRepeatOne : IRepeat;
  return <>
    <div className="ph-now">
      <div className="ph-head"><span>Playing on {d.name}</span><button className="ph-here" onClick={() => fetchFrom(d)}>Move here</button></div>
      <div className="ph-song">
        <span className="dv-pic phone" aria-hidden="true"><span>{p.art ? <Art src={p.art} /> : <IMusic size={20} />}</span></span>
        <div>
          <b className="ellipsis" title={p.title}>{p.title}</b>
          <small className="ellipsis">{p.artist}</small>
          {dur > 0 && <><Bar label="Place in the song" value={pos} most={dur} onSet={(v) => tell(d, { do: "seek", pos: Math.round(v) })} />
            <span className="ph-times"><i>{time(pos / 1000)}</i><i>-{time((dur - pos) / 1000)}</i></span></>}
        </div>
        {p.id && <button className={`icon-btn ${p.liked ? "on" : ""}`} title={p.liked ? "Unlike" : "Like"} aria-label={p.liked ? "Unlike" : "Like"} onClick={() => tell(d, { do: "like", id: p.id, on: !p.liked })}>{p.liked ? <IHeartFill size={18} /> : <IHeart size={18} />}</button>}
      </div>
      <div className="ph-keys">
        <button className={`icon-btn ${p.shuf ? "on" : ""}`} title="Shuffle" aria-label="Shuffle" aria-pressed={!!p.shuf} onClick={() => tell(d, { do: "shuffle", on: !p.shuf })}><IShuffle size={20} /></button>
        <button className="icon-btn" title="Previous" aria-label="Previous" onClick={() => tell(d, { do: "prev" })}><IPrev size={22} /></button>
        <button className="ph-play" title={p.on ? "Pause" : "Play"} aria-label={p.on ? "Pause" : "Play"} onClick={() => tell(d, { do: "play", on: !p.on })}>{p.on ? <IPause size={24} /> : <IPlay size={24} />}</button>
        <button className="icon-btn" title="Next" aria-label="Next" onClick={() => tell(d, { do: "next" })}><INext size={22} /></button>
        <button className={`icon-btn ${p.rep && p.rep !== "off" ? "on" : ""}`} title="Repeat" aria-label={`Repeat: ${p.rep ?? "off"}`} onClick={() => tell(d, { do: "repeat", to: p.rep === "off" || !p.rep ? "all" : p.rep === "all" ? "one" : "off" })}><Repeat size={20} /></button>
      </div>
      {p.vol !== undefined && <label className="ph-vol"><IVolume size={17} /><Bar label={`Volume of ${d.name}`} value={p.vol} most={1} whileMoving onSet={(v) => tell(d, { do: "volume", to: v })} /></label>}
    </div>
    {next.length > 0 && <div className="part wide"><b>Up next on the phone</b>
      <div className="ph-queue" data-list>
        {next.slice(0, 60).map((t, k) => {
          const i = first + k;
          return <div key={i} data-row={i} className={`qrow ${mark(i)}`}>
            <button className="ph-row" title={`Play ${t.title}`} onClick={() => tell(d, { do: "at", index: i })}><Art small src={t.thumb} /><span><b className="ellipsis">{t.title}</b><small className="ellipsis">{t.artists[0]?.name}</small></span></button>
            <span className="qrow-tools"><button className="icon-btn" title="Remove from the phone's queue" aria-label={`Remove ${t.title}`} onClick={() => tell(d, { do: "drop", index: i, id: t.id })}><IClose size={15} /></button>{!p.shuf && <Grip {...handle(i)} />}</span>
          </div>;
        })}
      </div>
    </div>}
  </>;
}

const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? "just now" : m < 60 ? `${m} ${m === 1 ? "minute" : "minutes"} ago` : m < 1440 ? `${Math.round(m / 60)} ${Math.round(m / 60) === 1 ? "hour" : "hours"} ago` : `${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? "day" : "days"} ago`; };
/** Playlists and likes, kept the same on both or not. */
function Step({ d, p }: { d: Paired; p?: Phone }) {
  useTick(30_000);
  const old = !!p && !p.can.includes("step"), now = useSteps((s) => s[d.room]), failed = !!d.step && !old && now === "failed";
  const last = d.stepAt ? `The same on both, ${ago(d.stepAt)}` : "";
  return <><Toggle title={`Same playlists and favourites as ${d.name}`} on={!!d.step} disabled={old} onChange={(on) => keepInStep(d, on)}
    note={old ? `Update Kairos on ${d.name} for this` : !d.step ? "The first time nothing is removed, only added. After that, a change on one shows on the other." : failed ? `Comparing didn't work, and nothing was removed.${last ? ` Last time: ${ago(d.stepAt!)}.` : ""}` : now === "busy" ? "Comparing them now" : last || (p ? "Comparing them now" : "As soon as the phone is here")} />
    {failed && p && <button className="btn sm" onClick={() => keepInStep(d, true)}>Try again</button>}</>;
}
function Deleted() {
  const lists = useDeleted((s) => s.lists);
  return lists.length ? <div className="part wide"><b>Deleted playlists</b>
    {lists.slice(0, 5).map((l) => <div key={l.id} className="ph-gone"><span><b className="ellipsis">{l.name}</b><small>Deleted {ago(l.gone)}</small></span><button className="btn" onClick={() => void restoreList(l.id).then(() => toast(`“${l.name}” is back`))}>Restore</button></div>)}
  </div> : null;
}

export function DevicesPanel() {
  const { paired } = useDevices();
  const { here, code, trouble } = useRemote();
  const song = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  useEffect(() => stopPairing, []); // the code dies with the panel
  if (code) return (
    <div className="board-page qr">
      <Code text={code} />
      <span className="qr-wait" role="status">Waiting for your phone</span>
      <p className="fine">Point your phone's camera at it. Or in Kairos on the phone, open <b>My devices</b> from the menu and scan it there. Both on the same Wi-Fi.</p>
      <div className="tg-row">
        <button className="btn" onClick={() => void navigator.clipboard.writeText(code).then(() => toast("Link copied. Open it on your phone, and keep it to yourself."), () => toast("Couldn't copy the link"))}>Copy the link</button>
        <button className="btn" onClick={stopPairing}>Cancel</button>
      </div>
    </div>
  );
  const away = paired.find((d) => here[d.room]?.on); // the phone that has the music
  // The one to show a player for: also when it is paused, as long as nothing plays here.
  const shown = [away, ...(playing ? [] : paired)].find((d) => d && here[d.room]?.title && here[d.room].can.includes("steer"));
  return (
    <div className="board-page">
      {shown && <PhonePlayer d={shown} p={here[shown.room]} />}
      <div className="dv">
        <Device kind="pc" name="This PC" says={playing && song ? song.title : away ? "Bring it here" : song ? "Paused" : "Ready"} on={playing || !away} playing={playing}
          art={song && !away ? <Art src={song.thumb} /> : <IMusic size={24} />} title={away ? `Bring the music here from ${away.name}` : "This PC"} onClick={away && (() => fetchFrom(away))} />
        {paired.map((d) => {
          const p = here[d.room];
          return <Device key={d.room} kind="phone" name={d.name} says={!p ? "Open Kairos on it" : p.on ? p.title || "Playing" : song ? "Play here" : "Connected"} on={!!p?.on} playing={p?.on}
            art={p?.art ? <Art src={p.art} /> : <IMusic size={20} />} title={p ? `Move the music to ${d.name}` : `${d.name} isn't connected`} onClick={p && song && !p.on ? () => sendTo(d) : undefined} onRemove={() => unpair(d)} />;
        })}
        {paired.length < 2 && <Device kind="phone new" name={paired.length ? "Another" : "Your phone"} says="Add it" on={!paired.length} art={<IPlus size={22} />} title="Pair a phone" onClick={inTauri ? () => void pair() : undefined} />}
      </div>
      <p className="fine">{paired.length ? "Tap a device and the music goes there, at the same second. Your phone also works as a remote: queue, volume, and any song you pick." : "Pair your phone once and it becomes a remote for this PC, and the music can move between the two. It stays on your own Wi-Fi, encrypted, without an account."}</p>
      {paired.map((d) => <Step key={d.room} d={d} p={here[d.room]} />)}
      {paired.some((d) => d.step) && <Deleted />}
      {trouble && <p className="fine" role="alert">{trouble}</p>}
      {!paired.length && <button className="btn primary" disabled={!inTauri} onClick={() => void pair()}>Pair your phone</button>}
    </div>
  );
}
