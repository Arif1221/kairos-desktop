// Settings, grouped as in the Android app: pages, tabs inside the long ones, and a card per topic.
// The pictures of seek bars, pets and lyrics are the real ones.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { DRAWN_NAMES } from "./crayonArt";
import { LIVE_NAMES } from "./liveArt";
import { STILL_NAMES } from "./stillArt";
import { PIXEL_NAMES } from "./pixelArt";
import { getVersion } from "@tauri-apps/api/app";
import { create } from "zustand";
import { checkForUpdate, downloadUpdate, installUpdate, MAKER, openMaker, openRepo, openUpdate, useUpdate } from "../lib/updates";
import { forgetPages } from "../lib/useAsync";
import { LANGUAGES, useLyricsPrefs } from "../lib/lyricsPrefs";
import { setPitch, setSpeed, useSpeed } from "../player/engine";
import { PRESETS, useSound } from "../player/sound";
import { EffectPanel, EqPanel, MoodPanel } from "./sound";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { useLocalFiles } from "../library/localFiles";
import { resetYt } from "../yt/client";
import { IClose, IGlobe, IHeadphones, IInfo, IMusic, ILyrics, IPalette, IPaw, ISearch, ISettings, ISliders, IWave } from "./icons";
import { clearCache, sizeText, useOffline } from "../library/offline";
import { backUp, lastAuto } from "../library/backup";
import { lite, DEFAULTS, LOOKS, useSettings, values, type Template, type Values } from "../theme/settings";
import { confirmed } from "./common";
import { useSeen } from "../lib/seen";
import { OwnPics } from "./backPanel";
import { BACK_HEADS, Scene, useSceneOf, useViews, VIEW_HEADS } from "./scene";
import { DIMS, LyricsPreview, MODES, MOTIONS, NOW_SIZES, WORD_MOTIONS } from "./lyrics";
import { useNav } from "./nav";
import { PetArt } from "./petArt";
import { PET_NAMES, PET_PLACES } from "./pets";
import { SEEK_FX, SEEK_SCENES, SeekArt, SIMPLE_SEEKS } from "./seek";
import { HEIGHTS, pickFolder, restoreSheet, SOUNDS, useFolder } from "./sheets";
import { toast } from "./toast";
import { ALIGNS, backPic, coverPic, layoutPic, named, Part, Pick, scenePic, Segs, SIZES, Slider, SUB_PLACES, Switch, THREE_SIZES, Toggle, VIDEO_FITS, widgetPic, type Choice } from "./controls";

export const COVERS: Choice<Values["coverShape"]> = [["cover", "Plain"], ["framed", "Framed"], ["record", "Spinning record"], ["case", "3D CD case"], ["vinyl", "3D record in its sleeve"]];
export const LAYOUTS: Choice<Values["playerLayout"]> = [["split", "Marquee"], ["stage", "Stage"], ["cover", "Big cover"], ["centre", "Centre"]];
export const BEATS: Choice<Values["beat"]> = [["off", "Off"], ["gentle", "Gentle"], ["normal", "Normal"], ["strong", "Strong"]];
export const VISUALS: Choice<Values["visual"]> = [["off", "No visualiser"], ["bars", "Bars"], ["wave", "Wave"], ["dots", "Dots"]];

const SECTIONS = {
  look: "Appearance",
  player: "Player",
  lyrics: "Lyrics",
  effects: "Beat and pets",
  playback: "Audio and playback",
  sound: "Sound",
  online: "Online and downloads",
  general: "General",
  library: "Library and backup",
  about: "About",
} as const;
export type Section = keyof typeof SECTIONS;
/** What sits together in the menu: how it looks, how it plays, the app and your music. */
const MENU_GROUPS: Section[][] = [["look", "player", "lyrics", "effects"], ["playback", "sound", "online"], ["general", "library", "about"]];
const TABS: Partial<Record<Section, readonly string[]>> = {
  online: ["Streaming", "Downloads", "Filters"],
  player: ["Seek bar", "Cover and video"],
  sound: ["Equaliser", "Moods", "Effects"],
  lyrics: ["Style", "Words and sources", "Translation"],
};

const useSection = create<{ at: Section; tab: number; find: string | null }>(() => ({ at: "look", tab: 0, find: null }));

export function openSettings(at: Section, tab = 0) {
  useSection.setState({ at, tab, find: null });
  usePlayer.getState().patch({ nowOpen: false }); // also when Settings is already the page behind
  useNav.getState().go({ name: "settings" });
}

/** Every row you can search for: its title, page, tab, and other words people might type. */
const INDEX: [string, Section, number, string][] = [
  ["Offline mode", "online", 0, "internet data airplane no network"],
  ["Audio quality", "online", 0, "kbps bitrate streaming data saver"],
  ["Video quality", "online", 0, "720p 1080p 1440p 4k resolution hd"],
  ["Keep songs you play", "online", 1, "cache space storage offline"],
  ["Downloads", "online", 1, "offline saved space folder location"],
  ["Ask me each time", "online", 1, "download sheet audio video choices"],
  ["Downloads at a time", "online", 1, "concurrent parallel simultaneous"],
  ["Put in the file", "online", 1, "embed cover lyrics tags metadata"],
  ["Download folder", "online", 1, "location save path"],
  ["Hide explicit songs", "online", 2, "filter clean swear"],
  ["Hide video songs", "online", 2, "filter youtube videos"],
  ["Country", "online", 2, "region charts trends location"],
  ["Layout", "look", 0, "template sleeve studio marquee look whole app"],
  ["Side menu", "look", 0, "sidebar navigation collection rail strip words covers library design"],
  ["Slideshow on Home", "look", 0, "marquee artists carousel auto change"],
  ["Theme", "look", 0, "dark light black night day amoled system windows auto"],
  ["Accent colour", "look", 0, "color swatch album cover custom"],
  ["What's behind the app", "look", 0, "background drawing drawn crayon pixel art gif lofi loop animated live wallpaper silk aurora northern ocean moon sea nebula space stars glass rain cat train sunset beach waterfall noodle shop town sea whale flowers cover"],
  ["Blur", "look", 0, "background drawing soft"],
  ["Speed", "look", 0, "background animation movement fast slow still scene"],
  ["Fade", "look", 0, "background drawing dim dark darkness bright readable"],
  ["Blurred cover", "look", 0, "background blur wallpaper"],
  ["Font", "look", 0, "typeface text urbanist serif mono"],
  ["Corners", "look", 0, "round square radius shape"],
  ["Interface size", "look", 0, "zoom scale bigger smaller text"],
  ["Style", "player", 0, "seek bar progress slider line glow waveform"],
  ["Pictures", "player", 0, "seek bar scene starry waves sunset"],
  ["Effects", "player", 0, "seek bar sparks comet notes bubbles rings particles"],
  ["Beat", "player", 0, "seek bar move with the music reactive bass pulse dance animation"],
  ["Smoothness", "player", 0, "seek bar crisp silky smooth"],
  ["Pictures in the accent colour", "player", 0, "seek bar tint match cover"],
  ["Movement", "player", 0, "animation motion speed still"],
  ["Show the time left", "player", 0, "remaining length duration"],
  ["Player layout", "player", 1, "stage big cover centre now playing design style"],
  ["Cover", "player", 1, "artwork record framed vinyl 3d cd case sleeve"],
  ["3D motion", "player", 1, "3d depth tilt lean parallax turn flip cover artist picture"],
  ["Picture", "player", 1, "video fit fill crop"],
  ["Lyrics as subtitles", "player", 1, "video captions"],
  ["Small video window", "player", 1, "mini picture in picture pip"],
  ["Lyrics style", "lyrics", 0, "kinetic karaoke stack punch blur rise letter drop scroll"],
  ["Lyrics alignment", "lyrics", 0, "left right centre center"],
  ["Lyrics size", "lyrics", 0, "text font bigger smaller"],
  ["Scene", "lyrics", 0, "animation watch no lyrics rain campfire aurora drive jellyfish lantern visual"],
  ["Size of the sung line", "lyrics", 0, "current line bigger"],
  ["The other lines", "lyrics", 0, "blur dim faint bright"],
  ["The sung line", "lyrics", 0, "animation wave grow slide glow"],
  ["Space between lines", "lyrics", 0, "spacing gap"],
  ["Follow the song", "lyrics", 0, "auto scroll autoscroll"],
  ["Word by word", "lyrics", 1, "karaoke sync highlight"],
  ["Word animation", "lyrics", 1, "sweep rise pop glow"],
  ["Lyrics sources", "lyrics", 1, "lrclib kugou netease youtube provider fetch"],
  ["Translate or romanise", "lyrics", 2, "translation romanization latin letters"],
  ["Translate into", "lyrics", 2, "language translation"],
  ["Beat effects", "effects", 0, "bass pulse reactive glow"],
  ["Visualiser", "effects", 0, "visualizer bars wave spectrum"],
  ["Pet", "effects", 0, "nova ren lumi nemu kage anime character dj guitar idol lofi ninja cat ghost friend duet sings along treat throw"],
  ["Autoplay", "playback", 0, "radio similar keep playing end of queue"],
  ["Smart shuffle", "playback", 0, "random spread"],
  ["Carry on where you left off", "playback", 0, "resume queue start"],
  ["Load the next song early", "playback", 0, "prefetch preload buffer data"],
  ["Gapless", "playback", 0, "gap pause between songs"],
  ["Fade between songs", "playback", 0, "crossfade transition"],
  ["Pause when muted", "playback", 0, "mute volume"],
  ["Moods and sounds", "sound", 1, "lofi rain study ambience background noise fire waves wind vinyl thunder train crickets mix forest storm stream river birds"],
  ["Reverb and speed", "sound", 2, "effects echo room plate concert hall church stadium slowed sped up nightcore pitch lofi next room muffled"],
  ["Equaliser", "sound", 0, "equalizer eq bands bass boost presets"],
  ["Even out loud and quiet songs", "sound", 0, "normalise volume replaygain loudness"],
  ["Desktop widget", "general", 0, "mini player small window floating always on top lyrics zen breathe focus timer pomodoro clock"],
  ["Widget design", "general", 0, "slim cover record vinyl poster cassette tape mini player"],
  ["Performance mode", "general", 0, "slow old pc lag laggy fast speed low memory cpu gpu battery lite light weak smooth reduce"],
  ["Start page", "general", 0, "open home library startup"],
  ["Collapse the side", "general", 0, "sidebar menu icons hide panel narrow resize width wider"],
  ["Menu items", "general", 0, "sidebar hide show navigation tabs auto playlists made for you"],
  ["Keep the screen on", "general", 0, "sleep display awake"],
  ["Reset settings", "general", 0, "default start over factory restore defaults"],
  ["Your music", "library", 0, "folders local files songs playlists import spotify"],
  ["Backup", "library", 0, "restore export file move"],
  ["Back up by itself", "library", 0, "automatic auto backup daily weekly"],
  ["Listening history", "library", 0, "clear stats plays privacy"],
  ["Updates", "about", 0, "version new release what's new tour welcome"],
  ["Keyboard shortcuts", "about", 0, "keys hotkeys"],
  ["Made by", "about", 0, "sounds recordings developer credit author sk arif hossain contact instagram github linkedin"],
];

export function findSettings(q: string) {
  const parts = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (title: string, more: string) => parts.every((p) => `${title.toLowerCase()} ${more}`.includes(p));
  // A match in the title comes before one in the other words.
  return INDEX.filter(([t, at, , words]) => hit(t, `${words} ${SECTIONS[at].toLowerCase()}`)).sort((a, b) => Number(hit(b[0], "")) - Number(hit(a[0], "")));
}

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
  const videos = useOffline((x) => x.videos);
  const folder = useFolder();
  const size = (kind: "cache" | "download") => Object.values(saved).filter((v) => (v.kind === "cache") === (kind === "cache")).reduce((n, v) => n + v.size, 0);
  if (tab === 1)
    return (
      <>
        <Card title="Downloads" note="Normal music and video files, with the title, artist and album inside, so they play in any app.">
          <Switch of="dlAsk" title="Ask me each time" note={s.dlAsk ? "Download opens a sheet to pick audio or video" : "Download starts at once with the choices below"} />
          <Item title="Download"><Pick of="dlVideo" label="Download" list={[[false, "Audio"], [true, "Video"]]} /></Item>
          <Item title="Sound" note={SOUNDS.find(([v]) => v === s.dlSound)![2]}><Pick of="dlSound" label="Sound" list={SOUNDS.map(([v, l]) => [v, l] as const)} /></Item>
          <Item title="Picture, up to" note="For videos"><Pick of="dlHeight" label="Picture" list={HEIGHTS} /></Item>
          <Switch of="dlCover" title="Put the cover in the file" />
          <Switch of="dlLyrics" title="Put the lyrics in the file" note="With their times, when there are some" />
          <Item title="Downloads at a time" note={s.dlAtOnce > 3 ? "Many at once can make YouTube turn this connection away for a while" : "How many run side by side"}><Pick of="dlAtOnce" label="Downloads at a time" list={[[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]]} /></Item>
          <Item title="Download folder" note={folder}>
            <div className="s-btns">
              {s.dlFolder && <button className="btn sm" onClick={() => s.set({ dlFolder: "" })}>Use Music</button>}
              <button className="btn sm" onClick={() => void pickFolder()}>Change…</button>
            </div>
          </Item>
        </Card>
        <Card title="Space">
          <Item title="Downloads" note={`${sizeText(size("download") + Object.values(videos).reduce((n, v) => n + v.size, 0))} on this PC`}>
            <button className="btn sm" onClick={() => useNav.getState().go({ name: "downloads" })}>Manage downloads</button>
          </Item>
          <Item title="Keep songs you play" note="Saved on this PC up to this size, so they start at once and play offline.">
            <Pick of="cacheMb" label="Space to use" list={[[0, "Off"], [512, "512 MB"], [1024, "1 GB"], [2048, "2 GB"], [5120, "5 GB"]]} />
          </Item>
          <Item title="Clear those songs" note={`Now using ${sizeText(size("cache"))}. Downloads stay.`}>
            <button className="btn sm" onClick={() => void clearCache().then(() => toast("Cache cleared"))}>Clear</button>
          </Item>
        </Card>
      </>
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
        <Item title="Audio quality" note="160, 128 or about 50 kbps. Counts from the next song.">
          <Pick of="quality" label="Audio quality" list={[["high", "High"], ["normal", "Normal"], ["low", "Data saver"]]} />
        </Item>
        <Item title="Video quality" note="The best up to this, when the video has it"><Pick of="videoHeight" label="Video quality" list={HEIGHTS} /></Item>
      </Card>
    </>
  );
}

export const LOOK_INFO: Record<Template, { label: string; about: string }> = {
  sleeve: { label: "Sleeve", about: "The album you're playing stays on the left" },
  studio: { label: "Studio", about: "Compact, with a sidebar and lists" },
  marquee: { label: "Marquee", about: "Big artist pictures, coloured by the song that plays" },
};
const ACCENTS = ["#f0b13c", "#ff7a59", "#f0577a", "#c678f0", "#7d8cff", "#45b4f0", "#3fc9a4", "#8fcf4a"];
const MENU: [string, string][] = [["auto", "Auto playlists"], ["stats", "Stats"], ["liked", "Liked songs"], ["history", "Recently played"], ["downloads", "Downloads"], ["localfiles", "Music on this PC"]];

const SIDES: [Values["side"], string, string][] = [["shelf", "Collection", "Your whole library, with tabs"], ["rail", "Floating strip", "Slim, the library slides out"], ["words", "Words and covers", "Big names and a wall of covers"]];
const BACKS: Choice<Values["back"]> = [["song", "By song"], ["cover", "Album cover"], ["mine", "Your GIFs"], ["live", "By song"], ...named(LIVE_NAMES), ["still", "By song"], ...named(STILL_NAMES), ["pixels", "By song"], ...named(PIXEL_NAMES), ["auto", "By song"], ...named(DRAWN_NAMES)];
const WIDGET_HEADS = { card: "Players", lyrics: "Lyrics", scene: "Zen" };
const WIDGETS: Choice<Values["widgetLook"]> = [["card", "Card"], ["slim", "Slim"], ["cover", "Cover"], ["record", "Record"], ["poster", "Poster"], ["tape", "Cassette"], ["lyrics", "Lyrics"], ["line", "Floating lyrics"], ["scene", "Zen scene"], ["breathe", "Breathe"], ["focus", "Focus timer"]];
export const THEMES: [Values["theme"], string][] = [["system", "System"], ["light", "Light"], ["dark", "Dark"], ["black", "Pure black"]];

function LookSettings() {
  const s = useSettings();
  return (
    <>
      <Card title="Layout" note="Where things sit, with its own corners and type.">
        <div className="looks">
          {LOOKS.map((id) => (
            <button key={id} className={`look ${s.template === id ? "on" : ""}`} aria-pressed={s.template === id} onClick={() => s.set({ template: id })}>
              <span className={`sw sw-${id}`} aria-hidden="true"><i /><i /><i /></span>
              <b>{LOOK_INFO[id].label}</b>
              <span className="fine">{LOOK_INFO[id].about}</span>
            </button>
          ))}
        </div>
        {s.template === "marquee" && <Switch of="slides" title="Slideshow on Home" note="Goes through the artists you play most. It waits while you point at its buttons." />}
      </Card>
      {s.template !== "sleeve" && (
        <Card title="Side menu" note={s.side === "rail" ? "The library button on the strip, or Ctrl+B, opens your playlists beside it." : "Collapsed with Ctrl+B, or by pulling its edge in, it becomes the slim strip."}>
          <div className="looks">
            {SIDES.map(([id, label, about]) => (
              <button key={id} className={`look ${s.side === id ? "on" : ""}`} aria-pressed={s.side === id} onClick={() => s.set({ side: id, sideMini: false })}>
                <span className={`sw sw-side sw-${id}`} aria-hidden="true"><i /><i /><i /><i /></span>
                <b>{label}</b>
                <span className="fine">{about}</span>
              </button>
            ))}
          </div>
        </Card>
      )}
      <Card title="Theme" note="System follows the light or dark setting in Windows.">
        <div className="looks four">
          {THEMES.map(([id, label]) => (
            <button key={id} className={`look ${s.theme === id ? "on" : ""}`} aria-pressed={s.theme === id} onClick={() => s.set({ theme: id })}>
              <span className={`sw th th-${id}`} aria-hidden="true"><i /><i /><i /></span>
              <b>{label}</b>
            </button>
          ))}
        </div>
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
      <Card title="Background" note={lite(s) && s.theme !== "black" ? "Performance mode is on, so backgrounds and scenes stay still." : s.theme === "black" ? "The Pure black theme keeps everything behind the app black. What you pick here comes back with the other themes." : undefined}>
        <Item title="What's behind the app" note="They rest while the music is paused. Most take the colours of the cover; places keep their own.">
          <Pick of="back" label="What's behind the app" heads={BACK_HEADS} list={BACKS} pic={backPic} />
        </Item>
        {s.back === "mine" && <OwnPics />}
        {s.back !== "cover" && (
          <>
            <Item title="Blur"><Slider of="backBlur" title="Blur" min={0} max={30} unit=" px" /></Item>
            <Item title="Speed" note="Also of the scenes behind lyrics. Still ones stay still."><Slider of="backSpeed" title="Speed" min={0} max={300} unit="%" /></Item>
            <Item title="Fade" note="More makes text easier to read"><Slider of="backDim" title="Fade" min={20} max={90} unit="%" /></Item>
          </>
        )}
        {s.back === "cover" && <Item title="Blurred cover" note="How much of the playing cover shows behind the app">
          <Pick of="blur" label="How much of the cover shows" list={[["off", "Off"], ["soft", "Some"], ["strong", "More"]]} />
        </Item>}
        {s.back === "cover" && s.blur !== "off" && <Item title="Blur amount"><Pick of="blurDepth" label="How blurred it is" list={[["clear", "Light"], ["soft", "Medium"], ["dreamy", "Heavy"]]} /></Item>}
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
      <Card title="Speed of this PC"><Performance /></Card>
      <Card title="Navigation">
        <Item title="Start page" note="Kairos opens on this page">
          <Pick of="startPage" label="Start page" list={[["home", "Home"], ["library", "Library"], ["liked", "Liked songs"], ["history", "Recently played"], ["downloads", "Downloads"], ["stats", "Stats"]]} />
        </Item>
        <Switch of="sideMini" title="Collapse the side" note="In Studio and Marquee the menu becomes a slim strip. Sleeve puts its player panel away. Ctrl+B does the same. Pull its edge to make it wider or narrower; double-click the edge for the usual size." />
        <Item title="Menu items" note="Home and Library are always there. Hidden pages still open from Library.">
          <div className="tabs ticks">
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
      <Card title="Desktop widget" note="A small player that stays on your desktop while you use other apps. Drag it anywhere. Your pet sits on the Card. Breathe and Focus follow what you picked in Zen mode. It closes together with Kairos.">
        <Switch of="widget" title="Show the widget" />
        <Item title="Widget design"><Pick of="widgetLook" label="Widget design" heads={WIDGET_HEADS} list={WIDGETS} pic={widgetPic} also={() => ({ widget: true })} /></Item>
        {s.widget && <Switch of="widgetTop" title="Keep it above other windows" />}
      </Card>
      <Card title="Behaviour">
        <Item title="Keep the screen on" note="While music plays. Windows won't dim or lock the screen by itself.">
          <Pick of="awake" label="Keep the screen on" list={[["off", "Never"], ["lyrics", "With lyrics open"], ["playing", "Always"]]} />
        </Item>
        <Item title="Reset settings" note="Every page goes back to how it came. Your music, playlists and downloads stay."><button className="btn sm" onClick={resetAll}>Reset all…</button></Item>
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
        <Switch of="prefetch" title="Load the next song early" note="It starts loading once this one is ready, with its lyrics, cover and video, so Next is instant. Uses a little more data when you skip." />
        <Switch of="gapless" title="Gapless" note="The next song is ready before this one ends, so it starts at once" />
        <Item title="Fade between songs" note="One song fades out, then the next fades in. Songs of the same album are left alone.">
          <Pick of="fade" label="Fade between songs" list={[[0, "Off"], [2, "2 s"], [4, "4 s"], [6, "6 s"], [8, "8 s"]]} />
        </Item>
        <Switch of="pauseMuted" title="Pause when muted" note="Turning the sound back up plays again, if the mute was what paused it" />
      </Card>
    </>
  );
}

/** One style to pick, half played. Only the one you point at moves. */
function SeekChoice({ scene, label, kind, id }: { scene: Values["seekScene"]; label: string; kind: string; id: string }) {
  const on = useSettings((s) => s.seekScene === scene);
  const [live, setLive] = useState(false);
  return (
    <button className={on ? "on" : ""} aria-pressed={on} onClick={() => useSettings.getState().set({ seekScene: scene })} onPointerEnter={() => setLive(true)} onPointerLeave={() => setLive(false)}>
      <span className={`sk sk-${scene} ${kind}`}><SeekArt scene={scene} id={id} share={0.46} big live={live} /></span>
      {label}
    </button>
  );
}

/** The chosen seek bar, playing. It stays in sight while you change things under it. */
function SeekDemo() {
  const scene = useSettings((s) => s.seekScene);
  const fx = useSettings((s) => s.seekFx);
  const playing = usePlayer((p) => p.playing);
  const id = usePlayer((p) => p.queue[p.index]?.id ?? "");
  const simple = SIMPLE_SEEKS.some(([s]) => s === scene);
  return (
    <div className="seek-demo seek-big" aria-hidden="true">
      <span className={`sk sk-${scene} ${simple ? "simple" : "scene"}`}><SeekArt scene={scene} id={id} share={0.58} big live fx={fx} mode={playing ? "music" : "demo"} /></span>
    </div>
  );
}

function PlayerSettings({ tab }: { tab: number }) {
  const id = usePlayer((p) => p.queue[p.index]?.id ?? "");
  const fx = useSettings((s) => s.seekFx);
  const beat = useSettings((s) => s.seekBeat);
  const still = useSettings((s) => s.motion === "off");
  const easy = useSettings(lite);
  const sleeve = useSettings((s) => s.template === "sleeve");
  const bars = (list: typeof SIMPLE_SEEKS, kind: string) => (
    <div className="scene-pick">
      {list.map(([scene, label]) => (
        <SeekChoice key={scene} scene={scene} label={label} kind={kind} id={id} />
      ))}
    </div>
  );
  if (tab === 1)
    return (
      <>
        <Card title="Player">
          <Item title="Player layout" note={sleeve ? "Sleeve always keeps its own, with the album on the left. Studio and Marquee can use any of these." : "Marquee: lyrics in a panel, the cover beside it. Stage: cover and lyrics side by side. Big cover: the artwork fills the left. Centre: the covers of your queue."}><Pick of="playerLayout" label="Player layout" list={LAYOUTS} pic={layoutPic} /></Item>
          <Item title="Cover"><Pick of="coverShape" label="Cover" list={COVERS} pic={coverPic} /></Item>
          <Switch of="depth" title="3D motion" note="Covers and artist pictures lean towards the mouse, and the big cover turns over to the next song" />
        </Card>
        <Card title="Video">
          <Item title="Picture"><Pick of="videoFit" label="Picture" list={VIDEO_FITS} /></Item>
          <Switch of="videoMini" title="Small video window" note="Keeps the video in a corner when you close the player" />
        </Card>
        <Card title="Subtitles">
          <Switch of="videoSubs" title="Lyrics as subtitles" note="Over videos, when the song has lyrics with timing" />
          <Item title="Subtitle size"><Pick of="subSize" label="Subtitle size" list={THREE_SIZES} /></Item>
          <Item title="Subtitle place"><Pick of="subPlace" label="Subtitle place" list={SUB_PLACES} /></Item>
          <Switch of="subBox" title="Dark box behind them" />
        </Card>
      </>
    );
  return (
    <>
      <SeekDemo />
      <Card title="Style">
        {bars(SIMPLE_SEEKS, "simple")}
        <h3 className="s-sub" data-set="Pictures">Pictures</h3>
        <p className="setting-note">For the big player. The bottom bar shows Glow instead.</p>
        {bars(SEEK_SCENES, "scene")}
        <Switch of="seekTint" title="Pictures in the accent colour" note="Off gives them their own colours" />
      </Card>
      <Card title="Animation" note={easy ? "Performance mode is on, so the seek bar stays still." : still ? "Movement is set to No motion, so the seek bar stays still." : undefined}>
        <Item title="Beat" note="How strongly it moves with the music"><Pick of="seekBeat" label="Beat" list={BEATS} /></Item>
        {beat !== "off" && <Item title="Smoothness" note="Crisp hits every beat hard, silky flows"><Pick of="seekSmooth" label="Smoothness" list={[["crisp", "Crisp"], ["smooth", "Smooth"], ["silky", "Silky"]]} /></Item>}
        <Item title="Effects" note="They fly off the playhead"><Pick of="seekFx" label="Effects" list={SEEK_FX} /></Item>
        {fx !== "off" && <Item title="Amount"><Pick of="seekFxAmount" label="Amount" list={[["few", "A few"], ["normal", "Normal"], ["many", "Many"]]} /></Item>}
      </Card>
      <Card title="Behaviour">
        <Item title="Movement" note="No motion also stops beat effects, the visualiser and the pet's dancing.">
          <Pick of="motion" label="Movement" list={[["off", "No motion"], ["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]} />
        </Item>
        <Switch of="timeLeft" title="Show the time left" note="Instead of the song's length" />
      </Card>
    </>
  );
}

/** For slower PCs. It leaves the other settings as they are, so they are back when it's off. */
function Performance() {
  const now = useSettings(lite), auto = useSettings((s) => s.perf === "auto");
  return (
    <Item title="Performance mode" note={`For older PCs. Backgrounds and scenes stay still, panels are solid, and beat effects, the slideshow and 3D rest. Your other settings are kept.${auto ? ` Automatic has it ${now ? "on" : "off"} for this PC.` : ""}`}>
      <Pick of="perf" label="Performance mode" list={[["auto", "Automatic"], ["on", "On"], ["off", "Off"]]} />
    </Item>
  );
}

/** How the player looks, to change while you see it: in its ⋯ menu. */
export function LookPanel() {
  const sleeve = useSettings((s) => s.template === "sleeve");
  const id = usePlayer((p) => p.queue[p.index]?.id ?? "");
  return (
    <>
      {!sleeve && <Part title="Player layout"><Pick of="playerLayout" label="Player layout" list={LAYOUTS} pic={layoutPic} /></Part>}
      <Part title="Cover"><Pick of="coverShape" label="Cover" list={COVERS} pic={coverPic} /></Part>
      <Part title="Behind the app"><Pick of="back" label="Behind the app" heads={BACK_HEADS} list={BACKS} pic={backPic} /></Part>
      <Part title="Seek bar">
        <div className="scene-pick">
          {SIMPLE_SEEKS.map(([scene, label]) => <SeekChoice key={scene} scene={scene} label={label} kind="simple" id={id} />)}
          {SEEK_SCENES.map(([scene, label]) => <SeekChoice key={scene} scene={scene} label={label} kind="scene" id={id} />)}
        </div>
      </Part>
      <Part title="Beat effects"><Pick of="beat" label="Beat effects" list={BEATS} /></Part>
      <Part title="Visualiser"><Pick of="visual" label="Visualiser" list={VISUALS} /></Part>
      <Part title="Pet"><Pick of="pet" label="Pet" list={named(PET_NAMES)} pic={(p) => <PetArt pet={p} />} /></Part>
      <Switch of="depth" title="3D motion" />
      <Switch of="widget" title="Desktop widget" />
      <Performance />
    </>
  );
}

function LyricsSettings({ tab }: { tab: number }) {
  const views = useViews();
  const ly = useLyricsPrefs();
  const s = useSettings();
  const scene = useSceneOf(usePlayer((p) => p.queue[p.index]?.id) ?? "");
  if (tab === 2)
    return (
      <Card title="Translation" note="Uses Google Translate, only for lyrics you open.">
        <Item title="Translate or romanise" note="Shown under each line. Romanise writes it in Latin letters.">
          <Segs label="Translate or romanise" list={[["off", "Off"], ["translate", "Translate"], ["romanize", "Romanise"]]} value={ly.extra} set={(extra) => ly.set({ extra })} />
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
          <Switch of="fromLrclib" title="LRCLIB" note="Asked first. Timed lines, also for files on this PC" />
          <Switch of="fromKugou" title="KuGou" note="Has the timing of each word for many songs. Used when Word by word is on." />
          <Switch of="fromNetease" title="NetEase" note="Has the timing of each word for many songs. Some networks can't reach it; Kairos then skips it." />
          <Switch of="fromYoutube" title="YouTube Music" note="Asked last. Timed to the exact recording that plays, for most songs" />
        </Card>
      </>
    );
  return (
    <>
      <LyricsPreview />
      <Card title="Lyrics style" note="Every style except Scroll needs lyrics with timing. Without it you see the plain text.">
        <Segs label="Lyrics style" list={MODES} value={ly.style} set={(style) => ly.set({ style })} />
      </Card>
      <Card title="Lyrics page">
        <Item title="Lyrics alignment"><Pick of="lyricsAlign" label="Alignment" list={ALIGNS} /></Item>
        <Item title="Lyrics size"><Pick of="lyricsSize" label="Size" list={SIZES} /></Item>
      </Card>
      <Card title="Scenes" note="A drawn picture that moves with the music, in the colours of the cover">
        {(s.scenes || s.watch !== "off") && <div className="scene-preview"><Scene id={scene} idle /></div>}
        <Switch of="scenes" title="Where there are no lyrics" note="Also while nothing plays" />
        <Item title="With lyrics" note="The picture button in the player has this too"><Pick of="watch" label="With lyrics" list={[["off", "No scene"], ["behind", "Behind them"], ["only", "In their place"]]} /></Item>
        {(s.scenes || s.watch !== "off") && <Item title="Scene" note="By song gives each song its own"><Pick of="scene" label="Scene" heads={VIEW_HEADS} list={views} pic={scenePic} /></Item>}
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
      <Card title="Pet" note="Click it, stroke it, or pick it up and throw it. It acts out words like love, jump and dance. Right-click it for a treat and its menu.">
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
            <Item title="A friend" note="Moves in too. They take turns singing the lines."><Pick of="pet2" label="A friend" list={(Object.keys(PET_NAMES) as (keyof typeof PET_NAMES)[]).map((p) => [p, PET_NAMES[p]] as const)} /></Item>
            <Item title="Where it lives"><Pick of="petPlace" label="Where it lives" list={PET_PLACES} /></Item>
            <Item title="Sings along" note="Looks up the words of each song, also while the lyrics are closed"><Pick of="petSing" label="Sings along" list={[["words", "With the words"], ["mouth", "Just its mouth"], ["off", "Off"]]} /></Item>
            <Item title="Pet size"><Pick of="petSize" label="Pet size" list={THREE_SIZES} /></Item>
            <Item title="Pet's name"><input className="text-input" aria-label="Pet's name" placeholder="Give it a name" maxLength={24} value={s.petName} onChange={(e) => s.set({ petName: e.target.value })} /></Item>
          </>
        )}
      </Card>
    </>
  );
}

function SoundSettings({ tab }: { tab: number }) {
  if (tab === 1) return <Card title="Moods and sounds" note="Mixed with whatever is playing. They follow the volume."><MoodPanel /></Card>;
  if (tab === 2) return <Card title="Effects"><EffectPanel /></Card>;
  return <Card title="Equaliser"><EqPanel /></Card>;
}

function LibrarySettings() {
  const { liked, playlists, plays, forgetPlays } = useLibrary();
  const files = useLocalFiles((x) => x.songs.length);
  const last = lastAuto();
  const go = useNav((n) => n.go);
  return (
    <>
      <Card title="Your music" note={`${liked.length} liked songs, ${playlists.length} playlists, ${files} songs from folders on this PC`}>
        <div className="tabs">
          <button className="btn" onClick={() => go({ name: "localfiles" })}>Music folders</button>
          <button className="btn" onClick={() => go({ name: "import" })}>Import a playlist</button>
        </div>
      </Card>
      <Card title="Backup" note="One file with your liked songs, playlists, saved albums and artists, listening history, lyrics you edited, picked videos and settings. Restoring only adds; it never removes anything.">
        <Item title="Back up by itself" note={`${last ? `Last one ${new Date(last).toLocaleDateString(undefined, { day: "numeric", month: "long" })}. ` : ""}Kept in Documents, Kairos backups: the newest 10.`}>
          <Pick of="autoBackup" label="Back up by itself" list={[["off", "Off"], ["daily", "Every day"], ["weekly", "Every week"]]} />
        </Item>
        <div className="tabs">
          <button className="btn" onClick={() => backUp().then((p) => p && toast("Backup saved")).catch((e) => toast(`Couldn't save the backup: ${e}`))}>
            Back up to a file
          </button>
          <button className="btn" onClick={restoreSheet}>Restore…</button>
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
  ["E", "Control panel: sound, lyrics, video, timer and look"],
  ["F11", "Full screen"],
  ["F", "Full screen, in the player"],
  ["Alt + ←", "Back a page"],
  ["Ctrl + K", "Search"],
  ["Ctrl + B", "Collapse or open the side"],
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
          </div>
        )}
        <div className="tabs">
          <button className="btn ghost" onClick={() => useSeen.setState({ news: "" })}>What's new</button>
          <button className="btn ghost" onClick={() => useSeen.setState({ tour: false })}>Take the tour</button>
          <button className="btn ghost" onClick={() => openRepo("releases")}>All versions</button>
        </div>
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
      <Card title="Credits">
        <p className="setting-note">Sounds recorded by alex36917, digifishmusic and Luftrum (CC BY 4.0); SDLx, Luc de Bruijn and RHumphries (CC BY 3.0); gluckose, kvgarlic, felix.blume, sinewave1kHz, Falcet, ikbenraar, Cody Bromley, yunclas, ChristmasKrumble666, Holizna and Blankie (CC0); Lisa Redfern, stephan, ezwa, cori, nille and the NPS & MSU Acoustic Atlas (public domain). Shortened, evened out and made to loop for Kairos. Many were found through Blanket and Blankie.</p>
        <p className="setting-note">Lyrics from LRCLIB, KuGou, NetEase and YouTube Music. Font: Urbanist.</p>
        <div className="tabs"><button className="btn" onClick={() => openRepo("blob/main/CREDITS.md")}>Every recording and licence</button></div>
      </Card>
      <Card title="Kairos Music" note="Reads YouTube Music anonymously from your own PC. No account, no ads, no tracking: your likes, playlists and history stay on this PC. Not affiliated with YouTube or Google.">
        <div className="tabs"><button className="btn" onClick={() => openRepo("tree/main")}>Source code</button></div>
      </Card>
    </>
  );
}

const PAGES: Record<Section, [typeof ISettings, (p: { tab: number }) => ReactNode]> = {
  online: [IGlobe, OnlineSettings], look: [IPalette, LookSettings], player: [IWave, PlayerSettings],
  lyrics: [ILyrics, LyricsSettings], effects: [IPaw, EffectSettings], playback: [IHeadphones, PlaybackSettings], sound: [ISliders, SoundSettings],
  general: [ISettings, GeneralSettings], library: [IMusic, LibrarySettings], about: [IInfo, AboutSettings],
};

// Which settings each page holds, for resetting one page.
const PAGE_KEYS: Partial<Record<Section, (keyof Values)[]>> = {
  online: ["offline", "quality", "videoHeight", "cacheMb", "hideExplicit", "hideVideos", "country", "dlAsk", "dlVideo", "dlSound", "dlHeight", "dlCover", "dlLyrics", "dlAtOnce", "dlFolder"],
  look: ["template", "side", "slides", "theme", "followArt", "accent", "back", "mine", "backBlur", "backSpeed", "backDim", "blur", "blurDepth", "uiSize", "font", "corners"],
  player: ["seekScene", "seekTint", "seekFx", "seekFxAmount", "seekBeat", "seekSmooth", "motion", "timeLeft", "playerLayout", "coverShape", "depth", "videoFit", "videoSubs", "subSize", "subPlace", "subBox", "videoMini"],
  lyrics: ["lyricsSize", "lyricsAlign", "lyricsMotion", "lyricsSpacing", "lyricsNow", "lyricsWord", "lyricsDim", "lyricsFollow", "fromLrclib", "fromKugou", "fromNetease", "fromYoutube"],
  effects: ["beat", "beatCover", "beatBack", "beatLyrics", "visual", "pet", "pet2", "petName", "petPlace", "petSize", "petSing", "petX", "petY", "pet2X", "pet2Y"],
  playback: ["autoplay", "smartShuffle", "resume", "gapless", "prefetch", "fade", "pauseMuted"],
  general: ["perf", "startPage", "sideMini", "sideWidth", "panelWidth", "hidden", "widget", "widgetLook", "widgetTop", "awake"],
  library: ["autoBackup"],
};
const SOUND0 = { on: false, preset: "Flat", gains: PRESETS.Flat, bass: 0, level: false, tone: "normal" as const, space: "off" as const, wet: 40, blend: 50, feel: true, own: null, mix: {} };
const LYRICS0 = { extra: "off", to: "en", words: true, style: "list" } as const;

/** Puts one page's settings back to how they came, or all of them, and offers to undo it. */
function reset(page?: Section) {
  const old = values();
  const { set: _, ...sound } = useSound.getState();
  const { rate, pitch } = useSpeed.getState();
  const { extra, to, words, style } = useLyricsPrefs.getState();
  const keys = page ? PAGE_KEYS[page] ?? [] : (Object.keys(DEFAULTS) as (keyof Values)[]);
  useSettings.getState().set(Object.fromEntries(keys.map((k) => [k, DEFAULTS[k]])));
  if (!page || page === "sound") {
    useSound.getState().set(SOUND0);
    setSpeed(1);
    setPitch(false);
  }
  if (!page || page === "lyrics") useLyricsPrefs.getState().set(LYRICS0);
  toast(page ? `${SECTIONS[page]}: back to how it came` : "All settings are back to how they came", {
    label: "Undo",
    run: () => {
      useSettings.getState().set(old);
      useSound.getState().set(sound);
      setSpeed(rate);
      setPitch(pitch);
      useLyricsPrefs.getState().set({ extra, to, words, style });
    },
  });
}
const resetAll = () => void confirmed("Reset all settings?", "The look, player, lyrics, downloads, sounds and equaliser go back to how they came. Your music, playlists, history and downloaded files stay.", "Reset all").then((yes) => yes && reset());

export function Settings() {
  const { at, tab, find } = useSection();
  const [q, setQ] = useState("");
  const update = useUpdate((u) => u.update);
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
      <div className="set-cols">
        <nav className="set-nav" aria-label="Settings sections">
          <h1>Settings</h1>
          <label className="search">
            <ISearch size={16} />
            <input value={q} placeholder="Search settings" aria-label="Search settings" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
              if (e.key === "Enter" && found?.length) open(found[0][1], found[0][2], found[0][0]);
              if (e.key === "Escape") setQ("");
            }} />
            {q && <button className="icon-btn" aria-label="Clear the search" onClick={() => setQ("")}><IClose size={14} /></button>}
          </label>
          {MENU_GROUPS.map((group) => (
            <div key={group[0]} className="set-group">
              {group.map((id) => {
                const Icon = PAGES[id][0];
                return (
                  <button key={id} className={at === id && !found ? "on" : ""} aria-current={at === id && !found ? "page" : undefined} onClick={() => open(id)}>
                    <Icon size={18} />
                    {SECTIONS[id]}
                    {id === "about" && update && <i className="set-dot" title={`Kairos ${update.version} is out`} />}
                  </button>
                );
              })}
            </div>
          ))}
          <button className="set-reset-all" onClick={resetAll}>Reset all settings</button>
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
            <div className="set-title">
              <h2>{SECTIONS[at]}</h2>
              {tabs && (
                <div className="seg set-tabs" role="group" aria-label={`${SECTIONS[at]} pages`}>
                  {tabs.map((label, i) => <button key={label} className={tab === i ? "on" : ""} aria-pressed={tab === i} onClick={() => open(at, i)}>{label}</button>)}
                </div>
              )}
            </div>
            <Body tab={tab} />
            {at !== "about" && <button className="btn sm set-reset" onClick={() => reset(at)}>Reset this page</button>}
          </div>
        )}
      </div>
    </div>
  );
}
