import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteOf, keyOf, pairText, queueFor, readOrder } from "../src/lib/remote.ts";
import { newInvite, writeSong } from "../src/lib/together.ts";

const song = (n: number) => ({ id: `song000000${n % 10}`, title: `S${n}`, artists: [{ name: "A" }], duration: 100 });

test("the pairing code has the key and the name of the PC", () => {
  const i = newInvite(), code = pairText(i, "MY PC");
  assert.match(code, /^kairos:\/\/pair\/[\w-]{22}\.[\w-]{43}#MY%20PC$/);
  assert.deepEqual(inviteOf(i.room, keyOf(i)), i);
});

test("orders count once, in order, and only on the line they were meant for", () => {
  const say = (o: object, word = "w", after = 0) => readOrder(JSON.stringify({ n: "w", seq: 1, ...o }), word, after)?.order ?? null;
  assert.deepEqual(say({ do: "next" }), { do: "next" });
  assert.equal(say({ do: "next" }, "another line"), null);
  assert.equal(say({ do: "next" }, "w", 1), null);
  assert.deepEqual(say({ do: "volume", to: 7 }), { do: "volume", to: 1 });
  for (const bad of [{ do: "volume", to: "1" }, { do: "seek" }, { do: "erase" }, { do: "at", index: 1.5 }, { do: "add", songs: [{ id: "../x" }] }, { do: "songs", songs: {} }]) assert.equal(say(bad), null);
  assert.deepEqual(say({ do: "mine", title: "S", art: "javascript:1", on: true }), { do: "mine", title: "S", on: true });
  // The first song is a file of the phone, without an id: the one picked is still the one that plays.
  const list = say({ do: "songs", songs: [{ id: "" }, writeSong(song(1)), writeSong(song(2))], index: 2, pos: 5000 });
  assert.deepEqual(list?.do === "songs" && [list.songs.length, list.index, list.pos, list.on], [2, 1, 5000, true]);
});

test("the phone gets the songs around the one that plays", () => {
  const long = Array.from({ length: 900 }, (_, i) => song(i));
  const at = (i: number) => { const q = queueFor(long, i, (t) => t.title === "S400"); return [q.from, q.songs.length]; };
  assert.deepEqual([at(0), at(420), at(899)], [[0, 500], [370, 500], [400, 500]]);
  assert.equal(queueFor(long, 420, (t) => t.title === "S400").songs[30].id, "");
  assert.deepEqual(queueFor([], 0, () => false), { from: 0, songs: [] });
});
