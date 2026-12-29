// My devices, in the Listen together panel: this PC and your phones, drawn. A tap on one moves the music there.

import { useEffect, type ReactNode } from "react";
import { inTauri } from "../lib/inTauri";
import { fetchFrom, pair, sendTo, stopPairing, unpair, useDevices, useRemote } from "../player/remote";
import { usePlayer } from "../player/store";
import { Art } from "./common";
import { IClose, IMusic, IPlus } from "./icons";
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
  return (
    <div className="board-page">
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
      {trouble && <p className="fine" role="alert">{trouble}</p>}
      {!paired.length && <button className="btn primary" disabled={!inTauri} onClick={() => void pair()}>Pair your phone</button>}
    </div>
  );
}
