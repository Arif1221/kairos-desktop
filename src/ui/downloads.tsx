// Downloads: what is downloading now, what failed, and the songs kept on this PC.

import { useMemo, useState } from "react";
import { cancelDownloads, clearCache, pauseDownloads, removeSaved, retryDownloads, sizeText, useOffline, type Saved } from "../library/offline";
import { useSettings } from "../theme/settings";
import { Art, confirmed } from "./common";
import { ManagedList } from "./lists";
import { useNav } from "./nav";
import { Hero, PlayButtons } from "./pages";
import { toast } from "./toast";
import type { Track } from "../yt/types";

type Sort = "new" | "old" | "name" | "artist" | "size";
const ORDER: Record<Sort, (a: Saved, b: Saved) => number> = {
  new: (a, b) => b.at - a.at,
  old: (a, b) => a.at - b.at,
  name: (a, b) => a.track.title.localeCompare(b.track.title),
  artist: (a, b) => (a.track.artists[0]?.name ?? "").localeCompare(b.track.artists[0]?.name ?? ""),
  size: (a, b) => b.size - a.size,
};
const songs = (n: number) => (n === 1 ? "1 song" : `${n} songs`);
const bytes = (list: Saved[]) => list.reduce((n, x) => n + x.size, 0);

export function Downloads() {
  const saved = useOffline((s) => s.saved);
  const [tab, setTab] = useState<Saved["kind"]>("download");
  const [sort, setSort] = useState<Sort>("new");
  const cacheMb = useSettings((s) => s.cacheMb);
  const go = useNav((s) => s.go);
  const [downloads, cached] = useMemo(() => {
    const all = Object.values(saved).sort(ORDER[sort]);
    return [all.filter((x) => x.kind === "download"), all.filter((x) => x.kind === "cache")];
  }, [saved, sort]);
  const list = tab === "download" ? downloads : cached;
  const tracks = useMemo(() => list.map((x) => x.track), [list]);
  const [a, b] = [bytes(downloads), bytes(cached)];

  const remove = async (gone: Track[]) => {
    if (gone.length > 1 && !(await confirmed(`Remove ${songs(gone.length)}?`, "The files will be deleted from this PC. You can download them again.", "Remove"))) return false;
    await removeSaved(gone.map((t) => t.id));
    toast(`Removed ${songs(gone.length)} from this PC`, tab === "download" ? { label: "Download again", run: () => retryDownloads(gone) } : undefined);
    return true;
  };

  return (
    <div className="page">
      <Hero thumb={downloads[0]?.track.thumb} kind="On this PC" title="Downloads" meta={<span>{songs(downloads.length)} you can play without the internet</span>}>
        <PlayButtons tracks={tracks} />
      </Hero>
      <Running />
      <Failed />
      {a + b > 0 && (
        <section className="space" aria-label="Space used">
          <div className="space-bar" aria-hidden="true"><i style={{ flexGrow: a }} /><i className="cache" style={{ flexGrow: b }} /></div>
          <div className="space-key">
            <span><i /> Downloads {sizeText(a)}</span>
            <span><i className="cache" /> Cache {sizeText(b)}{cacheMb > 0 && ` of ${sizeText(cacheMb * 1024 ** 2)}`}</span>
            <button className="link" onClick={() => go({ name: "settings" })}>Change the cache size</button>
          </div>
        </section>
      )}
      <div className="tabs dl-tabs">
        <button className={`chip ${tab === "download" ? "on" : ""}`} aria-pressed={tab === "download"} onClick={() => setTab("download")}>Downloaded {downloads.length}</button>
        <button className={`chip ${tab === "cache" ? "on" : ""}`} aria-pressed={tab === "cache"} onClick={() => setTab("cache")}>Cached {cached.length}</button>
        {list.length > 0 && (
          <>
            <select className="select" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
              <option value="name">By name</option>
              <option value="artist">By artist</option>
              <option value="size">Largest first</option>
            </select>
            {tab === "download" ? (
              <button className="btn ghost" onClick={() => void remove(tracks)}>Remove all</button>
            ) : (
              <button className="btn ghost" onClick={() => void clearCache().then(() => toast("Cache cleared"))}>Clear the cache</button>
            )}
          </>
        )}
      </div>
      {list.length ? (
        <ManagedList key={tab} tracks={tracks} removeLabel="Remove from this PC" onRemove={remove} note={(t) => sizeText(saved[t.id]?.size ?? 0)} />
      ) : (
        <p className="center-msg">
          {tab === "cache" ? "Songs you play are kept here for a while, so they start at once and play offline." : "Right-click a song, or press Download on an album or playlist, to keep it here."}
        </p>
      )}
    </div>
  );
}

const Song = ({ t, sub }: { t: Track; sub?: string }) => (
  <>
    <Art src={t.thumb} className="t-art" />
    <div className="t-text">
      <div className="t-title">{t.title}</div>
      <div className="t-artists">{sub ?? t.artists.map((a) => a.name).join(", ")}</div>
    </div>
  </>
);

function Running() {
  const { queue, paused, progress } = useOffline();
  const [all, setAll] = useState(false);
  if (!queue.length) return null;
  const [now, ...next] = queue;
  const p = progress[now.id];
  const stop = async () => {
    if (await confirmed("Cancel these downloads?", `${songs(queue.length)} won't be downloaded. Songs already on this PC stay.`, "Cancel downloads", "Keep going")) cancelDownloads(queue.map((t) => t.id));
  };
  return (
    <section className="dl-panel" aria-label="Downloading now">
      <div className="import-top">
        <h2>{paused ? "Paused" : "Downloading"} · {songs(queue.length)} left</h2>
        <div className="tabs">
          <button className="btn sm" onClick={() => pauseDownloads(!paused)}>{paused ? "Resume" : "Pause"}</button>
          <button className="btn sm ghost" onClick={() => void stop()}>Cancel all</button>
        </div>
      </div>
      <div className="dl-row">
        <Song t={now} />
        <span className="muted">{p === undefined ? "Waiting" : p > 0 ? `${Math.round(p * 100)}%` : "Starting"}</span>
        <button className="btn sm ghost" onClick={() => cancelDownloads([now.id])}>Cancel</button>
      </div>
      <div className="meter" role="progressbar" aria-label={now.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((p ?? 0) * 100)}><i style={{ transform: `scaleX(${p ?? 0})` }} /></div>
      {(all ? next : next.slice(0, 3)).map((t) => (
        <div key={t.id} className="dl-row">
          <Song t={t} />
          <button className="btn sm ghost" onClick={() => cancelDownloads([t.id])}>Cancel</button>
        </div>
      ))}
      {next.length > 3 && <button className="link more-link" onClick={() => setAll(!all)}>{all ? "Show less" : `Show ${next.length - 3} more`}</button>}
    </section>
  );
}

function Failed() {
  const failed = useOffline((s) => s.failed);
  if (!failed.length) return null;
  const drop = (id?: string) => useOffline.setState((s) => ({ failed: id ? s.failed.filter((f) => f.track.id !== id) : [] }));
  return (
    <section className="dl-panel" aria-label="Couldn't download">
      <div className="import-top">
        <h2>Couldn't download {songs(failed.length)}</h2>
        <div className="tabs">
          <button className="btn sm" onClick={() => retryDownloads(failed.map((f) => f.track))}>Try all again</button>
          <button className="btn sm ghost" onClick={() => drop()}>Dismiss</button>
        </div>
      </div>
      <div className="dl-failed">
        {failed.map(({ track, why }) => (
          <div key={track.id} className="dl-row">
            <Song t={track} sub={why} />
            <button className="btn sm" onClick={() => retryDownloads([track])}>Try again</button>
            <button className="btn sm ghost" onClick={() => drop(track.id)}>Dismiss</button>
          </div>
        ))}
      </div>
    </section>
  );
}
