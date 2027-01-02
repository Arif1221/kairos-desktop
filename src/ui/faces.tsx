// The built-in pictures of your profile, and the page where you pick yours. Kairos on Android draws the same in ui/screens/ProfileScreen.kt.

import type { ReactNode } from "react";
import { create } from "zustand";
import { cleanName, COLOURS, firstLetter, PICTURES, type Person, type Picture } from "../lib/profile";
import { useSettings } from "../theme/settings";

const two = (f: (s: 1 | -1) => ReactNode) => <>{f(-1)}{f(1)}</>;
const SHAPES: Record<Exclude<Picture, "letter">, ReactNode> = {
  record: <><circle r="30" fill="#17171b" /><g fill="none" stroke="#fff" strokeOpacity="0.18"><circle r="25" /><circle r="20.5" /><circle r="16" /></g><circle r="10" fill="#fff" /><circle r="2.2" fill="#17171b" /></>,
  cat: <><path d="M-24-26-8-15H8L24-26 25 6C22 30-22 30-25 6z" fill="#2b2233" />{two((s) => <g key={s}><ellipse cx={s * 10} cy="2" rx="4.6" ry="6" fill="#ffe08a" /><ellipse cx={s * 10} cy="2" rx="1.5" ry="5" fill="#2b2233" /></g>)}<path d="M-3 11h6l-3 3.500z" fill="#f39bb0" /></>,
  moon: <><circle r="25" fill="#fff6da" /><g fill="#bea56e" fillOpacity="0.45"><circle cx="-9" cy="-7" r="5" /><circle cx="8" cy="4" r="7" /><circle cx="-5" cy="12" r="3.5" /><circle cx="10" cy="-12" r="3" /></g></>,
  tape: <><rect x="-29" y="-19" width="58" height="38" rx="6" fill="#fbf4e6" /><rect x="-29" y="-14" width="58" height="3" fill="#e8615a" /><rect x="-19" y="-8" width="38" height="15" rx="7.5" fill="#22222a" />{two((s) => <circle key={s} cx={s * 11} cy="-0.5" r="4.5" fill="#fbf4e6" />)}</>,
  ghost: <><path d="M-21 24V-4a21 21 0 0 1 42 0v28l-7-6-7 6-7-6-7 6-7-6z" fill="#fff" />{two((s) => <ellipse key={s} cx={s * 8} cy="-4" rx="3.2" ry="4.5" fill="#26262e" />)}</>,
  flower: <><g fill="#fff">{[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cy="-16" rx="9.5" ry="13" transform={`rotate(${a})`} />)}</g><circle r="9" fill="#ffc84a" /></>,
  cup: <><rect x="-20" y="-10" width="33" height="30" rx="8" fill="#fff" /><g fill="none" stroke="#fff" strokeLinecap="round"><path d="M15.400-4.900a8 8 0 0 1 0 15.800" strokeWidth="4.500" /><path d="M-11-16q5-5 0-11M-2-16q5-5 0-11" strokeWidth="3" /></g></>,
};
const NAMES: Record<Picture, string> = { record: "Record", cat: "Cat", moon: "Moon", tape: "Tape", ghost: "Ghost", flower: "Flower", cup: "Cup", letter: "First letter" };

export function Face({ who, size, plain }: { who: Pick<Person, "name" | "pic" | "colour">; size: number; plain?: boolean }) {
  return (
    <svg className="face" viewBox="-44 -44 88 88" width={size} height={size} aria-hidden="true">
      <circle r="44" fill={plain ? "rgb(var(--text) / 0.14)" : COLOURS[who.colour]} />
      {!plain && <circle r="44" fill="url(#face-shade)" />}
      {who.pic === "letter" ? <text y="2" textAnchor="middle" dominantBaseline="central" fontSize="42" fontWeight="700" fill={plain ? "rgb(var(--text))" : "#fff"}>{firstLetter(who.name) || "?"}</text> : SHAPES[who.pic]}
    </svg>
  );
}
/** One shade for every face, once in the page. */
export const FaceShade = () => <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><linearGradient id="face-shade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.28" /></linearGradient></svg>;

export const useMe = () => { const name = useSettings((s) => s.myName), pic = useSettings((s) => s.myPic), colour = useSettings((s) => s.myColour); return { name, pic, colour }; };
export const useProfile = create(() => ({ open: false }));

export function ProfilePanel() {
  const me = useMe(), set = useSettings.getState().set;
  return (
    <div className="board-page profile">
      <div className="pf-me"><Face who={me} size={104} /></div>
      <input className="text-input" aria-label="Your name" placeholder="Your name" maxLength={24} spellCheck={false} value={me.name} onChange={(e) => set({ myName: e.target.value })} onBlur={(e) => set({ myName: cleanName(e.target.value) })} />
      <div className="part wide"><b>Picture</b>
        <div className="pf-pics" role="radiogroup" aria-label="Picture">
          {PICTURES.map((p) => <button key={p} type="button" role="radio" aria-checked={p === me.pic} title={NAMES[p]} aria-label={NAMES[p]} onClick={() => set({ myPic: p })}><Face who={{ ...me, pic: p }} size={56} plain={p !== me.pic} /></button>)}
        </div>
      </div>
      <div className="part wide"><b>Colour</b>
        <div className="pf-cols" role="radiogroup" aria-label="Colour">
          {COLOURS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={i === me.colour} aria-label={`Colour ${i + 1}`} style={{ background: c }} onClick={() => set({ myColour: i })} />)}
        </div>
      </div>
      <p className="fine">It stays on this PC. No account, no photo, and nobody can search for you. In a room it travels sealed, so only your friends can read it.</p>
    </div>
  );
}
