// Listen together: everyone in the room plays the same second of the same song. Works as on Android (online/ListenTogether.kt),
// with the same messages (lib/together.ts), through ntfy.sh, a free public relay that only sees encrypted text.
// The host has the queue. Anyone may play, pause, seek and skip, unless the host says no; the latest tap wins.

import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { httpFetch, inTauri, OFFLINE } from "../lib/http";
import { AWAY, countFriends, expected, HERE_EVERY, inviteText, isNewer, newInvite, open, parseInvite, readMessage, relayLine, seal, stepFor, syncRate, topicOf, writePresence, writeSkip, writeState, type Invite, type Message, type Snapshot } from "../lib/together";
import { cleanName, type Person } from "../lib/profile";
import { isLocalId } from "../library/localFiles";
import { useSettings } from "../theme/settings";
import { toast } from "../ui/toast";
import { audioElement, isSounding, next, pauseNow, prev, seek, setSpeed, setVideoMode, shownVideo, toggle, useSpeed, useVideo } from "./engine";
import { room } from "./room";
import { usePlayer } from "./store";

type Status = "connecting" | "live" | "reconnecting" | "away" | "file" | "stuck";
type Together = { mode: "off" | "host" | "guest"; status: Status; invite: string; friends: number; control: boolean; people: Person[]; me: string };
const OFF: Together = { mode: "off", status: "connecting", invite: "", friends: 0, control: true, people: [], me: "" };
export const useTogether = create<Together>(() => OFF);

const RELAY = "https://ntfy.sh/";
const GAP = 2000; // ms between two messages at least
const QUIET = 2500; // after doing what a friend did, the player's changes aren't ours to send
const TAPPED = 2000; // a tap and the change it makes are this close together
const BACK_IN = [2, 5, 15, 30]; // seconds until the next try
const LIMIT = "the free relay's daily limit was reached";

let session: { stop: (tell: boolean) => void; send: () => void } | null = null;

/** Starts a room and returns the invite's text. */
export function hostRoom(): string {
  const invite = newInvite();
  start(invite, true);
  return inviteText(invite);
}
export function joinRoom(text: string): boolean {
  const invite = parseInvite(text);
  if (invite) start(invite, false);
  return !!invite;
}
export const leaveRoom = () => session?.stop(true);
export function letFriends(control: boolean) {
  useTogether.setState({ control });
  session?.send();
}

/** Posts one message. "limited": the relay takes no more today. */
async function post(invite: Invite, plain: string): Promise<"ok" | "limited" | "failed"> {
  try {
    const r = await httpFetch(RELAY + topicOf(invite), { method: "POST", body: await seal(invite, plain), signal: AbortSignal.timeout(10_000) });
    return r.ok ? "ok" : r.status === 429 ? "limited" : "failed";
  } catch {
    return "failed";
  }
}

/** Reads the room's messages as they come, the newest kept one first, until the line drops. */
async function listen(invite: Invite, stop: AbortSignal, heard: (body: string) => Promise<void>) {
  const quiet = new AbortController();
  // The relay says "still here" about every 45 s, so this long without a word means the line is dead.
  let t = window.setTimeout(() => quiet.abort(), 90_000);
  const alive = () => (clearTimeout(t), (t = window.setTimeout(() => quiet.abort(), 90_000)));
  try {
    const r = await httpFetch(`${RELAY}${topicOf(invite)}/json?since=latest`, { signal: AbortSignal.any([stop, quiet.signal]) });
    if (!r.ok || !r.body) return;
    const from = r.body.getReader(), text = new TextDecoder();
    for (let rest = ""; ; ) {
      const { done, value } = await from.read();
      if (done || stop.aborted) return;
      alive();
      const lines = (rest + text.decode(value, { stream: true })).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const body = relayLine(line);
        if (body) await heard(body);
      }
    }
  } finally {
    clearTimeout(t);
  }
}

function start(invite: Invite, host: boolean) {
  session?.stop(true);
  if (useSettings.getState().offline) return void toast(OFFLINE);
  const me = crypto.randomUUID().slice(0, 8);
  const over = new AbortController();
  const timers: number[] = [];
  const every = (ms: number, f: () => void) => void timers.push(window.setInterval(f, ms));
  const state = useTogether.getState, set = (s: Partial<Together>) => useTogether.setState(s);

  let clock = 0; // a Lamport clock: above every message seen or sent
  let offset = 0; // ms this PC's clock is behind the true time, so everyone means the same by "now"
  const now = () => Date.now() + offset;
  let limited = false, ours = false; // ours: the player changes because of this file, not because you did something
  let quietAt = 0, tappedAt = 0;
  let hostSong: string | null = null;
  let last: Snapshot | null = null; // the newest of the others, to stay in step with
  let sent: Snapshot | null = null, sentAt = Date.now() - GAP, pending = 0; // our own newest
  let lastSeq = -1, lastFrom = "", otherSince = false;
  let heardAt = Date.now(), jumps = 0;
  let settled: Status = "connecting"; // what to go back to when reconnecting brings nothing new
  const seen = new Map<string, number>(), skips = new Set<string>(), known = new Map<string, Person>();
  const self = (): Person => { const s = useSettings.getState(); return { id: me, name: cleanName(s.myName), pic: s.myPic, colour: s.myColour, on: "windows", host }; };
  /** Everyone here, the host first. Versions without profiles are there without a name. */
  const everyone = (): Person[] => [self(), ...[...seen].filter(([, t]) => Date.now() - t <= AWAY).map(([id]) => known.get(id) ?? { id, name: "", pic: "letter" as const, colour: 6, on: "" as const, host: false })];
  const nameOf = (id: string) => (host ? known.get(id) : state().people.find((p) => p.id === id))?.name || "A friend";

  const cur = () => usePlayer.getState().current();
  const pos = () => {
    const t = cur();
    return (t && isSounding(t.id) ? audioElement().currentTime : usePlayer.getState().position) * 1000;
  };
  const wants = () => usePlayer.getState().playing; // also while it loads
  const sounding = () => !!cur() && isSounding(cur()!.id) && !audioElement().paused && audioElement().readyState > 2;
  const filming = () => !!shownVideo(cur()?.id)(useVideo.getState());
  const slide = (rate: number) => {
    const a = audioElement();
    if (Math.abs(a.playbackRate - rate) > 0.005) a.playbackRate = rate;
  };
  /** Does what someone else did. */
  const apply = (f: () => void) => {
    ours = true;
    quietAt = Date.now();
    try {
      f();
    } finally {
      ours = false;
    }
  };
  const match = (play: boolean) => play !== wants() && (play ? toggle() : pauseNow());

  const guestLimited = () => {
    if (!limited) toast(`Your taps can't reach the others today: ${LIMIT}. You still follow along.`);
    limited = true;
  };
  const tell = async (plain: string) => {
    if (limited) return;
    if ((await post(invite, plain)) !== "limited" || over.signal.aborted) return;
    if (!host) return guestLimited();
    limited = true;
    toast(`Listen together stopped: ${LIMIT}. Try again tomorrow.`);
    stop(false);
  };

  // ---- what you do ----
  const schedule = () => {
    const t = Date.now();
    if (t - quietAt < QUIET && tappedAt < quietAt) return;
    // A guest sends only what they tapped, for the song the host is on, and only when in step.
    if (!host && (limited || t - tappedAt > TAPPED || state().status !== "live" || cur()?.id !== hostSong)) return;
    clearTimeout(pending);
    pending = window.setTimeout(() => {
      pending = 0;
      const song = cur();
      if (!song) return; // nothing loaded yet: say nothing
      sentAt = Date.now();
      otherSince = false;
      const s: Snapshot = { seq: ++clock, from: me, at: now(), playing: wants(), pos: pos(), song: isLocalId(song.id) ? null : song, host, end: false, control: !host || state().control, friends: host ? state().friends : 0, video: filming(), ...(host && { people: everyone() }) };
      if (host) sent = s;
      else (last = s), (jumps = 0); // your tap is the newest now; staying in step with the host's older one would undo it
      void tell(writeState(s));
    }, Math.max(150, sentAt + GAP - t)); // a moment, as one song ending and the next starting are several changes
  };
  const send = () => ((tappedAt = Date.now()), schedule());

  room.guest = !host;
  room.tap = () => {
    if (ours) return false;
    if (!host && !state().control) return toast("The host is controlling the music"), true;
    tappedAt = Date.now();
    setTimeout(schedule); // once it's done
    return false;
  };
  room.skip = (forward) => {
    if (ours || host) return false;
    if (!state().control) toast("The host is controlling the music");
    else if (limited) toast(`Your taps can't reach the others today: ${LIMIT}.`);
    else void tell(writeSkip(++clock, me, forward));
    return true;
  };
  const unwatch = usePlayer.subscribe((s, p) => {
    if (!host && s.trouble && s.trouble !== p.trouble) set({ status: "stuck" }); // the host's next song may play
    if (s.seq !== p.seq && !host && !ours) {
      stop(true);
      return toast("Stopped listening together");
    }
    // It took a while to load: friends hear at once where it really started.
    if (host && p.buffering && !s.buffering && s.playing && sent && Math.abs(pos() - expected(sent, now())) > 400) schedule();
    if (s.seq !== p.seq || s.playing !== p.playing || s.queue[s.index]?.id !== p.queue[p.index]?.id) schedule();
  });
  let hello = send, told = 0; // what tells the others who you are
  const unwatchMe = useSettings.subscribe((s, p) => {
    if (s.myName === p.myName && s.myPic === p.myPic && s.myColour === p.myColour) return;
    clearTimeout(told);
    told = window.setTimeout(() => !over.signal.aborted && hello(), 2000); // not at every letter
  });
  const unwatchVideo = useVideo.subscribe((v, p) => v.on !== p.on && schedule());

  // ---- what the others do ----
  const joined = (who = "A friend") => {
    const n = countFriends(seen, Date.now()), was = state().friends;
    const all = everyone();
    if (JSON.stringify(all) !== JSON.stringify(state().people)) set({ people: all });
    if (n === was) return;
    toast(`${who} ${n > was ? "joined" : "left"}`);
    set({ friends: n });
    send(); // the new one needs to know what plays
  };
  const film = (s: Snapshot) => s.song && s.video !== filming() && s.video !== useVideo.getState().on && apply(() => void setVideoMode(s.video));
  const heard = async (body: string) => {
    const plain = await open(invite, body);
    const m: Message | null = plain ? readMessage(plain) : null;
    if (!m || over.signal.aborted) return;
    if (state().status === "reconnecting") set({ status: settled });
    clock = Math.max(clock, m.kind === "state" ? m.s.seq : m.seq);
    if (m.kind === "presence") {
      if (!host || m.from === me) return;
      if (m.here) seen.set(m.from, Date.now());
      else seen.delete(m.from);
      const was = JSON.stringify(known.get(m.from)), n = state().friends;
      if (m.who) known.set(m.from, { ...m.who, id: m.from, host: false });
      joined(nameOf(m.from));
      if (m.who && was && was !== JSON.stringify(known.get(m.from)) && n === state().friends) send(); // a new name or picture
      return;
    }
    if (m.kind === "skip") {
      const id = `${m.from} ${m.seq}`;
      if (!host || m.from === me || !state().control || skips.has(id)) return;
      skips.add(id); // the relay may say it twice
      tappedAt = Date.now();
      if (m.forward) next();
      else prev();
      return toast(`${nameOf(m.from)} ${m.forward ? "skipped" : "went back"}`);
    }
    const s = m.s;
    if (!isNewer(s.seq, s.from, lastSeq, lastFrom)) return;
    [lastSeq, lastFrom] = [s.seq, s.from];
    if (s.host) {
      hostSong = s.song?.id ?? null;
      if (!host) set({ control: s.control, friends: s.friends, people: s.people ?? [] });
    } else hostSong ??= s.song?.id ?? null; // you joined just after a friend's tap: it names the host's song
    // Our own message came back as the newest. If we did what a friend did meanwhile, ours still won everywhere else.
    if (s.from === me && !otherSince) return;
    otherSince = s.from !== me;
    if (host) {
      if (s.end || !s.song || s.song.id !== cur()?.id || (s.from !== me && !state().control)) return;
    } else {
      if (!s.host && (s.end || !s.song || s.song.id !== hostSong)) return; // a late tap, for the song before
      last = s;
      jumps = 0;
      if (s.host) heardAt = Math.min(Date.now(), s.at - offset);
      if (state().status === "stuck" && s.song && s.song.id === cur()?.id) return; // it doesn't play here: wait for the next one
    }
    const step = stepFor(s, cur()?.id, pos(), wants(), now());
    if (step === "ended") {
      stop(false);
      return toast("The host stopped listening together");
    }
    if (step === "file" || step === "away") {
      if (state().status !== step) toast(step === "file" ? "The host is playing a file of their own" : "The host seems to be away");
      apply(pauseNow);
      return set({ status: (settled = step) });
    }
    const live = state().status === "live";
    film(s);
    apply(() => {
      if (step === "load") {
        usePlayer.getState().playList([s.song!], 0);
        seek(expected(s, now()) / 1000);
      } else if (step === "seek") seek(expected(s, now()) / 1000);
      match(s.playing);
    });
    if ((step === "play" || step === "pause") && (host || live)) toast(`${nameOf(s.from)} ${step === "play" ? "pressed play" : "paused"}`);
    if (!host) set({ status: (settled = "live") });
  };

  // ---- staying in step ----
  if (host)
    every(1000, () => {
      // It stalled, or slipped: say where it really is. Not at another speed, where places drift apart by design.
      if (sent?.playing && sent.song?.id === cur()?.id && sounding() && !pending && useSpeed.getState().rate === 1 && Date.now() - sentAt > 10_000 && Math.abs(pos() - expected(sent, now())) > 400) send();
      else if (wants() && Date.now() - sentAt > HERE_EVERY) send();
      joined();
    });
  else {
    const here = () => void tell(writePresence(++clock, me, true, self()));
    here();
    hello = here;
    every(HERE_EVERY, here);
    every(1000, () => {
      if (!last || Date.now() - tappedAt < TAPPED + 1000) return;
      if (last.playing && Date.now() - heardAt > AWAY && state().status === "live") {
        set({ status: (settled = "away") });
        toast("The host seems to be away");
      }
      if (state().status !== "live" || !last.playing || last.song?.id !== cur()?.id || !sounding()) return slide(1);
      const ahead = pos() - expected(last, now());
      // A jump loads anew and may land behind again, so at most two of them for each message.
      if (Math.abs(ahead) > 2000 && jumps < 2) {
        jumps++;
        slide(1);
        apply(() => seek(expected(last!, now()) / 1000));
      } else slide(syncRate(ahead));
    });
  }

  const stop = (say: boolean) => {
    if (over.signal.aborted) return;
    over.abort();
    timers.forEach(clearInterval);
    clearTimeout(pending);
    unwatch();
    unwatchVideo();
    unwatchMe();
    Object.assign(room, { guest: false, tap: () => false, skip: () => false });
    if (!host) slide(useSpeed.getState().rate);
    session = null;
    useTogether.setState(OFF);
    if (!say || limited) return;
    void post(invite, host ? writeState({ seq: ++clock, from: me, at: now(), playing: false, pos: 0, song: null, host, end: true, control: true, friends: 0, video: false }) : writePresence(++clock, me, false));
  };
  session = { stop, send };
  useTogether.setState({ ...OFF, me, people: host ? [self()] : [], mode: host ? "host" : "guest", invite: host ? inviteText(invite) : "" });
  if (!host) setSpeed(1);

  void (async () => {
    // As the phones do, ask a time server how far off this PC's clock is. Without an answer, trust it.
    const asked = inTauri ? invoke<number>("clock_offset").then((ms) => (offset = ms), () => undefined) : null;
    await Promise.race([asked, new Promise((r) => setTimeout(r, 2500))]);
    if (over.signal.aborted) return;
    if (host) send();
    for (let n = 0; !over.signal.aborted; n++) {
      const from = Date.now();
      await listen(invite, over.signal, heard).catch(() => undefined);
      if (Date.now() - from > 60_000) n = 0;
      if (over.signal.aborted) return;
      if (state().status !== "reconnecting") settled = state().status;
      if (!host) set({ status: "reconnecting" });
      await new Promise((r) => setTimeout(r, BACK_IN[Math.min(n, BACK_IN.length - 1)] * 1000));
    }
  })();
}
