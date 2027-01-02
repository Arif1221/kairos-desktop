import { test } from "node:test";
import assert from "node:assert/strict";
import { AWAY, countFriends, expected, inviteText, isNewer, newInvite, open, parseInvite, readMessage, relayLine, seal, stepFor, syncRate, writePresence, writeSkip, writeState, type Snapshot } from "../src/lib/together.ts";

const song = { id: "dQw4w9WgXcQ", title: "Sóng", artists: [{ name: "A" }, { name: "B" }], album: { name: "Al" }, duration: 200, thumb: "https://x.test/a.jpg" };
const snap = (s: Partial<Snapshot> = {}): Snapshot => ({ seq: 1, from: "abc", at: 1000, playing: true, pos: 5000, song, host: true, end: false, control: true, friends: 0, video: false, ...s });

test("an invite survives being pasted into other text, and nothing else is one", () => {
  const i = newInvite(), back = parseInvite(`hey!\n${inviteText(i)}. see you`)!;
  assert.deepEqual([back.room, [...back.key]], [i.room, [...i.key]]);
  assert.equal(i.room.length, 22);
  assert.match(inviteText(i), / https:\/\/kairos-music\.vercel\.app\/join#kairos-together:[\w-]{22}\.[\w-]{43}$/);
  assert.equal(parseInvite("kairos-together:short.key"), null);
});

test("only the room's key opens a message", async () => {
  const i = newInvite(), body = await seal(i, "héllo");
  assert.equal(await open(i, body), "héllo");
  assert.notEqual(await seal(i, "héllo"), body);
  assert.equal(await open(newInvite(), body), null);
  assert.equal(await open(i, "not base64 !"), null);
  assert.equal(await open(i, ""), null);
  // Long ones too: a library has hundreds of thousands of letters, and the call that made them text once took only some 120,000.
  const long = "é".repeat(300_000);
  assert.ok((await open(i, await seal(i, long))) === long);
});

test("messages have the shape Kairos on Android writes and reads", () => {
  assert.deepEqual(JSON.parse(writeState(snap({ at: 1000.4 }))), { v: 1, seq: 1, at: 1000, playing: true, pos: 5000, song: { id: song.id, t: "Sóng", a: "A, B", d: 200_000, al: "Al", art: song.thumb }, from: "abc" });
  const friend = JSON.parse(writeState(snap({ host: false, control: false, video: true, friends: 2, end: true, song: null })));
  assert.deepEqual([friend.h, friend.ctl, friend.vid, friend.n, friend.end, friend.song], [false, false, true, 2, true, null]);
  const m = readMessage(writeState(snap({ friends: 3 })));
  assert.deepEqual(m, { kind: "state", s: snap({ friends: 3, song: { ...song, artists: [{ name: "A, B" }] } }) });
  assert.deepEqual(readMessage(writeSkip(4, "x", false)), { kind: "skip", seq: 4, from: "x", forward: false });
  assert.deepEqual(readMessage(writePresence(5, "x", true)), { kind: "presence", seq: 5, from: "x", here: true });
  for (const bad of ["", "[]", "null", '{"v":2,"seq":1}', '{"v":1,"seq":1}', '{"v":1,"seq":1,"at":1,"pos":1,"playing":true,"song":{"id":"../../evil"}}']) assert.equal(readMessage(bad), null, bad);
});

test("the relay's own lines aren't messages", () => {
  assert.equal(relayLine('{"event":"message","message":"abc"}'), "abc");
  assert.equal(relayLine('{"event":"keepalive"}'), null);
  assert.equal(relayLine("half a li"), null);
});

test("a player follows the newest message", () => {
  const s = snap();
  assert.equal(expected(s, 3000), 7000);
  assert.equal(expected(snap({ playing: false }), 3000), 5000);
  assert.equal(expected(s, 1e9), 200_000);
  assert.equal(stepFor(s, "other", 0, true, 1000), "load");
  assert.equal(stepFor(s, song.id, 5000, true, 1000), "none");
  assert.equal(stepFor(s, song.id, 5000, false, 1000), "play");
  assert.equal(stepFor(snap({ playing: false }), song.id, 5000, true, 1000), "pause");
  assert.equal(stepFor(s, song.id, 9000, true, 1000), "seek");
  assert.equal(stepFor(s, song.id, 5000, true, 1001 + AWAY), "away");
  assert.equal(stepFor(snap({ song: null }), song.id, 0, true, 1000), "file");
  assert.equal(stepFor(snap({ end: true }), song.id, 0, true, 1000), "ended");
  assert.deepEqual([isNewer(2, "a", 1, "z"), isNewer(1, "b", 1, "a"), isNewer(1, "a", 1, "a")], [true, true, false]);
  assert.deepEqual([syncRate(20), syncRate(100), syncRate(9000), syncRate(-9000)], [1, 0.98, 0.94, 1.06]);
  assert.equal(countFriends(new Map([["a", 0], ["b", AWAY]]), AWAY + 1), 1);
});
