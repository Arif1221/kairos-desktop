// Settings, grouped as in the Android app: pages, tabs inside the long ones, and a card per topic.
// The pictures of seek bars, pets and lyrics are the real ones.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { create } from "zustand";
import { checkForUpdate, downloadUpdate, installUpdate, MAKER, openMaker, openRepo, openUpdate, useUpdate } from "../lib/updates";
import { forgetPages } from "../lib/useAsync";
import { LANGUAGES, useLyricsPrefs } from "../lib/lyricsPrefs";
import { BANDS, PRESETS, useSound } from "../player/sound";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { useLocalFiles } from "../library/localFiles";
import { resetYt } from "../yt/client";
import { IClose, IGlobe, IHeadphones, IInfo, ILayout, IMusic, ILyrics, IPalette, IPaw, ISearch, ISettings, ISliders, IWave } from "./icons";
import { clearCache, sizeText, useOffline } from "../library/offline";
import { backUp, restore } from "../library/backup";
import { DEFAULTS, LOOKS, useSettings, values, type Template, type Theme, type Values } from "../theme/settings";
import { confirmed } from "./common";
import { DIMS, LyricsPreview, MODES, MOTIONS, NOW_SIZES, WORD_MOTIONS } from "./lyrics";
import { useNav } from "./nav";
import { PetArt } from "./petArt";
import { PET_NAMES, PET_PLACES } from "./pets";
import { SEEK_SCENES, SeekArt, SIMPLE_SEEKS } from "./seek";
import { toast } from "./toast";

type Choice<K extends keyof Values> = readonly (readonly [Values[K], string])[];
export const COVERS: Choice<"coverShape"> = [["cover", "Plain"], ["framed", "Framed"], ["record", "Spinning record"]];
export const BEATS: Choice<"beat"> = [["off", "Off"], ["gentle", "Gentle"], ["normal", "Normal"], ["strong", "Strong"]];
export const VISUALS: Choice<"visual"> = [["off", "No visualiser"], ["bars", "Bars"], ["wave", "Wave"], ["dots", "Dots"]];

const SECTIONS = {
  online: "Online",
  templates: "Templates",
  look: "Appearance",
  player: "Player",
  lyrics: "Lyrics",
  effects: "Beat and pets",
  playback: "Audio and playback",
  sound: "Equaliser",
  general: "General",
  library: "Library and backup",
  about: "About",
} as const;
export type Section = keyof typeof SECTIONS;
/** What sits together in the menu: online, how it looks, how it plays, your music. */
const MENU_GROUPS: Section[][] = [["online"], ["templates", "look", "player", "lyrics", "effects"], ["playback", "sound", "general"], ["library", "about"]];
const TABS: Partial<Record<Section, readonly string[]>> = {
  online: ["Streaming", "Storage", "Filters"],
  player: ["Seek bar", "Cover and video"],
  lyrics: ["Style", "Words and sources", "Translation"],
};

const useSection = create<{ at: Section; tab: number; find: string | null }>(() => ({ at: "online", tab: 0, find: null }));

export function openSettings(at: Section) {
  useSection.setState({ at, tab: 0, find: null });
  usePlayer.getState().patch({ nowOpen: false }); // also when Settings is already the page behind
  useNav.getState().go({ name: "settings" });
}

/** Every row you can search for: its title, page, tab, and other words people might type. */
const INDEX: [string, Section, number, string][] = [
  ["Offline mode", "online", 0, "internet data airplane no network"],
  ["Audio quality", "online", 0, "kbps bitrate streaming data saver"],
  ["Video quality", "online", 0, "720p 1080p 1440p 4k resolution hd"],
  ["Keep songs you play", "online", 1, "cache space storage offline"],
  ["Downloads", "online", 1, "offline saved space"],
  ["Hide explicit songs", "online", 2, "filter clean swear"],
  ["Hide video songs", "online", 2, "filter youtube videos"],
  ["Country", "online", 2, "region charts trends location"],
  ["Layout", "templates", 0, "sleeve studio gallery look whole app"],
  ["Theme", "look", 0, "dark light black night day amoled"],
  ["Accent colour", "look", 0, "color swatch album cover custom"],
  ["Blurred cover", "look", 0, "background blur wallpaper"],
  ["Font", "look", 0, "typeface text urbanist serif mono"],
  ["Corners", "look", 0, "round square radius shape"],
  ["Interface size", "look", 0, "zoom scale bigger smaller text"],
  ["Simple seek bars", "player", 0, "progress slider line"],
  ["Picture seek bars", "player", 0, "progress scene starry waves sunset"],
  ["Movement", "player", 0, "animation motion speed still"],
  ["Show the time left", "player", 0, "remaining length duration"],
  ["Cover", "player", 1, "artwork record framed vinyl"],
  ["Picture", "player", 1, "video fit fill crop"],
  ["Lyrics as subtitles", "player", 1, "video captions"],
  ["Small video window", "player", 1, "mini picture in picture pip"],
  ["Lyrics style", "lyrics", 0, "kinetic karaoke stack punch blur rise letter drop scroll"],
  ["Lyrics alignment", "lyrics", 0, "left right centre center"],
  ["Lyrics size", "lyrics", 0, "text font bigger smaller"],
  ["Size of the sung line", "lyrics", 0, "current line bigger"],
  ["The other lines", "lyrics", 0, "blur dim faint bright"],
  ["The sung line", "lyrics", 0, "animation wave grow slide glow"],
  ["Space between lines", "lyrics", 0, "spacing gap"],
  ["Follow the song", "lyrics", 0, "auto scroll autoscroll"],
  ["Word by word", "lyrics", 1, "karaoke sync highlight"],
  ["Word animation", "lyrics", 1, "sweep rise pop glow"],
  ["Lyrics sources", "lyrics", 1, "lrclib netease youtube provider fetch"],
  ["Translate or romanise", "lyrics", 2, "translation romanization latin letters"],
  ["Translate into", "lyrics", 2, "language translation"],
  ["Beat effects", "effects", 0, "bass pulse reactive glow"],
  ["Visualiser", "effects", 0, "visualizer bars wave spectrum"],
  ["Pet", "effects", 0, "kai record cat dog bunny fox panda penguin ghost robot sings along treat"],
  ["Autoplay", "playback", 0, "radio similar keep playing end of queue"],
  ["Smart shuffle", "playback", 0, "random spread"],
  ["Carry on where you left off", "playback", 0, "resume queue start"],
  ["Gapless", "playback", 0, "gap pause between songs"],
  ["Fade between songs", "playback", 0, "crossfade transition"],
  ["Pause when muted", "playback", 0, "mute volume"],
  ["Equaliser", "sound", 0, "equalizer eq bands bass boost presets"],
  ["Even out loud and quiet songs", "sound", 0, "normalise volume replaygain loudness"],
  ["Start page", "general", 0, "open home library startup"],
  ["Menu items", "general", 0, "sidebar hide show navigation tabs"],
  ["Keep the screen on", "general", 0, "sleep display awake"],
  ["Reset settings", "general", 0, "default start over"],
  ["Your music", "library", 0, "folders local files songs playlists import spotify"],
  ["Backup", "library", 0, "restore export file move"],
  ["Listening history", "library", 0, "clear stats plays privacy"],
  ["Updates", "about", 0, "version new release"],
  ["Keyboard shortcuts", "about", 0, "keys hotkeys"],
  ["Made by", "about", 0, "developer credit author sk arif hossain contact instagram github linkedin"],
];

export function findSettings(q: string) {
  const parts = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (title: string, more: string) => parts.every((p) => `${title.toLowerCase()} ${more}`.includes(p));
  // A match in the title comes before one in the other words.
  return INDEX.filter(([t, at, , words]) => hit(t, `${words} ${SECTIONS[at].toLowerCase()}`)).sort((a, b) => Number(hit(b[0], "")) - Number(hit(a[0], "")));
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
/** A setting that is on or off: its name, what it does, and the switch at the end of the row. */
function Switch({ of, title, note, then }: { of: Flags; title: string; note?: ReactNode; then?: () => void }) {
  const on = useSettings((s) => s[of]);
  const set = useSettings((s) => s.set);
  return <Toggle title={title} note={note} on={on} onChange={(v) => { set({ [of]: v }); then?.(); }} />;
}

const Toggle = ({ title, note, on, disabled, onChange }: { title: string; note?: ReactNode; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <label className="s-row switch" data-set={title}>
    <span className="s-text"><b>{title}</b>{note && <span className="setting-note">{note}</span>}</span>
    <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

/** One setting with its choices: at the end of the row when they fit, below it when they don't. */
const Item = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => (
  <div className="s-row" data-set={title}>
    <span className="s-text"><b>{title}</b>{note && <span className="setting-note">{note}</span>}</span>
    {children}
  </div>
);

/** A card about one topic. */
const Card = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => (
  <section className="s-card" data-set={title}>
    <h2>{title}</h2>
    {note && <p className="setting-note">{note}</p>}
    {children}
  </section>
);

/** Something changed what YouTube Music answers, so pages load again. */
const again = () => {
  forgetPages();
  toast("Pages you open from now on use this");
};

const COUNTRIES = ["IN", "US", "GB", "CA", "AU", "PK", "BD", "NP", "LK", "AE", "SA", "DE", "FR", "ES", "IT", "NL", "SE", "PL", "TR", "BR", "MX", "AR", "JP", "KR", "ID", "MY", "PH", "SG", "TH", "VN", "NG", "ZA", "EG"];
const countryName = new Intl.DisplayNames(["en"], { type: "region" });

function OnlineSettings({ tab }: { tab: number }) {
  const s = useSettings();
  const saved = useOffline((x) => x.saved);
  const size = (kind: "cache" | "download") => Object.values(saved).filter((v) => (v.kind === "cache") === (kind === "cache")).reduce((n, v) => n + v.size, 0);
  if (tab === 1)
    return (
      <Card title="Downloads and storage">
        <Item title="Downloads" note={`${sizeText(size("download"))} on this PC`}>
          <button className="btn sm" onClick={() => useNav.getState().go({ name: "downloads" })}>Manage downloads</button>
        </Item>
        <Item title="Keep songs you play" note="Saved on this PC up to this size, so they start at once and play offline.">
          <Pick of="cacheMb" label="Space to use" list={[[0, "Off"], [512, "512 MB"], [1024, "1 GB"], [2048, "2 GB"], [5120, "5 GB"]]} />
        </Item>
        <Item title="Clear those songs" note={`Now using ${sizeText(size("cache"))}. Downloads stay.`}>
          <button className="btn sm" onClick={() => void clearCache().then(() => toast("Cache cleared"))}>Clear</button>
        </Item>
      </Card>
    );
  if (tab === 2)
    return (
      <>
        <Card title="Hide from online results" note="In search, playlists, radio and Home. Songs you liked or saved are never hidden.">
          <Switch of="hideExplicit" title="Hide explicit songs" note="The ones YouTube Music marks with an E" then={again} />
          <Switch of="hideVideos" title="Hide video songs" note="Keeps official audio and drops plain YouTube videos. The Videos part of Search still shows them." then={again} />
        </Card>
        <Card title="Where you listen">
          <Item title="Country" note="Decides which charts, trends and songs YouTube Music shows.">
            <select className="select" value={s.country} aria-label="Country" onChange={(e) => { s.set({ country: e.target.value }); resetYt(); again(); }}>
              <option value="">Where you are</option>
              {COUNTRIES.map((c) => [countryName.of(c) ?? c, c]).sort().map(([name, c]) => <option key={c} value={c}>{name}</option>)}
            </select>
          </Item>
        </Card>
      </>
    );
  return (
    <>
      <Card title="Connection">
        <Switch of="offline" title="Offline mode" note={s.offline ? "On: only downloads, songs you played before and files on this PC." : "Stops all streaming, searching and lyrics lookups. Your downloads still play."} />
      </Card>
      <Card title="Streaming">
        <Item title="Audio quality" note="From the next song. Downloads use it too.">
          <Pick of="quality" label="Audio quality" list={[["high", "High (160 kbps)"], ["normal", "Normal (128 kbps)"], ["low", "Data saver (~50 kbps)"]]} />
        </Item>
        <Item title="Video quality" note="The best up to this, when the video has it"><Pick of="videoHeight" label="Video quality" list={[[480, "480p"], [720, "720p"], [1080, "1080p"], [1440, "1440p"], [2160, "4K"]]} /></Item>
      </Card>
    </>
  );
}

// Each look: name, what it's like, and the theme it starts with.
const LOOK_INFO: Record<Template, { label: string; about: string; theme?: Theme }> = {
  sleeve: { label: "Sleeve", about: "The album you're playing stays on the left" },
  studio: { label: "Studio", about: "Compact, with a sidebar and lists", theme: "dark" },
  gallery: { label: "Gallery", about: "Menu on top, big square covers", theme: "light" },
};
const ACCENTS = ["#f0b13c", "#ff7a59", "#f0577a", "#c678f0", "#7d8cff", "#45b4f0", "#3fc9a4", "#8fcf4a"];
const MENU: [string, string][] = [["stats", "Stats"], ["liked", "Liked songs"], ["history", "Recently played"], ["downloads", "Downloads"], ["localfiles", "Music on this PC"]];

function TemplateSettings() {
  const s = useSettings();
  return (
    <Card title="Layout" note="The whole look in one tap: where things sit, corners, type and theme.">
      <div className="looks">
        {LOOKS.map((id) => (
          <button key={id} className={`look ${s.template === id ? "on" : ""}`} aria-pressed={s.template === id} onClick={() => s.set({ template: id, theme: LOOK_INFO[id].theme ?? s.theme })}>
            <span className={`sw sw-${id}`} aria-hidden="true"><i /><i /><i /></span>
            <b>{LOOK_INFO[id].label}</b>
            <span className="fine">{LOOK_INFO[id].about}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}

function LookSettings() {
  const s = useSettings();
  return (
    <>
      <Card title="Colours">
        <Item title="Theme"><Pick of="theme" label="Theme" list={[["light", "Light"], ["dark", "Dark"], ["black", "Pure black"]]} /></Item>
        <Switch of="followArt" title="Accent colour" note="Take it from the cover of the song that's playing" />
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
      </Card>
      <Card title="Background">
        <Item title="Blurred cover" note="How much of the playing cover shows behind the app">
          <Pick of="blur" label="How much of the cover shows" list={[["off", "Off"], ["soft", "Some"], ["strong", "More"]]} />
        </Item>
        {s.blur !== "off" && <Item title="Blur amount"><Pick of="blurDepth" label="How blurred it is" list={[["clear", "Light"], ["soft", "Medium"], ["dreamy", "Heavy"]]} /></Item>}
      </Card>
      <Card title="Shapes, size and type">
        <Item title="Interface size" note="Makes everything in the window smaller or bigger"><Pick of="uiSize" label="Interface size" list={[["s", "Small"], ["m", "Normal"], ["l", "Large"], ["xl", "Huge"]]} /></Item>
        <Item title="Font"><Pick of="font" label="Font" list={[["look", "From the layout"], ["urbanist", "Urbanist"], ["segoe", "Segoe"], ["serif", "Serif"], ["mono", "Mono"]]} /></Item>
        <Item title="Corners"><Pick of="corners" label="Corners" list={[["look", "From the layout"], ["square", "Square"], ["soft", "Soft"], ["round", "Round"]]} /></Item>
      </Card>
    </>
  );
}

function GeneralSettings() {
  const s = useSettings();
  return (
    <>
      <Card title="Navigation">
        <Item title="Start page" note="Kairos opens on this page">
          <Pick of="startPage" label="Start page" list={[["home", "Home"], ["library", "Library"], ["liked", "Liked songs"], ["history", "Recently played"], ["downloads", "Downloads"], ["stats", "Stats"]]} />
        </Item>
        <Item title="Menu items" note="Home, Search and Library are always there. Hidden pages still open from Library.">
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
        </Item>
      </Card>
      <Card title="Behaviour">
        <Item title="Keep the screen on" note="While music plays. Windows won't dim or lock the screen by itself.">
          <Pick of="awake" label="Keep the screen on" list={[["off", "Never"], ["lyrics", "With lyrics open"], ["playing", "Always"]]} />
        </Item>
        <Item title="Reset settings" note="Your music, playlists and downloads stay.">
          <button
            className="btn sm"
            onClick={() => {
              const old = values();
              useSettings.getState().set(DEFAULTS);
              toast("Settings are back to how they came", { label: "Undo", run: () => useSettings.getState().set(old) });
            }}
          >
            Reset
          </button>
        </Item>
      </Card>
    </>
  );
}

function PlaybackSettings() {
  return (
    <>
      <Card title="Playback">
        <Switch of="autoplay" title="Autoplay" note="When the queue runs out, similar songs keep playing" />
        <Switch of="smartShuffle" title="Smart shuffle" note="Spreads out songs by the same artist and album" />
        <Switch of="resume" title="Carry on where you left off" note="Kairos opens with your last queue, song and position" />
      </Card>
      <Card title="Between songs">
        <Switch of="gapless" title="Gapless" note="The next song is ready before this one ends, so it starts at once" />
        <Item title="Fade between songs" note="One song fades out, then the next fades in. Songs of the same album are left alone.">
          <Pick of="fade" label="Fade between songs" list={[[0, "Off"], [2, "2 s"], [4, "4 s"], [6, "6 s"], [8, "8 s"]]} />
        </Item>
        <Switch of="pauseMuted" title="Pause when muted" note="Turning the sound back up plays again, if the mute was what paused it" />
      </Card>
    </>
  );
}

function PlayerSettings({ tab }: { tab: number }) {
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
  if (tab === 1)
    return (
      <>
        <Card title="Player">
          <Item title="Cover"><Pick of="coverShape" label="Cover" list={COVERS} /></Item>
        </Card>
        <Card title="Video">
          <Item title="Picture"><Pick of="videoFit" label="Picture" list={[["contain", "Whole picture"], ["cover", "Fill the frame"]]} /></Item>
          <Switch of="videoMini" title="Small video window" note="Keeps the video in a corner when you close the player" />
        </Card>
        <Card title="Subtitles">
          <Switch of="videoSubs" title="Lyrics as subtitles" note="Over videos, when the song has lyrics with timing" />
          <Item title="Subtitle size"><Pick of="subSize" label="Subtitle size" list={[["s", "Small"], ["m", "Medium"], ["l", "Large"]]} /></Item>
          <Item title="Subtitle place"><Pick of="subPlace" label="Subtitle place" list={[["bottom", "At the bottom"], ["top", "At the top"]]} /></Item>
          <Switch of="subBox" title="Dark box behind them" />
        </Card>
      </>
    );
  return (
    <>
      <Card title="Simple seek bars">{bars(SIMPLE_SEEKS, "simple")}</Card>
      <Card title="Picture seek bars" note="These show in the big player. The bottom bar shows a line instead.">{bars(SEEK_SCENES, "scene")}</Card>
      <Card title="Behaviour">
        <Item title="Movement" note="No motion also stops beat effects, the visualiser and the pet's dancing.">
          <Pick of="motion" label="Movement" list={[["off", "No motion"], ["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]} />
        </Item>
        <Switch of="timeLeft" title="Show the time left" note="Instead of the song's length" />
      </Card>
    </>
  );
}

function LyricsSettings({ tab }: { tab: number }) {
  const ly = useLyricsPrefs();
  const named = <K extends string>(o: Record<K, string>) => (Object.keys(o) as K[]).map((k) => [k, o[k]] as const);
  if (tab === 2)
    return (
      <Card title="Translation" note="Uses Google Translate, only for lyrics you open.">
        <Item title="Translate or romanise" note="Shown under each line. Romanise writes it in Latin letters.">
          <div className="tabs" role="group" aria-label="Translate or romanise">
            {([["off", "Off"], ["translate", "Translate"], ["romanize", "Romanise"]] as const).map(([id, label]) => (
              <button key={id} className={`chip ${ly.extra === id ? "on" : ""}`} aria-pressed={ly.extra === id} onClick={() => ly.set({ extra: id })}>{label}</button>
            ))}
          </div>
        </Item>
        <Item title="Translate into">
          <select className="select" value={ly.to} aria-label="Language" onChange={(e) => ly.set({ to: e.target.value })}>
            {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </Item>
      </Card>
    );
  if (tab === 1)
    return (
      <>
        <LyricsPreview />
        <Card title="Words">
          <Toggle title="Word by word" note="Lights up each word as it's sung. Lyrics without word timing get a close guess." on={ly.words} onChange={(words) => ly.set({ words })} />
          {ly.words && <Item title="Word animation" note="For the Scroll style"><Pick of="lyricsWord" label="Word animation" list={named(WORD_MOTIONS)} /></Item>}
        </Card>
        <Card title="Lyrics sources" note="Kairos asks these for you. You can still pick any of them for one song, in the player.">
          <Switch of="fromLrclib" title="LRCLIB" note="Timed lines for most songs" />
          <Switch of="fromNetease" title="NetEase" note="Has the timing of each word for many songs" />
          <Switch of="fromYoutube" title="YouTube Music" note="Plain text, when the others have nothing" />
        </Card>
      </>
    );
  return (
    <>
      <LyricsPreview />
      <Card title="Lyrics style" note="Every style except Scroll needs lyrics with timing. Without it you see the plain text.">
        <div className="tabs">
          {MODES.map(([id, label]) => (
            <button key={id} className={`chip ${ly.style === id ? "on" : ""}`} aria-pressed={ly.style === id} onClick={() => ly.set({ style: id })}>{label}</button>
          ))}
        </div>
      </Card>
      <Card title="Lyrics page">
        <Item title="Lyrics alignment"><Pick of="lyricsAlign" label="Alignment" list={[["left", "Left"], ["center", "Centre"], ["right", "Right"]]} /></Item>
        <Item title="Lyrics size"><Pick of="lyricsSize" label="Size" list={[["s", "Small"], ["m", "Medium"], ["l", "Large"], ["xl", "Huge"]]} /></Item>
      </Card>
      <Card title="Scroll style">
        <Item title="The sung line" note="How it stands out. Wave glides the lines up one after another."><Pick of="lyricsMotion" label="Animation" list={named(MOTIONS)} /></Item>
        <Item title="Size of the sung line" note="Next to the other lines"><Pick of="lyricsNow" label="Size of the sung line" list={named(NOW_SIZES)} /></Item>
        <Item title="The other lines"><Pick of="lyricsDim" label="Brightness of the other lines" list={named(DIMS)} /></Item>
        <Item title="Space between lines"><Pick of="lyricsSpacing" label="Spacing" list={[["tight", "Tight"], ["normal", "Normal"], ["airy", "Airy"]]} /></Item>
        <Switch of="lyricsFollow" title="Follow the song" note="Off keeps the list where you scrolled it" />
      </Card>
    </>
  );
}

function EffectSettings() {
  const s = useSettings();
  return (
    <>
      <Card title="On the beat">
        <Item title="Beat effects" note="Kairos listens to the song and moves things on the beat. It uses a little more power."><Pick of="beat" label="Beat effects" list={BEATS} /></Item>
        {s.beat !== "off" && (
          <>
            <Switch of="beatCover" title="Move the cover" />
            <Switch of="beatBack" title="Move the background" />
            <Switch of="beatLyrics" title="Move the sung line" />
          </>
        )}
        <Item title="Visualiser" note="Drawn behind the full player"><Pick of="visual" label="Visualiser" list={VISUALS} /></Item>
      </Card>
      <Card title="Pet" note="Click it, stroke it, or pick it up and drop it. It acts out words like love, jump and dance. Right-click it for a treat and its menu.">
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
            <Item title="Where it lives"><Pick of="petPlace" label="Where it lives" list={PET_PLACES} /></Item>
            <Item title="Sings along" note="Looks up the words of each song, also while the lyrics are closed"><Pick of="petSing" label="Sings along" list={[["words", "With the words"], ["mouth", "Just its mouth"], ["off", "Off"]]} /></Item>
            <Item title="Pet size"><Pick of="petSize" label="Pet size" list={[["s", "Small"], ["m", "Medium"], ["l", "Large"]]} /></Item>
            <Item title="Pet's name"><input className="text-input" aria-label="Pet's name" placeholder="Give it a name" maxLength={24} value={s.petName} onChange={(e) => s.set({ petName: e.target.value })} /></Item>
          </>
        )}
      </Card>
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
      <Card title="Equaliser">
        <Toggle title="Equaliser and sound effects" on={s.on} onChange={(on) => s.set({ on })} />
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
          <Toggle title="Even out loud and quiet songs" on={s.level} disabled={!s.on} onChange={(level) => s.set({ level })} />
          <p className="setting-note">Double-click a slider to reset it. Changes are instant.</p>
        </div>
      </Card>
  );
}

function LibrarySettings() {
  const { liked, playlists, plays, forgetPlays } = useLibrary();
  const files = useLocalFiles((x) => x.songs.length);
  const go = useNav((n) => n.go);
  return (
    <>
      <Card title="Your music" note={`${liked.length} liked songs, ${playlists.length} playlists, ${files} songs from folders on this PC`}>
        <div className="tabs">
          <button className="btn" onClick={() => go({ name: "localfiles" })}>Music folders</button>
          <button className="btn" onClick={() => go({ name: "import" })}>Import a playlist</button>
        </div>
      </Card>
      <Card title="Backup" note="One file with your liked songs, playlists, saved albums and artists, listening history, lyrics you edited and settings. Restoring only adds; it never removes anything.">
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
      </Card>
      <Card title="Listening history" note={`${plays.length} plays. Clearing them empties Stats, Recently played and what Home learned from you. Liked songs and playlists stay.`}>
        <div className="tabs">
          <button
            className="btn"
            disabled={!plays.length}
            onClick={() => void confirmed("Clear your listening history?", "Stats, Recently played and your mixes start from zero. This can't be undone.", "Clear history", "Keep it").then((yes) => {
              if (yes) forgetPlays();
            })}
          >
            Clear history…
          </button>
        </div>
      </Card>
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
  ["F", "Full screen, in the player"],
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
      <Card title="Updates" note={`You have Kairos ${version || "…"}.`}>
        {update ? (
          <div className="update-card">
            <b>Kairos {update.version} is out</b>
            {update.notes && <p className="update-notes">{update.notes}</p>}
            <UpdateSteps />
          </div>
        ) : (
          <div className="tabs">
            <button className="btn" onClick={() => checkForUpdate(true).then((u) => u || toast("You have the newest version"), () => toast("Couldn't check for updates. Try again later."))}>Check for updates</button>
            <button className="btn ghost" onClick={() => openRepo("releases")}>What's new</button>
          </div>
        )}
      </Card>
      <Card title="Keyboard shortcuts">
        <dl className="keys">
          {KEYS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}
        </dl>
      </Card>
      <Card title="Made by">
        <div className="maker">
          <img src="/developer.webp" alt="" width={72} height={72} />
          <div>
            <b>SK Arif Hossain</b>
            <p className="setting-note">Kairos is designed, built and maintained by one person. Ideas, bug reports and feedback are always welcome.</p>
          </div>
        </div>
        <div className="tabs">
          {(Object.keys(MAKER) as (keyof typeof MAKER)[]).map((name) => <button key={name} className="btn" onClick={() => openMaker(name)}>{name}</button>)}
        </div>
      </Card>
      <Card title="Kairos Music" note="Reads YouTube Music anonymously from your own PC. No account, no ads, no tracking: your likes, playlists and history stay on this PC. Not affiliated with YouTube or Google.">
        <div className="tabs"><button className="btn" onClick={() => openRepo("tree/main")}>Source code</button></div>
      </Card>
    </>
  );
}

const PAGES: Record<Section, [typeof ISettings, (p: { tab: number }) => ReactNode]> = {
  online: [IGlobe, OnlineSettings], templates: [ILayout, TemplateSettings], look: [IPalette, LookSettings], player: [IWave, PlayerSettings],
  lyrics: [ILyrics, LyricsSettings], effects: [IPaw, EffectSettings], playback: [IHeadphones, PlaybackSettings], sound: [ISliders, SoundSettings],
  general: [ISettings, GeneralSettings], library: [IMusic, LibrarySettings], about: [IInfo, AboutSettings],
};

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The current choices, in a few words, under each page's name. */
function useSummaries(): Record<Section, string> {
  const s = useSettings();
  const style = useLyricsPrefs((l) => l.style);
  const eq = useSound((x) => (x.on ? x.preset : "Off"));
  const lists = useLibrary((l) => l.playlists.length);
  const update = useUpdate((u) => u.update);
  return {
    online: s.offline ? "Offline mode is on" : `${cap(s.quality)} quality, storage, filters`,
    templates: LOOK_INFO[s.template].label,
    look: `${s.theme === "black" ? "Pure black" : cap(s.theme)}, ${s.followArt ? "album colours" : "your colour"}`,
    player: `${cap(s.seekScene)} seek bar, video`,
    lyrics: `${MODES.find(([id]) => id === style)?.[1]}, sources, translation`,
    effects: s.pet === "off" ? "Beat effects, visualiser, pet" : `${s.petName || PET_NAMES[s.pet]} is here`,
    playback: `${s.fade ? `${s.fade} s fade` : "Autoplay, fades"}, shuffle`,
    sound: eq,
    general: "Start page, menu, screen",
    library: `${lists} playlist${lists === 1 ? "" : "s"}, backup, history`,
    about: update ? `Kairos ${update.version} is out` : "Updates, shortcuts, credit",
  };
}

export function Settings() {
  const { at, tab, find } = useSection();
  const [q, setQ] = useState("");
  const summary = useSummaries();
  const [, Body] = PAGES[at];
  const top = useRef<HTMLDivElement>(null);
  const found = q.trim() ? findSettings(q) : null;
  useEffect(() => {
    if (found) return;
    const row = find && top.current?.querySelector<HTMLElement>(`[data-set="${CSS.escape(find)}"]`);
    if (!row) {
      top.current?.closest(".main")?.scrollTo({ top: 0 });
      return;
    }
    // Opened from a search: go to the row and point it out.
    row.scrollIntoView({ block: "center" });
    row.classList.add("found");
    const t = setTimeout(() => row.classList.remove("found"), 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, tab, find]);
  const open = (to: Section, tab = 0, find: string | null = null) => {
    setQ("");
    useSection.setState({ at: to, tab, find });
  };
  const tabs = TABS[at];
  return (
    <div className="page settings" ref={top}>
      <div className="set-head">
        <h1 className="greeting">Make it <b>yours</b></h1>
        <label className="search">
          <ISearch size={16} />
          <input value={q} placeholder="Search settings" aria-label="Search settings" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
            if (e.key === "Enter" && found?.length) open(found[0][1], found[0][2], found[0][0]);
            if (e.key === "Escape") setQ("");
          }} />
          {q && <button className="icon-btn" aria-label="Clear the search" onClick={() => setQ("")}><IClose size={14} /></button>}
        </label>
      </div>
      <div className="set-cols">
        <nav className="set-nav" aria-label="Settings sections">
          {MENU_GROUPS.map((group) => (
            <div key={group[0]} className="set-group">
              {group.map((id) => {
                const Icon = PAGES[id][0];
                return (
                  <button key={id} className={at === id && !found ? "on" : ""} aria-current={at === id && !found ? "page" : undefined} onClick={() => open(id)}>
                    <span className="set-icon"><Icon size={18} /></span>
                    <span><b>{SECTIONS[id]}</b><small>{summary[id]}</small></span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        {found ? (
          <div className="set-body">
            <section className="s-card" aria-live="polite">
              <h2>{found.length ? "Found" : `Nothing matches “${q.trim()}”`}</h2>
              {!found.length && <p className="setting-note">Try a shorter word, like “lyrics” or “dark”.</p>}
              {found.map(([title, to, tab]) => (
                <button key={title} className="s-row s-hit" onClick={() => open(to, tab, title)}>
                  <b>{title}</b>
                  <span className="fine">{SECTIONS[to]}{TABS[to] && `, ${TABS[to][tab]}`}</span>
                </button>
              ))}
            </section>
          </div>
        ) : (
          <div className="set-body" key={`${at}${tab}`}>
            {tabs && (
              <div className="seg set-tabs" role="group" aria-label={`${SECTIONS[at]} pages`}>
                {tabs.map((label, i) => <button key={label} className={tab === i ? "on" : ""} aria-pressed={tab === i} onClick={() => open(at, i)}>{label}</button>)}
              </div>
            )}
            <Body tab={tab} />
          </div>
        )}
      </div>
    </div>
  );
}
