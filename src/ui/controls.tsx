// The controls for every choice in the app: Settings, the player's menus, the video's and the sheets all use these.

import type { KeyboardEvent, ReactNode } from "react";
import { layoutOf, useSettings, type Values } from "../theme/settings";

export type Choice<T> = readonly (readonly [T, string, string?])[]; // value, name, more in the tooltip

/** Pick one. A strip when it's short, a grid when it's long, and pictures with their name when there are some. */
export function Segs<T extends string | number | boolean>({ label, list, value, set, pic, disabled }: { label: string; list: Choice<T>; value: T | null; set: (v: T) => void; pic?: (v: T) => ReactNode; disabled?: boolean }) {
  // One stop for Tab, and the arrows go through the choices.
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation(); // not the volume or the song
    const all = [...e.currentTarget.querySelectorAll("button")];
    const to = all[(all.indexOf(document.activeElement as HTMLButtonElement) + by + all.length) % all.length];
    to.focus();
    to.click();
  };
  const at = Math.max(0, list.findIndex(([v]) => v === value));
  return (
    <div className={pic ? "tiles" : list.length > 6 ? "seg many" : "seg"} role="radiogroup" aria-label={label} onKeyDown={keys}>
      {list.map(([v, text, title], i) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value} tabIndex={i === at ? 0 : -1} className={v === value ? "on" : ""} title={title} disabled={disabled} onClick={() => set(v)}>
          {pic && <span className="tile-pic" aria-hidden="true">{pic(v)}</span>}
          {text}
        </button>
      ))}
    </div>
  );
}

/** Pick one, for a setting. */
export function Pick<K extends keyof Values>({ of, list, label, pic, also }: { of: K; list: Choice<Values[K] & (string | number | boolean)>; label: string; pic?: (v: Values[K]) => ReactNode; also?: () => Partial<Values> }) {
  const now = useSettings((s) => (of === "playerLayout" ? layoutOf(s) : s[of]));
  return <Segs label={label} list={list} value={now as Values[K] & (string | number | boolean)} pic={pic} set={(v) => useSettings.getState().set({ [of]: v, ...also?.() } as Partial<Values>)} />;
}

export const Toggle = ({ title, note, on, disabled, onChange }: { title: string; note?: ReactNode; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <label className="s-row switch" data-set={title}>
    <span className="s-text"><b>{title}</b>{note && <span className="setting-note">{note}</span>}</span>
    <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

type Flags = { [K in keyof Values]: Values[K] extends boolean ? K : never }[keyof Values];
/** A setting that is on or off: its name, what it does, and the switch at the end of the row. */
export function Switch({ of, title, note, then }: { of: Flags; title: string; note?: ReactNode; then?: () => void }) {
  const on = useSettings((s) => s[of]);
  const set = useSettings((s) => s.set);
  return <Toggle title={title} note={note} on={on} onChange={(v) => { set({ [of]: v }); then?.(); }} />;
}

type Slides = { of: "backBlur" | "backSpeed" | "backDim"; title: string; min: number; max: number; unit: string };
/** A number you slide. */
export function Slider({ of, title, min, max, unit }: Slides) {
  const now = useSettings((s) => s[of]);
  return (
    <label className="s-slide" title={title}>
      <b>{title}</b>
      <input type="range" aria-label={title} min={min} max={max} value={now} style={{ ["--pct" as string]: `${((now - min) / (max - min)) * 100}%` }} onChange={(e) => useSettings.getState().set({ [of]: Number(e.target.value) })} />
      <span>{now ? `${now}${unit}` : of === "backSpeed" ? "Still" : "Off"}</span>
    </label>
  );
}

/** A named choice inside a menu's panel. */
export const Part = ({ title, children }: { title: string; children: ReactNode }) => <div className="part"><b>{title}</b>{children}</div>;

/** The choices of a list that has names. */
export const named = <K extends string>(o: Record<K, string>) => (Object.keys(o) as K[]).map((k) => [k, o[k]] as const);

export const SIZES = [["s", "Small"], ["m", "Medium"], ["l", "Large"], ["xl", "Huge"]] as const;
export const THREE_SIZES = [["s", "Small"], ["m", "Medium"], ["l", "Large"]] as const;
export const ALIGNS = [["left", "Left"], ["center", "Centre"], ["right", "Right"]] as const;
export const VIDEO_FITS = [["contain", "Whole picture"], ["cover", "Fill the frame"]] as const;
export const SUB_PLACES = [["bottom", "At the bottom"], ["top", "At the top"]] as const;

// ---- pictures for the tiles ----

export const photo = (name: string) => <img src={`/pics/${name}.webp`} alt="" draggable={false} />;
const mix = (names: string[]) => <span className="tile-mix">{names.map((n) => <img key={n} src={`/pics/${n}.webp`} alt="" draggable={false} />)}</span>;
export const scenePic = (id: Values["scene"]) => (id === "auto" ? mix(["rain", "fire", "lights"]) : photo(id));
export const backPic = (id: Values["back"]) => (id === "cover" ? <span className="tile-cover" /> : id === "live" ? mix(["silk", "ocean", "nebula"]) : id === "pixels" ? mix(["coast", "shop", "falls"]) : id === "auto" ? mix(["town", "sea", "hills"]) : photo(id));

export const draw = (children: ReactNode) => <svg viewBox="0 0 96 54">{children}</svg>;
const lines = (x: number, w: number) => [15, 23, 31, 39].map((y, i) => <rect key={y} x={x} y={y - 2} width={i === 1 ? w : w * 0.7} height="4" rx="2" opacity={i === 1 ? 1 : 0.45} />);
export const layoutPic = (id: Values["playerLayout"]) =>
  draw(
    id === "split" ? <><rect x="6" y="6" width="38" height="42" rx="6" opacity="0.22" />{lines(11, 28)}<rect className="art" x="57" y="9" width="26" height="26" rx="4" /><rect x="57" y="40" width="26" height="3" rx="1.5" /></>
    : id === "stage" ? <><rect className="art" x="10" y="10" width="34" height="34" rx="5" />{lines(54, 32)}</>
    : id === "cover" ? <><rect className="art" width="50" height="54" />{lines(58, 30)}</>
    : <><rect className="art" x="8" y="15" width="20" height="20" rx="3" opacity="0.4" /><rect className="art" x="68" y="15" width="20" height="20" rx="3" opacity="0.4" /><rect className="art" x="33" y="8" width="30" height="30" rx="4" /><rect x="33" y="43" width="30" height="3" rx="1.5" /></>,
  );
export const coverPic = (id: Values["coverShape"]) =>
  draw(
    id === "cover" ? <rect className="art" x="29" y="8" width="38" height="38" rx="5" />
    : id === "framed" ? <><rect x="28" y="7" width="40" height="40" rx="2" /><rect className="art" x="32" y="11" width="32" height="32" /></>
    : id === "record" ? <><circle cx="48" cy="27" r="21" className="disc" /><circle cx="48" cy="27" r="15" className="groove" /><circle cx="48" cy="27" r="9" className="art" /><circle cx="48" cy="27" r="1.6" className="disc" /></>
    : id === "case" ? <><path d="M26 11l5-3v38l-5-3z" opacity="0.6" /><rect className="art" x="32" y="8" width="38" height="38" rx="1" /><path d="M32 8h20L36 46h-4z" opacity="0.22" /></>
    : <><circle cx="60" cy="27" r="18" className="disc" /><circle cx="60" cy="27" r="6" opacity="0.7" /><rect className="art" x="22" y="8" width="38" height="38" rx="2" /></>,
  );
