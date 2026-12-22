// Settings, in sections. The pictures of seek bars, pets and lyrics are the real ones.

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { create } from "zustand";
import { checkForUpdate, downloadUpdate, installUpdate, openUpdate, useUpdate } from "../lib/updates";
import { LANGUAGES, useLyricsPrefs } from "../lib/lyricsPrefs";
import { BANDS, PRESETS, useSound } from "../player/sound";
import { usePlayer } from "../player/store";
import { clearCache, sizeText, useOffline } from "../library/offline";
import { backUp, restore } from "../library/backup";
import { DEFAULTS, LOOKS, useSettings, values, type Template, type Theme, type Values } from "../theme/settings";
import { confirmed } from "./common";
import { DIMS, MODES, MOTIONS, NOW_SIZES, useLyricsLook, WORD_MOTIONS } from "./lyrics";
import { useNav } from "./nav";
import { PetArt } from "./petArt";
import { PET_NAMES, PET_PLACES } from "./pets";
import { SEEK_SCENES, SeekArt, SIMPLE_SEEKS } from "./seek";
import { toast } from "./toast";

type Choice<K extends keyof Values> = readonly (readonly [Values[K], string])[];
export const COVERS: Choice<"coverShape"> = [["cover", "Plain"], ["framed", "Framed"], ["record", "Spinning record"]];
export const BEATS: Choice<"beat"> = [["off", "Off"], ["gentle", "Gentle"], ["normal", "Normal"], ["strong", "Strong"]];
export const VISUALS: Choice<"visual"> = [["off", "No visualiser"], ["bars", "Bars"], ["wave", "Wave"], ["dots", "Dots"]];

const SECTIONS = [
  ["look", "Look"],
  ["player", "Player"],
  ["lyrics", "Lyrics"],
  ["effects", "Beat and pets"],
  ["video", "Video"],
  ["sound", "Sound"],
  ["storage", "Storage and backup"],
  ["about", "About"],
] as const;
export type Section = (typeof SECTIONS)[number][0];
const useSection = create<{ at: Section }>(() => ({ at: "look" }));

export function openSettings(at: Section) {
  useSection.setState({ at });
  usePlayer.getState().patch({ nowOpen: false }); // also when Settings is already the page behind
  useNav.getState().go({ name: "settings" });
}

/** Chips for one setting. */
function Pick<K extends keyof Values>({ of, list, label }: { of: K; list: Choice<K>; label: string }) {
  const now = useSettings((s) => s[of]);
  const set = useSettings((s) => s.set);
  return (
    <div className="tabs" role="group" aria-label={label}>
      {list.map(([v, text]) => (
        <button key={String(v)} className={`chip ${now === v ? "on" : ""}`} aria-pressed={now === v} onClick={() => set({ [of]: v } as Partial<Values>)}>
          {text}
        </button>
      ))}
    </div>
  );
}

type Flags = { [K in keyof Values]: Values[K] extends boolean ? K : never }[keyof Values];
function Switch({ of, children }: { of: Flags; children: ReactNode }) {
  const on = useSettings((s) => s[of]);
  const set = useSettings((s) => s.set);
  return (
    <label className="switch">
      <input type="checkbox" checked={on} onChange={(e) => set({ [of]: e.target.checked })} />
      <span>{children}</span>
    </label>
  );
}

const Group = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => (
  <section className="setting">
    <h2>{title}</h2>
    {children}
    {note && <p className="setting-note">{note}</p>}
  </section>
);

// Each look: name, what it's like, and the theme it starts with.
const LOOK_INFO: Record<Template, { label: string; about: string; theme?: Theme }> = {
  sleeve: { label: "Sleeve", about: "The album you're playing stays on the left" },
  studio: { label: "Studio", about: "Compact, with a sidebar and lists", theme: "dark" },
  gallery: { label: "Gallery", about: "Menu on top, big square covers", theme: "light" },
};
const ACCENTS = ["#f0b13c", "#ff7a59", "#f0577a", "#c678f0", "#7d8cff", "#45b4f0", "#3fc9a4", "#8fcf4a"];
const MENU: [string, string][] = [["stats", "Stats"], ["liked", "Liked songs"], ["history", "Recently played"], ["downloads", "Downloads"], ["localfiles", "Music on this PC"]];

function LookSettings() {
  const s = useSettings();
  return (
    <>
      <Group title="Layout">
        <div className="looks">
          {LOOKS.map((id) => (
            <button key={id} className={`look ${s.template === id ? "on" : ""}`} aria-pressed={s.template === id} onClick={() => s.set({ template: id, theme: LOOK_INFO[id].theme ?? s.theme })}>
              <span className={`sw sw-${id}`} aria-hidden="true"><i /><i /><i /></span>
              <b>{LOOK_INFO[id].label}</b>
              <span className="fine">{LOOK_INFO[id].about}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group title="Theme">
        <Pick of="theme" label="Theme" list={[["dark", "Dark"], ["light", "Light"], ["black", "Pure black"]]} />
      </Group>
      <Group title="Accent colour">
        <Switch of="followArt">Take it from the cover of the song that's playing</Switch>
        {!s.followArt && (
          <div className="swatches" role="group" aria-label="Accent colour">
            {ACCENTS.map((c) => (
              <button key={c} className={s.accent === c ? "on" : ""} aria-pressed={s.accent === c} aria-label={c} style={{ background: c }} onClick={() => s.set({ accent: c })} />
            ))}
            <label className="swatch-own">
              <input type="color" value={s.accent} onChange={(e) => s.set({ accent: e.target.value })} />
              Your own
            </label>
          </div>
        )}
      </Group>
      <Group title="Blurred cover behind the app">
        <Pick of="blur" label="How much of the cover shows" list={[["off", "Off"], ["soft", "Some"], ["strong", "More"]]} />
        {s.blur !== "off" && <Pick of="blurDepth" label="How blurred it is" list={[["clear", "Light blur"], ["soft", "Medium blur"], ["dreamy", "Heavy blur"]]} />}
      </Group>
      <Group title="Font">
        <Pick of="font" label="Font" list={[["look", "From the layout"], ["urbanist", "Urbanist"], ["segoe", "Segoe"], ["serif", "Serif"], ["mono", "Mono"]]} />
      </Group>
      <Group title="Corners">
        <Pick of="corners" label="Corners" list={[["look", "From the layout"], ["square", "Square"], ["soft", "Soft"], ["round", "Round"]]} />
      </Group>
      <Group title="Menu items" note="Home, Search and Library are always there. Hidden pages can still be opened from Library.">
        <div className="tabs">
          {MENU.map(([id, label]) => {
            const on = !s.hidden.includes(id);
            return (
              <button key={id} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => s.set({ hidden: on ? [...s.hidden, id] : s.hidden.filter((x) => x !== id) })}>
                {label}
              </button>
            );
          })}
        </div>
      </Group>
    </>
  );
}

function PlayerSettings() {
  const s = useSettings();
  const id = usePlayer((p) => p.queue[p.index]?.id ?? "");
  const bars = (list: typeof SIMPLE_SEEKS, kind: string) => (
    <div className="scene-pick">
      {list.map(([scene, label]) => (
        <button key={scene} className={s.seekScene === scene ? "on" : ""} aria-pressed={s.seekScene === scene} onClick={() => s.set({ seekScene: scene })}>
          <span className={`sk sk-${scene} ${kind}`} style={{ ["--pct" as string]: "45%" }}>
            <span className="sk-clip"><SeekArt scene={scene} id={id} /></span>
            <i className="sk-knob" />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <Group title="Cover">
        <Pick of="coverShape" label="Cover" list={COVERS} />
      </Group>
      <Group title="Simple seek bars">{bars(SIMPLE_SEEKS, "simple")}</Group>
      <Group title="Picture seek bars" note="These show in the big player. The bottom bar shows a line instead.">{bars(SEEK_SCENES, "scene")}</Group>
      <Group title="Seek bar movement" note="No motion also stops beat effects, the visualiser and the pet's dancing.">
        <Pick of="motion" label="Movement" list={[["off", "No motion"], ["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]} />
        <Switch of="timeLeft">Show the time left instead of the song's length</Switch>
      </Group>
      <Group title="Playing">
        <Switch of="smartShuffle">Smart shuffle: spread out songs by the same artist and album</Switch>
        <Switch of="gapless">Gapless: get the next song ready so it starts the moment this one ends</Switch>
      </Group>
    </>
  );
}

/** Sings its line over and over, so you see the word animation you pick. */
function SungSample({ words }: { words: boolean }) {
  const [sung, setSung] = useState(0);
  const text = ["The ", "line ", "being ", "sung"];
  useEffect(() => {
    if (!words) return;
    const t = setInterval(() => setSung((n) => (n + 1) % 8), 450);
    return () => clearInterval(t);
  }, [words]);
  if (!words) return text.join("");
  return text.map((w, i) => (
    <Fragment key={i}><span className={`w ${i < sung ? "on" : ""} ${i === sung - 1 ? "at" : ""}`} style={{ "--d": "0.4s" } as CSSProperties}>{w.trim()}</span> </Fragment>
  ));
}

function LyricsSettings() {
  const ly = useLyricsPrefs();
  const look = useLyricsLook();
  const s = useSettings();
  return (
    <>
      <div className={`lyr-sample lyrics synced ${look} mo-${s.lyricsMotion}`} aria-hidden="true">
        <span className="lyric">The line before it</span>
        <span className="lyric now"><SungSample words={ly.words} /></span>
        <span className="lyric">The line after it</span>
      </div>
      <Group title="Style" note="Every style except Scroll needs lyrics with timing. Without it you see the plain text.">
        <div className="tabs">
          {MODES.map(([id, label]) => (
            <button key={id} className={`chip ${ly.style === id ? "on" : ""}`} aria-pressed={ly.style === id} onClick={() => ly.set({ style: id })}>{label}</button>
          ))}
        </div>
      </Group>
      <Group title="Alignment"><Pick of="lyricsAlign" label="Alignment" list={[["left", "Left"], ["center", "Centre"], ["right", "Right"]]} /></Group>
      <Group title="Size"><Pick of="lyricsSize" label="Size" list={[["s", "Small"], ["m", "Medium"], ["l", "Large"], ["xl", "Huge"]]} /></Group>
      <Group title="Size of the sung line" note="Next to the other lines, for the Scroll style."><Pick of="lyricsNow" label="Size of the sung line" list={(Object.keys(NOW_SIZES) as (keyof typeof NOW_SIZES)[]).map((k) => [k, NOW_SIZES[k]] as const)} /></Group>
      <Group title="The other lines" note="How bright they are, for the Scroll style."><Pick of="lyricsDim" label="Brightness of the other lines" list={(Object.keys(DIMS) as (keyof typeof DIMS)[]).map((k) => [k, DIMS[k]] as const)} /></Group>
      <Group title="How the sung line stands out" note="For the Scroll style."><Pick of="lyricsMotion" label="Animation" list={(Object.keys(MOTIONS) as (keyof typeof MOTIONS)[]).map((m) => [m, MOTIONS[m]] as const)} /></Group>
      <Group title="Space between lines"><Pick of="lyricsSpacing" label="Spacing" list={[["tight", "Tight"], ["normal", "Normal"], ["airy", "Airy"]]} /></Group>
      <Group title="Word by word">
        <label className="switch">
          <input type="checkbox" checked={ly.words} onChange={(e) => ly.set({ words: e.target.checked })} />
          <span>Light up each word as it's sung. Lyrics without word timing get a close guess.</span>
        </label>
      </Group>
      {ly.words && <Group title="Word animation"><Pick of="lyricsWord" label="Word animation" list={(Object.keys(WORD_MOTIONS) as (keyof typeof WORD_MOTIONS)[]).map((k) => [k, WORD_MOTIONS[k]] as const)} /></Group>}
      <Group title="Translate lyrics into">
        <select className="select" value={ly.to} aria-label="Language" onChange={(e) => ly.set({ to: e.target.value })}>
          {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </Group>
    </>
  );
}

function EffectSettings() {
  const s = useSettings();
  return (
    <>
      <Group title="Beat effects" note="Kairos listens to the song as it plays and moves things on the beat. Off by default, because it uses a little more power.">
        <Pick of="beat" label="Beat effects" list={BEATS} />
        {s.beat !== "off" && (
          <>
            <Switch of="beatCover">Move the cover</Switch>
            <Switch of="beatBack">Move the background</Switch>
            <Switch of="beatLyrics">Move the sung line</Switch>
          </>
        )}
      </Group>
      <Group title="Visualiser" note="Drawn behind the full player.">
        <Pick of="visual" label="Visualiser" list={VISUALS} />
      </Group>
      <Group title="Pet" note="Click it and it talks. Pick it up and drop it anywhere. Right-click it for its menu.">
        <div className="pet-pick">
          {(Object.keys(PET_NAMES) as (keyof typeof PET_NAMES)[]).map((p) => (
            <button key={p} className={s.pet === p ? "on" : ""} aria-pressed={s.pet === p} onClick={() => s.set({ pet: p })}>
              <span className="pet-pic"><PetArt pet={p} /></span>
              {PET_NAMES[p]}
            </button>
          ))}
        </div>
        {s.pet !== "off" && (
          <>
            <Pick of="petPlace" label="Where it lives" list={PET_PLACES} />
            <Pick of="petSize" label="Pet size" list={[["s", "Small"], ["m", "Medium"], ["l", "Large"]]} />
            <input className="text-input" aria-label="Pet's name" placeholder="Give it a name" maxLength={24} value={s.petName} onChange={(e) => s.set({ petName: e.target.value })} />
          </>
        )}
      </Group>
    </>
  );
}

function VideoSettings() {
  return (
    <>
      <Group title="Quality"><Pick of="videoHeight" label="Quality" list={[[480, "Up to 480p"], [720, "Up to 720p"], [1080, "Up to 1080p"]]} /></Group>
      <Group title="Picture"><Pick of="videoFit" label="Picture" list={[["contain", "Whole picture"], ["cover", "Fill the frame"]]} /></Group>
      <Group title="Subtitles">
        <Switch of="videoSubs">Show lyrics as subtitles over videos</Switch>
        <Pick of="subSize" label="Subtitle size" list={[["s", "Small"], ["m", "Medium"], ["l", "Large"]]} />
        <Pick of="subPlace" label="Subtitle place" list={[["bottom", "At the bottom"], ["top", "At the top"]]} />
        <Switch of="subBox">Dark box behind them</Switch>
      </Group>
      <Group title="While you browse"><Switch of="videoMini">Keep the video in a small window when you close the player</Switch></Group>
    </>
  );
}

function SoundSettings() {
  const s = useSound();
  const setBand = (i: number, v: number) => {
    const gains = [...s.gains];
    gains[i] = v;
    s.set({ gains, preset: "Custom" });
  };
  return (
    <>
      <Group title="Audio quality" note="Applies from the next song. Downloads use this quality too.">
        <Pick of="quality" label="Audio quality" list={[["high", "High (160 kbps)"], ["normal", "Normal (128 kbps)"], ["low", "Data saver (~50 kbps)"]]} />
      </Group>
      <section className="setting">
        <h2>Equaliser</h2>
        <label className="switch">
          <input type="checkbox" checked={s.on} onChange={(e) => s.set({ on: e.target.checked })} />
          <span>Use the equaliser and sound effects</span>
        </label>
        <div className={`eq-box ${s.on ? "" : "off"}`} aria-disabled={!s.on}>
          <div className="tabs">
            {Object.keys(PRESETS).map((name) => (
              <button key={name} className={`chip ${s.preset === name ? "on" : ""}`} disabled={!s.on} onClick={() => s.set({ preset: name, gains: PRESETS[name] })}>
                {name}
              </button>
            ))}
            {s.preset === "Custom" && <span className="chip on">Custom</span>}
          </div>
          <div className="eq-bands">
            {BANDS.map((f, i) => (
              <label key={f} className="eq-band">
                <span className="eq-db">{s.gains[i] > 0 ? "+" : ""}{s.gains[i]}</span>
                <span className="eq-slot">
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={s.gains[i]}
                    style={{ ["--pct" as string]: `${((s.gains[i] + 12) / 24) * 100}%` }}
                    disabled={!s.on}
                    aria-label={`${f < 1000 ? f : f / 1000 + "k"} Hz`}
                    onChange={(e) => setBand(i, Number(e.target.value))}
                    onDoubleClick={() => setBand(i, 0)}
                  />
                </span>
                <span className="eq-hz">{f < 1000 ? f : `${f / 1000}k`}</span>
              </label>
            ))}
          </div>
          <label className="eq-row">
            <span>Bass boost</span>
            <input type="range" min={0} max={12} step={1} value={s.bass} style={{ ["--pct" as string]: `${(s.bass / 12) * 100}%` }} disabled={!s.on} onChange={(e) => s.set({ bass: Number(e.target.value) })} />
            <span className="eq-db">{s.bass ? `+${s.bass} dB` : "Off"}</span>
          </label>
          <label className="switch">
            <input type="checkbox" checked={s.level} disabled={!s.on} onChange={(e) => s.set({ level: e.target.checked })} />
            <span>Even out loud and quiet songs</span>
          </label>
          <p className="setting-note">Double-click a slider to reset it. Changes are instant.</p>
        </div>
      </section>
    </>
  );
}

function StorageSettings() {
  const cacheBytes = useOffline((x) => Object.values(x.saved).filter((v) => v.kind === "cache").reduce((n, v) => n + v.size, 0));
  return (
    <>
      <Group
        title="Keep songs you play"
        note={
          <>
            Songs you play are saved on this PC up to this size, so they start instantly and play offline. Now using {sizeText(cacheBytes)}.{" "}
            <button className="link" onClick={() => void clearCache().then(() => toast("Cache cleared"))}>Clear it</button>
          </>
        }
      >
        <Pick of="cacheMb" label="Space to use" list={[[0, "Off"], [512, "512 MB"], [1024, "1 GB"], [2048, "2 GB"], [5120, "5 GB"]]} />
      </Group>
      <Group title="Backup">
        <p className="fine">One file with your liked songs, playlists, saved albums and artists, listening history, lyrics you edited and settings. Restoring only adds; it never removes anything.</p>
        <div className="tabs">
          <button className="btn" onClick={() => backUp().then((p) => p && toast("Backup saved")).catch((e) => toast(`Couldn't save the backup: ${e}`))}>
            Back up to a file
          </button>
          <button
            className="btn"
            onClick={() =>
              restore(() => confirmed("Restore the settings too?", "The backup also holds how the app looked and behaved. Your library is restored either way.", "Restore settings", "Only my library"))
                .then((r) => r && toast(`Restored ${r.liked} liked songs, ${r.playlists} playlists, ${r.saved} saved items and ${r.plays} plays`))
                .catch((e) => toast(e instanceof Error ? e.message : `Couldn't restore: ${e}`))
            }
          >
            Restore from a file
          </button>
        </div>
      </Group>
      <Group title="Start over" note="Your music, playlists and downloads stay.">
        <div className="tabs">
          <button
            className="btn"
            onClick={() => {
              const old = values();
              useSettings.getState().set(DEFAULTS);
              toast("Settings are back to how they came", { label: "Undo", run: () => useSettings.getState().set(old) });
            }}
          >
            Reset settings
          </button>
        </div>
      </Group>
    </>
  );
}

const KEYS = [
  ["Space", "Play or pause"],
  ["← / →", "Back or forward 5 seconds"],
  ["Shift + ← / →", "Previous or next song"],
  ["↑ / ↓", "Volume up or down"],
  ["M", "Mute"],
  ["L", "Lyrics"],
  ["Q", "Up next"],
  ["F", "Full screen, while a video shows"],
  ["Ctrl + K", "Search"],
  ["Esc", "Close Now Playing"],
];

/** The one button that moves an update along: download, then restart. */
export function UpdateSteps() {
  const { stage, share, error } = useUpdate();
  if (stage === "loading")
    return (
      <div className="update-load">
        <progress value={share} aria-label="Downloading the update" />
        <span className="fine">Downloading, {Math.round(share * 100)}%</span>
      </div>
    );
  if (stage === "ready")
    return (
      <>
        <span className="fine">Downloaded and checked. Kairos closes for a moment and opens again.</span>
        <div className="update-actions"><button className="btn primary sm" onClick={() => void installUpdate()}>Restart and update</button></div>
      </>
    );
  return (
    <>
      {stage === "failed" && <span className="fine">{error}</span>}
      <div className="update-actions">
        <button className="btn primary sm" onClick={() => void downloadUpdate()}>{stage === "failed" ? "Try again" : "Update now"}</button>
        {stage === "failed" && <button className="btn ghost sm" onClick={openUpdate}>Get it from the website</button>}
      </div>
    </>
  );
}

function AboutSettings() {
  const update = useUpdate((s) => s.update);
  const [version, setVersion] = useState("");
  useEffect(() => {
    void getVersion().then(setVersion).catch(() => undefined);
  }, []);
  return (
    <>
      <Group title="Updates">
        <p className="setting-note">You have Kairos {version || "…"}.</p>
        {update ? (
          <div className="update-card">
            <b>Kairos {update.version} is out</b>
            {update.notes && <p className="update-notes">{update.notes}</p>}
            <UpdateSteps />
          </div>
        ) : (
          <div className="tabs">
            <button className="btn" onClick={() => checkForUpdate(true).then((u) => u || toast("You have the newest version"), () => toast("Couldn't check for updates. Try again later."))}>Check for updates</button>
          </div>
        )}
      </Group>
      <Group title="Keyboard shortcuts">
        <dl className="keys">
          {KEYS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}
        </dl>
      </Group>
      <p className="fine">Kairos Music reads YouTube Music anonymously from your own PC. Your likes, playlists and history are stored only on this PC.</p>
    </>
  );
}

const PAGES: Record<Section, () => ReactNode> = {
  look: LookSettings, player: PlayerSettings, lyrics: LyricsSettings, effects: EffectSettings,
  video: VideoSettings, sound: SoundSettings, storage: StorageSettings, about: AboutSettings,
};

export function Settings() {
  const at = useSection((s) => s.at);
  const Body = PAGES[at];
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.closest(".main")?.scrollTo({ top: 0 });
  }, [at]);
  return (
    <div className="page settings" ref={top}>
      <h1 className="greeting">Make it <b>yours</b></h1>
      <div className="set-cols">
        <nav className="set-nav" aria-label="Settings sections">
          {SECTIONS.map(([id, label]) => (
            <button key={id} className={at === id ? "on" : ""} aria-current={at === id ? "page" : undefined} onClick={() => useSection.setState({ at: id })}>{label}</button>
          ))}
        </nav>
        <div className="set-body" key={at}><Body /></div>
      </div>
    </div>
  );
}
