import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanName, firstLetter, readPerson, together, writePerson, type Person } from "../src/lib/profile.ts";
import { readMessage, writePresence, writeState, type Snapshot } from "../src/lib/together.ts";

const person = (id: string, name: string, host = false): Person => ({ id, name, pic: "cat", colour: 1, on: "windows", host });

test("names are one short line", () => {
  assert.equal(cleanName("  BX\n  ok \u202e"), "BX ok");
  assert.equal([...cleanName("😀".repeat(40))].length, 24);
  assert.equal(cleanName(4), "");
  assert.equal(firstLetter("रahul"), "र");
  assert.equal(firstLetter(""), "");
});

test("people keep their shape on the way, and strangers get a plain one", () => {
  assert.deepEqual(readPerson(JSON.parse(JSON.stringify(writePerson(person("a", "Rahul", true))))), person("a", "Rahul", true));
  assert.deepEqual(readPerson({ n: "X", p: "../x", c: 99, d: "ios" }), { id: "", name: "X", pic: "letter", colour: 0, on: "", host: false });
  assert.equal(readPerson(null), null);
});

test("who is in the room, in words", () => {
  const p = [person("me", "BX", true), person("a", "Rahul"), person("b", "Priya"), person("c", ""), person("d", "Z")];
  assert.equal(together(p.slice(0, 1), "me"), "You");
  assert.equal(together(p.slice(0, 2), "me"), "You and Rahul");
  assert.equal(together(p.slice(0, 3), "me"), "You, Rahul and Priya");
  assert.equal(together(p, "me"), "You, Rahul and 3 others");
});

test("messages carry people, still read by versions without them, and stay under the relay's 4 KB", () => {
  const hello = readMessage(writePresence(1, "a", true, person("a", "Rahul")));
  assert.equal(hello?.kind === "presence" && hello.who?.name, "Rahul");
  const plain = readMessage(writePresence(1, "a", true));
  assert.equal(plain?.kind === "presence" && plain.who, undefined);
  const song = { id: "song0000001", title: "গান ".repeat(200), artists: [{ name: "গান ".repeat(200) }], album: { name: "গান ".repeat(200) } };
  const s: Snapshot = { seq: 1, from: "a", at: 1, playing: true, pos: 1, song, host: true, end: false, control: true, friends: 20, video: false, people: Array.from({ length: 21 }, (_, i) => person(`p${i}`, "গানগানগানগান")) };
  const long = writeState(s), short = writeState({ ...s, song: { ...song, title: "Khat", artists: [{ name: "N" }], album: undefined } });
  assert.ok(new TextEncoder().encode(short).length < 2900);
  const back = readMessage(short);
  assert.ok(back?.kind === "state" && back.s.people!.length > 5);
  assert.ok(readMessage(long)?.kind === "state"); // no room for anyone: the song goes first
});
