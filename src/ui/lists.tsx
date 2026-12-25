// Song lists you own (Liked songs and your playlists): find, move, pick several, and act on them.

import { useMemo, useState, type MouseEvent } from "react";
import { usePlayer } from "../player/store";
import { isDownloaded } from "../library/offline";
import { askDownload } from "./sheets";
import { AUTO_LISTS, autoPlaylist, dailyMixes } from "../library/insights";
import { isLocalId } from "../library/localFiles";
import { useLibrary, type LocalPlaylist } from "../library/store";
import type { Track } from "../yt/types";
import { useNav } from "./nav";
import { Empty } from "./states";
import { ISearch } from "./icons";
import { toast } from "./toast";
import { addMenu, askText, confirmed, count, TrackList, useMenu } from "./common";

/** Today's mixes. The same ones all day. */
export function useMixes() {
  const { plays, known, liked } = useLibrary();
  const day = new Date().toDateString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => dailyMixes(plays, known, liked, (id) => !isLocalId(id)), [day, plays.length + liked.length > 0]);
}

export const thisHour = () => Math.floor(Date.now() / 3_600_000);

/** The auto playlists with enough songs in them. Picked again every hour, not at every song: they would move under your eyes. */
export function useAuto() {
  const { plays, known, liked } = useLibrary();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => AUTO_LISTS.map((a) => ({ ...a, tracks: autoPlaylist(a.id, plays, known, liked) })).filter((a) => a.tracks.length >= 4), [thisHour(), plays.length + liked.length > 0]);
}

type Managed = {
  onPlay?: () => void; // before a song of the list starts
  tracks: Track[];
  removeLabel: string;
  save?: (t: Track[]) => void; // stores a new version of the list; removing can be undone
  onRemove?: (gone: Track[]) => Promise<boolean>; // instead of save: false when nothing was removed
  note?: (t: Track) => string;
};
export function ManagedList({ tracks, save, removeLabel, onRemove, note, onPlay }: Managed) {
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState<Set<number> | null>(null); // places in `tracks`; null = not picking
  const [last, setLast] = useState(0);
  const rows = useMemo(() => {
    const words = find.trim().toLocaleLowerCase();
    const all = tracks.map((t, i) => ({ t, i }));
    return words ? all.filter(({ t }) => `${t.title} ${t.artists.map((a) => a.name).join(" ")} ${t.album?.name ?? ""}`.toLocaleLowerCase().includes(words)) : all;
  }, [tracks, find]);
  const shown = useMemo(() => rows.map((r) => r.t), [rows]);
  const remove = async (gone: Set<number>) => {
    if (onRemove) {
      if (await onRemove(tracks.filter((_, i) => gone.has(i)))) setPicked(null);
      return;
    }
    if (!save) return;
    save(tracks.filter((_, i) => !gone.has(i)));
    setPicked(null);
    toast(`Removed ${count(gone.size)}`, { label: "Undo", run: () => save(tracks) });
  };
  const chosen = picked ? tracks.filter((_, i) => picked.has(i)) : [];
  const none = !chosen.length;
  const done = (said: string) => (setPicked(null), toast(said));
  return (
    <>
      <div className="list-tools">
        <input className="text-input" type="search" placeholder="Find in this list" aria-label="Find in this list" value={find} onChange={(e) => setFind(e.target.value)} />
        {!picked ? (
          <button className="btn" onClick={() => setPicked(new Set())}>Select songs</button>
        ) : (
          <>
            <span className="muted">{count(chosen.length)} selected</span>
            <button className="btn sm" onClick={() => setPicked(rows.every((r) => picked.has(r.i)) ? new Set() : new Set(rows.map((r) => r.i)))}>
              {rows.length && rows.every((r) => picked.has(r.i)) ? "Select none" : "Select all"}
            </button>
            <button className="btn sm" disabled={none} onClick={() => (usePlayer.getState().playList(chosen, 0), setPicked(null))}>Play</button>
            <button className="btn sm" disabled={none} onClick={() => (chosen.forEach((t) => usePlayer.getState().addToQueue(t)), done(`Added ${count(chosen.length)} to the queue`))}>Add to queue</button>
            <button className="btn sm" disabled={none} onClick={(e) => useMenu.getState().show(e, addMenu(chosen, () => setPicked(null)))}>Add to playlist</button>
            <button className="btn sm" disabled={!chosen.some((t) => !isLocalId(t.id) && !isDownloaded(t.id))} onClick={() => (askDownload(chosen), setPicked(null))}>Download</button>
            <button className="btn sm" disabled={none} onClick={() => void remove(picked)}>Remove</button>
            <button className="btn sm dark" onClick={() => setPicked(null)}>Done</button>
          </>
        )}
      </div>
      {!rows.length && <Empty small icon={ISearch} title={`Nothing here matches “${find.trim()}”`} />}
      <TrackList
        tracks={shown}
        note={note}
        onPlay={(n) => (onPlay?.(), usePlayer.getState().playList(tracks, rows[n].i))}
        extraMenu={(_, n) => ["sep", { label: removeLabel, danger: true, onClick: () => void remove(new Set([rows[n].i])) }]}
        onMove={
          !save || picked || rows.length !== tracks.length
            ? undefined
            : (from, to) => {
                if (!tracks[to]) return;
                const next = [...tracks];
                next.splice(to, 0, ...next.splice(from, 1));
                save(next);
              }
        }
        picked={picked ? (n) => picked.has(rows[n].i) : undefined}
        onPick={(n, range) => {
          const next = new Set(picked);
          const on = !next.has(rows[n].i);
          // Shift picks everything between this row and the one before it.
          for (let k = range ? Math.min(n, last) : n; k <= (range ? Math.max(n, last) : n); k++) {
            if (!rows[k]) continue;
            if (on) next.add(rows[k].i);
            else next.delete(rows[k].i);
          }
          setLast(n);
          setPicked(next);
        }}
      />
    </>
  );
}

/** Pinned first, then in the order you made them. */
export const inOrder = (list: LocalPlaylist[]) => [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

/** Right-click menu of a playlist, in the sidebar and the library. */
export function playlistMenu(e: MouseEvent, p: LocalPlaylist) {
  const lib = useLibrary.getState();
  const player = usePlayer.getState();
  const nav = useNav.getState();
  useMenu.getState().show(e, [
    ...(p.tracks.length
      ? [
          { label: "Play", onClick: () => player.playList(p.tracks, 0) },
          { label: "Add to queue", onClick: () => (p.tracks.forEach((t) => player.addToQueue(t)), toast(`Added ${count(p.tracks.length)} to the queue`)) },
          "sep" as const,
        ]
      : []),
    { label: p.pinned ? "Unpin" : "Pin to the top", onClick: () => lib.pinPlaylist(p.id) },
    { label: "Rename…", onClick: () => void renameList(p) },
    { label: "Duplicate", onClick: () => (lib.duplicatePlaylist(p.id), toast(`Made a copy of ${p.name}`)) },
    "sep",
    {
      label: "Delete…",
      danger: true,
      onClick: async () => {
        const here = nav.route();
        if ((await deleteList(p)) && here.name === "local" && here.id === p.id) nav.go({ name: "library" });
      },
    },
  ]);
}

export async function renameList(p: LocalPlaylist) {
  const name = await askText("Rename playlist", p.name, "Rename");
  if (name != null) useLibrary.getState().renamePlaylist(p.id, name);
}

export async function deleteList(p: LocalPlaylist): Promise<boolean> {
  if (!(await confirmed(`Delete “${p.name}”?`, `Its ${count(p.tracks.length)} will leave this playlist. This can't be undone.`, "Delete"))) return false;
  useLibrary.getState().deletePlaylist(p.id);
  toast("Playlist deleted");
  return true;
}
