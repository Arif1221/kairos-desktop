import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyDoc, keptOf, likesOf, merge, notice, readDoc, sign, writeDoc, type Kept, type LibraryDoc } from "../src/lib/inStep.ts";
import { readOrder } from "../src/lib/remote.ts";
import { stepTalk, type StepNews, type StepWord } from "../src/lib/stepTalk.ts";
import { newInvite, open, seal } from "../src/lib/together.ts";

const song = (n: number, title = "Some usual song title") => ({ id: `s${String(n).padStart(10, "0")}`, title: `${title} ${n}`, artists: [{ name: "An artist" }], duration: 200, thumb: `https://lh3.googleusercontent.com/${"x".repeat(110)}=w544-h544` });
const LINE = 512 * 1024; // the longest a PC reads (src-tauri/src/remote.rs)

/** A device with its library, and its end of the line. */
function device(likes: ReturnType<typeof song>[], kept: Kept[] = []) {
  let doc: LibraryDoc = emptyDoc(), now = 1e12;
  const d = {
    likes, kept, news: [] as StepNews<number>[], broken: false,
    library: {
      async text() { doc = notice(doc, d.likes, [], ++now, d.kept); return { text: writeDoc(doc), sign: sign(doc) }; },
      async take(text: string) {
        if (d.broken) throw new Error("the disk is full");
        const theirs = readDoc(text, ++now);
        if (!theirs) return null;
        const before = d.likes.length;
        doc = merge(notice(doc, d.likes, [], now, d.kept), theirs).doc;
        d.likes = likesOf(doc) as never; d.kept = keptOf(doc);
        const s = sign(doc);
        return { sign: s, answer: s === sign(theirs) ? null : writeDoc(doc), came: d.likes.length - before };
      },
    },
  };
  return d;
}
type Dev = ReturnType<typeof device>;
/** The two on one line, sealed and read as the apps do it. `lose`: words that never arrive. */
function connect(a: Dev, b: Dev, { lose = (_: StepWord) => false, patience = 2000 } = {}) {
  const key = newInvite();
  let longest = 0, work = Promise.resolve(), seq = 0;
  const to = (other: () => ReturnType<typeof stepTalk>) => async (w: StepWord) => {
    const mine = ++seq;
    const line = await seal(key, JSON.stringify({ n: "word", seq: mine, do: "sync", ...w }));
    longest = Math.max(longest, line.length);
    if (lose(w)) return;
    work = work.then(async () => {
      const got = readOrder((await open(key, line))!, "word", mine - 1);
      assert.ok(got && got.order.do === "sync" && "word" in got.order);
      void other().heard(got.order.word);
    });
  };
  const x: ReturnType<typeof stepTalk> = stepTalk(a.library, to(() => y), (n) => a.news.push(n as never), patience);
  const y: ReturnType<typeof stepTalk> = stepTalk(b.library, to(() => x), (n) => b.news.push(n as never), patience);
  return { x, y, longest: () => longest };
}
const ended = async (...all: Dev[]) => {
  for (let i = 0; i < 400 && all.some((d) => !d.news.length || d.news.at(-1)!.now === "busy"); i++) await new Promise((r) => setTimeout(r, 10));
  return all.map((d) => d.news.at(-1)?.now);
};
const ids = (d: Dev) => d.likes.map((s) => s.id).sort();

test("big libraries become the same on both, and both hear of it", async () => {
  const a = device(Array.from({ length: 1500 }, (_, i) => song(i))), b = device(Array.from({ length: 1800 }, (_, i) => song(i + 900, "তোমার জন্য একটা খুব লম্বা গানের নাম")));
  const { x, longest } = connect(a, b);
  await x.offer(); // only one of them is asked, as when you turn it on there
  assert.deepEqual(await ended(a, b), ["same", "same"]);
  assert.equal(a.likes.length, 2700);
  assert.deepEqual(ids(a), ids(b));
  assert.equal(a.news.at(-1)!.now === "same" && (a.news.at(-1) as { came?: number }).came, 1200);
  assert.ok(longest() < LINE, `a line of ${longest()}`);
});

test("libraries that are the same already end too", async () => {
  const a = device([song(1)]), b = device([song(1)]);
  const { x, y } = connect(a, b);
  await Promise.all([x.offer(), y.offer()]);
  assert.deepEqual(await ended(a, b), ["same", "same"]);
  // And again, after nothing changed.
  a.news = []; b.news = [];
  await x.offer(true);
  assert.deepEqual(await ended(a, b), ["same", "same"]);
});

test("artists, albums and online playlists you liked go along, and leave together", async () => {
  const artist: Kept = { k: "artist", id: "UC0C-w0YjGpqDXGB8IHb662A", title: "An artist" }, album: Kept = { k: "album", id: "OLAK5uy_kAbCdEfGhIjK", title: "An album", sub: "An artist", art: "https://x/y" };
  const a = device([], [artist]), b = device([], [album]);
  const { x, y } = connect(a, b);
  await x.offer();
  await ended(a, b);
  assert.deepEqual([...a.kept].sort((p, q) => (p.id < q.id ? -1 : 1)), [album, artist]);
  a.news = []; b.news = [];
  b.kept = b.kept.filter((k) => k.k !== "artist");
  await y.offer();
  await ended(a, b);
  assert.deepEqual(a.kept, [album]);
});

test("what goes wrong is said on both, and asking again works", async () => {
  const a = device([song(1)]), b = device([song(2)]);
  b.broken = true;
  const { x } = connect(a, b);
  await x.offer();
  assert.deepEqual(await ended(a, b), ["failed", "failed"]);
  b.broken = false; a.news = []; b.news = [];
  await x.offer(true);
  assert.deepEqual(await ended(a, b), ["same", "same"]);
  assert.deepEqual(ids(a), ids(b));
});

test("silence isn't waited for forever", async () => {
  const a = device([song(1)]), b = device([song(2)]);
  const { x } = connect(a, b, { lose: () => true, patience: 60 });
  await x.offer();
  await ended(a);
  assert.deepEqual(a.news.at(-1), { now: "failed", why: "silent" });
  assert.deepEqual(ids(a), [song(1).id]);
});
