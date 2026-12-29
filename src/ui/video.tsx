// The music video: a muted picture that follows the audio element, with its own controls.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isLocalId } from "../library/localFiles";
import { usePlayer } from "../player/store";
import { audioElement, BLOCKED, isSounding, next, prev, seekBy, setVideoMode, shownVideo, toggle, useVideo, videoFailed, videoUrlFor } from "../player/engine";
import { toast } from "./toast";
import { useSettings } from "../theme/settings";
import type { Track } from "../yt/types";
import { useSungLine } from "./lyrics";
import { showBoard, useBoard } from "./board";
import { useMenu } from "./common";
import { Part, Pick, Segs, SUB_PLACES, Switch, THREE_SIZES, Toggle, VIDEO_FITS } from "./controls";
import { Seek } from "./seek";
import { downloadSheet, HEIGHTS, pickVideo } from "./sheets";
import { IClose, IExpand, INext, IPause, IPlay, IPrev, ISettings } from "./icons";

/** The current line of the song's lyrics, as a subtitle over the video. */
function VideoSubtitle({ track }: { track: Track }) {
  const { lines, i } = useSungLine(track);
  const { subSize, subPlace, subBox } = useSettings();
  const text = lines && i >= 0 ? lines[i].text : "";
  return text ? <div className={`video-sub sub-${subSize} sub-${subPlace} ${subBox ? "boxed" : ""}`}><span key={i}>{text}</span></div> : null;
}

const holding = new Set<string>();
/** Takes the window full screen while anything wants it: the app (F11) or a video. */
export async function wholeScreen(who: "app" | "video", on: boolean) {
  if (on) holding.add(who);
  else holding.delete(who);
  try {
    await getCurrentWindow().setFullscreen(holding.size > 0);
  } catch {
    /* in a browser the video just fills the page */
  }
}


/** `bare` leaves out the play buttons, as the player around it has them. `chip` goes in the top corner. `subs` is off where the
 * lyrics are already beside it. */
type Props = { track: Track; mini?: boolean; bare?: boolean; subs?: boolean; chip?: ReactNode };

export function VideoView({ track, mini = false, bare = false, subs = true, chip }: Props) {
  const theater = useVideo((s) => s.theater);
  const setTheater = (on: boolean) => useVideo.setState({ theater: on });
  const vid = useVideo(shownVideo(track.id));
  const asked = useRef(false); // about a lower quality
  const { videoSubs, videoFit, videoHeight, set } = useSettings();
  const playing = usePlayer((s) => s.playing);
  const el = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"wait" | "ready">("wait");
  const [tries, setTries] = useState(0); // links that stopped working; each try starts at the next app client
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true); // controls showing
  const idle = useRef(0);

  useEffect(() => setTries(0), [vid]);
  useEffect(() => {
    if (!vid) return;
    let live = true;
    setState("wait");
    videoUrlFor(vid, tries, track.id)
      .then((url) => {
        if (live && el.current) el.current.src = url;
      })
      .catch((e: unknown) => {
        if (!live) return;
        console.warn("[kairos] video failed", e);
        videoFailed(track, BLOCKED.test(String(e)) ? "YouTube is turning this connection away for now, so just the sound plays." : undefined);
      });
    const v = el.current;
    return () => {
      live = false;
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vid, videoHeight, tries]);

  const jumped = useRef(0); // when the picture last jumped, as a jump also stalls for a moment
  useEffect(() => {
    // Keep the picture on the sound: same play state and time. A small gap is closed by running a
    // little faster or slower, which you don't see; only a big one needs a jump.
    const t = setInterval(() => {
      const v = el.current;
      const a = audioElement();
      if (!v || !v.currentSrc || v.readyState < 1) return;
      if (!isSounding(track.id)) return v.pause(); // the sound of this song isn't here yet, only the last one's
      const gap = a.currentTime - v.currentTime;
      const far = Math.abs(gap) > 0.5 || (a.paused && Math.abs(gap) > 0.05);
      if (far && !v.seeking) {
        jumped.current = Date.now();
        v.currentTime = a.currentTime;
      }
      const rate = a.playbackRate * (far || Math.abs(gap) < 0.05 ? 1 : gap > 0 ? 1.06 : 0.94);
      if (Math.abs(v.playbackRate - rate) > 0.005) v.playbackRate = rate;
      if (a.paused && !v.paused) v.pause();
      else if (!a.paused && v.paused && !v.ended) void v.play().catch(() => undefined);
    }, 200);
    return () => clearInterval(t);
  }, [track.id]);

  // A picture that keeps stopping to load is too heavy for this connection: offer a lower quality, once. It never goes down by itself.
  const stalls = useRef<number[]>([]);
  const stalled = () => {
    const now = Date.now();
    if (state !== "ready" || audioElement().paused || now - jumped.current < 3000) return;
    stalls.current = [...stalls.current.filter((x) => now - x < 45_000), now];
    if (stalls.current.length < 3) return;
    stalls.current = [];
    const lower = HEIGHTS.map(([h]) => h).filter((h) => h < Math.min(videoHeight, el.current?.videoHeight || Infinity)).pop();
    if (!lower || asked.current) return;
    asked.current = true;
    toast("The video keeps stopping to load", { label: `Use ${lower}p`, run: () => useSettings.getState().set({ videoHeight: lower }) });
  };

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setAwake(false), 2600);
  }, []);
  useEffect(() => {
    wake();
    return () => clearTimeout(idle.current);
  }, [wake]);

  useEffect(() => {
    if (mini) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName);
      if (e.key.toLowerCase() === "f" && !typing && !e.ctrlKey && !e.metaKey) setFull((f) => !f);
      else if (e.key === "Escape" && full && !useMenu.getState().open && !useBoard.getState().open) {
        e.stopImmediatePropagation(); // Esc leaves full screen first, then closes the player
        setFull(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [full, mini]);
  useEffect(() => {
    if (!full) return;
    void wholeScreen("video", true);
    return () => void wholeScreen("video", false);
  }, [full]);

  const tools = (
    <>
      {(subs || full) && <button className={`tool ${videoSubs ? "on" : ""}`} aria-pressed={videoSubs} title="Lyrics as subtitles" onClick={() => set({ videoSubs: !videoSubs })}>CC</button>}
      <button className="tool" title="Video options" aria-label="Video options" data-panel="video" onClick={(e) => showBoard("video", e.currentTarget)}><ISettings size={18} /></button>
      {!full && <button className="tool" onClick={() => setTheater(!theater)}>{theater ? "Smaller" : "Bigger"}</button>}
      <button className="tool" title={full ? "Leave full screen (F)" : "Full screen (F)"} onClick={() => setFull(!full)}><IExpand size={18} /></button>
    </>
  );
  return (
    <div className={`np-video ${full ? "full" : ""} ${mini ? "mini" : ""} ${bare && !full ? "bare" : ""} ${awake || !playing ? "awake" : ""} fit-${videoFit}`} onPointerMove={wake} onPointerLeave={() => setAwake(false)} onFocus={wake}>
      <video
        ref={el}
        muted
        playsInline
        onLoadedData={() => setState("ready")}
        onWaiting={stalled}
        onError={() => el.current?.currentSrc && (tries < 2 ? setTries(tries + 1) : videoFailed(track))}
        onClick={() => (mini ? usePlayer.getState().patch({ nowOpen: true }) : toggle())}
        onDoubleClick={() => !mini && setFull(!full)}
      />
      {/* The cover, blurred, until the first picture is there, so nothing flashes black. */}
      <div className={`video-cover ${state === "ready" ? "gone" : ""}`} style={{ backgroundImage: track.thumb ? `url("${track.thumb}")` : undefined }} aria-hidden="true" />
      {state === "wait" && <div className="video-msg"><span className="spinner" /></div>}
      {videoSubs && (subs || full) && !mini && state === "ready" && <VideoSubtitle track={track} />}
      {!full && chip}
      {mini ? (
        <div className="video-tools">
          <button className="icon-btn" title={playing ? "Pause" : "Play"} onClick={toggle}>{playing ? <IPause size={18} /> : <IPlay size={18} />}</button>
          <button className="icon-btn" title="Back to the player" onClick={() => usePlayer.getState().patch({ nowOpen: true })}><IExpand size={16} /></button>
          <button className="icon-btn" title="Close the video" onClick={() => void setVideoMode(false)}><IClose size={18} /></button>
        </div>
      ) : bare && !full ? (
        <div className="video-tools">{tools}</div>
      ) : (
        <div className="video-bar">
          <Seek />
          <div className="video-row">
            <button className="icon-btn" title="Previous (Shift+Left)" onClick={() => prev()}><IPrev size={18} /></button>
            <button className="icon-btn" title={playing ? "Pause (Space)" : "Play (Space)"} onClick={toggle}>{playing ? <IPause size={22} /> : <IPlay size={22} />}</button>
            <button className="icon-btn" title="Next (Shift+Right)" onClick={() => next()}><INext size={18} /></button>
            <button className="tool" title="Back 10 seconds" onClick={() => seekBy(-10)}>−10</button>
            <button className="tool" title="Forward 10 seconds" onClick={() => seekBy(10)}>+10</button>
            {(full || theater) && <span className="video-title ellipsis">{track.title}</span>}
            <span className="grow" />
            {tools}
          </div>
        </div>
      )}
    </div>
  );
}

/** The control panel's Video page. */
export function VideoPanel() {
  const { videoHeight, videoSubs, set } = useSettings();
  const track = usePlayer((s) => s.queue[s.index]);
  const on = useVideo((s) => s.on);
  const film = document.querySelector<HTMLVideoElement>(".np-video video");
  return (
    <div className="board-page">
      <Toggle title="Play the music video" note="Songs without one keep their cover" on={on} onChange={(v) => void setVideoMode(v)} />
      <Part title={film?.videoHeight ? `Quality, now ${film.videoWidth} × ${film.videoHeight}` : "Quality"}><Segs label="Quality, up to" list={HEIGHTS} value={videoHeight} set={(v) => set({ videoHeight: v })} /></Part>
      <Part title="Picture"><Pick of="videoFit" label="Picture" list={VIDEO_FITS} /></Part>
      <Switch of="videoSubs" title="Lyrics as subtitles" />
      {videoSubs && (
        <>
          <Part title="Subtitle size"><Pick of="subSize" label="Subtitle size" list={THREE_SIZES} /></Part>
          <Part title="Subtitle place"><Pick of="subPlace" label="Subtitle place" list={SUB_PLACES} /></Part>
          <Switch of="subBox" title="Dark box behind them" />
        </>
      )}
      <Switch of="videoMini" title="Keep it in a corner on other pages" />
      {track && !isLocalId(track.id) && (
        <div className="nudge-row">
          <button className="chip" onClick={() => pickVideo(track)}>Wrong video? Pick another</button>
          <button className="chip" onClick={() => downloadSheet(track)}>Download…</button>
        </div>
      )}
    </div>
  );
}

/** The video in a corner while you look at other pages. */
export function MiniVideo() {
  const track = usePlayer((s) => s.queue[s.index]);
  const on = useVideo((s) => !!shownVideo(track?.id)(s));
  const want = useSettings((s) => s.videoMini);
  const nowOpen = usePlayer((s) => s.nowOpen);
  if (!track || !on || !want || nowOpen || isLocalId(track.id)) return null;
  return <VideoView key={track.id} track={track} mini />;
}
