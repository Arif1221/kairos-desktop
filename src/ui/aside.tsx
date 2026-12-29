// Studio's right sidebar: the lyrics, what's up next, or all about the song, beside the page.

import { useMemo, type ReactNode } from "react";
import { time } from "../lib/format";
import { isLocalId } from "../library/localFiles";
import { useOffline } from "../library/offline";
import { useLibrary } from "../library/store";
import { usePlayer } from "../player/store";
import { useSettings } from "../theme/settings";
import { yt } from "../yt/client";
import * as music from "../yt/music";
import type { Track } from "../yt/types";
import { AddButton, Art, Artists, LikeButton, QuickPicks, trackMenu, useMenu } from "./common";
import { IClose } from "./icons";
import { LyricsView } from "./lyrics";
import { useNav, usePanel, useSide, type SideId } from "./nav";
import { Description } from "./pages";
import { QueueView } from "./queue";
import { openSettings } from "./settings";
import { useAsync } from "../lib/useAsync";

/** Lyrics or Up next, from the bar or the keyboard: beside the page in Studio, in the full player elsewhere. Again closes it. */
export function openPanel(id: "lyrics" | "queue") {
  const { nowOpen, panel, patch } = usePlayer.getState();
  if (useSettings.getState().template === "studio" && !nowOpen) return toggleSide(id);
  usePanel.setState({ shown: true });
  patch(nowOpen && panel === id ? { nowOpen: false } : { nowOpen: true, panel: id });
}
export const toggleSide = (id: SideId) => useSide.setState((s) => ({ open: s.open === id ? null : id }));

const TABS: [SideId, string][] = [["lyrics", "Lyrics"], ["queue", "Up next"], ["info", "Info"]];

export function Aside({ open }: { open: SideId }) {
  const track = usePlayer((s) => s.queue[s.index]);
  const nowOpen = usePlayer((s) => s.nowOpen);
  const full = () => (usePanel.setState({ shown: true }), usePlayer.getState().patch({ nowOpen: true, panel: "lyrics" }));
  return (
    <aside className={`aside aside-${open}`} aria-label={TABS.find(([id]) => id === open)![1]}>
      <header>
        <div className="seg" role="tablist" aria-label="Beside the page">
          {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={open === id} className={open === id ? "on" : ""} onClick={() => useSide.setState({ open: id })}>{label}</button>)}
        </div>
        <button className="icon-btn" title="Close" aria-label="Close the sidebar" onClick={() => useSide.setState({ open: null })}><IClose size={16} /></button>
      </header>
      {/* The full player has its own lyrics and queue: no need for both at once. */}
      {track && !nowOpen && (
        open === "lyrics" ? <LyricsView key={track.id} track={track} focus={false} page={{ label: "Open the player", onClick: full }} settings={() => openSettings("lyrics")} />
        : open === "queue" ? <QueueView />
        : <Info track={track} />
      )}
    </aside>
  );
}

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Info({ track }: { track: Track }) {
  const plays = useLibrary((s) => s.plays);
  const saved = useOffline((s) => s.saved[track.id]?.kind === "download");
  const go = useNav((s) => s.go);
  const mine = useMemo(() => plays.filter((p) => p.id === track.id), [plays, track.id]);
  const local = isLocalId(track.id);
  const by = track.artists.find((a) => a.id);
  const artist = useAsync(by?.id && !local ? `artist:${by.id}` : null, async () => music.artist(await yt(), by!.id!));
  const a = artist.data;
  const album = track.album;
  const facts: [string, ReactNode][] = [
    ...(album ? [["Album", album.id ? <button className="link" onClick={() => go({ name: "album", id: album.id! })}>{album.name}</button> : album.name] as [string, ReactNode]] : []),
    ...(track.duration ? [["Length", time(track.duration)] as [string, ReactNode]] : []),
    ["Your plays", mine.length || "None yet"],
    ...(mine.length ? [["First played", day(mine[0].at)], ["Last played", day(mine[mine.length - 1].at)]] as [string, ReactNode][] : []),
    ["From", local ? "This PC" : saved ? "YouTube Music, downloaded" : "YouTube Music"],
  ];
  return (
    <div className="as-info" key={track.id}>
      <div className="as-song" onContextMenu={(e) => useMenu.getState().show(e, trackMenu(track))}>
        <Art src={track.thumb} size={320} />
        <div>
          <div className="t-text"><h2>{track.title}</h2><Artists list={track.artists} className="t-artists" /></div>
          <LikeButton track={track} />
          <AddButton track={track} className="icon-btn" size={18} />
        </div>
      </div>
      <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {a && (
        <section className="as-artist">
          <button onClick={() => go({ name: "artist", id: a.id })}><Art small round src={a.thumb} size={96} /><span><small>Artist</small><b className="ellipsis">{a.name}</b></span></button>
          {a.description && <Description key={a.id} text={a.description} long={170} />}
        </section>
      )}
      {!!a?.topSongs.length && <QuickPicks title="Popular songs" tracks={a.topSongs} short={5} />}
    </div>
  );
}
