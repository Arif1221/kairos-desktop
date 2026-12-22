// Small companions. They walk around the window, dance with headphones on while music plays
// (on the beat when beat effects are on), and fall asleep if it stays quiet.

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { onBeat } from "../player/beat";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { CHOICES, useSettings, type Pet } from "../theme/settings";
import { askText, useMenu } from "./common";
import { PetArt } from "./petArt";

export const PET_NAMES: Record<Pet, string> = { off: "None", cat: "Cat", dog: "Dog", bunny: "Bunny", fox: "Fox", panda: "Panda", penguin: "Penguin", ghost: "Ghost", robot: "Robot" };

export const PET_PLACES = [["roam", "Walks around"], ["corner", "Stays where you put it"], ["seek", "Rides the seek bar"]] as const;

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
    // Blinks now and then. A timer, because a blink that loops in CSS would redraw all the time.
    if (asleep || still) return;
    let t = 0;
    const later = () => {
      t = window.setTimeout(() => {
        body.current?.classList.add("blink");
        t = window.setTimeout(() => {
          body.current?.classList.remove("blink");
          later();
        }, 130);
      }, 2200 + Math.random() * 3800);
    };
    later();
    return () => clearTimeout(t);
  }, [asleep, still]);

  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(null), 2800);
    return () => clearTimeout(t);
  }, [say]);

  return (
    <span className={`pet pet-${size} ${asleep ? "asleep" : ""} ${playing ? "listening" : ""}`}>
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
    { label: "Where it lives", sub: PET_PLACES.map(([id, l]) => ({ label: tick(id === petPlace) + l, onClick: () => set({ petPlace: id }) })) },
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

/** Rides the playhead. */
export function SeekPet({ big }: { big: boolean }) {
  const show = useSettings((s) => s.pet !== "off" && s.petPlace === "seek");
  return show ? <span className={`seek-pet ${big ? "big" : ""}`}><PetBody /></span> : null;
}

/** Lives in the window: walks along the bottom by itself, or stays where you drop it. */
export function WindowPet() {
  const place = useSettings((s) => (s.pet === "off" ? "seek" : s.petPlace));
  return place === "seek" ? null : <Loose key={place} roam={place === "roam"} />;
}

const between = (n: number) => Math.min(0.97, Math.max(0.03, n));

function Loose({ roam }: { roam: boolean }) {
  const x = useSettings((s) => s.petX);
  const y = useSettings((s) => s.petY);
  const still = useSettings((s) => s.motion === "off");
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  // While roaming it's moved directly: a walk is one animation on the graphics card, not a redraw per step.
  const spot = useRef(x);

  useEffect(() => {
    const el = box.current;
    if (!roam || still || !el) return;
    let t = 0;
    let walk: Animation | undefined;
    const rest = () => {
      el.classList.remove("walking");
      t = window.setTimeout(go, 3500 + Math.random() * 9000);
    };
    const go = () => {
      if (held.current || el.querySelector(".asleep, .pet-say") || document.hidden) return rest();
      const from = spot.current;
      const to = between(from + (Math.random() - 0.5) * 0.7);
      const px = (to - from) * window.innerWidth;
      if (Math.abs(px) < 40) return rest();
      el.classList.toggle("left", px < 0);
      el.classList.add("walking");
      walk = el.animate([{ translate: "0 0" }, { translate: `${px}px 0` }], { duration: Math.abs(px) * 16 });
      walk.onfinish = () => {
        spot.current = to;
        el.style.left = `${to * 100}%`;
        rest();
      };
    };
    // Picked up in the middle of a walk: it stops where it is.
    const stop = () => {
      if (walk?.playState !== "running") return;
      const r = el.getBoundingClientRect();
      spot.current = between((r.left + r.width / 2) / window.innerWidth);
      el.style.left = `${spot.current * 100}%`;
      walk.cancel();
      clearTimeout(t);
      rest();
    };
    el.addEventListener("pointerdown", stop, true);
    t = window.setTimeout(go, 1500);
    return () => {
      clearTimeout(t);
      walk?.cancel();
      el.removeEventListener("pointerdown", stop, true);
      el.classList.remove("walking");
    };
  }, [roam, still]);

  const grab = (e: PointerEvent) => {
    const el = box.current;
    if (e.button !== 0 || !el) return;
    const { clientX, clientY } = e;
    const r = el.getBoundingClientRect();
    const [px, py] = [r.left + r.width / 2, r.bottom];
    let moved = false;
    // On the window, because a quick flick leaves the pet behind before it can follow.
    const move = (m: globalThis.PointerEvent) => {
      const [dx, dy] = [m.clientX - clientX, m.clientY - clientY];
      if (!moved && Math.hypot(dx, dy) < 5) return; // a click, not a drag
      moved = held.current = true;
      el.classList.add("held");
      const [nx, ny] = [between((px + dx) / window.innerWidth), Math.min(0.98, Math.max(0.12, (py + dy) / window.innerHeight))];
      spot.current = nx;
      el.style.left = `${nx * 100}%`;
      el.style.top = `${ny * 100}%`;
      el.style.bottom = "auto";
    };
    const drop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
      el.classList.remove("held");
      held.current = false;
      if (!moved) return;
      if (!roam) return useSettings.getState().set({ petX: spot.current, petY: parseFloat(el.style.top) / 100 });
      // Back to the ground, with a bounce.
      const high = el.getBoundingClientRect().bottom;
      el.style.top = el.style.bottom = "";
      const fall = high - el.getBoundingClientRect().bottom;
      useSettings.getState().set({ petX: spot.current });
      if (!still) el.animate([{ translate: `0 ${fall}px`, easing: "ease-in" }, { translate: "0 0", offset: 0.6, easing: "ease-out" }, { translate: "0 -14px", offset: 0.8, easing: "ease-in" }, { translate: "0 0" }], { duration: 300 + Math.abs(fall) * 0.7 });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };
  // Roaming, the start place is only read once; after that the pet itself knows where it is.
  const [start] = useState(x);
  return (
    <div ref={box} className={`loose-pet ${roam ? "roam" : ""}`} style={roam ? { left: `${start * 100}%` } : { left: `${x * 100}%`, top: `${y * 100}%` }} onPointerDown={grab}>
      <PetBody />
    </div>
  );
}
