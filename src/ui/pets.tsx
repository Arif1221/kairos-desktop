// Small companions. They stand on the cover or the player bar, dance with headphones on while music
// plays (on the beat when beat effects are on), sing the words, and fall asleep if it stays quiet.

import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { onBeat } from "../player/beat";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { CHOICES, useSettings, type Pet } from "../theme/settings";
import { cueFor, type Trick } from "../lib/petCues";
import { isLocalId } from "../library/localFiles";
import type { Track } from "../yt/types";
import { askText, useMenu } from "./common";
import { spaced, useSung, useSungLine, wordsOf } from "./lyrics";
import { PetArt } from "./petArt";

export const PET_NAMES: Record<Pet, string> = { off: "None", kai: "Kai", cat: "Cat", dog: "Dog", bunny: "Bunny", fox: "Fox", panda: "Panda", penguin: "Penguin", ghost: "Ghost", robot: "Robot" };

export const PET_PLACES = [["roam", "Finds its own spot"], ["corner", "Stays where you put it"], ["seek", "Rides the seek bar"]] as const;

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

/** A note, heart or tear that floats up from the pet and goes. */
function puff(body: HTMLElement | null, text: string, delay = 0) {
  if (!body || document.hidden) return;
  const el = document.createElement("span");
  el.className = "pet-puff";
  el.textContent = text;
  el.style.left = `${20 + Math.random() * 60}%`;
  body.parentElement?.append(el);
  const side = (Math.random() - 0.5) * 34;
  const rise = el.animate(
    [{ opacity: 0, transform: "translate(-50%, 0) scale(.5)" }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `translate(calc(-50% + ${side}px), -46px) rotate(${side}deg)` }],
    { duration: 1500, delay, easing: "ease-out", fill: "backwards" },
  );
  rise.onfinish = rise.oncancel = () => el.remove();
}

const TRICKS: Trick[] = ["jump", "spin", "wiggle", "wave", "nod"];
const armUp = (body: HTMLElement, side: "l" | "r", times = 2, ms = 700) => {
  const up = side === "r" ? -115 : 115;
  body.querySelector(`.arm.${side}`)?.animate([{ transform: "none" }, ...Array.from({ length: times * 2 }, (_, i) => ({ transform: `rotate(${up + (i % 2 ? 22 : -22)}deg)` })), { transform: "none" }], { duration: ms, easing: "ease-in-out" });
};

function act(body: HTMLElement | null, trick: Trick) {
  if (!body) return;
  const go = (frames: Keyframe[], duration: number) => void body.animate(frames, { duration, easing: "ease-out" });
  if (trick === "jump") {
    go([{ transform: "none" }, { transform: "scale(1.08,.88)", offset: 0.18 }, { transform: "translateY(-45%) scale(.96,1.05)", offset: 0.52 }, { transform: "scale(1.07,.9)", offset: 0.86 }, { transform: "none" }], 560);
    armUp(body, "l", 1, 560);
    armUp(body, "r", 1, 560);
  } else if (trick === "spin") go([{ transform: "none" }, { transform: "translateY(-22%) rotateY(180deg)" }, { transform: "rotateY(360deg)" }], 620);
  else if (trick === "wiggle") go([0, -9, 9, -9, 9, 0].map((d) => ({ transform: `rotate(${d}deg)` })), 700);
  else if (trick === "wave") armUp(body, "r", 3, 1100);
  else if (trick === "nod") body.querySelector(".head")?.animate([0, 5, 0, 5, 0].map((y) => ({ transform: `translateY(${y}px)` })), { duration: 640, easing: "ease-in-out" });
  else {
    go([{ transform: "none" }, { transform: "scale(1.09)", offset: 0.3 }, { transform: "none" }], 420);
    [0, 160, 320].forEach((d) => puff(body, "♥", d));
  }
}

/** One dance step. The move changes every eight beats. */
function dance(body: HTMLElement, n: number) {
  const side = n % 2 ? 1 : -1;
  const move = Math.floor(n / 8) % 4;
  const go = (middle: string, duration = 320) => void body.animate([{ transform: "none" }, { transform: middle, offset: 0.4 }, { transform: "none" }], { duration, easing: "ease-out" });
  if (move === 0) go(`translateY(-14%) rotate(${side * 6}deg)`);
  else if (move === 1) go(`translateX(${side * 9}%) rotate(${side * 8}deg)`, 420);
  else if (move === 2) {
    go("scale(1.05,.92)");
    armUp(body, side > 0 ? "r" : "l", 1, 420);
  } else go(`translateY(-6%) skewX(${side * 7}deg)`, 360);
}

/** Opens its mouth with each word, acts out some of them, and shows the line while the lyrics aren't on screen. */
function Singer({ track, body, show }: { track: Track; body: RefObject<HTMLElement | null>; show: boolean }) {
  const { lines, i, offset } = useSungLine(track);
  const line = lines?.[i];
  const words = useMemo(() => (line?.text ? spaced(wordsOf(line, lines?.[i + 1]?.time ?? line.time + 5)) : []), [line, lines, i]);
  const sung = useSung(words, offset);
  const word = words[sung - 1];
  useEffect(() => {
    const el = body.current;
    if (!word || !el) return;
    el.classList.add("singing");
    const t = setTimeout(() => el.classList.remove("singing"), Math.min(900, Math.max(110, (word.end - word.time) * 650)));
    const cue = cueFor(word.text);
    if (cue && useSettings.getState().motion !== "off") act(el, cue);
    return () => {
      clearTimeout(t);
      el.classList.remove("singing");
    };
  }, [word, body]);
  if (!show || !words.length || !sung) return null;
  return (
    <span className="pet-say sings" aria-hidden="true">
      {words.map((w, k) => <span key={k} className={k < sung ? "on" : ""}>{w.text}</span>)}
    </span>
  );
}

function PetBody() {
  const pet = useSettings((s) => s.pet);
  const name = useSettings((s) => s.petName);
  const size = useSettings((s) => s.petSize);
  const sing = useSettings((s) => s.petSing);
  const beat = useSettings((s) => s.beat !== "off");
  const still = useSettings((s) => s.motion === "off");
  const playing = usePlayer((s) => s.playing);
  const track = usePlayer((s) => s.queue[s.index]);
  const nowOpen = usePlayer((s) => s.nowOpen);
  const [asleep, setAsleep] = useState(false);
  const [say, setSay] = useState<string | null>(null);
  const [treat, setTreat] = useState(false);
  const body = useRef<HTMLButtonElement>(null);
  const busy = useRef(0); // in the middle of a trick until then, so it doesn't dance over it
  const id = track?.id;

  const perform = (trick: Trick) => {
    busy.current = performance.now() + 900;
    if (!still) act(body.current, trick);
  };

  useEffect(() => {
    setAsleep(false);
    if (playing) return;
    const t = setTimeout(() => setAsleep(true), 20_000);
    return () => clearTimeout(t);
  }, [playing]);

  useEffect(() => {
    if (!playing || still) return;
    let n = 0;
    let last = 0;
    const step = () => {
      last = performance.now();
      n++;
      if (n % 4 === 0) puff(body.current, n % 8 ? "♪" : "♫");
      if (body.current && last > busy.current) dance(body.current, n);
    };
    const off = beat ? onBeat(step) : undefined;
    // No beat to follow (effects off, or a quiet part): keep an easy pace.
    const t = setInterval(() => performance.now() - last > (beat ? 1300 : 600) && step(), 640);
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
    // Its eyes follow the pointer when it comes near.
    if (asleep || still) return;
    let frame = 0;
    const look = (e: globalThis.PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const el = body.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const [dx, dy] = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height * 0.45];
        const far = Math.hypot(dx, dy);
        const k = far > 420 || far < 6 ? 0 : 2.6 / far;
        el.style.setProperty("--look", `${(dx * k).toFixed(1)}px ${(dy * k).toFixed(1)}px`);
      });
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", look);
    };
  }, [asleep, still]);

  // It's glad when you like a song.
  useEffect(
    () =>
      useLibrary.subscribe((s, p) => {
        if (s.liked.length !== p.liked.length + 1 || s.liked[0]?.id !== usePlayer.getState().current()?.id) return;
        setAsleep(false);
        setSay("I love this one too!");
        perform("love");
      }),
    [still],
  );

  const stroke = useRef({ way: 0, since: 0 });
  const pat = (e: PointerEvent) => {
    const s = stroke.current;
    const now = performance.now();
    if (e.buttons) return;
    if (now - s.since > 1400) Object.assign(s, { way: 0, since: now });
    s.way += Math.hypot(e.movementX, e.movementY);
    if (s.way < 170) return;
    Object.assign(s, { way: -400, since: now }); // a rest before the next one
    setAsleep(false);
    perform("love");
    body.current?.classList.add("happy");
    setTimeout(() => body.current?.classList.remove("happy"), 1500);
  };

  const feed = () => {
    setAsleep(false);
    setTreat(true);
    const el = body.current;
    const chew = (n: number) => {
      el?.classList.toggle("singing", n % 2 === 0);
      if (n) return void setTimeout(chew, 130, n - 1);
      el?.classList.remove("singing");
      setSay("Yum! Thank you.");
      perform("love");
    };
    setTimeout(() => {
      setTreat(false);
      chew(7);
    }, 620);
  };

  useEffect(() => {
    if (!say) return;
    const t = setTimeout(() => setSay(null), 2800);
    return () => clearTimeout(t);
  }, [say]);

  return (
    <span className={`pet pet-${size} ${asleep ? "asleep" : ""} ${playing ? "listening" : ""}`}>
      {playing && track && sing !== "off" && !isLocalId(track.id) && <Singer key={id} track={track} body={body} show={sing === "words" && !nowOpen && !say} />}
      {say && <span className="pet-say" role="status">{say}</span>}
      {asleep && !say && <span className="pet-z" aria-hidden="true">z z</span>}
      {treat && <span className="pet-treat" aria-hidden="true" />}
      <button
        ref={body}
        className="pet-body"
        aria-label={`${name || PET_NAMES[pet]}, your pet`}
        title={name || PET_NAMES[pet]}
        onPointerDown={(e) => useSettings.getState().petPlace === "seek" && e.stopPropagation()}
        onPointerMove={pat}
        onClick={() => {
          setAsleep(false);
          setSay(line());
          perform(TRICKS[Math.floor(Math.random() * TRICKS.length)]);
        }}
        onContextMenu={(e) => petMenu(e, feed)}
      >
        <PetArt pet={pet} />
      </button>
    </span>
  );
}

function petMenu(e: MouseEvent, feed: () => void) {
  const { pet, petPlace, petName, petSize, petSing, set } = useSettings.getState();
  const tick = (on: boolean) => (on ? "✓ " : "");
  useMenu.getState().show(e, [
    { label: "Give a treat", onClick: feed },
    { label: petSing === "off" ? "Sing along" : "Stop singing", onClick: () => set({ petSing: petSing === "off" ? "words" : "off" }) },
    "sep",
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

/** Lives in the window: on whatever is there to stand on, or where you drop it. */
export function WindowPet() {
  const place = useSettings((s) => (s.pet === "off" ? "seek" : s.petPlace));
  return place === "seek" ? null : <Loose key={place} roam={place === "roam"} />;
}

const between = (n: number, low = 0.03, high = 0.97) => Math.min(high, Math.max(low, n));

/** What it can stand on, best first: the big cover, the player bar, the buttons under the lyrics. */
const PERCHES = [".np-left .cover", ".sleeve .cover", ".playerbar", ".np-right-foot"];
type Perch = { on: string; left: number; width: number; y: number };
function perch(): Perch {
  for (const on of PERCHES) {
    const r = document.querySelector(on)?.getBoundingClientRect();
    if (r?.width) return { on, left: r.left, width: r.width, y: on.endsWith("cover") ? r.bottom : r.top };
  }
  return { on: "window", left: 0, width: window.innerWidth, y: window.innerHeight };
}

function Loose({ roam }: { roam: boolean }) {
  const x = useSettings((s) => s.petX);
  const y = useSettings((s) => s.petY);
  const size = useSettings((s) => s.petSize);
  const still = useSettings((s) => s.motion === "off");
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const settle = useRef<() => void>(undefined);
  // While roaming it's moved directly: a walk is one animation on the graphics card, not a redraw per step.
  const spot = useRef(x);

  useEffect(() => {
    const el = box.current;
    if (!roam || !el) return;
    let at: Perch | undefined;
    let [px, py] = [0, 0];
    let t = 0;
    let moving: Animation | undefined;
    const stopper = new AbortController();
    const put = (p: Perch) => {
      const half = el.offsetWidth / 2 + 4;
      px = between(p.left + p.width * spot.current, p.left + half, p.left + p.width - half);
      py = p.y;
      el.style.left = `${px}px`;
      el.style.top = `${py}px`;
      el.classList.toggle("at-left", px < 150);
      el.classList.toggle("at-right", px > window.innerWidth - 150);
    };
    /** Goes to where it should stand, in a leap when that is somewhere else. */
    const look = (leap = false) => {
      if (held.current || document.hidden) return;
      const p = perch();
      const same = at && p.on === at.on;
      if (same && !leap && Math.abs(p.y - at!.y) < 1 && Math.abs(p.left - at!.left) < 1 && Math.abs(p.width - at!.width) < 1) return;
      const r = el.getBoundingClientRect();
      const [ox, oy] = [r.left + r.width / 2, r.bottom];
      const first = !at;
      at = p;
      moving?.cancel();
      el.classList.remove("walking");
      put(p);
      const [dx, dy] = [ox - px, oy - py];
      if (first || still || (same && !leap) || Math.hypot(dx, dy) < 6) return;
      const top = Math.min(dy, 0) - 46;
      moving = el.animate(
        [{ translate: `${dx}px ${dy}px`, easing: "cubic-bezier(.3,.7,.5,1)" }, { translate: `${dx * 0.45}px ${top}px`, offset: 0.45, easing: "cubic-bezier(.5,0,.8,.5)" }, { translate: "0 0", offset: 0.86, easing: "ease-out" }, { translate: "0 -9px", offset: 0.93, easing: "ease-in" }, { translate: "0 0" }],
        { duration: 420 + Math.min(420, Math.hypot(dx, dy) * 0.5) },
      );
    };
    settle.current = () => look(true);
    look();
    const eye = setInterval(() => look(), 400);
    const off = usePlayer.subscribe((s, p) => s.nowOpen !== p.nowOpen && setTimeout(() => look(), 280));
    window.addEventListener("resize", () => look(), { signal: stopper.signal });

    const rest = () => {
      el.classList.remove("walking");
      if (stopper.signal.aborted) return; // a cancelled walk reports back after the cleanup
      clearTimeout(t);
      t = window.setTimeout(stroll, (usePlayer.getState().playing ? 14_000 : 4000) + Math.random() * 9000);
    };
    // A short stroll along what it stands on.
    const stroll = () => {
      if (!at || held.current || moving?.playState === "running" || el.querySelector(".asleep, .pet-say") || document.hidden) return rest();
      const from = px;
      spot.current = between(spot.current + ((Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 200)) / at.width);
      put(at);
      const way = px - from;
      if (Math.abs(way) < 30) return rest();
      el.classList.toggle("left", way < 0);
      el.classList.add("walking");
      moving = el.animate([{ translate: `${-way}px 0` }, { translate: "0 0" }], { duration: Math.abs(way) * 16 });
      moving.onfinish = rest;
      moving.oncancel = rest;
    };
    // Picked up in the middle of a walk: it stops where it is.
    const stop = () => {
      if (moving?.playState !== "running" || !at) return;
      const r = el.getBoundingClientRect();
      spot.current = between((r.left + r.width / 2 - at.left) / at.width);
      moving.cancel();
      put(at);
    };
    el.addEventListener("pointerdown", stop, { capture: true, signal: stopper.signal });
    if (!still) t = window.setTimeout(stroll, 2500);
    return () => {
      clearInterval(eye);
      off();
      stopper.abort();
      moving?.cancel();
      clearTimeout(t);
      el.classList.remove("walking");
    };
  }, [roam, still, size]);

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
      el.style.left = `${between((px + dx) / window.innerWidth) * 100}%`;
      el.style.top = `${between((py + dy) / window.innerHeight, 0.12, 0.98) * 100}%`;
    };
    const drop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
      el.classList.remove("held");
      held.current = false;
      if (!moved) return;
      if (!roam) return useSettings.getState().set({ petX: parseFloat(el.style.left) / 100, petY: parseFloat(el.style.top) / 100 });
      // Back onto the nearest place to stand, with a bounce.
      const p = perch();
      const b = el.getBoundingClientRect();
      spot.current = between((b.left + b.width / 2 - p.left) / p.width);
      useSettings.getState().set({ petX: spot.current });
      settle.current?.();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };
  return (
    <div ref={box} className={`loose-pet ${roam ? "roam" : `${x < 0.12 ? "at-left" : x > 0.88 ? "at-right" : ""}`}`} style={roam ? undefined : { left: `${x * 100}%`, top: `${y * 100}%` }} onPointerDown={grab}>
      <PetBody />
    </div>
  );
}
