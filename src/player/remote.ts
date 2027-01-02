// Your devices: a phone you've paired controls Kairos here over your Wi-Fi, and the music can move between the two.
// Rust (src-tauri/src/remote.rs) carries the lines; what they say is in lib/remote.ts.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { inTauri } from "../lib/inTauri";
import { inParts, joiner } from "../lib/inStep";
import { stepTalk, type StepNews } from "../lib/stepTalk";
import { CAN, inviteOf, keyOf, pairText, queueFor, readOrder, type Mine, type Order } from "../lib/remote";
import { newInvite, open, readSong, seal, writeSong, type Invite } from "../lib/together";
import { isLocalId } from "../library/localFiles";
import { useLibrary } from "../library/store";
import type { Track } from "../yt/types";
import { toast } from "../ui/toast";
import { libraryText, onLibrary, takeLibrary } from "./inStep";
import { next, pauseNow, prev, seek, toggle } from "./engine";
import { room } from "./room";
import { usePlayer } from "./store";

/** `step`: playlists and likes are kept the same on both; `stepAt`: when they last were. */
export type Device = { room: string; key: string; name: string; step?: boolean; stepAt?: number };
export const useDevices = create<{ paired: Device[] }>()(persist(() => ({ paired: [] as Device[] }), { name: "kairos.devices" }));
/** What plays on a phone itself, since `at`, and what it understands. Its queue begins at number `from`. */
export type Phone = Mine & { at: number; queue: Track[]; from: number; can: string[] };
const NOTHING: Phone = { title: "", on: false, at: 0, queue: [], from: 0, can: [] };
export const phonePos = (p: Phone, now = Date.now()) => Math.min((p.pos ?? 0) + (p.on ? now - p.at : 0), p.dur || Infinity);
/** The phones that are here now, by room, the code to scan while one is shown, and why it can't be. */
export const useRemote = create<{ here: Record<string, Phone>; code: string; trouble: string }>(() => ({ here: {}, code: "", trouble: "" }));
/** How making the libraries the same goes now, by room, while it goes on or when it failed. */
export const useSteps = create<Record<string, "busy" | "failed" | undefined>>(() => ({}));

type Line = { ip: string; word: string; seen: number; heard: number; room?: string; invite?: Invite; nonce?: string; phone: Phone; said: number; work: Promise<unknown>; late: number; list: ReturnType<typeof joiner>; talk: ReturnType<typeof stepTalk> };
const lines = new Map<number, Line>();
let pairing: Invite | null = null;

const player = usePlayer.getState;
const here = () => useRemote.setState({ here: Object.fromEntries([...lines.values()].flatMap((l) => (l.nonce && l.room ? [[l.room, l.phone]] : []))) });
const close = (id: number) => void invoke("remote_close", { id }).catch(() => undefined);

/** One thing after another on each line, so nothing overtakes. */
const inTurn = (id: number, f: (l: Line) => Promise<unknown>) => {
  const l = lines.get(id);
  const done = l && l.work.then(() => (lines.has(id) ? f(l) : undefined));
  if (l && done) l.work = done.catch((e) => console.warn("[kairos] remote", e));
  return done;
};
const say = (id: number, what: object) => inTurn(id, async (l) => l.invite && l.nonce && invoke("remote_send", { id, line: await seal(l.invite, JSON.stringify({ n: l.nonce, seq: ++l.said, ...what })) }));
/** Something too long for one message. */
const sayLong = (id: number, is: "list", text: string) => inParts(text, crypto.randomUUID()).forEach((p) => void say(id, { is, ...p }));
const sayAll = (what: () => object) => lines.forEach((l, id) => l.nonce && say(id, what()));

const state = () => {
  const { playing, position, duration, volume, muted, index, shuffle, repeat } = player(), t = player().current();
  return { is: "state", song: t ? { ...writeSong(t), ...(isLocalId(t.id) && { id: "" }) } : null, playing, pos: Math.round(position * 1000), dur: Math.round((duration || t?.duration || 0) * 1000), vol: muted ? 0 : volume, index, shuf: shuffle, rep: repeat, liked: !!t && useLibrary.getState().isLiked(t.id), can: CAN };
};
const queue = () => ({ is: "queue", ...queueFor(player().queue, player().index, (t) => isLocalId(t.id)) });

function obey(id: number, l: Line, o: Order) {
  const s = player();
  switch (o.do) {
    case "hello": return;
    case "ping": return say(id, { is: "pong" });
    case "?": return;
    case "mine": {
      const { do: _, ...now } = o;
      l.phone = { ...now, at: Date.now(), queue: l.phone.queue, from: l.phone.from, can: l.phone.can };
      return here();
    }
    case "queue":
      l.phone = { ...l.phone, queue: o.songs, from: o.from };
      return here();
    case "move": return idAt(o.from) === o.id && o.to < s.queue.length ? s.moveInQueue(o.from, o.to) : say(id, queue());
    case "drop": return idAt(o.index) === o.id && o.index !== s.index ? s.removeAt(o.index) : say(id, queue());
    case "last": return o.songs.forEach((t) => player().addToQueue(t));
    case "clear": return s.setUpcoming([]);
    case "shuffle": return o.on === s.shuffle ? undefined : s.toggleShuffle();
    case "repeat": return s.patch({ repeat: o.to });
    case "like": {
      const t = s.current();
      return t?.id === o.id && useLibrary.getState().isLiked(o.id) !== o.on ? useLibrary.getState().toggleLike(t) : undefined;
    }
    case "list": {
      const text = l.list(o.piece);
      return text === null ? undefined : gotList(nameOf(l.room), text);
    }
    case "sync": return "off" in o ? setStep(l.room, false) : void l.talk.heard(o.word); // not waited for: its answers go out in turn
    case "next": return next();
    case "prev": return prev();
    case "play": return o.on === s.playing ? undefined : o.on ? toggle() : room.tap() || pauseNow();
    case "seek": return seek(o.pos / 1000);
    case "volume": return s.setVolume(o.to);
    case "at": return s.playAt(o.index);
    case "add": return [...o.songs].reverse().forEach((t) => player().playNext(t));
    case "songs":
      s.playList(o.songs, o.index);
      if (o.pos > 0) seek(o.pos / 1000);
      if (!o.on) pauseNow();
      if (o.pos > 0) toast(`The music came over from ${nameOf(l.room)}`);
  }
}
/** The song at a place of the queue as the phone knows it: a file here has no id there. */
const idAt = (i: number) => { const t = player().queue[i]; return t && (isLocalId(t.id) ? "" : t.id); };
function gotList(from: string, text: string) {
  try {
    const { name, songs } = JSON.parse(text) as { name?: unknown; songs?: unknown };
    const tracks = (Array.isArray(songs) ? songs : []).flatMap((x) => readSong(x) ?? []);
    if (!tracks.length || typeof name !== "string") return;
    useLibrary.getState().saveAsPlaylist(name.slice(0, 200), tracks);
    toast(`“${name.slice(0, 60)}” came from ${from}: ${count(tracks.length)}`);
  } catch {
    /* not a list */
  }
}

// ---- playlists and likes, the same on both ----
const setStep = (room: string | undefined, step: boolean, at?: number) =>
  useDevices.setState(({ paired }) => ({ paired: paired.map((d) => (d.room === room ? { ...d, step, stepAt: at ?? d.stepAt } : d)) }));
const count = (n: number, what = "song") => `${n} ${what}${n === 1 ? "" : "s"}`;
const isStep = (room?: string) => useDevices.getState().paired.some((d) => d.room === room && d.step);
const talkOn = (id: number) =>
  stepTalk({ text: libraryText, take: takeLibrary }, (w) => say(id, { is: "sync", ...w }) ?? Promise.reject(new Error("the line is gone")), (n) => stepNews(lines.get(id)?.room, n));
function stepNews(room: string | undefined, n: StepNews<{ lists: number; likes: number }>) {
  const d = useDevices.getState().paired.find((x) => x.room === room);
  if (!d || !room) return;
  useSteps.setState({ [room]: n.now === "same" ? undefined : n.now });
  if (n.now !== "same") return;
  const { lists = 0, likes = 0 } = n.came ?? {}, first = !d.stepAt;
  setStep(room, true, Date.now());
  const came = [lists && count(lists, "playlist"), likes && count(likes, "like")].filter(Boolean).join(" and ");
  if (first) toast(came ? `Playlists and favourites are the same on both now. ${came} came from ${d.name}.` : `Playlists and favourites are the same as on ${d.name} now.`);
}
export function keepInStep(d: Device, on: boolean) {
  setStep(d.room, on);
  useSteps.setState({ [d.room]: undefined });
  const id = lineOf(d), l = id !== undefined && lines.get(id);
  if (id === undefined || !l) return;
  if (on) void l.talk.offer(true);
  else void say(id, { is: "sync", off: true });
}
/** Gives a phone a playlist, as a new one there. */
export function sendList(d: Device, name: string, tracks: Track[]) {
  const id = lineOf(d), songs = tracks.filter((t) => !isLocalId(t.id));
  if (id === undefined || !songs.length) return void toast(songs.length ? `${d.name} isn't connected` : "Files on this PC can't go to your phone.");
  sayLong(id, "list", JSON.stringify({ name, songs: songs.map(writeSong) }));
  toast(`Sent “${name}” to ${d.name}${songs.length < tracks.length ? `, without ${count(tracks.length - songs.length, "file")} of this PC` : ""}`);
}
/** Steers what plays on the phone. */
export function tell(d: Device, order: object) {
  const id = lineOf(d), l = id !== undefined && lines.get(id);
  if (id === undefined || !l || !l.phone.can.includes("steer")) return;
  say(id, { is: "do", ...order });
}

const nameOf = (r?: string) => useDevices.getState().paired.find((d) => d.room === r)?.name || "your phone";

async function heard(id: number, l: Line, line: string) {
  const [r, body = ""] = line.split(" ");
  if (!l.invite) {
    const d = useDevices.getState().paired.find((x) => x.room === r);
    l.invite = (d ? inviteOf(d.room, d.key) : pairing?.room === r ? pairing : null) ?? undefined;
    l.room = r;
  }
  const plain = l.invite && r === l.room ? await open(l.invite, body) : null;
  const got = plain === null ? null : readOrder(plain, l.word, l.seen);
  if (!got || (!l.nonce && got.order.do !== "hello")) return close(id); // not one of yours
  l.seen = got.seq;
  l.heard = Date.now();
  if (got.order.do !== "hello") return obey(id, l, got.order);
  clearTimeout(l.late);
  l.nonce = got.order.nonce;
  l.phone = { ...l.phone, can: got.order.can };
  const { paired } = useDevices.getState(), name = got.order.name || "Phone", known = paired.some((d) => d.room === r);
  useDevices.setState({ paired: known ? paired.map((d) => (d.room === r ? { ...d, name } : d)) : [...paired, { room: r, key: keyOf(l.invite!), name }] });
  if (!known) {
    pairing = null;
    useRemote.setState({ code: "" });
    toast(`${name} can control Kairos now`);
  }
  here();
  say(id, state());
  say(id, queue());
  if (l.phone.can.includes("step") && isStep(r)) void l.talk.offer(true);
}

type Around = { name: string; phones: string[] };
/** Calls a phone that answered, and says which pairs this PC is in: the phone picks its own, or hangs up. */
async function call(ip: string) {
  const id = await invoke<number>("remote_connect", { ip });
  const word = crypto.randomUUID();
  const rooms = [...useDevices.getState().paired.map((d) => d.room), ...(pairing ? [pairing.room] : [])];
  lines.set(id, { ip, word, seen: 0, heard: Date.now(), said: 0, phone: NOTHING, list: joiner(), talk: talkOn(id), work: invoke("remote_send", { id, line: JSON.stringify({ v: 1, nonce: word, rooms }) }), late: window.setTimeout(() => close(id), 10_000) });
}

const refused = new Map<string, number>(); // phones that aren't yours: not called again for a minute
const QUIET = 13_000; // a phone says something every 10 s
const silent = (l: Line) => Date.now() - l.heard > QUIET;
/** Looks for your phones, while there is one to look for. */
async function look() {
  const { paired } = useDevices.getState();
  if (!pairing && paired.every((d) => { const id = lineOf(d); return id !== undefined && !silent(lines.get(id)!); })) return;
  const { phones } = await invoke<Around>("remote_find");
  // A phone that slept and woke up answers, though its old line is dead: a new one now, not when the old one times out.
  lines.forEach((l, id) => { if (silent(l) && phones.includes(l.ip)) { close(id); lines.delete(id); l.talk.close(); } });
  for (const ip of phones) if (![...lines.values()].some((l) => l.ip === ip) && !(refused.get(ip)! > Date.now())) await call(ip).catch(() => undefined);
}

let started = false;
let lost = 0; // when a phone last went: it is often back in a moment
async function start() {
  if (started) return;
  started = true;
  await listen<[number, "line" | "gone", string]>("remote", ({ payload: [id, what, line] }) => {
    if (what === "line") return void inTurn(id, (l) => heard(id, l, line));
    const l = lines.get(id);
    if (!l) return;
    clearTimeout(l.late);
    if (!l.nonce) refused.set(l.ip, Date.now() + 60_000);
    else lost = Date.now();
    lines.delete(id);
    l.talk.close();
    if (l.room && useSteps.getState()[l.room] === "busy") useSteps.setState({ [l.room]: undefined }); // it starts again when the phone is back
    here();
  });
  usePlayer.subscribe((s, p) => {
    if (s.queue !== p.queue) sayAll(queue);
    const jumped = Math.abs(s.position - p.position) > 1.5;
    if (jumped || s.queue !== p.queue || s.index !== p.index || s.playing !== p.playing || s.duration !== p.duration || s.volume !== p.volume || s.muted !== p.muted || s.shuffle !== p.shuffle || s.repeat !== p.repeat) soon();
  });
  useLibrary.subscribe((s, p) => s.liked !== p.liked && soon());
  onLibrary(() => lines.forEach((l) => l.nonce && l.phone.can.includes("step") && isStep(l.room) && void l.talk.offer()));
  setInterval(() => sayAll(state), 5000);
  for (;;) {
    await look().catch((e) => console.warn("[kairos] remote", e));
    await new Promise((r) => setTimeout(r, pairing || Date.now() - lost < 120_000 ? 1000 : 3000));
  }
}

let due = 0;
/** Several changes in a row are one message. */
const soon = () => {
  due ||= window.setTimeout(() => ((due = 0), sayAll(state)), 60);
};

/** Shows a new code. It works for one phone, and only while it's shown. */
export async function pair() {
  try {
    const { name } = await invoke<Around>("remote_find");
    pairing = newInvite();
    refused.clear();
    useRemote.setState({ code: pairText(pairing, name), trouble: "" });
    void start();
  } catch (e) {
    useRemote.setState({ trouble: e instanceof Error ? e.message : String(e) });
  }
}
export function stopPairing() {
  pairing = null;
  useRemote.setState({ code: "", trouble: "" });
}
export function unpair(d: Device) {
  useDevices.setState(({ paired }) => ({ paired: paired.filter((x) => x.room !== d.room) }));
  lines.forEach((l, id) => l.room === d.room && close(id));
}

const lineOf = (d: Device) => [...lines].find(([, l]) => l.nonce && l.room === d.room)?.[0];
/** Moves what plays here to the phone, at the same second. */
export function sendTo(d: Device) {
  const id = lineOf(d), s = player(), cur = s.current();
  if (id === undefined || !cur) return;
  if (isLocalId(cur.id)) return toast("This song is a file on this PC, so it can't move to your phone.");
  const { songs, from } = queueFor(s.queue, s.index, (t) => isLocalId(t.id));
  const kept = songs.filter((x) => x.id);
  say(id, { is: "take", songs: kept, index: songs.slice(0, s.index - from).filter((x) => x.id).length, pos: Math.round(s.position * 1000), on: s.playing });
  pauseNow();
}
/** Asks the phone for its music. */
export const fetchFrom = (d: Device) => {
  const id = lineOf(d);
  if (id !== undefined) say(id, { is: "give" });
};

if (inTauri && useDevices.getState().paired.length) void start();
