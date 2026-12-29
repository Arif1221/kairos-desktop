// Downloads: what is downloading now, what failed, and the songs kept on this PC.

import { useMemo, useState } from "react";
import { cancelDownloads, clearCache, download, pauseDownloads, removeSaved, removeVideos, retryDownloads, sizeText, useOffline, type Job, type Saved, type SavedVideo, wantNow } from "../library/offline";
import { clock, useRest } from "../lib/rest";
import { useSettings } from "../theme/settings";
import { Art, confirmed } from "./common";
import { ManagedList } from "./lists";
import { Hero, PlayButtons } from "./pages";
import { openSettings } from "./settings";
import { setVideoMode } from "../player/engine";
import { Empty } from "./states";
import { IDownload } from "./icons";
import { toast } from "./toast";
import type { Track } from "../yt/types";

type Sort = "new" | "old" | "name" | "artist" | "size";
type File = Saved | SavedVideo;
const ORDER: Record<Sort, (a: File, b: File) => number> = {
  new: (a, b) => b.at - a.at,
  old: (a, b) => a.at - b.at,
  name: (a, b) => a.track.title.localeCompare(b.track.title),
  artist: (a, b) => (a.track.artists[0]?.name ?? "").localeCompare(b.track.artists[0]?.name ?? ""),
  size: (a, b) => b.size - a.size,
};
const songs = (n: number) => (n === 1 ? "1 song" : `${n} songs`);
const bytes = (list: File[]) => list.reduce((n, x) => n + x.size, 0);

export function Downloads() {
  const saved = useOffline((s) => s.saved);
  const videos = useOffline((s) => s.videos);
  const [tab, setTab] = useState<Saved["kind"] | "video">("download");
  const [sort, setSort] = useState<Sort>("new");
  const cacheMb = useSettings((s) => s.cacheMb);
  const [downloads, films, cached] = useMemo(() => {
    const all = Object.values(saved).sort(ORDER[sort]);
    return [all.filter((x) => x.kind === "download"), Object.values(videos).sort(ORDER[sort]), all.filter((x) => x.kind === "cache")];
  }, [saved, videos, sort]);
  const list: File[] = tab === "download" ? downloads : tab === "video" ? films : cached;
  const tracks = useMemo(() => list.map((x) => x.track), [list]);
  const [a, v, b] = [bytes(downloads), bytes(films), bytes(cached)];

  const remove = async (gone: Track[]) => {
    if (gone.length > 1 && !(await confirmed(`Remove ${songs(gone.length)}?`, "The files will be deleted from this PC. You can download them again.", "Remove"))) return false;
    const ids = gone.map((t) => t.id);
    if (tab === "video") await removeVideos(ids);
    else if ((await removeSaved(ids)).length) return true;
    toast(`Removed ${tab === "video" ? (gone.length === 1 ? "1 video" : `${gone.length} videos`) : songs(gone.length)} from this PC`, tab === "download" ? { label: "Download again", run: () => download(gone, { ...wantNow(), video: false }) } : undefined);
    return true;
  };

  return (
    <div className="page">
      <Hero songs={tracks} icon={<IDownload size={24} />} thumb={downloads[0]?.track.thumb} kind="On this PC" title="Downloads" meta={<span>{songs(downloads.length)} you can play without the internet</span>}>
        <PlayButtons tracks={tracks} />
      </Hero>
      <Running />
      <Failed />
      {a + v + b > 0 && (
        <section className="space" aria-label="Space used">
          <div className="space-bar" aria-hidden="true"><i style={{ flexGrow: a }} /><i className="film" style={{ flexGrow: v }} /><i className="cache" style={{ flexGrow: b }} /></div>
          <div className="space-key">
            <span><i /> Songs {sizeText(a)}</span>
            {v > 0 && <span><i className="film" /> Videos {sizeText(v)}</span>}
            <span><i className="cache" /> Cache {sizeText(b)}{cacheMb > 0 && ` of ${sizeText(cacheMb * 1024 ** 2)}`}</span>
            <button className="link" onClick={() => openSettings("online", 1)}>Download settings</button>
          </div>
        </section>
      )}
      <div className="tabs dl-tabs">
        <button className={`chip ${tab === "download" ? "on" : ""}`} aria-pressed={tab === "download"} onClick={() => setTab("download")}>Songs {downloads.length}</button>
        <button className={`chip ${tab === "video" ? "on" : ""}`} aria-pressed={tab === "video"} onClick={() => setTab("video")}>Videos {films.length}</button>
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
            {tab !== "cache" ? (
              <button className="btn ghost" onClick={() => void remove(tracks)}>Remove all</button>
            ) : (
              <button className="btn ghost" onClick={() => void clearCache().then(() => toast("Cache cleared"))}>Clear the cache</button>
            )}
          </>
        )}
      </div>
      {list.length ? (
        <ManagedList key={tab} tracks={tracks} removeLabel="Remove from this PC" onRemove={remove} note={(t) => sizeText((tab === "video" ? videos : saved)[t.id]?.size ?? 0)} onPlay={tab === "video" ? () => void setVideoMode(true) : undefined} />
      ) : (
        <Empty
          icon={IDownload}
          title={tab === "cache" ? "Nothing kept yet" : tab === "video" ? "No videos downloaded" : "No songs downloaded"}
          text={tab === "cache" ? "Songs you play are kept here for a while, so they start at once and play offline." : tab === "video" ? "Right-click a song, press Download, and pick Video." : "Right-click a song, or press Download on an album or playlist. Downloads play without the internet."}
        />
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

const what = (j: Job) => `${j.track.artists.map((a) => a.name).join(", ")}${j.want.video ? " · Video" : ""}`;

function Running() {
  const { queue, paused, progress } = useOffline();
  const until = useRest((r) => r.until);
  const [all, setAll] = useState(false);
  if (!queue.length) return null;
  const now = queue.filter((j) => progress[j.key] !== undefined);
  const next = queue.filter((j) => progress[j.key] === undefined);
  const count = queue.length === 1 ? "1" : `${queue.length}`;
  const stop = async () => {
    if (await confirmed("Cancel these downloads?", `${count} won't be downloaded. What's already on this PC stays.`, "Cancel downloads", "Keep going")) cancelDownloads(queue.map((j) => j.key));
  };
  return (
    <section className="dl-panel" aria-label="Downloading now">
      <div className="import-top">
        <h2>{paused ? "Paused" : until && !now.length ? `YouTube needs a break, going on at ${clock(until)}` : "Downloading"} · {count} left</h2>
        <div className="tabs">
          <button className="btn sm" onClick={() => pauseDownloads(!paused)}>{paused ? "Resume" : "Pause"}</button>
          <button className="btn sm ghost" onClick={() => void stop()}>Cancel all</button>
        </div>
      </div>
      {now.map((j) => {
        const p = progress[j.key];
        return (
          <div key={j.key} className="dl-now">
            <div className="dl-row">
              <Song t={j.track} sub={what(j)} />
              <span className="muted">{p >= 0.95 || (!j.want.video && p >= 0.92) ? "Finishing" : p > 0 ? `${Math.round(p * 100)}%` : "Starting"}</span>
              <button className="btn sm ghost" onClick={() => cancelDownloads([j.key])}>Cancel</button>
            </div>
            <div className="meter" role="progressbar" aria-label={j.track.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}><i style={{ transform: `scaleX(${p})` }} /></div>
          </div>
        );
      })}
      {(all ? next : next.slice(0, 3)).map((j) => (
        <div key={j.key} className="dl-row">
          <Song t={j.track} sub={what(j)} />
          <button className="btn sm ghost" onClick={() => cancelDownloads([j.key])}>Cancel</button>
        </div>
      ))}
      {next.length > 3 && <button className="link more-link" onClick={() => setAll(!all)}>{all ? "Show less" : `Show ${next.length - 3} more`}</button>}
    </section>
  );
}

function Failed() {
  const failed = useOffline((s) => s.failed);
  if (!failed.length) return null;
  const drop = (key?: string) => useOffline.setState((s) => ({ failed: key ? s.failed.filter((f) => f.job.key !== key) : [] }));
  return (
    <section className="dl-panel" aria-label="Couldn't download">
      <div className="import-top">
        <h2>Couldn't download {failed.length === 1 ? "this one" : `these ${failed.length}`}</h2>
        <div className="tabs">
          <button className="btn sm" onClick={() => retryDownloads(failed.map((f) => f.job))}>Try all again</button>
          <button className="btn sm ghost" onClick={() => drop()}>Dismiss</button>
        </div>
      </div>
      <div className="dl-failed">
        {failed.map(({ job, why }) => (
          <div key={job.key} className="dl-row">
            <Song t={job.track} sub={why} />
            <button className="btn sm" onClick={() => retryDownloads([job])}>Try again</button>
            <button className="btn sm ghost" onClick={() => drop(job.key)}>Dismiss</button>
          </div>
        ))}
      </div>
    </section>
  );
}
