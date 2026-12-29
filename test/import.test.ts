import { test } from "node:test";
import assert from "node:assert/strict";
import { appleSongs, deezerSongs, likeness, linkFrom, MAYBE, shortLink, songsFrom, spotifyPage, spotifySong, spotifySongs, spotifyToken, SURE } from "../src/lib/importText.ts";
import { blend, taste, autoPlaylist, dailyMixes, lastWeek, usualDay } from "../src/library/insights.ts";

test("knows playlist links from each service", () => {
  assert.equal(linkFrom("https://music.youtube.com/playlist?list=PLabcdefghij123")?.service, "youtube");
  assert.equal(linkFrom("https://open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M?si=x")?.url, "https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(linkFrom("https://music.apple.com/in/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb")?.service, "apple");
  assert.equal(linkFrom("deezer.com/en/playlist/3155776842")?.url, "https://api.deezer.com/playlist/3155776842");
  for (const no of ["https://open.spotify.com.evil.com/playlist/37i9dQZF1DXcBWIGoYBM5M", "https://example.com/playlist/1", "Adele - Hello", ""]) assert.equal(linkFrom(no), null, no);
});

test("reads tables, M3U and plain lists", () => {
  const csv = '\uFEFF"Track URI","Track Name","Artist Name(s)","Track Duration (ms)"\r\n"x","Hello, ""World""","A;B","200000"\r\n"y","Two\nlines","C","1000"';
  assert.deepEqual(songsFrom(csv), [{ title: 'Hello, "World"', artist: "A, B", seconds: 200 }, { title: "Two\nlines", artist: "C", seconds: 1 }]);
  assert.deepEqual(songsFrom("Title\tArtist\tTime\nSong\tMe\t3:20")[0], { title: "Song", artist: "Me", seconds: 200 });
  assert.deepEqual(songsFrom("#EXTM3U\n#EXTINF:123,Me - Song\nC:/a.mp3").map((s) => s.title), ["Me - Song"]);
  assert.deepEqual(songsFrom("1. Me - Song\n\n99 Problems - Jay-Z").map((s) => s.title), ["Me - Song", "99 Problems - Jay-Z"]);
});

test("reads other services' pages, and refuses private ones", () => {
  const page = (id: string, d: unknown) => `<script id="${id}" type="application/json">${JSON.stringify(d)}</script>`;
  assert.deepEqual(spotifySongs(page("__NEXT_DATA__", { a: [{ name: "Mix", trackList: [{ title: "S", subtitle: "A,\u00a0B", duration: 60000 }] }] })), { name: "Mix", songs: [{ title: "S", artist: "A, B", seconds: 60 }] });
  assert.throws(() => spotifySongs(page("__NEXT_DATA__", {})));
  assert.deepEqual(spotifySong(page("__NEXT_DATA__", { e: { type: "track", title: "S", artists: [{ name: "A" }, { name: "B" }], duration: 60000 } })), { title: "S", artist: "A, B", seconds: 60 });
  assert.deepEqual(songsFrom("https://open.spotify.com/track/3zOYmiNOuyDL0ClxJcEJ0T?si=1\nMe - Song").map((s) => s.spotify), ["3zOYmiNOuyDL0ClxJcEJ0T", undefined]);
  assert.throws(() => spotifySongs("<html>"));
  assert.equal(appleSongs(page("serialized-server-data", [{ items: [{ id: "track-lockup - 1", title: "S", artistName: "A" }] }])).songs[0].artist, "A");
  assert.throws(() => deezerSongs({ error: {} }));
});

test("tells the right recording from the wrong one", () => {
  const got = (title: string, artist: string, duration?: number) => ({ title, artists: [{ name: artist }], duration });
  const w = { title: 'Kesariya (From "Brahmastra")', artist: "Pritam, Arijit Singh", seconds: 268 };
  assert.ok(likeness(w, got("Kesariya", "Pritam", 268)) >= SURE);
  assert.ok(likeness(w, got("Kesariya (Lofi Remix)", "Pritam", 200)) < SURE);
  assert.ok(likeness({ title: "The Weeknd - Blinding Lights", artist: "" }, got("Blinding Lights", "The Weeknd")) >= SURE);
  assert.ok(likeness({ title: "गहरा हुआ", artist: "" }, got("गहरा हुआ", "अरिजीत")) >= SURE);
  assert.ok(likeness({ title: "KK - Tadap Tadap", artist: "" }, got("Tadap Tadap", "K.K.")) >= SURE);
  assert.ok(likeness({ title: "Hello", artist: "Adele" }, got("Sunflower", "Post Malone")) < MAYBE);
});

test("follows recent listening, not old favourites", () => {
  const DAY = 86_400_000;
  const now = 100 * DAY;
  const t = (id: string, a: string) => ({ id, title: id, artists: [{ name: a, id: a }] });
  const known = Object.fromEntries([t("old", "O"), t("new", "N"), t("new2", "N"), t("file", "F")].map((x) => [x.id, x]));
  const plays = [...Array(10).fill({ id: "old", at: now - 60 * DAY }), { id: "new", at: now - 2 }, { id: "new", at: now - 1 }, { id: "new2", at: now }, { id: "file", at: now }];
  const r = taste(plays, known, [], (id) => id !== "file", now);
  assert.deepEqual(r.songs.map((x) => x.id), ["new", "old"]);
  assert.equal(r.artists[0].id, "N");
  assert.equal(r.last?.id, "new2");
  assert.deepEqual(taste([], {}, [], () => true).songs, []);
  // With many artists the favourites stay and the others take turns, an hour each.
  const many = Array.from({ length: 12 }, (_, i) => t(`s${i}`, `A${i}`));
  const all = Object.fromEntries(many.map((x) => [x.id, x]));
  const heard = many.flatMap((x, i) => Array(12 - i).fill({ id: x.id, at: now }));
  const at = (h: number) => taste(heard, all, [], () => true, now + h * 3_600_000).artists.map((a) => a.id);
  assert.deepEqual(at(1).slice(0, 2), ["A0", "A1"]);
  assert.equal(new Set([0, 1, 2, 3].flatMap(at)).size, 12);
  assert.deepEqual(blend([[t("a", "1"), t("b", "1")], [t("a", "1"), t("c", "2")]], new Set(["b"]), 9).map((x) => x.id), ["a", "c"]);
});

test("auto playlists: around this time, new finds, daily mixes", () => {
  const now = new Date(2026, 5, 20, 1).getTime(); // 1 am: two hours either way crosses midnight
  const H = 3_600_000;
  const t = (id: string, a: string) => ({ id, title: id, artists: [{ name: a, id: a }] });
  const known = Object.fromEntries([t("late", "L"), t("noon", "N"), t("old", "L")].map((x) => [x.id, x]));
  const at = (id: string, h: number) => ({ id, at: now - h * H });
  const plays = [at("old", 24 * 40 + 13), at("late", 26), at("noon", 13), at("noon", 12.5), at("old", 12), at("old", 11)].sort((a, b) => a.at - b.at);
  assert.deepEqual(autoPlaylist("this-time", plays, known, [], now).map((x) => x.id), ["late"]);
  assert.deepEqual(autoPlaylist("new-finds", plays, known, [], now).map((x) => x.id), ["noon"]);
  const mixes = dailyMixes(plays, known, [], () => true, now);
  assert.equal(new Set(mixes.map((m) => m.artist)).size, mixes.length);
  assert.deepEqual(mixes.find((m) => m.artist === "L")?.yours.map((x) => x.id), ["old", "late"]);
  assert.deepEqual(dailyMixes([...plays, { id: "noon", at: now + H }], known, [], () => true, now + 2 * H), mixes); // what you play today waits for tomorrow
  assert.deepEqual(dailyMixes([], {}, [], () => true, now), []);
});

test("finds the link in what a phone's Share button copies", () => {
  assert.equal(linkFrom("Check out this playlist https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc on Spotify")?.id, "37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(linkFrom("https://www.deezer.com/en-gb/album/302127")?.id, "302127");
  assert.equal(linkFrom("https://music.youtube.com/browse/VLPL1234567890abc")?.id, "PL1234567890abc");
  assert.equal(linkFrom("https://music.youtube.com/browse/MPREb_abcdefghijk")?.id, "MPREb_abcdefghijk");
  assert.equal(shortLink("My mix: https://link.deezer.com/s/30abc"), "https://link.deezer.com/s/30abc");
  assert.equal(shortLink("https://spotify.link/AbC123xyz"), "https://spotify.link/AbC123xyz");
  assert.equal(linkFrom("https://open.spotify.com/track/1\nhttps://open.spotify.com/track/2"), null);
});

test("reads Deezer page by page", () => {
  const page = deezerSongs({ data: [{ title: "One More Time", artist: { name: "Daft Punk" }, duration: 320 }], total: 250, next: "https://…" });
  assert.deepEqual(page, { songs: [{ title: "One More Time", artist: "Daft Punk", seconds: 320 }], total: 250, more: true });
});

test("your listening today and this week", () => {
  const at = (day: number, hour: number) => +new Date(2026, 2, day, hour);
  const now = at(20, 15);
  const known = { a: { id: "a", title: "A", artists: [], duration: 600 }, b: { id: "b", title: "B", artists: [], duration: 300 } };
  const plays = [{ id: "a", at: at(5, 9) }, { id: "a", at: at(13, 23) }, { id: "a", at: at(14, 0) }, { id: "b", at: at(19, 8) }, { id: "a", at: at(20, 9) }, { id: "a", at: at(20, 9) }];
  const week = lastWeek(plays, known, now);
  assert.deepEqual([week.today, week.minutes, week.days.map((d) => d.plays)], [20, 35, [1, 0, 0, 0, 0, 1, 2]]);
  assert.deepEqual([week.hours[0], week.hours[8], week.hours[9], week.hours.length], [1, 1, 2, 24]);
  assert.equal(usualDay(plays, known, now), 9, "35 minutes over 4 days, without today");
  assert.equal(usualDay([], known, now), 0);
});

test("reads the rest of a long Spotify playlist", () => {
  const token = "BQ" + "a_-".repeat(20);
  assert.equal(spotifyToken(`{"session":{"accessToken":"${token}"}}`), token);
  assert.equal(spotifyToken("<html></html>"), undefined);
  const song = (name: string, ...by: string[]) => ({ itemV2: { data: { name, trackDuration: { totalMilliseconds: 200_000 }, artists: { items: by.map((n) => ({ profile: { name: n } })) }, albumOfTrack: { name: "Not a song", artists: { items: [] } } } } });
  const page = spotifyPage({ data: { playlistV2: { name: "Mine", content: { totalCount: 250, items: [song("Stay", "A", "B"), { itemV2: { data: { __typename: "NotFound" } } }, song("Go", "C")] } } } });
  assert.deepEqual(page, { total: 250, songs: [{ title: "Stay", artist: "A, B", seconds: 200 }, { title: "Go", artist: "C", seconds: 200 }] });
  assert.throws(() => spotifyPage({ errors: [{ message: "PersistedQueryNotFound" }] }));
});
