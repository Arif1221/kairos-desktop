// Who you are in Listen together: a name, a built-in picture and a colour. It travels inside the room's sealed messages and nowhere
// else. Kairos on Android has the same in online/Persona.kt: change them together.

export const PICTURES = ["record", "cat", "moon", "tape", "ghost", "flower", "cup", "letter"] as const;
export type Picture = (typeof PICTURES)[number];
export const COLOURS = ["#f0a24a", "#e8615a", "#c86ad8", "#6f7bf0", "#3aa0e8", "#35b08c", "#8a8f9c"];
export type Person = { id: string; name: string; pic: Picture; colour: number; on: "android" | "windows" | ""; host: boolean };

const LONGEST = 24;
/** One line, without the characters that turn or hide text. */
export const cleanName = (s: unknown) => (typeof s === "string" ? [...s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => (c === "\u200d" || c === "\u200c" ? c : "")).replace(/\s+/g, " ").trim()].slice(0, LONGEST).join("") : "");

export const writePerson = (p: Person) => ({ i: p.id, n: p.name, p: p.pic, c: p.colour, d: p.on, ...(p.host && { h: 1 }) });
/** Someone in the room; from outside, so nothing in it is trusted to have the right shape. */
export function readPerson(x: any): Person | null {
  if (!x || typeof x !== "object") return null;
  return {
    id: typeof x.i === "string" ? x.i.slice(0, 16) : "", name: cleanName(x.n), pic: PICTURES.includes(x.p) ? x.p : "letter",
    colour: Number.isInteger(x.c) && COLOURS[x.c] ? x.c : 0, on: x.d === "android" || x.d === "windows" ? x.d : "", host: x.h === 1,
  };
}

/** "You, Rahul and Priya", "You, Rahul and 3 others". */
export function together(people: Person[], me: string): string {
  const others = people.filter((p) => p.id !== me).map((p) => p.name || "a friend");
  const shown = others.length > 3 ? [...others.slice(0, 1), `${others.length - 1} others`] : others;
  const all = ["You", ...shown];
  return all.length < 2 ? "You" : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}
export const firstLetter = (name: string) => [...name][0]?.toLocaleUpperCase() ?? "";
