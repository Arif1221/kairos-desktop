// The panels that open over the app: download choices, the video picker, resetting and restoring.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { cancelDownloads, download, jobKey, missing, removeSaved, removeVideos, showFile, sizeText, useOffline, wantNow, type Want } from "../library/offline";
import { isLocalId } from "../library/localFiles";
import { autoBackups, describe, readBackup, restoreFrom, type Backup, type Found } from "../library/backup";
import { chooseVideo, previewUrl, setVideoMode, useVideo, videoChoices } from "../player/engine";
import { usePlayer } from "../player/store";
import { inTauri } from "../lib/http";
import { linkId } from "../lib/videoMatch";
import type { VideoHit } from "../lib/videoMatch";
import { time } from "../lib/format";
import { useSettings, type Quality } from "../theme/settings";
import type { Track } from "../yt/types";
import { Art } from "./common";
import { Segs, type Choice } from "./controls";
import { IClock, IClose, IMusic, ISearch, IVideo } from "./icons";
import { toast } from "./toast";

type Open = { kind: "download"; tracks: Track[] } | { kind: "video"; track: Track } | { kind: "restore" };
const useSheet = create<{ open: Open | null }>(() => ({ open: null }));
// On its own turn: the click that asked for it closes any open menu first.
const show = (open: Open) => setTimeout(() => useSheet.setState({ open }));
const close = () => useSheet.setState({ open: null });

/** Downloads: opens the sheet, or starts at once when "Ask me each time" is off. */
export function askDownload(tracks: Track[]) {
  const online = tracks.filter((t) => !isLocalId(t.id));
  if (!online.length) return toast("These files are already on this PC");
  if (useSettings.getState().dlAsk) show({ kind: "download", tracks: online });
  else download(online);
}
export const downloadSheet = (track: Track) => show({ kind: "download", tracks: [track] });
export const pickVideo = (track: Track) => show({ kind: "video", track });
export const restoreSheet = () => show({ kind: "restore" });

function Sheet({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current?.showModal();
    box.current?.focus(); // not the close button, which would show a ring
  }, []);
  return (
    <dialog
      ref={box}
      tabIndex={-1}
      className={`ask sheet ${wide ? "wide" : ""}`}
      aria-label={label}
      onCancel={(e) => (e.preventDefault(), close())}
      onKeyDown={(e) => e.stopPropagation()} // keys typed here must not control the music
      onPointerDown={(e) => e.target === box.current && close()}
    >
      {children}
    </dialog>
  );
}

const Head = ({ title, sub, thumb }: { title: string; sub?: string; thumb?: string }) => (
  <header className="sheet-head">
    {thumb !== undefined
      ? <span className="sh-sleeve"><span className="hm-disc"><Art round src={thumb} size={56} /></span><Art src={thumb} className="t-art" /></span>
      : <span className="hm-disc" aria-hidden="true"><i><IClock size={18} /></i></span>}
    <div className="t-text">
      <h2 className="ellipsis">{title}</h2>
      {sub && <p className="muted ellipsis">{sub}</p>}
    </div>
    <button className="icon-btn" aria-label="Close" onClick={close}><IClose size={18} /></button>
  </header>
);

function Choose<T extends string | number | boolean>({ label, list, value, set }: { label: string; list: Choice<T>; value: T; set: (v: T) => void }) {
  return (
    <div className="sheet-row">
      <b>{label}</b>
      <Segs label={label} list={list} value={value} set={set} />
    </div>
  );
}

export const SOUNDS: [Quality, string, string][] = [
  ["high", "Best", "Opus, about 160 kbps (.opus)"],
  ["normal", "Plays anywhere", "AAC, 128 kbps (.m4a)"],
  ["low", "Small", "About 50 kbps"],
];
export const HEIGHTS: [number, string][] = [[480, "480p"], [720, "720p"], [1080, "1080p"], [1440, "1440p"], [2160, "4K"]];

// Rough bits per second, for "about 5 MB".
const SOUND_RATE: Record<Quality, number> = { high: 150e3, normal: 130e3, low: 55e3 };
const PICTURE_RATE: Record<number, number> = { 480: 0.7e6, 720: 1.5e6, 1080: 2.8e6, 1440: 7e6, 2160: 14e6 };
const guess = (tracks: Track[], w: Want) => tracks.reduce((n, t) => n + (t.duration ?? 210), 0) * ((w.video ? SOUND_RATE.normal + PICTURE_RATE[w.height] : SOUND_RATE[w.sound]) / 8);

export async function pickFolder() {
  const path = await openDialog({ directory: true, multiple: false, title: "Where should downloads go?" });
  if (typeof path === "string") useSettings.getState().set({ dlFolder: path });
}
export function useFolder(): string {
  const picked = useSettings((s) => s.dlFolder);
  const [path, setPath] = useState("");
  useEffect(() => {
    if (inTauri) invoke<string>("dl_folder", { picked: picked || null }).then(setPath, () => setPath(picked));
    else setPath(picked || "Music\\Kairos");
  }, [picked]);
  return path;
}

function DownloadSheet({ tracks }: { tracks: Track[] }) {
  const [want, setWant] = useState(wantNow);
  const [stop, setStop] = useState(false);
  const set = (p: Partial<Want>) => setWant({ ...want, ...p });
  const folder = useFolder();
  const s = useOffline(); // drawn again when something is downloaded or removed
  const one = tracks.length === 1 ? tracks[0] : null;
  const left = missing(tracks, want.video);
  const waiting = one && s.queue.some((j) => j.key === jobKey(one.id, want.video));
  const here = one && !left.length && !waiting;
  const path = one && (want.video ? s.videos[one.id]?.path : s.saved[one.id]?.path);
  const noun = (n: number) => (want.video ? (n === 1 ? "1 video" : `${n} videos`) : n === 1 ? "1 song" : `${n} songs`);
  const go = () => {
    if (stop) useSettings.getState().set({ dlAsk: false, dlVideo: want.video, dlSound: want.sound, dlHeight: want.height, dlCover: want.cover, dlLyrics: want.lyrics });
    download(tracks, want);
    if (stop) toast("From now on Download starts at once. You can change that in Settings, Online, Downloads.");
    close();
  };
  return (
    <Sheet label="Download">
      <form onSubmit={(e) => (e.preventDefault(), left.length ? go() : close())}>
        <Head title={one ? one.title : `Download ${tracks.length} songs`} sub={one ? one.artists.map((a) => a.name).join(", ") : undefined} thumb={tracks[0].thumb ?? ""} />
        <div className="sheet-kinds" role="group" aria-label="What to download">
          <button type="button" className={want.video ? "" : "on"} aria-pressed={!want.video} onClick={() => set({ video: false })}><IMusic size={20} /><b>Audio</b><span>Just the song</span></button>
          <button type="button" className={want.video ? "on" : ""} aria-pressed={want.video} onClick={() => set({ video: true })}><IVideo size={20} /><b>Video</b><span>Picture and sound, MP4</span></button>
        </div>
        {here ? (
          <div className="sheet-here">
            <p>{want.video ? "This video" : "This song"} is already on this PC.</p>
            <div className="tabs">
              {path && <button type="button" className="btn sm" onClick={() => void showFile(one.id, want.video)}>Show in folder</button>}
              <button type="button" className="btn sm" onClick={() => void (want.video ? removeVideos([one.id]) : removeSaved([one.id]))}>Remove it</button>
            </div>
          </div>
        ) : waiting ? (
          <div className="sheet-here">
            <p>It's downloading now.</p>
            <button type="button" className="btn sm" onClick={() => cancelDownloads([jobKey(one.id, want.video)])}>Cancel it</button>
          </div>
        ) : (
          <div className="sheet-set">
            {want.video ? <Choose label="Picture, up to" list={HEIGHTS} value={want.height} set={(height) => set({ height })} /> : <Choose label="Sound" list={SOUNDS} value={want.sound} set={(sound) => set({ sound })} />}
            <p className="fine">{want.video ? (one ? "The song's music video, as big as it comes up to this." : "Songs without a video are skipped.") : SOUNDS.find(([v]) => v === want.sound)![2]}</p>
            <div className="sheet-row">
              <b>Put in the file</b>
              <div className="tabs ticks">
                <button type="button" className={`chip ${want.cover ? "on" : ""}`} aria-pressed={want.cover} onClick={() => set({ cover: !want.cover })}>Cover</button>
                <button type="button" className={`chip ${want.lyrics ? "on" : ""}`} aria-pressed={want.lyrics} onClick={() => set({ lyrics: !want.lyrics })}>Lyrics</button>
              </div>
            </div>
            <div className="sheet-row">
              <b>Save to</b>
              <button type="button" className="link ellipsis sheet-folder" title={`${folder}. Click to change.`} onClick={() => void pickFolder()}>{folder}</button>
            </div>
          </div>
        )}
        <div className="sheet-foot">
          {!here && !waiting && <label className="import-keep"><input type="checkbox" className="row-pick" checked={stop} onChange={(e) => setStop(e.target.checked)} /> Always use these, don't ask</label>}
          <span className="grow" />
          {left.length ? (
            <button className="btn primary">Download {one ? "" : noun(left.length)} <span className="fine">about {sizeText(guess(left, want))}</span></button>
          ) : (
            <button className="btn">Close</button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

// ---- video picker --------------------------------------------------------------

const views = (n?: number) => (n ? `${new Intl.NumberFormat("en", { notation: "compact" }).format(n)} views` : "");

function VideoSheet({ track }: { track: Track }) {
  const now = useVideo((s) => s.map[track.id]);
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  const [list, setList] = useState<VideoHit[] | null>(null);
  const [wrong, setWrong] = useState(false);
  const [at, setAt] = useState<VideoHit | null>(null);
  useEffect(() => {
    let live = true;
    setList(null);
    setWrong(false);
    const id = linkId(asked);
    const got = id ? Promise.resolve([{ id, title: "The video from your link", by: "" }]) : videoChoices(track, asked);
    got.then(
      (l) => {
        if (!live) return;
        setList(l);
        setAt(l.find((v) => v.id === now) ?? l[0] ?? null);
      },
      () => live && (setList([]), setWrong(true)),
    );
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, track]);
  const use = (v: VideoHit) => {
    chooseVideo(track, v.id);
    close();
  };
  return (
    <Sheet label="Pick a video" wide>
      <Head title="Pick a video" sub={`For ${track.title}, ${track.artists[0]?.name ?? ""}`} thumb={track.thumb ?? ""} />
      <div className="vp">
        <div className="vp-side">
          <Preview video={at} />
          {at && (
            <div className="vp-about">
              <b>{at.title}</b>
              <span className="muted">{[at.by, views(at.views)].filter(Boolean).join(" · ")}</span>
              <span className="muted">{lengthNote(at, track)}</span>
            </div>
          )}
          <div className="tabs">
            <button className="btn primary" disabled={!at} onClick={() => at && use(at)}>{at && at.id === now ? "Keep this video" : "Use this video"}</button>
            <button className="btn" onClick={() => (void setVideoMode(false), close())}>Just the sound</button>
          </div>
        </div>
        <div className="vp-main">
          <form className="search" onSubmit={(e) => (e.preventDefault(), setAsked(q.trim()))}>
            <ISearch size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search YouTube, or paste a link" aria-label="Search YouTube, or paste a link" />
            {q && <button className="btn sm">Search</button>}
          </form>
          <div className="vp-list" role="listbox" aria-label="Videos">
            {!list && <div className="center-msg"><span className="spinner" /></div>}
            {list && !list.length && <p className="center-msg">{wrong ? "Couldn't look for videos just now." : "Nothing found. Try other words."}</p>}
            {list?.map((v) => (
              <button key={v.id} role="option" aria-selected={at?.id === v.id} className={`vp-item ${at?.id === v.id ? "on" : ""}`} onClick={() => setAt(v)} onDoubleClick={() => use(v)}>
                <span className="vp-thumb"><img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />{v.duration ? <i>{time(v.duration)}</i> : null}</span>
                <span className="vp-text">
                  <b>{v.title}</b>
                  <span className="muted ellipsis">{[v.by, views(v.views)].filter(Boolean).join(" · ")}</span>
                  {v.id === now && <span className="vp-now">Used now</span>}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function lengthNote(v: VideoHit, t: Track) {
  if (!v.duration || !t.duration) return "";
  const d = v.duration - t.duration;
  return Math.abs(d) <= 3 ? "Same length as the song" : `${time(Math.abs(d))} ${d > 0 ? "longer" : "shorter"} than the song`;
}

/** The picture without its sound, so the song you hear goes on. */
function Preview({ video }: { video: VideoHit | null }) {
  const el = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"wait" | "ready" | "none">("wait");
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!video) return;
    let live = true;
    setState("wait");
    setP(0);
    // Going down the list with the arrow keys shouldn't fetch every video on the way.
    const t = setTimeout(() => {
      previewUrl(video.id).then(
        (url) => {
          if (live && el.current) el.current.src = url;
        },
        () => live && setState("none"),
      );
    }, 350);
    const v = el.current;
    return () => {
      live = false;
      clearTimeout(t);
      v?.removeAttribute("src");
      v?.load();
    };
  }, [video?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="vp-preview" style={{ backgroundImage: video ? `url("https://i.ytimg.com/vi/${video.id}/mqdefault.jpg")` : undefined }}>
      <video
        ref={el}
        className={state === "ready" ? "ready" : ""}
        muted
        autoPlay
        loop
        playsInline
        onLoadedMetadata={(e) => (e.currentTarget.currentTime = Math.min(30, e.currentTarget.duration / 4))} // past the titles
        onPlaying={() => setState("ready")}
        onError={() => el.current?.currentSrc && setState("none")}
        onTimeUpdate={(e) => setP(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
      />
      {video && state === "wait" && <span className="spinner" />}
      {state === "none" && <span className="vp-none">No preview for this one</span>}
      {state === "ready" && (
        <input type="range" min={0} max={1} step={0.001} value={p} aria-label="Move through the preview" onChange={(e) => {
          const v = el.current;
          if (v?.duration) v.currentTime = Number(e.target.value) * v.duration;
          setP(Number(e.target.value));
        }} />
      )}
    </div>
  );
}

// ---- restore -------------------------------------------------------------------

function RestoreSheet() {
  const [found, setFound] = useState<Found[] | null>(null);
  const [data, setData] = useState<Backup | null>(null);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => void autoBackups().then(setFound, () => setFound([])), []);
  const read = (path?: string) => {
    setError("");
    readBackup(path).then((d) => d && setData(d), (e) => setError(e instanceof Error ? e.message : String(e)));
  };
  const go = () => {
    if (!data) return;
    const r = restoreFrom(data, settings);
    toast(`Added ${r.liked} liked songs, ${r.playlists} playlists, ${r.saved} saved items and ${r.plays} plays`);
    close();
  };
  return (
    <Sheet label="Restore a backup">
      <div className="sheet-body">
        <Head title={data ? "Restore this backup?" : "Restore a backup"} sub={data ? `From ${new Date(data.created).toLocaleString()}` : "It only adds. Nothing you have now is removed."} />
        {error && <p className="np-error">{error}</p>}
        {data ? (
          <>
            <ul className="sheet-facts">{describe(data).map(([n, what]) => <li key={what}><b>{n}</b> {n === 1 ? what.replace(/s$/, "") : what}</li>)}</ul>
            {data.settings && <label className="import-keep"><input type="checkbox" className="row-pick" checked={settings} onChange={(e) => setSettings(e.target.checked)} /> Bring back the settings too. This replaces how the app looks now.</label>}
            <div className="sheet-foot"><button className="btn" onClick={() => setData(null)}>Back</button><span className="grow" /><button className="btn primary" onClick={go}>Restore</button></div>
          </>
        ) : (
          <>
            <div className="sheet-files">
              {found?.map((f) => (
                <button key={f.path} onClick={() => read(f.path)}><b>{new Date(f.at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</b><span className="muted">{new Date(f.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}, {f.size < 1024 ** 2 ? `${Math.ceil(f.size / 1024)} KB` : sizeText(f.size)}</span></button>
              ))}
              {found && !found.length && <p className="muted">No automatic backups on this PC yet.</p>}
            </div>
            <div className="sheet-foot"><span className="grow" /><button className="btn" onClick={() => read()}>Pick a file…</button></div>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function SheetLayer() {
  const open = useSheet((s) => s.open);
  const id = usePlayer((s) => s.queue[s.index]?.id);
  // The picker is for the playing song; when that changes, it would pick for the wrong one.
  useEffect(() => {
    if (useSheet.getState().open?.kind === "video") close();
  }, [id]);
  if (!open) return null;
  if (open.kind === "download") return <DownloadSheet tracks={open.tracks} />;
  if (open.kind === "video") return <VideoSheet key={open.track.id} track={open.track} />;
  return <RestoreSheet />;
}
