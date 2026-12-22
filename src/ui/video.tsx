// The music video: a muted picture that follows the audio element, with its own controls.

import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isLocalId } from "../library/localFiles";
import { usePlayer } from "../player/store";
import { audioElement, next, prev, seekBy, setVideoMode, toggle, useVideo, videoUrlFor } from "../player/engine";
import { useSettings, type Values } from "../theme/settings";
import { useAsync } from "../lib/useAsync";
import { activeLine } from "../lib/lyrics";
import { hash, useLyricsPrefs } from "../lib/lyricsPrefs";
import type { Track } from "../yt/types";
import { loadLyrics } from "./lyrics";
import { useMenu, type MenuItem } from "./common";
import { Seek } from "./seek";
import { IClose, IExpand, INext, IPause, IPlay, IPrev, ISettings } from "./icons";

/** The current line of the song's lyrics, as a subtitle over the video. */
function VideoSubtitle({ track }: { track: Track }) {
  const prefs = useLyricsPrefs();
  const pref = prefs.songs[track.id] ?? {};
  const source = pref.source ?? "auto";
  const custom = prefs.custom[track.id];
  const key = `${track.id}:${source}:${custom ? hash(custom) : ""}:${prefs.words ? "w" : ""}`;
  const res = useAsync(`lyrics:${key}`, () => loadLyrics(track, source, custom, prefs.words));
  const lines = res.data?.synced;
  const i = usePlayer((s) => (lines ? activeLine(lines, s.position + 0.15 - (pref.offset ?? 0)) : -1));
  const { subSize, subPlace, subBox } = useSettings();
  const text = lines && i >= 0 ? lines[i].text : "";
  return text ? <div className={`video-sub sub-${subSize} sub-${subPlace} ${subBox ? "boxed" : ""}`}><span key={i}>{text}</span></div> : null;
}

/** Fills the whole screen. The window itself goes full screen too, which a plain browser can't do. */
async function wholeScreen(on: boolean) {
  try {
    await getCurrentWindow().setFullscreen(on);
  } catch {
    /* in a browser the video just fills the page */
  }
}

type Props = { track: Track; mini?: boolean; theater?: boolean; setTheater?: (b: boolean) => void };

export function VideoView({ track, mini = false, theater = false, setTheater }: Props) {
  const vid = useVideo((s) => s.map[track.id]);
  const problem = useVideo((s) => s.error);
  const { videoSubs, videoFit, videoHeight, set } = useSettings();
  const playing = usePlayer((s) => s.playing);
  const el = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"wait" | "ready" | "error">("wait");
  const [msg, setMsg] = useState("");
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true); // controls showing
  const idle = useRef(0);

  useEffect(() => {
    if (!vid) return;
    let live = true;
    setState("wait");
    videoUrlFor(vid)
      .then((url) => {
        if (live && el.current) el.current.src = url;
      })
      .catch((e: unknown) => {
        if (!live) return;
        console.warn("[kairos] video failed", e);
        setState("error");
        setMsg(/not a bot|sign in/i.test(String(e)) ? "YouTube wants this connection to prove it isn't a bot." : "This video couldn't load.");
      });
    const v = el.current;
    return () => {
      live = false;
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
    };
  }, [vid, videoHeight]);

  useEffect(() => {
    // Keep the picture on the sound: same play state, speed and time (within 0.35 s).
    const t = setInterval(() => {
      const v = el.current;
      const a = audioElement();
      if (!v || !v.currentSrc || v.readyState < 1) return;
      if (Math.abs(v.playbackRate - a.playbackRate) > 0.01) v.playbackRate = a.playbackRate;
      if (Math.abs(v.currentTime - a.currentTime) > 0.35) v.currentTime = a.currentTime;
      if (a.paused && !v.paused) v.pause();
      else if (!a.paused && v.paused && !v.ended) void v.play().catch(() => undefined);
    }, 200);
    return () => clearInterval(t);
  }, []);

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
      else if (e.key === "Escape" && full && !useMenu.getState().open) {
        e.stopImmediatePropagation(); // Esc leaves full screen first, then closes the player
        setFull(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [full, mini]);
  useEffect(() => {
    if (!full) return;
    void wholeScreen(true);
    return () => void wholeScreen(false);
  }, [full]);

  const pick = <K extends keyof Values>(key: K, list: [Values[K], string][]): MenuItem[] =>
    list.map(([v, label]) => ({ label: `${useSettings.getState()[key] === v ? "✓ " : ""}${label}`, onClick: () => set({ [key]: v } as Partial<Values>) }));
  const bad = problem || state === "error";
  return (
    <div className={`np-video ${full ? "full" : ""} ${mini ? "mini" : ""} ${awake || !playing ? "awake" : ""} fit-${videoFit}`} onPointerMove={wake} onPointerLeave={() => setAwake(false)} onFocus={wake}>
      <video
        ref={el}
        muted
        playsInline
        onLoadedData={() => setState("ready")}
        onError={() => (setState("error"), setMsg("The video didn't load."))}
        onClick={() => (mini ? usePlayer.getState().patch({ nowOpen: true }) : toggle())}
        onDoubleClick={() => !mini && setFull(!full)}
      />
      {state === "wait" && !problem && <div className="video-msg"><span className="spinner" /><span>Loading the video…</span></div>}
      {bad && <div className="video-msg">{problem ?? msg} The song keeps playing.</div>}
      {videoSubs && !mini && state === "ready" && <VideoSubtitle track={track} />}
      {mini ? (
        <div className="video-tools">
          <button className="icon-btn" title={playing ? "Pause" : "Play"} onClick={toggle}>{playing ? <IPause size={18} /> : <IPlay size={18} />}</button>
          <button className="icon-btn" title="Back to the player" onClick={() => usePlayer.getState().patch({ nowOpen: true })}><IExpand size={16} /></button>
          <button className="icon-btn" title="Close the video" onClick={() => void setVideoMode(false)}><IClose size={18} /></button>
        </div>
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
            <button className={`tool ${videoSubs ? "on" : ""}`} aria-pressed={videoSubs} title="Lyrics as subtitles" onClick={() => set({ videoSubs: !videoSubs })}>CC</button>
            <button
              className="tool"
              title="Video settings"
              onClick={(e) =>
                useMenu.getState().show(e, [
                  { label: "Quality", sub: pick("videoHeight", [[480, "Up to 480p"], [720, "Up to 720p"], [1080, "Up to 1080p"]]) },
                  { label: "Picture", sub: pick("videoFit", [["contain", "Whole picture"], ["cover", "Fill the frame"]]) },
                  { label: "Subtitle size", sub: pick("subSize", [["s", "Small"], ["m", "Medium"], ["l", "Large"]]) },
                  { label: "Subtitle place", sub: pick("subPlace", [["bottom", "Bottom"], ["top", "Top"]]) },
                  { label: "Subtitle background", sub: pick("subBox", [[true, "Dark box"], [false, "None"]]) },
                ])
              }
            >
              <ISettings size={18} />
            </button>
            {!full && setTheater && <button className="tool" onClick={() => setTheater(!theater)}>{theater ? "Smaller" : "Bigger"}</button>}
            <button className="tool" title={full ? "Leave full screen (F)" : "Full screen (F)"} onClick={() => setFull(!full)}><IExpand size={18} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The video in a corner while you look at other pages. */
export function MiniVideo() {
  const track = usePlayer((s) => s.queue[s.index]);
  const on = useVideo((s) => s.on);
  const want = useSettings((s) => s.videoMini);
  const nowOpen = usePlayer((s) => s.nowOpen);
  if (!track || !on || !want || nowOpen || isLocalId(track.id)) return null;
  return <VideoView key={track.id} track={track} mini />;
}
