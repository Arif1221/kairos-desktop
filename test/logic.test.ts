import { pickUpload } from "../src/lib/uploads.ts";
import { cueFor } from "../src/lib/petCues.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { beatFinder } from "../src/player/beatFinder.ts";
import { clean, DEFAULTS } from "../src/theme/settings.ts";

const FRAME = 1000 / 60;
/** Loudness of 10 s of kicks every `every` ms, ringing out over a steady floor. */
function play(every: number, floor = -45) {
  const find = beatFinder();
  const beats: number[] = [];
  for (let t = 0; t < 10_000; t += FRAME) if (find(Math.max(floor, -20 - (t % every) * 0.1), t)) beats.push(t);
  return beats;
}

test("finds each kick once", () => {
  const beats = play(500);
  assert.ok(beats.length >= 18 && beats.length <= 20, `${beats.length} beats for 20 kicks`);
  for (const t of beats.slice(2)) assert.ok(t % 500 < 2 * FRAME + 1, `beat at ${t}`);
});

test("stays quiet in silence and in a steady tone", () => {
  const find = beatFinder();
  for (let t = 0; t < 5000; t += FRAME) assert.equal(find(-200, t), 0);
  const steady = beatFinder();
  for (let t = 0; t < 5000; t += FRAME) assert.equal(steady(-30, t), 0);
});

test("keeps good settings and drops bad ones", () => {
  assert.deepEqual(clean({ theme: "midnight", pet: "cat", accent: "red", videoHeight: "big", hidden: [1], beatCover: "yes", extra: 1 }), { pet: "cat" });
  assert.deepEqual(clean(DEFAULTS), DEFAULTS);
});

test("a pet acts out some words, whatever their case and marks", () => {
  assert.equal(cueFor("Love,"), "love");
  assert.equal(cueFor("around "), "spin");
  assert.equal(cueFor("glove"), undefined);
});

test("another upload of a song: same song, right length, the artist's own first", () => {
  const t = (id: string, title: string, artist: string, duration: number) => ({ id, title, duration, artists: [{ name: artist }] }) as never;
  const song = t("s", "Yellow (Remastered)", "Coldplay", 267);
  const live = t("a", "Coldplay - Yellow (Live in Paris)", "Coldplay", 267);
  const long = t("b", "Coldplay - Yellow", "Someone", 300);
  const fan = t("c", "Coldplay - Yellow | Lyrics", "Someone", 267);
  const own = t("d", "Yellow (Official Video)", "Coldplay", 270);
  assert.equal(pickUpload(song, [live, long, fan, own])?.id, "d");
  assert.equal(pickUpload(song, [live, long, fan])?.id, "c");
  assert.equal(pickUpload(song, [live, long]), undefined);
});
