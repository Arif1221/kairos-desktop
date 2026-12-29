// Your devices: a phone you've paired controls Kairos here over your Wi-Fi, and the music can move between the two.
// Rust (src-tauri/src/remote.rs) carries the lines; what they say is in lib/remote.ts.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { inTauri } from "../lib/inTauri";
import { inviteOf, keyOf, pairText, queueFor, readOrder, type Order } from "../lib/remote";
import { newInvite, open, seal, writeSong, type Invite } from "../lib/together";
import { isLocalId } from "../library/localFiles";
import { toast } from "../ui/toast";
import { next, pauseNow, prev, seek, toggle } from "./engine";
import { room } from "./room";
import { usePlayer } from "./store";

export type Device = { room: string; key: string; name: string };
export const useDevices = create<{ paired: Device[] }>()(persist(() => ({ paired: [] as Device[] }), { name: "kairos.devices" }));
/** What plays on a phone itself. */
export type Phone = { title: string; art?: string; on: boolean };
/** The phones that are here now, by room, the code to scan while one is shown, and why it can't be. */
export const useRemote = create<{ here: Record<string, Phone>; code: string; trouble: string }>(() => ({ here: {}, code: "", trouble: "" }));

type Line = { ip: string; word: string; seen: number; room?: string; invite?: Invite; nonce?: string; phone?: Phone; said: number; work: Promise<unknown>; late: number };
const lines = new Map<number, Line>();
let pairing: Invite | null = null;

const player = usePlayer.getState;
const here = () => useRemote.setState({ here: Object.fromEntries([...lines.values()].flatMap((l) => (l.nonce && l.room ? [[l.room, l.phone ?? { title: "", on: false }]] : []))) });
const close = (id: number) => void invoke("remote_close", { id }).catch(() => undefined);

/** One thing after another on each line, so nothing overtakes. */
const inTurn = (id: number, f: (l: Line) => Promise<unknown>) => {
  const l = lines.get(id);
  if (l) l.work = l.work.then(() => (lines.has(id) ? f(l) : undefined)).catch((e) => console.warn("[kairos] remote", e));
};
const say = (id: number, what: object) => inTurn(id, async (l) => l.invite && l.nonce && invoke("remote_send", { id, line: await seal(l.invite, JSON.stringify({ n: l.nonce, seq: ++l.said, ...what })) }));
const sayAll = (what: () => object) => lines.forEach((l, id) => l.nonce && say(id, what()));

const state = () => {
  const { playing, position, duration, volume, muted, index } = player(), t = player().current();
  return { is: "state", song: t ? { ...writeSong(t), ...(isLocalId(t.id) && { id: "" }) } : null, playing, pos: Math.round(position * 1000), dur: Math.round((duration || t?.duration || 0) * 1000), vol: muted ? 0 : volume, index };
};
const queue = () => ({ is: "queue", ...queueFor(player().queue, player().index, (t) => isLocalId(t.id)) });

function obey(id: number, l: Line, o: Order) {
  const s = player();
  switch (o.do) {
    case "hello": return;
    case "ping": return say(id, { is: "pong" });
    case "mine":
      l.phone = { title: o.title, art: o.art, on: o.on };
      return here();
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
  if (got.order.do !== "hello") return obey(id, l, got.order);
  clearTimeout(l.late);
  l.nonce = got.order.nonce;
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
}

type Around = { name: string; phones: string[] };
/** Calls a phone that answered, and says which pairs this PC is in: the phone picks its own, or hangs up. */
async function call(ip: string) {
  const id = await invoke<number>("remote_connect", { ip });
  const word = crypto.randomUUID();
  const rooms = [...useDevices.getState().paired.map((d) => d.room), ...(pairing ? [pairing.room] : [])];
  lines.set(id, { ip, word, seen: 0, said: 0, work: invoke("remote_send", { id, line: JSON.stringify({ v: 1, nonce: word, rooms }) }), late: window.setTimeout(() => close(id), 10_000) });
}

const refused = new Map<string, number>(); // phones that aren't yours: not called again for a minute
/** Looks for your phones, while there is one to look for. */
async function look() {
  const { paired } = useDevices.getState();
  if (!pairing && paired.every((d) => lineOf(d) !== undefined)) return;
  const { phones } = await invoke<Around>("remote_find");
  for (const ip of phones) if (![...lines.values()].some((l) => l.ip === ip) && !(refused.get(ip)! > Date.now())) await call(ip).catch(() => undefined);
}

let started = false;
async function start() {
  if (started) return;
  started = true;
  await listen<[number, "line" | "gone", string]>("remote", ({ payload: [id, what, line] }) => {
    if (what === "line") return void inTurn(id, (l) => heard(id, l, line));
    const l = lines.get(id);
    if (!l) return;
    clearTimeout(l.late);
    if (!l.nonce) refused.set(l.ip, Date.now() + 60_000);
    lines.delete(id);
    here();
  });
  usePlayer.subscribe((s, p) => {
    if (s.queue !== p.queue) sayAll(queue);
    const jumped = Math.abs(s.position - p.position) > 1.5;
    if (jumped || s.queue !== p.queue || s.index !== p.index || s.playing !== p.playing || s.duration !== p.duration || s.volume !== p.volume || s.muted !== p.muted) soon();
  });
  setInterval(() => sayAll(state), 5000);
  for (;;) {
    await look().catch((e) => console.warn("[kairos] remote", e));
    await new Promise((r) => setTimeout(r, pairing ? 1000 : 3000));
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
