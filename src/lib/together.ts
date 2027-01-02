// Listen together, the part both apps share: the invite, the encryption and the messages. Kairos on Android has the same in
// online/Together.kt, so a phone and a PC can be in one room: change them together. No network and no player here, so it's tested.

import type { Track } from "../yt/types";
import { readPerson, writePerson, type Person } from "./profile.ts";

export type Invite = { room: string; key: Uint8Array<ArrayBuffer> };
/** What plays, sent whole every time, so any one message is enough to catch up. Times in ms; `song` is null for a file on the host's PC. */
export type Snapshot = {
  seq: number; // a Lamport clock: with `from`, the sender, it puts every message in the same order everywhere
  from: string;
  at: number; // the sender's clock when `pos` was read
  playing: boolean;
  pos: number;
  song: Track | null;
  host: boolean; // only the host's may change the song or end the session
  end: boolean;
  control: boolean; // friends may play, pause, seek and skip
  friends: number;
  video: boolean; // a video often has its own intro and length, so everyone plays the same one
  people?: Person[]; // from the host: who is here. Missing from versions without profiles
};
export type Message =
  | { kind: "state"; s: Snapshot }
  | { kind: "skip"; seq: number; from: string; forward: boolean }
  | { kind: "presence"; seq: number; from: string; here: boolean; who?: Person };

/** In pieces: every byte is an argument of its own, and some 120,000 are more than a call takes. */
const b64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const url = (b: Uint8Array) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const newInvite = (): Invite => ({ room: url(random(16)), key: random(32) });
export const topicOf = (i: Invite) => `kairos-${i.room}`;
/** A link friends can tap. The room and key come after the #, so the website never gets them; every version of Kairos finds them there. */
export const inviteText = (i: Invite) => `Listen with me on Kairos Music: https://kairos-music.vercel.app/join#kairos-together:${i.room}.${url(i.key)}`;
/** Finds an invite anywhere in pasted text. */
export function parseInvite(text: string): Invite | null {
  const m = text.match(/kairos-together:([\w-]{22})\.([\w-]{43})/);
  return m && { room: m[1], key: unb64(m[2].replace(/-/g, "+").replace(/_/g, "/")) };
}

const aes = (i: Invite) => crypto.subtle.importKey("raw", i.key, "AES-GCM", false, ["encrypt", "decrypt"]);
/** AES-256-GCM with a new nonce each time: base64(nonce, then ciphertext). */
export async function seal(i: Invite, plain: string): Promise<string> {
  const iv = random(12);
  const out = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(i), new TextEncoder().encode(plain)));
  return b64(new Uint8Array([...iv, ...out]));
}
/** The plain text, or null for anything not sealed with this key. */
export async function open(i: Invite, body: string): Promise<string | null> {
  try {
    const raw = unb64(body.trim());
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await aes(i), raw.slice(12)));
  } catch {
    return null;
  }
}

const LONGEST = 300; // letters of a title: the relay takes 4 KB
const cut = (s: string) => s.slice(0, LONGEST);

export const writeSong = (t: Track) => ({ id: t.id, t: cut(t.title), a: cut(t.artists.map((a) => a.name).join(", ")), d: Math.round((t.duration ?? 0) * 1000), al: cut(t.album?.name ?? ""), art: t.thumb?.startsWith("https://") ? t.thumb : "" });

export const writeSkip = (seq: number, from: string, forward: boolean) => JSON.stringify({ v: 1, seq, from, skip: forward ? "next" : "previous" });
export const writePresence = (seq: number, from: string, here: boolean, who?: Person) => JSON.stringify({ v: 1, seq, from, presence: here ? "here" : "gone", ...(who && { who: writePerson(who) }) });
const ROOM = 2800; // bytes of a message that still fit in the relay's 4 KB once sealed
/** As many of the people as there is room for. */
export function writeState(s: Snapshot): string {
  for (let n = s.people?.length ?? 0; n > 0; n--) {
    const t = stateText(s, s.people!.slice(0, n));
    if (new TextEncoder().encode(t).length <= ROOM) return t;
  }
  return stateText(s);
}
const stateText = (s: Snapshot, people?: Person[]) =>
  JSON.stringify({
    v: 1, seq: s.seq, at: Math.round(s.at), playing: s.playing, pos: Math.round(s.pos),
    song: s.song && writeSong(s.song),
    from: s.from,
    ...(s.end && { end: true }), ...(!s.host && { h: false }), ...(!s.control && { ctl: false }), ...(s.video && { vid: true }), ...(s.friends > 0 && { n: s.friends }),
    ...(people && { room: people.map(writePerson) }),
  });

const text = (v: unknown) => (typeof v === "string" ? cut(v) : "");
/** A song of YouTube, or null. */
export function readSong(x: any): Track | null {
  if (typeof x?.id !== "string" || !/^[\w-]{11}$/.test(x.id)) return null;
  return { id: x.id, title: text(x.t), artists: [{ name: text(x.a) }], ...(x.al && { album: { name: text(x.al) } }), ...(x.d > 0 && { duration: x.d / 1000 }), ...(typeof x.art === "string" && x.art.startsWith("https://") && { thumb: x.art }) };
}

/** A message, or null when it isn't one. It came from outside: nothing in it is trusted to have the right shape. */
export function readMessage(json: string): Message | null {
  let o;
  try {
    o = JSON.parse(json);
  } catch {
    return null;
  }
  if (o?.v !== 1 || !Number.isSafeInteger(o.seq)) return null;
  const seq: number = o.seq, from = text(o.from);
  if (typeof o.presence === "string") return { kind: "presence", seq, from, here: o.presence === "here", ...(o.who && { who: readPerson(o.who) ?? undefined }) };
  if (typeof o.skip === "string") return { kind: "skip", seq, from, forward: o.skip === "next" };
  if (!Number.isFinite(o.at) || !Number.isFinite(o.pos) || typeof o.playing !== "boolean") return null;
  const song = o.song ? readSong(o.song) : null;
  if (o.song && !song) return null;
  return { kind: "state", s: { seq, from, at: o.at, playing: o.playing, pos: o.pos, song, host: o.h !== false, end: o.end === true, control: o.ctl !== false, friends: Number.isSafeInteger(o.n) ? o.n : 0, video: o.vid === true, ...(Array.isArray(o.room) && { people: o.room.slice(0, 50).flatMap((x: unknown) => readPerson(x) ?? []) }) } };
}

/** The body of a line of the relay's stream; null for its "still here" lines. */
export function relayLine(line: string): string | null {
  try {
    const o = JSON.parse(line);
    return o.event === "message" && typeof o.message === "string" ? o.message : null;
  } catch {
    return null;
  }
}

/** Friends say they're here every 5 minutes; after two missed ones they count as gone. A host this quiet is away. */
export const HERE_EVERY = 5 * 60_000;
export const AWAY = 12 * 60_000;
export const countFriends = (seen: Map<string, number>, now: number) => [...seen.values()].filter((t) => now - t <= AWAY).length;

/** The later of two messages, and the same one on every device when they tie. */
export const isNewer = (seq: number, from: string, lastSeq: number, lastFrom: string) => seq > lastSeq || (seq === lastSeq && from > lastFrom);

/** Where the sender is now, by the clock everyone agrees on. */
export function expected(s: Snapshot, now: number): number {
  const pos = Math.max(0, s.playing ? s.pos + now - s.at : s.pos), most = (s.song?.duration ?? 0) * 1000;
  return most ? Math.min(pos, most) : pos;
}

export type Step = "ended" | "file" | "away" | "load" | "seek" | "play" | "pause" | "none";
/** What a player should do to match `s`. */
export function stepFor(s: Snapshot, id: string | undefined, pos: number, playing: boolean, now: number): Step {
  if (s.end) return "ended";
  if (!s.song) return "file";
  if (s.playing && now - s.at > AWAY) return "away"; // an old message the relay kept: its position means nothing now
  if (s.song.id !== id) return "load";
  if (Math.abs(pos - expected(s, now)) > 1500) return "seek";
  return s.playing === playing ? "none" : s.playing ? "play" : "pause";
}

/** Playing speed that slides a player back into step: `ahead` ms before the others. At most 6%, which nobody hears. */
export const syncRate = (ahead: number) => (Math.abs(ahead) < 40 ? 1 : Math.max(0.94, Math.min(1.06, 1 - ahead / 5000)));
