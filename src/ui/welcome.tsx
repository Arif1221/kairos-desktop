// The tour of a new Kairos, and what's new after an update. Each comes by itself once (lib/seen.ts), and again from Settings, About.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { NEWS, useSeen } from "../lib/seen";
import { LOOKS, useSettings, type Values } from "../theme/settings";
import { type BackId } from "./backdrop";
import { showBoard, useBoard } from "./board";
import { backPic, Part, Pick } from "./controls";
import { IClose, IForward, IMini, IPalette, IPeople, IRain, ISearch } from "./icons";
import { useNav, useSide, type Route } from "./nav";
import { PIC_NAMES } from "./picArt";
import { SILK_NAMES } from "./silkArt";
import { LOOK_INFO, THEMES } from "./settings";
import { useAlone, View } from "./zen";

// ---- the tour ----

const CLAIMS: [BackId, string, string][] = [
  ["ocean", "Every song you can think of.", "Songs, albums and videos from YouTube Music, in an app made for your desktop."],
  ["aurora", "No ads. No\u00a0account.", "There's nothing to sign up for. What you play stays on this PC."],
  ["loft", "Lyrics made for singing.", "Word by word, in seven styles, with a translation if you want one."],
  ["glass", "Rain, whenever you like.", "Real recordings to mix with your music, and a Zen mode for when it should stop."],
  ["cliff", "Whole worlds to rest in.", "Zen mode has 21 of them, each with its own sounds."],
  ["silk", "Kairos.", "It's Greek for the right moment. This one is yours."],
];
const EACH = 4200; // ms for one of them
const PICKS: Values["back"][] = ["song", "silk", "satin", "drape", "smoke", "flow", "cover"];

export function Tour() {
  const [step, setStep] = useState<"show" | "look" | "start">("show");
  const [at, setAt] = useState(0);
  const [q, setQ] = useState("");
  const still = useSettings((s) => s.motion === "off");
  const box = useRef<HTMLElement>(null);
  useAlone(box);
  const last = at === CLAIMS.length - 1;
  const end = (to?: Route) => {
    useSeen.setState({ tour: true, news: NEWS });
    if (to) useNav.getState().go(to);
  };
  useEffect(() => {
    if (step !== "show" || last || still) return;
    const t = setTimeout(setAt, EACH, at + 1);
    return () => clearTimeout(t);
  }, [step, at, last, still]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F11") return;
      e.stopImmediatePropagation(); // the app's own keys rest
      if (e.key === "Escape") return end();
      if (step !== "show") return;
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (by) setAt((n) => Math.max(0, Math.min(CLAIMS.length - 1, n + by)));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step]);

  if (step === "look")
    return (
      <section ref={box} className="tour-look" aria-label="Make it yours">
        <div className="tour-card">
          <header><h2>Make it yours</h2><p className="muted">Kairos changes behind this as you pick.</p></header>
          <div className="tour-picks">
            <Part title="Layout"><Pick of="template" label="Layout" list={LOOKS.map((id) => [id, LOOK_INFO[id].label] as const)} pic={(id) => <span className={`sw sw-${id}`}><i /><i /><i /></span>} /></Part>
            <Part title="Theme"><Pick of="theme" label="Theme" list={THEMES} pic={(id) => <span className={`sw th th-${id}`}><i /><i /><i /></span>} /></Part>
          </div>
          <Part title="Background"><Pick of="back" label="Background" list={PICKS.map((id) => [id, BACK_NAMES[id]!] as const)} pic={backPic} /></Part>
          <footer><button className="btn ghost" onClick={() => setStep("show")}>Back</button><span className="fine">Everything here, and a lot more, is in Settings.</span><button className="btn dark" onClick={() => setStep("start")}>Looks good <IForward size={18} /></button></footer>
        </div>
      </section>
    );
  return (
    <section ref={box} className="zen tour" aria-label="Welcome to Kairos">
      <View id={step === "start" ? "silk" : CLAIMS[at][0]} going />
      {step === "start" ? (
        <form className="tour-start" onSubmit={(e) => (e.preventDefault(), q.trim() && end({ name: "search", q: q.trim() }))}>
          <h1>What do you want to hear first?</h1>
          <div className="tour-search"><ISearch size={26} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="A song, an artist, an album" aria-label="Search" /><button disabled={!q.trim()}>Search</button></div>
          <div className="tour-other"><button type="button" onClick={() => end({ name: "import" })}>Bring my playlists from Spotify and others</button><button type="button" onClick={() => end()}>Just look around</button></div>
        </form>
      ) : (
        <>
          <div className="tour-say" key={at}>
            {last && <img src="/icon.webp" alt="" width={96} height={96} />}
            <h1>{CLAIMS[at][1].split(" ").map((w, i) => <span key={i}><i style={{ ["--i" as string]: i }}>{w}</i> </span>)}</h1>
            <p>{CLAIMS[at][2]}</p>
          </div>
          <div className="tour-foot">
            <div className="tour-bars">{CLAIMS.map(([id, name], i) => <button key={id} aria-label={name} aria-current={i === at} className={i < at ? "past" : i === at ? "now" : ""} onClick={() => setAt(i)}><i style={{ animationDuration: `${EACH}ms` }} /></button>)}</div>
            <button className="tour-skip" onClick={() => end()}>Skip</button>
            <button className="tour-go" onClick={() => setStep("look")}>Make it yours <IForward size={20} /></button>
          </div>
        </>
      )}
    </section>
  );
}
const BACK_NAMES: Partial<Record<Values["back"], string>> = { ...SILK_NAMES, ...PIC_NAMES, song: "By song", cover: "Album cover" };

// ---- what's new ----

const close = () => useSeen.setState({ news: NEWS });
const then = (run: () => void) => () => (close(), run());

const Tile = ({ className = "", art, title, text, go, run }: { className?: string; art: ReactNode; title: string; text: string; go: string; run: () => void }) => (
  <article className={`news-tile ${className}`}>
    <div className="news-art" aria-hidden="true">{art}</div>
    <h3>{title}</h3>
    <p>{text}</p>
    <button className="btn sm" onClick={then(run)}>{go}</button>
  </article>
);

const together = (page: string) => (useBoard.setState((d) => ({ page: { ...d.page, together: page } })), showBoard("together"));

export function News() {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current?.showModal();
    box.current?.focus(); // not a button, which would show a ring
  }, []);
  return (
    <dialog ref={box} tabIndex={-1} className="ask sheet news" aria-label="What's new in Kairos" onCancel={(e) => (e.preventDefault(), close())} onKeyDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.target === box.current && close()}>
      <header><h2>Eight new backgrounds, and a smoother app</h2><button className="icon-btn" aria-label="Close" onClick={close}><IClose size={20} /></button></header>
      <div className="news-grid">
        <Tile className="big" art={<img src="/pics/ember.webp" alt="" />} title="Ink, foil and light that move" text="Eight new backgrounds, in the colours of the cover or their own. Each song gets one, or pick your favourite." go="Choose one" run={() => (useBoard.setState((d) => ({ page: { ...d.page, look: "Background" } })), showBoard("look"))} />
        <Tile className="wide" art={<img src="/pics/flow.webp" alt="" />} title="Lyrics beside the page" text="Lyrics, Up next and Info open in a panel on the right, in every layout." go="Open lyrics" run={() => useSide.setState({ open: "lyrics" })} />
        <Tile className="wide" art={<img src="/pics/tunnel.webp" alt="" />} title="Performance mode, one click away" text="The lightning at the top keeps everything still, for a lighter app." go="Turn it on" run={() => useSettings.getState().set({ perf: "on" })} />
      </div>
      <ul className="news-more">
        <li><button onClick={then(() => together("With friends"))}><IPeople size={22} /><span><b>Listen together</b>Send a friend a link and hear the same song</span></button></li>
        <li><button onClick={then(() => (useBoard.setState((d) => ({ page: { ...d.page, moods: "Mix your own" } })), showBoard("moods")))}><IRain size={22} /><span><b>Mix your own sounds</b>Rain, fire and café together, saved under a name</span></button></li>
        <li><button onClick={then(() => together("My devices"))}><IMini size={22} /><span><b>Your phone is the remote</b>Scan a code once, and the music goes where you tap</span></button></li>
        <li><button onClick={then(() => showBoard("look"))}><IPalette size={22} /><span><b>Make it yours</b>Layout, theme and background, in one panel</span></button></li>
      </ul>
    </dialog>
  );
}
