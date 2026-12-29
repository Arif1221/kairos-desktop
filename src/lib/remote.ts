// Your phone as a remote, the part both apps share: the pairing code and the messages. Kairos on Android has the same in
// online/Remote.kt: change them together. Each line is sealed with the key in the code (lib/together.ts), and carries the word the
// other side said when the line opened and a number that only goes up, so a line someone recorded on the Wi-Fi can't be played back.

import type { Track } from "../yt/types";
import { inviteText, parseInvite, readSong, writeSong, type Invite } from "./together.ts";

/** What the QR code says, as a link that opens Kairos on the phone: a name and a key only the two know, and what this PC is called. */
export const pairText = (i: Invite, pc: string) => `${inviteText(i).replace(/^.*kairos-together:/, "kairos://pair/")}#${encodeURIComponent(pc)}`;
export const inviteOf = (room: string, key: string): Invite | null => parseInvite(`kairos-together:${room}.${key}`);
export const keyOf = (i: Invite) => inviteText(i).split(".").pop()!;

export type Order =
  | { do: "hello"; nonce: string; name: string }
  | { do: "ping" | "next" | "prev" }
  | { do: "play"; on: boolean }
  | { do: "seek"; pos: number } // ms, as everywhere in these messages
  | { do: "volume"; to: number } // 0..1
  | { do: "at"; index: number }
  | { do: "songs"; songs: Track[]; index: number; pos: number; on: boolean }
  | { do: "add"; songs: Track[] }
  | { do: "mine"; title: string; art?: string; on: boolean }; // what plays on the phone itself; "" for nothing

const MOST = 500; // songs in one message
const number = (v: unknown, least: number, most: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(least, Math.min(v, most)) : null);
const songs = (v: unknown): Track[] => (Array.isArray(v) ? v.slice(0, MOST).flatMap((x) => readSong(x) ?? []) : []);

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
      case "hello": return typeof o.nonce === "string" && o.nonce ? { do: "hello", nonce: o.nonce.slice(0, 64), name: typeof o.name === "string" ? o.name.slice(0, 60) : "" } : null;
      case "ping": case "next": case "prev": return { do: o.do };
      case "play": return { do: "play", on: o.on === true };
      case "seek": { const pos = number(o.pos, 0, 1e9); return pos === null ? null : { do: "seek", pos }; }
      case "volume": { const to = number(o.to, 0, 1); return to === null ? null : { do: "volume", to }; }
      case "mine": return { do: "mine", title: typeof o.title === "string" ? o.title.slice(0, 200) : "", ...(typeof o.art === "string" && o.art.startsWith("https://") && { art: o.art }), on: o.on === true };
      case "at": return Number.isSafeInteger(o.index) ? { do: "at", index: o.index } : null;
      case "add": { const list = songs(o.songs); return list.length ? { do: "add", songs: list } : null; }
      case "songs": {
        const list = songs(o.songs), first = Array.isArray(o.songs) ? readSong(o.songs[number(o.index, 0, MOST) ?? 0]) : null;
        return list.length ? { do: "songs", songs: list, index: Math.max(0, list.findIndex((t) => t.id === first?.id)), pos: number(o.pos, 0, 1e9) ?? 0, on: o.on !== false } : null;
      }
      default: return null;
    }
  })();
  return order && { seq: o.seq, order };
}

/** The songs around the one that plays, as the phone gets them. A file of this PC keeps its name but has no id: the phone can't play it. */
export function queueFor(queue: Track[], index: number, mine: (t: Track) => boolean) {
  const from = Math.max(0, Math.min(index - 50, queue.length - MOST));
  return { from, songs: queue.slice(from, from + MOST).map((t) => ({ ...writeSong(t), ...(mine(t) && { id: "" }) })) };
}
