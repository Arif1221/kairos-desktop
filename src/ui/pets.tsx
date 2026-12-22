// Small companions. They dance while music plays (on the beat when beat effects are on),
// look around when it's paused, and fall asleep if it stays quiet.

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { onBeat } from "../player/beat";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { CHOICES, useSettings, type Pet } from "../theme/settings";
import { askText, useMenu } from "./common";

export const PET_NAMES: Record<Pet, string> = { off: "None", cat: "Cat", dog: "Dog", bunny: "Bunny", penguin: "Penguin", ghost: "Ghost", robot: "Robot" };

const INK = "#2a2230";

/** Eyes that can shut. Both are drawn; styles show one. */
const Eyes = ({ y, gap = 8, r = 2.6, color = INK }: { y: number; gap?: number; r?: number; color?: string }) => (
  <>
    <g className="eyes" fill={color}>
      <circle cx={32 - gap} cy={y} r={r} />
      <circle cx={32 + gap} cy={y} r={r} />
      <circle cx={32 - gap + 0.9} cy={y - 0.9} r={r * 0.34} fill="#fff" />
      <circle cx={32 + gap + 0.9} cy={y - 0.9} r={r * 0.34} fill="#fff" />
    </g>
    <path className="shut" d={`M${29 - gap} ${y}q3 2.6 6 0M${29 + gap} ${y}q3 2.6 6 0`} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </>
);
const Cheeks = ({ y, gap = 13 }: { y: number; gap?: number }) => (
  <g fill="#ff8f9c" opacity="0.6"><ellipse cx={32 - gap} cy={y} rx="3" ry="1.8" /><ellipse cx={32 + gap} cy={y} rx="3" ry="1.8" /></g>
);
const Mouth = ({ y }: { y: number }) => <path d={`M28.5 ${y}q1.75 2.6 3.5 0q1.75 2.6 3.5 0`} fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />;

const ART: Record<Exclude<Pet, "off">, ReactNode> = {
  cat: (
    <>
      <path className="tail" d="M46 56q12-1 10-13" fill="none" stroke="#e8924a" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="32" cy="51" rx="15" ry="11" fill="#f2a65a" />
      <ellipse cx="32" cy="54" rx="8" ry="7" fill="#fff1dc" />
      <path d="M14 26L15 8l12 8zM50 26L49 8l-12 8z" fill="#f2a65a" /><path d="M17.5 18l.7-5.5 5 3.5zM46.5 18l-.7-5.5-5 3.5z" fill="#ffb7b2" />
      <ellipse cx="32" cy="29" rx="19.5" ry="16" fill="#f2a65a" />
      <path d="M32 13v6M26 14l1.5 4.5M38 14l-1.5 4.5" stroke="#d97a35" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="32" cy="35.5" rx="8" ry="6" fill="#fff1dc" />
      <Eyes y={29} /><Cheeks y={35} /><path d="M30.2 32.5h3.6L32 34.6z" fill="#d9576a" /><Mouth y={35.5} />
      <ellipse cx="25" cy="60" rx="5" ry="3" fill="#fff1dc" /><ellipse cx="39" cy="60" rx="5" ry="3" fill="#fff1dc" />
    </>
  ),
  dog: (
    <>
      <path className="tail" d="M46 54q10-3 9-11" fill="none" stroke="#a86b42" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="32" cy="51" rx="15" ry="11" fill="#c98a5b" /><ellipse cx="32" cy="54" rx="8" ry="7" fill="#fff4e6" />
      <ellipse cx="32" cy="28" rx="18" ry="16" fill="#c98a5b" /><path d="M32 12c6 0 7 12 5 20h-10c-2-8-1-20 5-20z" fill="#fff4e6" />
      <path d="M17 15c-8 0-9 12-7 20 1 4 7 4 8-1l2-14zM47 15c8 0 9 12 7 20-1 4-7 4-8-1l-2-14z" fill="#8a5231" />
      <ellipse cx="32" cy="35" rx="9.5" ry="7" fill="#fff4e6" />
      <Eyes y={27} gap={8.5} /><ellipse cx="32" cy="32" rx="3.2" ry="2.3" fill={INK} /><Mouth y={36} /><path d="M30 38.5h4v2.5a2 2 0 01-4 0z" fill="#f0788a" />
      <path d="M22 44q10 5 20 0v3q-10 5-20 0z" fill="#d6455d" /><circle cx="32" cy="49" r="2.2" fill="#ffd257" />
      <ellipse cx="25" cy="60" rx="5" ry="3" fill="#fff4e6" /><ellipse cx="39" cy="60" rx="5" ry="3" fill="#fff4e6" />
    </>
  ),
  bunny: (
    <>
      <circle className="tail" cx="46" cy="54" r="5" fill="#fff" />
      <g><rect x="19" y="1" width="9" height="25" rx="4.5" fill="#e9e4f0" transform="rotate(-8 23 14)" /><rect x="21.3" y="4" width="4.4" height="18" rx="2.2" fill="#ffb9c6" transform="rotate(-8 23 14)" /><rect x="36" y="1" width="9" height="25" rx="4.5" fill="#e9e4f0" transform="rotate(8 41 14)" /><rect x="38.3" y="4" width="4.4" height="18" rx="2.2" fill="#ffb9c6" transform="rotate(8 41 14)" /></g>
      <ellipse cx="32" cy="52" rx="14" ry="10" fill="#e9e4f0" /><ellipse cx="32" cy="55" rx="7.5" ry="6" fill="#fff" />
      <ellipse cx="32" cy="34" rx="17" ry="14" fill="#e9e4f0" />
      <Eyes y={33} /><Cheeks y={38.5} gap={11.5} /><path d="M30.4 36.5h3.2L32 38.4z" fill="#e87f95" /><Mouth y={39.2} />
      <ellipse cx="25" cy="60" rx="5.5" ry="3" fill="#fff" /><ellipse cx="39" cy="60" rx="5.5" ry="3" fill="#fff" />
    </>
  ),
  penguin: (
    <>
      <path d="M24 60l-6 2h11zM40 60l6 2H35z" fill="#f5a13a" stroke="#f5a13a" strokeWidth="2.5" strokeLinejoin="round" />
      <path className="wing l" d="M15 34q-9 8-7 17 6-1 10-8z" fill="#2b3a55" /><path className="wing r" d="M49 34q9 8 7 17-6-1-10-8z" fill="#2b3a55" />
      <path d="M32 6c14 0 19 13 19 30 0 16-7 25-19 25S13 52 13 36C13 19 18 6 32 6z" fill="#364a6b" />
      <path d="M32 21c4-5 13-3 13 6 0 5-1 7-1 11 0 12-5 19-12 19s-12-7-12-19c0-4-1-6-1-11 0-9 9-11 13-6z" fill="#fff" />
      <Eyes y={27} gap={6.5} /><Cheeks y={33} gap={9.5} /><path d="M28 30.5h8L32 35.5z" fill="#f5a13a" stroke="#f5a13a" strokeLinejoin="round" />
      <path d="M17 40q15 7 30 0v4q-15 7-30 0z" fill="#4fb3a5" /><path d="M38 43l5 1-1 9-5-1z" fill="#3b9587" />
    </>
  ),
  ghost: (
    <>
      <path d="M32 6c13 0 20 10 20 23v28c0 4-4 4-6 1s-5-3-7 0-5 3-7 0-5-3-7 0-5 3-7 0-6 3-6-1V29C12 16 19 6 32 6z" fill="#f3f0ff" />
      <path d="M46 14c4 4 6 9 6 15v28c0 4-4 4-6 1z" fill="#d8d0f5" />
      <Eyes y={27} gap={7.5} r={3.4} /><Cheeks y={34} /><ellipse cx="32" cy="35.5" rx="2.6" ry="3.2" fill={INK} />
      <g className="wing l"><ellipse cx="11" cy="40" rx="4.5" ry="3.2" fill="#f3f0ff" /></g><g className="wing r"><ellipse cx="53" cy="40" rx="4.5" ry="3.2" fill="#d8d0f5" /></g>
    </>
  ),
  robot: (
    <>
      <path d="M32 12V5" stroke="#7d8ba3" strokeWidth="2.5" /><circle className="lamp" cx="32" cy="4.5" r="3" fill="#ff6b6b" />
      <rect x="22" y="54" width="7" height="8" rx="2" fill="#5d6b84" /><rect x="35" y="54" width="7" height="8" rx="2" fill="#5d6b84" />
      <rect className="wing l" x="9" y="42" width="7" height="13" rx="3.5" fill="#7d8ba3" /><rect className="wing r" x="48" y="42" width="7" height="13" rx="3.5" fill="#7d8ba3" />
      <rect x="17" y="39" width="30" height="18" rx="5" fill="#a9b7cd" /><rect x="24" y="44" width="16" height="7" rx="2" fill="#26324a" /><path d="M26 47.5h3l1.5-2 2 4 1.5-2H38" fill="none" stroke="#5ef0c0" strokeWidth="1.4" />
      <rect x="11" y="12" width="42" height="27" rx="8" fill="#c3cfe0" /><rect x="16" y="17" width="32" height="17" rx="5" fill="#26324a" />
      <Eyes y={24.5} color="#5ef0c0" r={3} /><path d="M28 30q4 2.5 8 0" fill="none" stroke="#5ef0c0" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
};

export function PetArt({ pet }: { pet: Pet }) {
  return pet === "off" ? null : <svg viewBox="0 0 64 64" aria-hidden="true">{ART[pet]}</svg>;
}

/** Something to say, mostly about what's playing. */
function line(): string {
  const p = usePlayer.getState();
  const t = p.queue[p.index];
  if (!t) return "Play me something?";
  const plays = useLibrary.getState().plays.filter((x) => x.id === t.id).length;
  const hour = new Date().getHours();
  const said = [
    p.playing ? "Dance with me!" : "Is it break time?",
    `I like ${t.artists[0]?.name ?? "this one"}.`,
    ...(plays > 1 ? [`We've played this ${plays} times!`] : ["Is this one new?"]),
    ...(hour < 5 || hour > 22 ? ["It's late... one more song?"] : []),
    ...(p.queue[p.index + 1] ? [`Next up: ${p.queue[p.index + 1].title}`] : []),
  ];
  return said[Math.floor(Math.random() * said.length)];
}

function PetBody() {
  const pet = useSettings((s) => s.pet);
  const name = useSettings((s) => s.petName);
  const size = useSettings((s) => s.petSize);
  const beat = useSettings((s) => s.beat !== "off");
  const still = useSettings((s) => s.motion === "off");
  const playing = usePlayer((s) => s.playing);
  const [asleep, setAsleep] = useState(false);
  const [say, setSay] = useState<string | null>(null);
  const body = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setAsleep(false);
    if (playing) return;
    const t = setTimeout(() => setAsleep(true), 20_000);
    return () => clearTimeout(t);
  }, [playing]);

  useEffect(() => {
    if (!playing || still) return;
    let side = 1;
    let last = 0;
    const hop = () => {
      last = performance.now();
      side = -side;
      body.current?.animate(
        [{ transform: "none" }, { transform: `translateY(-16%) rotate(${side * 7}deg)`, offset: 0.4 }, { transform: "none" }],
        { duration: 320, easing: "ease-out" },
      );
    };
    const off = beat ? onBeat(hop) : undefined;
    // No beat to follow (effects off, or a quiet part): keep an easy pace.
    const t = setInterval(() => performance.now() - last > (beat ? 1300 : 600) && hop(), 640);
    return () => {
      off?.();
      clearInterval(t);
    };
  }, [playing, beat, still]);

  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(null), 2800);
    return () => clearTimeout(t);
  }, [say]);

  return (
    <span className={`pet pet-${size} ${asleep ? "asleep" : ""}`}>
      {say && <span className="pet-say" role="status">{say}</span>}
      {asleep && !say && <span className="pet-z" aria-hidden="true">z z</span>}
      <button
        ref={body}
        className="pet-body"
        aria-label={`${name || PET_NAMES[pet]}, your pet`}
        title={name || PET_NAMES[pet]}
        onPointerDown={(e) => useSettings.getState().petPlace === "seek" && e.stopPropagation()}
        onClick={() => {
          setAsleep(false);
          setSay(line());
          if (!still) body.current?.animate([{ transform: "none" }, { transform: "translateY(-45%) scale(1.08,.96)", offset: 0.45 }, { transform: "scale(1.06,.92)", offset: 0.85 }, { transform: "none" }], { duration: 460, easing: "ease-out" });
        }}
        onContextMenu={petMenu}
      >
        <PetArt pet={pet} />
      </button>
    </span>
  );
}

function petMenu(e: MouseEvent) {
  const { pet, petPlace, petName, petSize, set } = useSettings.getState();
  const tick = (on: boolean) => (on ? "✓ " : "");
  useMenu.getState().show(e, [
    { label: "Change pet", sub: CHOICES.pet.filter((p) => p !== "off").map((p) => ({ label: tick(p === pet) + PET_NAMES[p], onClick: () => set({ pet: p }) })) },
    { label: "Size", sub: ([["s", "Small"], ["m", "Medium"], ["l", "Large"]] as const).map(([id, l]) => ({ label: tick(id === petSize) + l, onClick: () => set({ petSize: id }) })) },
    { label: petPlace === "seek" ? "Let it roam the window" : "Put it on the seek bar", onClick: () => set({ petPlace: petPlace === "seek" ? "corner" : "seek" }) },
    {
      label: "Name…",
      onClick: async () => {
        const n = await askText("What's your pet's name?", petName, "Save");
        if (n != null) set({ petName: n.slice(0, 24) });
      },
    },
    "sep",
    { label: "Send it home", onClick: () => set({ pet: "off" }) },
  ]);
}

/** Rides the playhead. With the full player open there are two seek bars at most, and only the visible one shows. */
export function SeekPet({ big }: { big: boolean }) {
  const show = useSettings((s) => s.pet !== "off" && s.petPlace === "seek");
  return show ? <span className={`seek-pet ${big ? "big" : ""}`}><PetBody /></span> : null;
}

/** Lives anywhere in the window; drag it where you like. */
export function CornerPet() {
  const show = useSettings((s) => s.pet !== "off" && s.petPlace === "corner");
  const x = useSettings((s) => s.petX);
  const y = useSettings((s) => s.petY);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  if (!show) return null;
  const p = at ?? { x, y };
  const grab = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const { clientX, clientY } = e;
    let now: { x: number; y: number } | null = null;
    // On the window, because a quick flick leaves the pet behind before it can follow.
    const move = (m: globalThis.PointerEvent) => {
      if (!now && Math.hypot(m.clientX - clientX, m.clientY - clientY) < 5) return; // a click, not a drag
      now = {
        x: Math.min(0.97, Math.max(0.03, x + (m.clientX - clientX) / window.innerWidth)),
        y: Math.min(0.98, Math.max(0.12, y + (m.clientY - clientY) / window.innerHeight)),
      };
      setAt(now);
    };
    const drop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
      if (now) useSettings.getState().set({ petX: now.x, petY: now.y });
      setAt(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };
  return (
    <div
      className="corner-pet"
      style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
      onPointerDown={grab}
    >
      <PetBody />
    </div>
  );
}
