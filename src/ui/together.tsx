// The Listen together panel: start a room or join one, and what's going on in it.

import { useState } from "react";
import { create } from "zustand";
import { hostRoom, joinRoom, leaveRoom, letFriends, useTogether } from "../player/together";
import { usePlayer } from "../player/store";
import { Toggle } from "./controls";
import { Art } from "./common";
import { IPeople, IPlus } from "./icons";
import { together, type Person } from "../lib/profile";
import { Face } from "./faces";
import { Code } from "./qr";
import { toast } from "./toast";

const friendsAre = (n: number) => (n === 1 ? "1 friend" : `${n} friends`);
const copy = (invite: string) => navigator.clipboard.writeText(invite).then(() => toast("Link copied. Send it to a friend."), () => toast("Couldn't copy the link"));

/** A friend's link that opened Kairos, until you answer it. */
export const useAsked = create(() => ({ link: "" }));
const answer = (join: boolean) => (join && joinRoom(useAsked.getState().link), useAsked.setState({ link: "" }));

/** A place beside the record: a friend with their name, how many more there are, or a free one. */
const Seat = ({ who, more = 0 }: { who?: Person; more?: number }) => (
  <span className={`tg-seat ${who ? "face-in" : ""}`}>{more ? <b>+{more}</b> : who ? <><Face who={who} size={56} /><small className="ellipsis">{who.name || "A friend"}</small></> : <IPlus size={18} />}</span>
);

/** In a word or two, for under the button; "" when it's off. */
export function useTogetherOn(): string {
  const { mode, friends, status } = useTogether();
  return mode === "off" ? "" : mode === "guest" ? (status === "live" ? "Following" : status === "connecting" || status === "reconnecting" ? "Joining" : "Waiting") : friends ? friendsAre(friends) : "Waiting";
}

const SAYS = { connecting: "Finding the room…", live: "You hear the same second of it", reconnecting: "The line dropped. Coming back…", away: "The host seems to be away", file: "The host is playing a file of their own", stuck: "This one doesn't play here. The next one may." };

export function TogetherPanel() {
  const asked = useAsked((a) => a.link);
  const { mode, status, invite, friends, control, people, me } = useTogether();
  const song = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const [scan, setScan] = useState(false);
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const join = () => (joinRoom(text) ? setText("") : setWrong(true));
  const on = mode !== "off", host = mode === "host";
  // Who is here, by name, when the host's Kairos says so. You are always one of them.
  const named = on && people.some((p) => p.id === me) && people.length > 1;
  const others = people.filter((p) => p.id !== me), mine = people.find((p) => p.id === me);
  if (asked)
    return (
      <div className="board-page together" role="alertdialog" aria-label="Join your friend?">
        <div className="part"><b>Join your friend?</b><p className="fine">What plays here gives way to what they play.</p></div>
        <div className="tg-row"><button className="btn primary" onClick={() => answer(true)}>Join</button><button className="btn" onClick={() => answer(false)}>Not now</button></div>
      </div>
    );
  return (
    <div className="board-page together">
      {host && scan ? <Code text={invite.slice(invite.indexOf("kairos-together:"))} /> : <div className={`tg-stage ${on ? "on" : ""} ${playing ? "" : "still"}`}>
        {named ? <Seat who={others[0]} /> : <span className="tg-seat">{friends > 1 || (mode === "guest" && friends) ? <IPeople size={20} /> : <IPlus size={18} />}</span>}
        <span className="hm-disc" aria-hidden="true">{song ? <Art src={song.thumb} round /> : <i><IPeople size={26} /></i>}</span>
        {named ? <Seat who={others[1]} more={others.length > 2 ? others.length - 1 : 0} /> : <span className={`tg-seat ${mode === "guest" || friends ? "in" : ""}`}>{friends > 1 ? <b>{friends}</b> : <IPeople size={20} />}</span>}
        {named && mine && <span className="tg-you"><Face who={mine} size={54} /></span>}
        <div role="status">
          <b className="ellipsis">{!on ? "One song, everywhere" : named ? together(people, me) : host ? (friends ? `${friendsAre(friends)} listening` : "Your room is open") : status === "live" ? song?.title : "Listening together"}</b>
          <span>{!on ? "Friends hear what you play, at the same moment" : named && (host || status === "live") ? "All on the same second" : host ? (friends ? "They hear the same second of it" : "Waiting for the first friend") : SAYS[status]}</span>
        </div>
      </div>}
      {!on && <>
        <button className="btn primary" onClick={copyNew}>Start a room</button>
        <div className="part">
          <b>Join a friend</b>
          <form className="tg-join" onSubmit={(e) => (e.preventDefault(), join())}>
            <input value={text} aria-label="Their link" aria-invalid={wrong} placeholder="Paste their link" spellCheck={false} onChange={(e) => (setText(e.target.value), setWrong(false))} />
            <button className="btn" disabled={!text.trim()}>Join</button>
          </form>
          {wrong && <p className="fine" role="alert">That isn't an invite. Copy the whole message your friend sent.</p>}
        </div>
        <p className="fine">Also works with Kairos on Android. No account: messages are encrypted and go through ntfy.sh, a free public relay, only while you listen together.</p>
      </>}
      {host && <>
        <button className="tg-link" title="Copy the link" onClick={() => void copy(invite)}><span className="ellipsis">{invite.slice(invite.indexOf("https://"))}</span></button>
        <Toggle title="Friends can control" note="Play, pause, seek and skip" on={control} onChange={letFriends} />
        <div className="tg-row"><button className="btn primary" onClick={() => void copy(invite)}>Copy the link</button><button className="btn" aria-pressed={scan} onClick={() => setScan(!scan)}>{scan ? "Hide code" : "Show code"}</button><button className="btn" onClick={leaveRoom}>Stop</button></div>
      </>}
      {mode === "guest" && <>
        <p className="fine">{control ? "Play, pause, seek and skip count for everyone." : "The host is controlling the music."} Picking another song takes you out.</p>
        <div className="tg-row"><button className="btn" onClick={leaveRoom}>Leave</button></div>
      </>}
    </div>
  );
}

function copyNew() {
  const invite = hostRoom();
  if (useTogether.getState().mode === "host") void copy(invite);
}
