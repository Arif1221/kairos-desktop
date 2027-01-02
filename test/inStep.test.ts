import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyDoc, inParts, isLive, joiner, likesOf, merge, notice, prune, readDoc, sign, songsOf, weave, writeDoc, type LibraryDoc, type Mine } from "../src/lib/inStep.ts";

const song = (n: number) => ({ id: `song00000${String(n).padStart(2, "0")}`, title: `S${n}`, artists: [{ name: "A" }], duration: 100 });
const ids = (l: { id: string }[]) => l.map((s) => Number(s.id.slice(-2)));

/** A device: what its library shows, and its note of it. */
class Device {
  doc: LibraryDoc = emptyDoc();
  likes: ReturnType<typeof song>[] = [];
  lists: Mine[] = [];
  look(now: number) { this.doc = notice(this.doc, this.likes, this.lists, now); return this.doc; }
  take(theirs: LibraryDoc, now: number) {
    const { doc } = merge(this.look(now), theirs);
    this.doc = doc;
    this.likes = likesOf(doc) as never;
    this.lists = [...doc.lists.values()].filter(isLive).map((l) => ({ id: l.id, name: l.name, made: l.made, songs: songsOf(l) }));
  }
}
function meet(a: Device, b: Device, now: number) {
  const x = readDoc(writeDoc(a.look(now)), now)!, y = readDoc(writeDoc(b.look(now)), now)!;
  a.take(y, now); b.take(x, now);
  assert.equal(sign(a.doc), sign(b.doc));
}
const shown = (d: Device) => JSON.stringify({ likes: ids(d.likes), lists: d.lists.map((l) => [l.name, ids(l.songs)]).sort() });

test("the first time nothing is lost, and lists of one name become one", () => {
  const a = new Device(), b = new Device();
  a.likes = [song(1), song(2)]; b.likes = [song(3)];
  a.lists = [{ id: "a1", name: "Gym", made: 5, songs: [song(1), song(2)] }, { id: "a2", name: "Rain", made: 6, songs: [] }];
  b.lists = [{ id: "b1", name: "gym ", made: 4, songs: [song(2), song(9)] }];
  meet(a, b, 1000);
  assert.deepEqual([...ids(a.likes)].sort(), [1, 2, 3]);
  assert.equal(a.lists.length, 2);
  assert.deepEqual([...ids(a.lists.find((l) => l.name.trim().toLowerCase() === "gym")!.songs)].sort(), [1, 2, 9]);
  assert.equal(shown(a), shown(b));
});

test("the later change wins, song by song", () => {
  const a = new Device(), b = new Device();
  a.lists = [{ id: "l", name: "Mix", made: 1, songs: [song(1), song(2), song(3)] }];
  meet(a, b, 1000);
  a.lists[0].songs = [song(3), song(1)]; a.look(2000); // moved one, took one out
  b.lists[0].songs = [...b.lists[0].songs, song(4)]; b.lists[0].name = "Night mix"; b.look(3000);
  meet(a, b, 4000);
  assert.equal(a.lists[0].name, "Night mix");
  assert.deepEqual(ids(a.lists[0].songs), [3, 1, 4]);
});

test("a list deleted here and changed later there stays", () => {
  const a = new Device(), b = new Device();
  a.lists = [{ id: "l", name: "Mix", made: 1, songs: [song(1)] }, { id: "m", name: "Old", made: 1, songs: [song(1)] }];
  meet(a, b, 1000);
  a.lists = []; a.look(2000);
  b.lists.find((l) => l.id === "l")!.songs.push(song(2)); b.look(3000);
  meet(a, b, 4000);
  assert.deepEqual(a.lists.map((l) => l.name), ["Mix"]);
  assert.equal(shown(a), shown(b));
  // And the deleted one can be brought back, here or there.
  a.doc.lists.set("m", { ...a.doc.lists.get("m")!, nameAt: 5000 });
  a.lists.push({ id: "m", name: "Old", made: 1, songs: [song(1)] });
  meet(a, b, 6000);
  assert.equal(b.lists.length, 2);
});

test("a clock from the future doesn't win for years", () => {
  const a = new Device(); a.likes = [song(1)]; a.look(1); a.likes = []; a.look(9e15);
  assert.equal(readDoc(writeDoc(a.doc), 1000)!.likes.get(song(1).id)!.at, 301_000);
  assert.equal(readDoc("{}", 1), null);
  assert.equal(readDoc("x", 1), null);
});

test("files of one device keep their place", () => {
  const own = (t: string) => t.startsWith("f");
  assert.deepEqual(weave(["f0", "a", "f1", "b", "f2"], ["b", "c", "a"], own, (t) => t), ["f0", "b", "f2", "c", "a", "f1"]);
  assert.deepEqual(weave(["a", "f1"], ["b"], own, (t) => t), ["b", "f1"]);
});

test("old marks are forgotten, and long texts travel in parts", () => {
  const a = new Device(); a.likes = [song(1)]; a.lists = [{ id: "l", name: "x", made: 1, songs: [song(1)] }]; a.look(1); a.likes = []; a.lists = []; a.look(1000);
  const p = prune(a.doc, 1000 + 200 * 86_400_000);
  assert.deepEqual([p.likes.size, p.lists.get("l")!.songs.size, isLive(p.lists.get("l")!)], [0, 0, false]);
  const text = "é".repeat(400_000), join = joiner();
  const got = inParts(text, "x").map(join);
  assert.deepEqual([got.length, got[0], got.at(-2), got.at(-1) === text], [8, null, null, true]);
  assert.equal(join({ id: "y", i: 1, of: 2, d: "" }), null);
});

test("whatever is changed on three devices, in whatever order they meet, they end up the same", () => {
  let seed = 7;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
  for (let round = 0; round < 150; round++) {
    const all = [new Device(), new Device(), new Device()];
    let now = 1000, made = 0;
    for (let step = 0; step < 40; step++) {
      now += 1 + rnd(50);
      const d = all[rnd(3)], l = d.lists[rnd(Math.max(1, d.lists.length))];
      switch (rnd(9)) {
        case 0: { const s = song(rnd(20)); d.likes = d.likes.some((x) => x.id === s.id) ? d.likes.filter((x) => x.id !== s.id) : [s, ...d.likes]; break; }
        case 1: d.lists = [...d.lists, { id: `n${round}-${made++}`, name: `List ${rnd(4)}`, made: now, songs: [song(rnd(20))] }]; break;
        case 2: if (l) l.name = `List ${rnd(4)}`; break;
        case 3: if (l) d.lists = d.lists.filter((x) => x !== l); break;
        case 4: case 5: if (l) { const s = song(rnd(20)); if (!l.songs.some((x) => x.id === s.id)) l.songs = [...l.songs, s]; } break;
        case 6: if (l) l.songs = l.songs.slice(1); break;
        case 7: if (l) l.songs = [...l.songs].reverse(); break;
        case 8: { const e = all[rnd(3)]; if (e !== d) meet(d, e, now); break; }
      }
      d.look(now);
    }
    for (const [i, j] of [[0, 1], [1, 2], [0, 1], [1, 2], [0, 1], [0, 2]]) meet(all[i], all[j], ++now);
    assert.equal(shown(all[0]), shown(all[1]), `round ${round}`);
    assert.equal(shown(all[1]), shown(all[2]), `round ${round}`);
  }
});

test("a phone and a PC read each other's library the same way", () => {
  const { a, b, sign: expected, renamed } = JSON.parse(readFileSync(new URL("./instep.json", import.meta.url), "utf8"));
  const x = readDoc(JSON.stringify(a), 1e12)!, y = readDoc(JSON.stringify(b), 1e12)!;
  const m = merge(x, y);
  assert.equal(sign(m.doc), expected);
  assert.deepEqual(Object.fromEntries(m.renamed), renamed);
  assert.equal(sign(merge(y, x).doc), expected);
});
