// What Kairos shows when there is nothing to show, or when something didn't work: each says what happened and offers the next step.

import { useState, type ReactNode } from "react";
import { usePlayer } from "../player/store";
import { goOnSimilar, isHere, next, startSomething, tryAgain } from "../player/engine";
import { useLibrary } from "../library/store";
import { useOffline } from "../library/offline";
import { cutOff, useCutOff } from "../lib/online";
import { blockText, endRest, isBlock, useRest } from "../lib/rest";
import { nextThat, TROUBLES } from "../lib/trouble";
import { useSettings } from "../theme/settings";
import { useNav } from "./nav";
import { Art, Artists } from "./common";
import { Scene, SceneView, useSceneOf } from "./scene";
import { IDisc, IMicOff, IMusic, IQueue, IRadio, IWarn, IWifiOff } from "./icons";

type Icon = (p: { size?: number }) => ReactNode;

/** An icon, what's going on, and what you can do about it. */
export function Empty({ icon: I = IMusic, title, text, children, small }: { icon?: Icon; title: string; text?: ReactNode; children?: ReactNode; small?: boolean }) {
  return (
    <div className={`empty ${small ? "small" : ""}`}>
      <span className="empty-icon" aria-hidden="true"><I size={small ? 22 : 30} /></span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children && <div className="empty-acts">{children}</div>}
    </div>
  );
}

const openDownloads = () => (usePlayer.getState().patch({ nowOpen: false }), useNav.getState().go({ name: "downloads" }));
const goOnline = () => useSettings.getState().set({ offline: false });

/** A page that couldn't load: why, as far as that can be told, and a way on. */
export function Unreachable({ message, retry }: { message: string; retry?: () => void }) {
  const cut = useCutOff();
  const kept = useOffline((s) => Object.keys(s.saved).length);
  const [open, setOpen] = useState(false);
  const until = useRest((r) => r.until);
  const blocked = !!until || isBlock(message);
  const [title, text] =
    cut === "mode" ? ["Offline mode is on", "This page comes from YouTube Music. Turn Offline mode off to open it."]
    : cut ? ["No internet", "This page opens by itself when you're back online."]
    : blocked ? [TROUBLES.blocked.title, blockText(until)]
    : ["This page didn't load", "YouTube Music didn't answer. It's usually back in a moment."];
  return (
    <div className="page" role="alert">
      <Empty icon={cut ? IWifiOff : IWarn} title={title} text={text}>
        {cut === "mode" ? <button className="btn primary" onClick={goOnline}>Turn it off</button> : retry && <button className="btn primary" onClick={() => (endRest(), retry())}>Try again</button>}
        {(cut || blocked) && kept > 0 && <button className="btn" onClick={openDownloads}>Songs on this PC</button>}
        {!cut && <button className="btn ghost" aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>}
      </Empty>
      {open && <pre className="error-detail">{message}</pre>}
    </div>
  );
}

/** Why the song isn't playing, in the player. */
export function SongTrouble() {
  const trouble = usePlayer((s) => s.trouble);
  const more = usePlayer((s) => s.index < s.queue.length - 1 || s.repeat === "all");
  const here = usePlayer((s) => (s.trouble === "offline" || s.trouble === "mode" ? nextThat(s.queue, s.index, false, isHere) : -1));
  const until = useRest((r) => r.until);
  if (!trouble) return null;
  const { title, text } = trouble === "blocked" ? { ...TROUBLES.blocked, text: blockText(until) } : TROUBLES[trouble];
  const net = trouble === "offline" || trouble === "mode";
  return (
    <div className="np-trouble" role="alert">
      {net ? <IWifiOff size={22} /> : <IWarn size={22} />}
      <p><b>{title}</b> {text}</p>
      <span className="empty-acts">
        {trouble === "mode" ? <button className="btn sm" onClick={goOnline}>Turn it off</button> : <button className="btn sm" onClick={tryAgain}>Try again</button>}
        {net ? here > 0 && <button className="btn sm" onClick={() => usePlayer.getState().playAt(here)}>Play what's on this PC</button>
          : more && trouble !== "blocked" && <button className="btn sm" onClick={next}>Next song</button>}
      </span>
    </div>
  );
}

/** The end of the queue: what happens after the last song. */
export function QueueEnd() {
  const { finding, ended, repeat, radio } = usePlayer();
  const autoplay = useSettings((s) => s.autoplay);
  const cut = useCutOff();
  const left = usePlayer((s) => s.queue.length - 1 - s.index);
  const again = () => usePlayer.getState().playAt(0);
  if (finding) return <div className="queue-end"><i className="spinner" /> Finding similar songs…</div>;
  if (repeat === "one") return <div className="queue-end">This song repeats until you turn that off.</div>;
  if (repeat === "all") return <div className="queue-end">Then it starts again from the first song.</div>;
  if (!cut && (radio || autoplay) && !ended) return <div className="queue-end"><IRadio size={18} /> Similar songs join here before the queue runs out.</div>;
  if (left > 0) return <div className="queue-end">{cut ? "The queue ends here while you're offline." : "The queue ends here."}{!cut && <button className="link more-link" onClick={goOnSimilar}>Add similar songs</button>}</div>;
  return (
    <Empty small icon={IQueue} title={ended ? "That was the last song" : "Nothing after this song"} text={cut ? "Similar songs need the internet." : "Add songs from any page, or let Kairos go on with similar ones."}>
      {!cut && <button className="btn primary" onClick={goOnSimilar}>{ended ? "Play similar songs" : "Add similar songs"}</button>}
      <button className="btn" onClick={again}>Play again from the start</button>
    </Empty>
  );
}

/** The next song in one line. A click opens the queue. */
export function NextUp({ onClick }: { onClick: () => void }) {
  const after = usePlayer((s) => (s.repeat === "one" ? s.queue[s.index] : s.queue[s.index + 1] ?? (s.repeat === "all" ? s.queue[0] : undefined)));
  const finding = usePlayer((s) => s.finding);
  const cut = useCutOff();
  const waiting = useSettings((s) => s.autoplay) && !cut;
  return (
    <button className="next-up" title="Open the queue" onClick={onClick}>
      {after && !finding ? <Art small src={after.thumb} className="t-art" /> : <span className="art t-art">{finding ? <i className="spinner" /> : <IQueue size={18} />}</span>}
      <span className="t-text">
        <span className="t-artists">{after && !finding ? "Next" : finding ? "One moment" : waiting ? "Then" : "Last song"}</span>
        <span className="t-title">{finding ? "Finding similar songs…" : after ? after.title : waiting ? "Similar songs" : "Nothing after this one"}</span>
      </span>
    </button>
  );
}

/** Three songs that come next, for a player with no lyrics to show. */
function ComingUp() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const list = queue.slice(index + 1, index + 4);
  if (!list.length) return null;
  return (
    <div className="coming">
      <h3>Up next</h3>
      {list.map((t, n) => (
        <button key={`${t.id}-${n}`} className="qp" onClick={() => usePlayer.getState().playAt(index + 1 + n)}>
          <Art small src={t.thumb} className="qp-art" />
          <span className="t-text"><span className="t-title">{t.title}</span><span className="t-artists">{t.artists.map((a) => a.name).join(", ")}</span></span>
        </button>
      ))}
    </div>
  );
}

type NoLyrics = { song: string; menu: ReactNode; why: "none" | "instrumental" | "failed" | "off"; from?: string; again: () => void; write: () => void; source: (e: React.MouseEvent) => void; settings: () => void };
export function LyricsEmpty({ song, menu, why, from, again, write, source, settings }: NoLyrics) {
  const playing = usePlayer((s) => s.playing);
  const cut = useCutOff();
  const scenes = useSettings((s) => s.scenes || s.watch !== "off");
  if (scenes) {
    const [say, does, go] =
      why === "instrumental" ? ["Just the music, no words"]
      : why === "off" ? ["No lyrics service is picked", "Pick one", settings]
      : why === "failed" ? [cut ? "No lyrics while offline" : "The lyrics services didn't answer", cut === "mode" ? "Turn it off" : "Try again", cut === "mode" ? goOnline : again]
      : ["No lyrics for this song", "Write them", write];
    return (
      <SceneView song={song} menu={menu}>
        <div className="scene-say">
          <span>{say as string}</span>
          {does && <button className="pill sm" onClick={go as () => void}>{does as string}</button>}
          {why === "none" && <button className="pill sm" onClick={from ? source : again}>{from ? "Another service" : "Look again"}</button>}
        </div>
      </SceneView>
    );
  }
  return (
    <div className="lyr-wrap lyr-none">
      {why === "instrumental" ? (
        <div className="empty">
          <span className={`empty-bars ${playing ? "" : "still"}`} aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>
          <h2>Just the music</h2>
          <p>This one has no words.</p>
        </div>
      ) : why === "off" ? (
        <Empty icon={IMicOff} title="Lyrics are turned off" text="No lyrics service is picked, so there is nowhere to look."><button className="btn primary" onClick={settings}>Pick one</button></Empty>
      ) : why === "failed" ? (
        <Empty icon={cut ? IWifiOff : IMicOff} title={cut ? "No lyrics while offline" : "The lyrics services didn't answer"} text={cut === "mode" ? "Offline mode is on. Songs whose lyrics you've seen before still show them." : cut ? "They load by themselves when the internet is back." : "It's not this song. They're usually back in a moment."}>
          {cut === "mode" ? <button className="btn primary" onClick={goOnline}>Turn it off</button> : <button className="btn primary" onClick={again}>Try again</button>}
        </Empty>
      ) : (
        <Empty icon={IMicOff} title="No lyrics for this song" text={from ? `${from} doesn't have them. Another service might.` : "YouTube Music, LRCLIB and NetEase don't have them yet."}>
          <button className="btn primary" onClick={write}>Write them</button>
          <button className="btn" onClick={from ? source : again}>{from ? "Another service" : "Look again"}</button>
        </Empty>
      )}
      <ComingUp />
    </div>
  );
}

/** Grey lines where the lyrics will be. */
export const LyricsWait = () => (
  <div className="lyr-wrap lyr-wait" role="status" aria-label="Looking for lyrics">
    {[52, 70, 60, 84, 66, 48].map((w, i) => <i key={i} className="skel" style={{ width: `${w}%` }} />)}
  </div>
);

/** The player before you've picked anything: on from last time, or your liked songs. */
export function NothingPlaying() {
  const recent = useLibrary((s) => s.history[0]);
  const liked = useLibrary((s) => s.liked.length);
  const scenes = useSettings((s) => s.scenes);
  const scene = useSceneOf(recent?.id ?? "");
  return (
    <div className="nothing">
      {scenes && <Scene id={scene} idle />}
      <span className="nothing-disc" aria-hidden="true">{recent ? <Art src={recent.thumb} round /> : <IDisc size={72} />}</span>
      <h2>Nothing playing</h2>
      {recent ? <p>You last played {recent.title}.</p> : <p>Search for a song, or import a playlist.</p>}
      <div className="empty-acts">
        {recent && <button className="btn primary" onClick={startSomething}>Carry on</button>}
        {liked > 0 && <button className={`btn ${recent ? "" : "primary"}`} onClick={() => {
          const { liked: list } = useLibrary.getState();
          const can = cutOff() ? list.filter(isHere) : list;
          usePlayer.getState().playList(can, Math.floor(Math.random() * can.length), { shuffle: true });
        }}>Shuffle liked songs</button>}
        {!recent && !liked && <button className="btn primary" onClick={() => document.getElementById("search")?.focus()}>Search</button>}
      </div>
    </div>
  );
}

/** For an empty playlist: songs you play and like, with a button to add each. */
export function AddSongs({ id }: { id: string }) {
  const history = useLibrary((s) => s.history);
  const liked = useLibrary((s) => s.liked);
  const inList = useLibrary((s) => s.playlists.find((p) => p.id === id)?.tracks);
  const [offer] = useState(() => [...history.slice(0, 12), ...liked].filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i && !inList?.some((x) => x.id === t.id)).slice(0, 12));
  const left = offer.filter((t) => !inList?.some((x) => x.id === t.id)).slice(0, 6);
  if (!left.length) return null;
  return (
    <section className="shelf add-songs">
      <h2>Songs you could add</h2>
      <div className="quickpicks">
        {left.map((t) => (
          <div key={t.id} className="qp">
            <Art small src={t.thumb} className="qp-art" />
            <div className="t-text"><div className="t-title">{t.title}</div><Artists list={t.artists} className="t-artists" /></div>
            <button className="btn sm" aria-label={`Add ${t.title}`} onClick={() => useLibrary.getState().addToPlaylist(id, t)}>Add</button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Shown in the top bar while nothing can be streamed. */
export function NetPill() {
  const cut = useCutOff();
  if (!cut) return null;
  return cut === "mode" ? (
    <button className="net-pill" title="Turn Offline mode off" onClick={goOnline}><IWifiOff size={16} /> Offline mode</button>
  ) : (
    <button className="net-pill" title="Songs on this PC still play" onClick={openDownloads}><IWifiOff size={16} /> No internet</button>
  );
}

