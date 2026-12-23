// Small companions. They stand on the cover or the player bar, dance with headphones on while music
// plays (on the beat when beat effects are on), sing the words, and fall asleep if it stays quiet.
// You can throw them, and a second one can join: then they take turns with the lines.

import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { onBeat } from "../player/beat";
import { usePlayer } from "../player/store";
import { useLibrary } from "../library/store";
import { CHOICES, useSettings, type Pet } from "../theme/settings";
import { cueFor, type Trick } from "../lib/petCues";
import { fly, type Flight } from "../lib/toss";
import { isLocalId } from "../library/localFiles";
import type { Track } from "../yt/types";
import { askText, useMenu } from "./common";
import { spaced, useSung, useSungLine, wordsOf } from "./lyrics";
import { PetArt } from "./petArt";
import { act, breathe, dance, doze, HABIT, puff, release, stand, startle, TRICKS } from "./petMoves";

export const PET_NAMES: Record<Pet, string> = { off: "None", dj: "Nova", guitar: "Ren", idol: "Lumi", lofi: "Nemu", ninja: "Kage", cat: "Cat", ghost: "Ghost" };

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

/** Opens its mouth with each word, acts out some of them, and shows the line while the lyrics aren't on screen. */
function Singer({ track, body, show, turn }: { track: Track; body: RefObject<HTMLElement | null>; show: boolean; turn?: 0 | 1 }) {
  const { lines, i, offset } = useSungLine(track);
  const line = turn === undefined || i % 2 === turn ? lines?.[i] : undefined; // in a duet, every other line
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

function PetBody({ friend = false }: { friend?: boolean }) {
  const pet = useSettings((s) => (friend ? s.pet2 : s.pet));
  const name = useSettings((s) => (friend ? "" : s.petName));
  const duet = useSettings((s) => s.pet !== "off" && s.pet2 !== "off");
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
    busy.current = performance.now() + 1300; // long enough for the longest trick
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
    const el = body.current;
    const step = () => {
      if (document.hidden || el?.closest(".walking, .held, .flying") || document.querySelector(".main.scrolling")) return; // holds its pose while you scroll
      last = performance.now();
      n++;
      if (n % 4 === 0) puff(body.current, n % 8 ? "♪" : "♫");
      if (body.current && last > busy.current) dance(body.current, n, pet);
    };
    const off = beat ? onBeat(step) : undefined;
    // No beat to follow (effects off, or a quiet part): keep an easy pace.
    const t = setInterval(() => performance.now() - last > (beat ? 1300 : 600) && step(), 640);
    return () => {
      off?.();
      clearInterval(t);
      stand(el, 500);
    };
  }, [playing, beat, still, pet]);

  useEffect(() => {
    // While it's quiet, each has something of its own to do.
    if (playing || still || pet === "off") return;
    if (asleep) return void doze(body.current);
    let t = 0;
    let inward = false;
    const quiet = () => !!body.current && !document.hidden && performance.now() > busy.current && !body.current.closest(".walking, .held, .flying");
    const breath = setInterval(() => quiet() && breathe(body.current, (inward = !inward)), 1950);
    const later = () => {
      t = window.setTimeout(() => {
        if (quiet()) {
          HABIT[pet](body.current!);
          busy.current = performance.now() + 2800;
        }
        later();
      }, 6000 + Math.random() * 5000);
    };
    later();
    return () => {
      clearTimeout(t);
      clearInterval(breath);
    };
  }, [playing, asleep, still, pet]);

  useEffect(() => {
    // It notices skips and the volume, but doesn't comment on every one.
    let quietUntil = 0;
    const react = (text: string) => {
      const now = performance.now();
      if (now < quietUntil) return;
      quietUntil = now + 7000;
      setAsleep(false);
      busy.current = now + 700;
      if (!still) startle(body.current);
      if (!friend) setSay(text);
    };
    return usePlayer.subscribe((s, p) => {
      if (s.queue === p.queue && s.index === p.index + 1 && p.playing && p.position > 1 && p.position < 30 && p.duration > 60) react(["Not that one?", "Next!", "Okay, skipping!"][Math.floor(Math.random() * 3)]);
      else if (s.queue === p.queue && s.seq > p.seq && s.index === p.index && p.position > 3 && p.position < p.duration - 5) react("Again? Yes!");
      else if (s.muted && !p.muted) react("Hey, who turned it off?");
      else if (s.volume >= 0.95 && p.volume < 0.95) react("LOUD!");
    });
  }, [still, friend]);

  useEffect(() => {
    // Sent by Loose: it met the other pet, or landed after a throw.
    const el = body.current;
    const meet = () => (setAsleep(false), perform("jump"), still || puff(el, "♥"));
    const dizzy = () => {
      setAsleep(false);
      setSay(["Wheee!", "Again! Again!", "I can fly!", "Everything's spinning..."][Math.floor(Math.random() * 4)]);
      if (!still) act(el, "wiggle");
      busy.current = performance.now() + 900;
    };
    el?.addEventListener("pet-meet", meet);
    el?.addEventListener("pet-landed", dizzy);
    return () => {
      el?.removeEventListener("pet-meet", meet);
      el?.removeEventListener("pet-landed", dizzy);
    };
  }, [still]);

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
        if (!friend) setSay("I love this one too!");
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
      {playing && track && sing !== "off" && !isLocalId(track.id) && <Singer key={id} track={track} body={body} turn={duet ? (friend ? 1 : 0) : undefined} show={sing === "words" && !nowOpen && !say} />}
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
        onContextMenu={(e) => petMenu(e, feed, friend)}
      >
        <PetArt pet={pet} />
      </button>
    </span>
  );
}

function petMenu(e: MouseEvent, feed: () => void, friend: boolean) {
  const key = friend ? "pet2" : "pet";
  const { [key]: pet, pet2, petPlace, petName, petSize, petSing, set } = useSettings.getState();
  const tick = (on: boolean) => (on ? "✓ " : "");
  useMenu.getState().show(e, [
    { label: "Give a treat", onClick: feed },
    { label: petSing === "off" ? "Sing along" : "Stop singing", onClick: () => set({ petSing: petSing === "off" ? "words" : "off" }) },
    "sep",
    { label: "Change pet", sub: CHOICES.pet.filter((p) => p !== "off").map((p) => ({ label: tick(p === pet) + PET_NAMES[p], onClick: () => set({ [key]: p }) })) },
    ...(friend ? [] : [{ label: "A friend", sub: CHOICES.pet2.map((p) => ({ label: tick(p === pet2) + PET_NAMES[p], onClick: () => set({ pet2: p }) })) }]),
    { label: "Size", sub: ([["s", "Small"], ["m", "Medium"], ["l", "Large"]] as const).map(([id, l]) => ({ label: tick(id === petSize) + l, onClick: () => set({ petSize: id }) })) },
    { label: "Where it lives", sub: PET_PLACES.map(([id, l]) => ({ label: tick(id === petPlace) + l, onClick: () => set({ petPlace: id }) })) },
    ...(friend ? [] : [{
      label: "Name…",
      onClick: async () => {
        const n = await askText("What's your pet's name?", petName, "Save");
        if (n != null) set({ petName: n.slice(0, 24) });
      },
    }]),
    "sep",
    { label: "Send it home", onClick: () => set(friend || pet2 === "off" ? { [key]: "off" } : { pet: pet2, pet2: "off" }) }, // the friend stays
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
  const friend = useSettings((s) => s.pet !== "off" && s.pet2 !== "off");
  return (
    <>
      {place !== "seek" && <Loose key={place} roam={place === "roam"} />}
      {friend && <Loose key={`friend-${place}`} roam={place !== "corner"} friend />}
    </>
  );
}

const between = (n: number, low = 0.03, high = 0.97) => Math.min(high, Math.max(low, n));

/** What it can stand on, best first: the middle cover, the player's bar, the big cover, the bottom bar. */
const PERCHES = [".deck .cover", ".np-dock", ".np-left .cover", ".sleeve .cover", ".playerbar"];
type Perch = { on: string; left: number; width: number; y: number };
function perch(): Perch {
  for (const on of PERCHES) {
    const r = document.querySelector(on)?.getBoundingClientRect();
    if (r?.width) return { on, left: r.left, width: r.width, y: on.endsWith("cover") ? r.bottom : r.top };
  }
  return { on: "window", left: 0, width: window.innerWidth, y: window.innerHeight };
}

function Loose({ roam, friend = false }: { roam: boolean; friend?: boolean }) {
  const x = useSettings((s) => (friend ? s.pet2X : s.petX));
  const y = useSettings((s) => (friend ? s.pet2Y : s.petY));
  const save = (px: number, py?: number) => useSettings.getState().set(friend ? { pet2X: px, ...(py !== undefined && { pet2Y: py }) } : { petX: px, ...(py !== undefined && { petY: py }) });
  const size = useSettings((s) => s.petSize);
  const still = useSettings((s) => s.motion === "off");
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const settle = useRef<() => void>(undefined);
  const air = useRef(0); // the frame of a throw in progress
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
      // It would end on top of the other one: stand next to it instead, and say hello.
      const mate = [...document.querySelectorAll<HTMLElement>(".loose-pet")].find((o) => o !== el);
      const m = mate?.getBoundingClientRect();
      let met = false;
      if (m && Math.abs(m.bottom - at.y) < 40 && Math.abs(m.left + m.width / 2 - px) < m.width * 0.95) {
        const c = m.left + m.width / 2;
        spot.current = between((c + (from < c ? -1 : 1) * m.width - at.left) / at.width);
        put(at);
        met = Math.abs(px - c) > m.width * 0.7;
      }
      const way = px - from;
      if (Math.abs(way) < 30) return rest();
      el.classList.toggle("left", way < 0);
      const body = el.querySelector<HTMLElement>(".pet-body");
      stand(body, 140);
      setTimeout(() => el.classList.contains("walking") && release(body), 150);
      el.classList.add("walking");
      moving = el.animate([{ translate: `${-way}px 0` }, { translate: "0 0" }], { duration: Math.abs(way) * 19 });
      moving.onfinish = () => {
        rest();
        if (met) for (const one of [el, mate]) one?.querySelector(".pet-body")?.dispatchEvent(new Event("pet-meet"));
      };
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

  useEffect(() => () => cancelAnimationFrame(air.current), []);

  const grab = (e: PointerEvent) => {
    const el = box.current;
    if (e.button !== 0 || !el) return;
    const { clientX, clientY } = e;
    const r = el.getBoundingClientRect();
    const [px, py] = [r.left + r.width / 2, r.bottom];
    cancelAnimationFrame(air.current); // caught
    let moved = false;
    let trail: [number, number, number][] = []; // time, x, y of the last moments, for how hard it's thrown
    // On the window, because a quick flick leaves the pet behind before it can follow.
    const move = (m: globalThis.PointerEvent) => {
      const [dx, dy] = [m.clientX - clientX, m.clientY - clientY];
      if (!moved && Math.hypot(dx, dy) < 5) return; // a click, not a drag
      moved = held.current = true;
      if (!el.classList.contains("held")) release(el.querySelector<HTMLElement>(".pet-body"));
      el.classList.add("held");
      trail = [...trail.filter(([t]) => m.timeStamp - t < 90), [m.timeStamp, m.clientX, m.clientY]];
      el.style.left = `${between((px + dx) / window.innerWidth) * 100}%`;
      el.style.top = `${between((py + dy) / window.innerHeight, 0.12, 0.98) * 100}%`;
    };
    const land = () => {
      held.current = false;
      if (!roam) return save(parseFloat(el.style.left) / 100, parseFloat(el.style.top) / 100);
      // Back onto the nearest place to stand, with a bounce.
      const p = perch();
      const b = el.getBoundingClientRect();
      spot.current = between((b.left + b.width / 2 - p.left) / p.width);
      save(spot.current);
      settle.current?.();
    };
    const drop = (d: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
      el.classList.remove("held");
      if (!moved) return void (held.current = false);
      // Letting go over the pet would also count as a click on it.
      const noClick = (c: Event) => c.stopPropagation();
      window.addEventListener("click", noClick, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", noClick, { capture: true }));
      const [first, last] = [trail[0], trail[trail.length - 1]];
      const secs = first && d.type === "pointerup" && d.timeStamp - last[0] < 60 ? (last[0] - first[0]) / 1000 : 0;
      const cap = (v: number) => Math.max(-2600, Math.min(2600, v));
      const [vx, vy] = secs > 0.01 ? [cap((last[1] - first[1]) / secs), cap((last[2] - first[2]) / secs)] : [0, 0];
      if (still || Math.hypot(vx, vy) < 500) return land();
      toss({ x: (parseFloat(el.style.left) / 100) * window.innerWidth, y: (parseFloat(el.style.top) / 100) * window.innerHeight, vx, vy });
    };
    const toss = (f: Flight) => {
      const p = perch();
      const half = el.offsetWidth / 2;
      const room = {
        left: half, right: window.innerWidth - half, top: el.offsetHeight * 0.7,
        floor: (at: number) => (f.y <= p.y + 1 && at > p.left && at < p.left + p.width ? p.y : window.innerHeight * 0.98),
      };
      el.classList.add("flying");
      const started = performance.now();
      let then = started;
      let turn = 0;
      const frame = (now: number) => {
        const dt = Math.min(0.032, (now - then) / 1000);
        then = now;
        const still = fly(f, dt, room);
        turn += f.vx * dt * 0.35;
        el.style.left = `${(f.x / window.innerWidth) * 100}%`;
        el.style.top = `${(f.y / window.innerHeight) * 100}%`;
        el.style.setProperty("--turn", `${turn.toFixed(1)}deg`);
        if (!still && now - started < 5000) return void (air.current = requestAnimationFrame(frame));
        el.classList.remove("flying");
        el.style.removeProperty("--turn");
        el.querySelector(".pet-body")?.dispatchEvent(new Event("pet-landed"));
        land();
      };
      air.current = requestAnimationFrame(frame);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };
  return (
    <div ref={box} className={`loose-pet ${roam ? "roam" : `${x < 0.12 ? "at-left" : x > 0.88 ? "at-right" : ""}`}`} style={roam ? undefined : { left: `${x * 100}%`, top: `${y * 100}%` }} onPointerDown={grab}>
      <PetBody friend={friend} />
    </div>
  );
}
