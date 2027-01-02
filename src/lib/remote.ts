// Your phone as a remote, the part both apps share: the pairing code and the messages. Kairos on Android has the same in
// online/Remote.kt: change them together. Each line is sealed with the key in the code (lib/together.ts), and carries the word the
// other side said when the line opened and a number that only goes up, so a line someone recorded on the Wi-Fi can't be played back.
//
// The two apps are updated apart. Up to 0.16 and 0.9.4.35 each hung up on a word it didn't know, so neither says a new one until the
// other has listed it in `can`; and what it doesn't know, it now passes over. Extra fields were always passed over.

import type { Track } from "../yt/types";
import type { StepWord } from "./stepTalk.ts";
import { inviteText, parseInvite, readSong, writeSong, type Invite } from "./together.ts";

/** What the QR code says, as a link that opens Kairos on the phone: a name and a key only the two know, and what this PC is called. */
export const pairText = (i: Invite, pc: string) => `${inviteText(i).replace(/^.*kairos-together:/, "kairos://pair/")}#${encodeURIComponent(pc)}`;
export const inviteOf = (room: string, key: string): Invite | null => parseInvite(`kairos-together:${room}.${key}`);
export const keyOf = (i: Invite) => inviteText(i).split(".").pop()!;

/** What this version understands beyond the first one: editing the queue, steering the phone, playlists as a whole, and keeping the
 * libraries the same ("step"; "sync" was a test version that could wait forever for an answer). */
export const CAN = ["queue", "steer", "list", "step"];
/** A piece of something long (lib/inStep.ts puts them together). */
export type Piece = { id: string; i: number; of: number; d: string };
/** What plays on a phone. `title` is "" for nothing. A song that is a file there has no id. */
export type Mine = { title: string; artist?: string; art?: string; id?: string; on: boolean; pos?: number; dur?: number; vol?: number; index?: number; shuf?: boolean; rep?: Repeat; liked?: boolean };
type Repeat = "off" | "all" | "one";

export type Order =
  | { do: "hello"; nonce: string; name: string; can: string[] }
  | { do: "?" } // from a newer version
  // The place in the queue and the song there: if it has moved meanwhile, nothing happens.
  | { do: "move"; from: number; to: number; id: string }
  | { do: "drop"; index: number; id: string }
  | { do: "last"; songs: Track[] }
  | { do: "clear" } // what comes after the song that plays
  | { do: "shuffle"; on: boolean }
  | { do: "repeat"; to: Repeat }
  | { do: "like"; id: string; on: boolean }
  | { do: "queue"; songs: Track[]; from: number } // the phone's own
  | { do: "list"; piece: Piece }
  | { do: "sync"; word: StepWord }
  | { do: "sync"; off: true }
  | { do: "ping" | "next" | "prev" }
  | { do: "play"; on: boolean }
  | { do: "seek"; pos: number } // ms, as everywhere in these messages
  | { do: "volume"; to: number } // 0..1
  | { do: "at"; index: number }
  | { do: "songs"; songs: Track[]; index: number; pos: number; on: boolean }
  | { do: "add"; songs: Track[] }
  | ({ do: "mine" } & Mine);

const MOST = 500; // songs in one message
const number = (v: unknown, least: number, most: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(least, Math.min(v, most)) : null);
const songs = (v: unknown): Track[] => (Array.isArray(v) ? v.slice(0, MOST).flatMap((x) => readSong(x) ?? []) : []);

const place = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : null);
const videoId = (v: unknown) => (typeof v === "string" && /^([\w-]{11})?$/.test(v) ? v : null);
/** A row of a queue, also one that is a file there and has no id. */
const row = (x: any): Track | null => readSong(x) ?? (typeof x?.t === "string" ? { ...readSong({ ...x, id: "-----------" })!, id: "" } : null);
const piece = (o: any): Piece | null => (typeof o.id === "string" && place(o.i) !== null && place(o.of) !== null && typeof o.d === "string" ? { id: o.id.slice(0, 64), i: o.i, of: o.of, d: o.d } : null);
const repeat = (v: unknown): Repeat | null => (v === "off" || v === "all" || v === "one" ? v : null);
export const canOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 32) : []);

/** What the phone asks for, or null when it isn't an order: wrong word, an old number, or not the right shape. */
export function readOrder(json: string, word: string, after: number): { seq: number; order: Order } | null {
  let o;
  try {
    o = JSON.parse(json);
  } catch {
    return null;
  }
  if (o?.n !== word || !Number.isSafeInteger(o.seq) || o.seq <= after) return null;
  const order = ((): Order | null => {
    switch (o.do) {
      case "hello": return typeof o.nonce === "string" && o.nonce ? { do: "hello", nonce: o.nonce.slice(0, 64), name: typeof o.name === "string" ? o.name.slice(0, 60) : "", can: canOf(o.can) } : null;
      case "ping": case "next": case "prev": return { do: o.do };
      case "play": return { do: "play", on: o.on === true };
      case "seek": { const pos = number(o.pos, 0, 1e9); return pos === null ? null : { do: "seek", pos }; }
      case "volume": { const to = number(o.to, 0, 1); return to === null ? null : { do: "volume", to }; }
      case "mine": {
        const pos = number(o.pos, 0, 1e9), dur = number(o.dur, 0, 1e9), vol = number(o.vol, 0, 1), index = place(o.index), rep = repeat(o.rep);
        return {
          do: "mine", title: typeof o.title === "string" ? o.title.slice(0, 200) : "", ...(typeof o.art === "string" && o.art.startsWith("https://") && { art: o.art }), on: o.on === true,
          ...(typeof o.artist === "string" && { artist: o.artist.slice(0, 200) }), ...(videoId(o.id) && { id: o.id }), ...(pos !== null && { pos }), ...(dur !== null && { dur }), ...(vol !== null && { vol }),
          ...(index !== null && { index }), ...(rep && { rep }), ...(typeof o.shuf === "boolean" && { shuf: o.shuf }), ...(typeof o.liked === "boolean" && { liked: o.liked }),
        };
      }
      case "move": { const from = place(o.from), to = place(o.to), id = videoId(o.id); return from !== null && to !== null && id !== null ? { do: "move", from, to, id } : null; }
      case "drop": { const index = place(o.index), id = videoId(o.id); return index !== null && id !== null ? { do: "drop", index, id } : null; }
      case "last": { const list = songs(o.songs); return list.length ? { do: "last", songs: list } : null; }
      case "clear": return { do: "clear" };
      case "shuffle": return { do: "shuffle", on: o.on === true };
      case "repeat": { const to = repeat(o.to); return to && { do: "repeat", to }; }
      case "like": return videoId(o.id) ? { do: "like", id: o.id, on: o.on === true } : null;
      case "queue": return Array.isArray(o.songs) ? { do: "queue", songs: o.songs.slice(0, MOST).flatMap((x: unknown) => row(x) ?? []), from: place(o.from) ?? 0 } : null;
      case "list": { const p = piece(o); return p && { do: "list", piece: p }; }
      case "sync": {
        if (o.off === true) return { do: "sync", off: true };
        const word = typeof o.same === "string" ? { same: o.same } : o.sorry === true ? { sorry: true as const } : piece(o);
        return word ? { do: "sync", word } : { do: "?" };
      }
      case "at": return Number.isSafeInteger(o.index) ? { do: "at", index: o.index } : null;
      case "add": { const list = songs(o.songs); return list.length ? { do: "add", songs: list } : null; }
      case "songs": {
        const list = songs(o.songs), first = Array.isArray(o.songs) ? readSong(o.songs[number(o.index, 0, MOST) ?? 0]) : null;
        return list.length ? { do: "songs", songs: list, index: Math.max(0, list.findIndex((t) => t.id === first?.id)), pos: number(o.pos, 0, 1e9) ?? 0, on: o.on !== false } : null;
      }
      default: return typeof o.do === "string" ? { do: "?" } : null;
    }
  })();
  return order && { seq: o.seq, order };
}

/** The songs around the one that plays, as the phone gets them. A file of this PC keeps its name but has no id: the phone can't play it. */
export function queueFor(queue: Track[], index: number, mine: (t: Track) => boolean) {
  const from = Math.max(0, Math.min(index - 50, queue.length - MOST));
  return { from, songs: queue.slice(from, from + MOST).map((t) => ({ ...writeSong(t), ...(mine(t) && { id: "" }) })) };
}
