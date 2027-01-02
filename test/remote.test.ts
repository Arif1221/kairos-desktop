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
  for (const bad of [{ do: "volume", to: "1" }, { do: "seek" }, { do: "drop", index: 1, id: "../" }, { do: "move", from: -1, to: 0, id: "" }, { do: "repeat", to: "x" }, { do: "list", id: "a", i: 0, of: 1 }, {}, { do: "at", index: 1.5 }, { do: "add", songs: [{ id: "../x" }] }, { do: "songs", songs: {} }]) assert.equal(say(bad), null);
  assert.deepEqual(say({ do: "mine", title: "S", art: "javascript:1", on: true }), { do: "mine", title: "S", on: true });
  // The first song is a file of the phone, without an id: the one picked is still the one that plays.
  const list = say({ do: "songs", songs: [{ id: "" }, writeSong(song(1)), writeSong(song(2))], index: 2, pos: 5000 });
  assert.deepEqual(list?.do === "songs" && [list.songs.length, list.index, list.pos, list.on], [2, 1, 5000, true]);
});

test("old and new versions get along", () => {
  const say = (o: object) => readOrder(JSON.stringify({ n: "w", seq: 1, ...o }), "w", 0)?.order ?? null;
  assert.deepEqual(say({ do: "fly" }), { do: "?" }); // from a newer one: passed over, not a reason to hang up
  assert.deepEqual(say({ do: "hello", nonce: "x", name: "P" }), { do: "hello", nonce: "x", name: "P", can: [] }); // an older phone can do nothing new
  assert.deepEqual(say({ do: "hello", nonce: "x", name: "P", can: ["queue", 3] }), { do: "hello", nonce: "x", name: "P", can: ["queue"] });
  assert.deepEqual(say({ do: "mine", title: "S", on: true, pos: 5, vol: 3, rep: "one", liked: true }), { do: "mine", title: "S", on: true, pos: 5, vol: 1, rep: "one", liked: true });
  const q = say({ do: "queue", songs: [{ id: "", t: "File", a: "Me" }, writeSong(song(1)), 7], from: 2 });
  assert.deepEqual(q?.do === "queue" && q.songs.map((s) => [s.id, s.title]), [["", "File"], [song(1).id, "S1"]]);
  assert.deepEqual(say({ do: "sync", off: true }), { do: "sync", off: true });
  assert.deepEqual(say({ do: "sync", id: "a", i: 0, of: 1, d: "{}" }), { do: "sync", word: { id: "a", i: 0, of: 1, d: "{}" } });
  assert.deepEqual(say({ do: "sync", same: "x" }), { do: "sync", word: { same: "x" } });
  assert.deepEqual(say({ do: "sync", sorry: true }), { do: "sync", word: { sorry: true } });
  assert.deepEqual(say({ do: "sync", later: 1 }), { do: "?" }); // a newer one's word doesn't end the line
});

test("the phone gets the songs around the one that plays", () => {
  const long = Array.from({ length: 900 }, (_, i) => song(i));
  const at = (i: number) => { const q = queueFor(long, i, (t) => t.title === "S400"); return [q.from, q.songs.length]; };
  assert.deepEqual([at(0), at(420), at(899)], [[0, 500], [370, 500], [400, 500]]);
  assert.equal(queueFor(long, 420, (t) => t.title === "S400").songs[30].id, "");
  assert.deepEqual(queueFor([], 0, () => false), { from: 0, songs: [] });
});
