import { dayline, songsBy, streak } from "../src/library/insights.ts";
import { BREATHS, breathAt, focusAt, PLANS } from "../src/player/zenTime.ts";
import { AIRS, ASIDE, cleanMood, heard, hearing, KINDS, likest, moodName, MOODS, RECORDED, renew, ring, savedAside, SOUND_IDS, SPACES, under, wear, zenTurn } from "../src/player/sounds.ts";
import { around, calmStorage } from "../src/player/keep.ts";
import { best, freeText, readings } from "../src/lib/lyricsMatch.ts";
import { coreTitle, movement, NOT_A_VIDEO, otherVersion, ownVideo, rankVideos, viewCount, wellKnown, type VideoHit } from "../src/lib/videoMatch.ts";
import { fly } from "../src/lib/toss.ts";
import { pickUpload } from "../src/lib/uploads.ts";
import { cueFor } from "../src/lib/petCues.ts";
import { rowsNear } from "../src/lib/rowsNear.ts";
import { picture } from "../src/lib/picture.ts";
import { newestOf } from "../src/lib/newest.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { bestFirst, mine } from "../src/lib/find.ts";
import { PLACES } from "../src/ui/placeArt.ts";
import { dye, palette, SILKS } from "../src/ui/silkArt.ts";
import { PICS } from "../src/ui/picArt.ts";
import { beatFinder } from "../src/player/beatFinder.ts";
import { clean, DEFAULTS, motionOf, weak } from "../src/theme/settings.ts";

const FRAME = 1000 / 60;
/** Loudness of 10 s of kicks every `every` ms, ringing out over a steady floor. */
function play(every: number, floor = -45) {
  const find = beatFinder();
  const beats: number[] = [];
  for (let t = 0; t < 10_000; t += FRAME) if (find(Math.max(floor, -20 - (t % every) * 0.1), t)) beats.push(t);
  return beats;
}

import { fileName, kindOfFile } from "../src/library/mux.ts";
import { linkId } from "../src/lib/videoMatch.ts";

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

test("long lists draw the rows on screen, at the start, middle and end", () => {
  assert.deepEqual(rowsNear(-200, 800, 50, 1000), { from: 0, to: 24 });
  const mid = rowsNear(20_000, 800, 50, 1000);
  assert.ok(mid.from <= 400 && mid.to >= 416 && mid.to - mid.from < 80);
  assert.equal(rowsNear(49_200, 800, 50, 1000).to, 1000);
  const past = rowsNear(90_000, 800, 50, 1000); // the list got shorter while scrolled down
  assert.ok(past.from < past.to && past.to <= 1000);
});

test("a thrown pet always comes to rest inside the window", () => {
  const floor = () => 800;
  for (const [vx, vy] of [[2600, -2600], [-2600, -900], [0, 2600], [900, 0]]) {
    const f = { x: 600, y: 700, vx, vy };
    let steps = 0;
    while (!fly(f, 1 / 60, { left: 40, right: 1200, top: 60, floor })) {
      assert.ok(++steps < 300, "still flying after 5 s");
      assert.ok(f.x >= 40 && f.x <= 1200 && f.y >= 60 && f.y <= 800);
    }
    assert.equal(f.y, 800);
  }
});

test("pets that left are replaced, and unknown ones dropped", () => {
  assert.equal(clean({ pet: "panda" }).pet, "dj");
  assert.equal(clean({ pet: "cat" }).pet, "cat");
  assert.equal(clean({ pet: "dragon" }).pet, undefined);
});

// ---- which upload is the song's video (the Android app's own cases) ----------
const hit = (title: string, by: string, duration: number, views?: number): VideoHit => ({ id: title, title, by, duration, views });
const video = (title: string, artist: string, duration: number, hits: VideoHit[], relaxed = false) => {
  const best = rankVideos({ title, artist, duration }, hits, relaxed)[0];
  return best ? hits.indexOf(best) : null;
};

test("picks the official video, not the audio over a cover", () => {
  assert.equal(video("Kesariya", "Arijit Singh", 268, [hit("Kesariya (Audio)", "Arijit Singh - Topic", 268, 5e6), hit("Kesariya - Official Video | Brahmastra", "Sony Music India", 288, 4e8)]), 1);
  assert.equal(video("Sorry", "Justin Bieber", 200, [hit("Sorry", "Justin Bieber - Topic", 200, 9e7), hit("Justin Bieber - Sorry (PURPOSE : The Movement)", "JustinBieberVEVO", 205, 3e9)]), 1);
  const audio = [hit("Sorry", "Justin Bieber - Topic", 200, 9e7), hit("Justin Bieber - Sorry (Official Audio)", "JustinBieberVEVO", 200, 1e7), hit("Sorry (Audio)", "Justin Bieber", 200, 1e6)];
  assert.equal(video("Sorry", "Justin Bieber", 200, audio), null);
  assert.equal(video("Sorry", "Justin Bieber", 200, audio, true), null);
});

test("turns down covers, live takes, edits, other songs and other artists", () => {
  assert.equal(video("Kesariya", "Arijit Singh", 268, [hit("Kesariya cover by someone", "Some Singer", 270), hit("Kesariya | Live at a concert", "Arijit Singh", 270)]), null);
  assert.equal(video("Shape of You", "Ed Sheeran", 233, [hit("Shape of You (Slowed + Reverb)", "Ed Sheeran", 233)]), null);
  assert.equal(video("Tum Hi Ho", "Arijit Singh", 262, [hit("Tum Hi Ho Full Video", "T-Series", 600)]), null);
  assert.equal(video("Hello", "Adele", 250, [hit("Lionel Richie - Hello (Official Music Video)", "LionelRichieVEVO", 255, 5e8)]), null);
  assert.equal(video("কে", "শিল্পী", 200, [hit("কী", "শিল্পী", 200)]), null);
});

test("allows intros, film names, featured artists and one-letter titles", () => {
  assert.equal(video("Hello", "Adele", 250, [hit("Hello (Official Music Video)", "AdeleVEVO", 290, 3e9)]), 0);
  assert.equal(video("Tum Hi Ho", "Arijit Singh", 262, [hit("Tum Hi Ho - Official Video", "T-Series", 320)]), 0);
  assert.equal(video("Live Forever", "Oasis", 276, [hit("Oasis - Live Forever (Official Video)", "Oasis", 280)]), 0);
  assert.equal(video('Kesariya (From "Brahmastra")', "Arijit Singh", 268, [hit("Kesariya - Official Video | Ranbir Kapoor, Alia Bhatt", "Sony Music India", 285, 4e8)]), 0);
  assert.equal(video("আমার সোনার বাংলা", "রবীন্দ্রনাথ", 200, [hit("আমার সোনার বাংলা | Official Video", "Channel", 202)]), 0);
  assert.equal(video("7", "Prince", 300, [hit("Prince - 7 (Official Music Video)", "Prince", 305)]), 0);
  assert.equal(coreTitle("Song - From the film X"), "Song");
});

test("the relaxed look finds a slightly different title", () => {
  const long = "Tum Hi Ho Aashiqui Remastered Version";
  const hits = [hit("Tum Hi Ho Aashiqui 2 Official Video", "T-Series", 262, 1e6)];
  assert.equal(video(long, "Arijit Singh", 262, hits), null);
  assert.equal(video(long, "Arijit Singh", 262, hits, true), 0);
});

test("takes a small artist's own video, but nobody else's", () => {
  assert.equal(ownVideo("Oh well.", hit("Need You (Official Video)", "Oh Well", 200, 900)), true);
  assert.equal(ownVideo("Oh well.", hit("Need You (Official Video)", "Fan Uploads", 200, 900)), false);
  assert.equal(ownVideo("Oh well.", hit("Need You (Official Lyric Video)", "Oh Well", 200, 900)), false);
  assert.equal(ownVideo("Oh well.", hit("Need You", "Oh Well", 200, 900)), false);
});

test("tells a still picture from a video by its preview frames", () => {
  const frames = (moves: number) => Array.from({ length: 40 }, (_, f) => Uint8Array.from({ length: 200 }, (_, i) => (i < 200 * moves ? (f % 2) * 200 : 90)));
  assert.equal(movement(frames(0)), 0);
  assert.ok(movement(frames(0.15))! > 0.1);
  assert.equal(movement(frames(0.15).slice(0, 4)), undefined);
  assert.ok(NOT_A_VIDEO.test("Song (Lyric Video)") && NOT_A_VIDEO.test("Song [Visualizer]") && !NOT_A_VIDEO.test("Song (Official Video)"));
  assert.deepEqual(["1.2B views", "12,345 views", "987K"].map(viewCount), [1.2e9, 12345, 987e3]);
});

test("trusts a label's upload only when it's well known and says what it is", () => {
  assert.ok(wellKnown(hit("Aashiqui 2: Tum Hi Ho 8K Full Song | Aditya Roy Kapur", "T-Series", 300, 2.6e7)));
  assert.ok(wellKnown(hit("Patar Bashori | Coke Studio Bangla | Season 4", "Coke Studio Bangla", 235, 8.3e7)));
  assert.ok(!wellKnown(hit("Ruth B - Dandelions (OFFICIAL VIDEO)", "Videos", 226, 690512)));
  assert.ok(!wellKnown(hit("Ravyn Lenae - Love Me Not", "Minimal Sounds", 214, 1.8e7)));
  assert.ok(!wellKnown(hit("Kesariya (Lyrics) Full Song - Brahmastra", "7clouds", 266, 2.8e7)));
});

test("knows another version by its full title", () => {
  assert.ok(otherVersion("Dandelions", "Ruth B. - Dandelions (Acoustic NY Rooftop Session Live)"));
  assert.ok(!otherVersion("Live Forever", "Oasis - Live Forever (Official Video)"));
});

// ---- which search result has this song's lyrics -------------------------------
const lyr = (title: string, artist: string, duration: number) => ({ title, artist, duration, ref: `${title}/${artist}/${duration}` });

test("matches lyrics by title, artist and length", () => {
  const ask = (t: string, a: string, d: number | undefined, ...c: ReturnType<typeof lyr>[]) => best(readings(t, a), d, c);
  assert.equal(ask('Kesariya (From "Brahmastra")', "Arijit Singh", 269, lyr("Kesariya", "Arijit Singh", 180), lyr("Kesariya", "Pritam, Arijit Singh", 268)), "Kesariya/Pritam, Arijit Singh/268");
  assert.equal(ask("Tum Hi Ho", "Arijit Singh", 262, lyr("Tum Hi Ho", "Arijit Singh", 141)), undefined, "a short edit has other timing");
  assert.equal(ask("Hello", "Adele", 295, lyr("Hello", "Lionel Richie", 251)), undefined);
  assert.equal(ask("deja vu", "Olivia Rodrigo", 216, lyr("Olivia Rodrigo - deja vu", "Olivia Rodrigo", 217)), "Olivia Rodrigo - deja vu/Olivia Rodrigo/217");
  assert.equal(ask("Air", "Someone", 200, lyr("Fairytale", "Someone", 200)), undefined);
});

test("reads the song out of a label's video title", () => {
  const c = lyr("Channa Mereya", "Arijit Singh", 291);
  assert.equal(best(readings("Arijit Singh - Channa Mereya | Lyrical Video | ADHM", "Sony Music India"), 292, [c]), c.ref);
  assert.equal(best(readings("Patar Bashori | Coke Studio Bangla", "Ishaan"), 210, [lyr("Patar Bashori | Coke Studio Bangla", "Ishaan, Sunidhi Nayak", 209)]), "Patar Bashori | Coke Studio Bangla/Ishaan, Sunidhi Nayak/209");
});

test("makes file names Windows accepts", () => {
  assert.equal(fileName("AC/DC", 'What? "Now": '), "AC DC - What Now");
  assert.equal(fileName("", "con"), "con_");
  assert.equal(fileName("অরিজিৎ সিং", "বোঝেনা সে"), "অরিজিৎ সিং - বোঝেনা সে");
  assert.equal(fileName("A", "Wait..."), "A - Wait");
});

test("picks the file type from the streams", () => {
  assert.equal(kindOfFile("audio/webm", false), "opus");
  assert.equal(kindOfFile("audio/mp4", false), "m4a");
  assert.equal(kindOfFile("audio/mp4", true), "mp4");
});

test("reads the song and singer out of a film label's title", () => {
  const asked = readings("Aashiqui 2: Tum Hi Ho 8K Full Song | Aditya Roy Kapur | Arijit Singh | Mithoon", "T-Series");
  assert.equal(freeText(asked, "T-Series"), "Tum Hi Ho");
  assert.equal(best(asked, 262, [{ title: "Tum Hi Ho", artist: "Arijit Singh", duration: 262, ref: "right" }]), "right");
  assert.equal(freeText(readings("Coldplay - Yellow", "Coldplay"), "Coldplay"), "Yellow Coldplay");
  assert.equal(freeText(readings("Love Song", "Sara"), "Sara"), "Love Song Sara");
});

test("finds the video in a YouTube link", () => {
  for (const u of ["https://youtu.be/dQw4w9WgXcQ?si=1", "https://www.youtube.com/watch?list=PL1&v=dQw4w9WgXcQ", "youtube.com/shorts/dQw4w9WgXcQ", "https://music.youtube.com/watch?v=dQw4w9WgXcQ&feature=share"]) assert.equal(linkId(u), "dQw4w9WgXcQ");
  assert.equal(linkId("dandelions official video"), null);
});

import { blockText, isBlock, nextRest, RESTING } from "../src/lib/rest.ts";
import { nextThat, troubleOf } from "../src/lib/trouble.ts";

test("tells what went wrong with a song", () => {
  const at = (m: string, online = true, mode = false) => troubleOf(m, online, mode);
  assert.equal(at("Sign in to confirm you’re not a bot"), "blocked");
  assert.equal(at("Sign in to confirm your age"), "gone");
  assert.equal(at("This video is not available"), "gone");
  assert.equal(at("Video unavailable"), "gone");
  assert.equal(at("error sending request for url (https://music.youtube.com)"), "offline");
  assert.equal(at("youtube refused the link (403)"), "cut");
  assert.equal(at("Request failed with status code 429"), "blocked");
  assert.equal(at("anything", false), "offline");
  assert.equal(at("anything", false, true), "mode");
  assert.equal(at("Playback failed"), "other");
});

test("goes on to the next song that can play", () => {
  const even = (n: number) => n % 2 === 0;
  assert.equal(nextThat([1, 2, 3, 4], 1, false, even), 3);
  assert.equal(nextThat([2, 1, 3], 0, false, even), -1);
  assert.equal(nextThat([2, 1, 3], 1, true, even), 0);
  assert.equal(nextThat([], 0, true, even), -1);
});

test("moves Gallery users to Marquee", () => {
  assert.deepEqual(clean({ template: "gallery" }), { template: "marquee" });
});

import { BANDS, levels } from "../src/player/levels.ts";

test("the seek bar dances as much to quiet music as to loud", () => {
  const swing = (loud: number) => {
    const read = levels();
    let [min, max] = [1, 0];
    for (let i = 0; i < 600; i++) {
      const kick = i % 30 < 5 ? 1 : 0.55; // a beat twice a second, at 60 readings a second
      const v = read(new Uint8Array(512).fill(Math.round(255 * loud * kick)), 47, 1 / 60)[2];
      if (i > 240) [min, max] = [Math.min(min, v), Math.max(max, v)];
    }
    return max - min;
  };
  assert.ok(swing(0.95) > 0.6, `loud ${swing(0.95)}`);
  assert.ok(swing(0.45) > 0.6, `quiet ${swing(0.45)}`);
  const silent = levels();
  for (let i = 0; i < 60; i++) silent(new Uint8Array(512), 47, 1 / 60);
  assert.deepEqual([...silent(new Uint8Array(512), 47, 1 / 60)], new Array(BANDS).fill(0));
});

test("a picture is asked for in the size it is shown at", () => {
  const art = "https://yt3.googleusercontent.com/abc=w544-h544-l90-rj";
  assert.equal(picture(art, 56, undefined, 1.25), art.replace("w544-h544", "w120-h120"));
  assert.equal(picture(art, 900, undefined, 1.25), art.replace("w544-h544", "w1200-h1200"));
  assert.equal(picture(art.replace("w544-h544", "w1200-h1200-p"), 1536, 640, 1.25), art.replace("w544-h544", "w1920-h800-p"));
  assert.equal(picture("https://lh3.google.com/a=s544", 100, undefined, 1), "https://lh3.google.com/a=w120-h120");
  const clip = "https://i.ytimg.com/vi/tIOBLlehkpA/hqdefault.jpg?sqp=x&rs=y";
  assert.equal(picture(clip, 56, undefined, 1.25), clip);
  assert.equal(picture(clip, 900, undefined, 1), "https://i.ytimg.com/vi/tIOBLlehkpA/hq720.jpg");
  assert.equal(picture("stream://localhost/cover/1", 900, undefined, 2), "stream://localhost/cover/1");
});

test("the queue saves at once, a moving position only now and then", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  let writes = 0;
  let last = "";
  const had = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => last || null, setItem: (_: string, v: string) => (writes++, (last = v)), removeItem: () => {} } });
  const song = { id: "a" };
  const store = calmStorage<{ queue: unknown[]; position: number; index: number }>();
  const put = (position: number, queue: unknown[] = [song], index = 0) => store.setItem("q", { state: { queue, position, index }, version: 0 });
  put(0);
  for (let i = 1; i <= 40; i++) (put(i / 4), t.mock.timers.tick(250)); // ten seconds of playing
  assert.ok(writes <= 3, `${writes} writes`);
  put(11, [song, { id: "b" }]);
  assert.equal(JSON.parse(last).state.queue.length, 2);
  put(12, [song, { id: "b" }].slice(0, 1), 0);
  put(13);
  t.mock.timers.tick(5000);
  assert.equal(JSON.parse(last).state.position, 13); // the last one always lands
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: had });
});

test("a restart finds the same song in a long queue", () => {
  const queue = Array.from({ length: 1400 }, (_, i) => i);
  for (const i of [0, 99, 100, 499, 700, 1399]) {
    const kept = around(queue, i);
    assert.equal(kept.queue[kept.index], i);
    assert.equal(kept.queue.length, 500);
  }
  assert.deepEqual(around([1, 2, 3], 2), { queue: [1, 2, 3], index: 2 });
});

test("background settings keep to what the sliders allow", () => {
  assert.deepEqual(clean({ back: "flow", backBlur: 12, backDim: 45 }), { back: "flow", backBlur: 12, backDim: 45 });
  assert.deepEqual(clean({ back: "moon", backBlur: 31, backDim: 5 }), {});
  assert.deepEqual([DEFAULTS.backBlur, DEFAULTS.backDim, DEFAULTS.albumBack], [4, 15, true]);
  assert.deepEqual(clean({ back: "satin", scene: "snow", backSpeed: 0 }), { back: "satin", scene: "snow", backSpeed: 0 });
  assert.deepEqual(clean({ back: "snow", scene: "dunes" }), {}); // places are for Zen, and some are gone
  assert.deepEqual(clean({ backSpeed: 301 }), {});
  assert.deepEqual(clean({ backBlur: "9", backDim: Number.NaN }), {});
});

test("every sound to mix in has its files", () => {
  for (const id of SOUND_IDS) RECORDED[id].forEach((_, i) => assert.ok(existsSync(`public/sounds/${id}${i || ""}.webm`), `${id} ${i}`));
});

test("every place has its painted sheets", () => {
  for (const id of Object.keys(SILKS)) assert.ok(existsSync(`public/pics/${id}.webp`), id); // the small picture you pick it by
  for (const id of Object.keys(PICS)) for (const f of [id, `layers/${id}0`, `layers/${id}1`]) assert.ok(existsSync(`public/pics/${f}.webp`), f);
  for (const id of ["snow0", "snowday0"]) assert.ok(existsSync(`public/pics/layers/${id}.webp`), id);
  for (const [id, { sheets = 0 }] of Object.entries(PLACES)) for (let n = 0; n < sheets; n++) assert.ok(existsSync(`public/pics/layers/${id}${n}.webp`), `${id} ${n}`);
});

test("a mix knows its mood, and a backup's mix is checked", () => {
  for (const [name, mood] of Object.entries(MOODS)) assert.equal(moodName(mood), name);
  assert.equal(moodName({ mix: { rain: 5 } }), null);
  assert.deepEqual(cleanMood({ tone: "loud", mix: { rain: 400, wind: -3, fire: "x", drums: 9, waves: 40.4 } }), { mix: { rain: 100, waves: 40 } });
  assert.deepEqual(cleanMood({}), {}); // a backup from before there were moods
});

test("every reverb dies away, and bigger spaces ring longer", () => {
  const rate = 16000;
  const rings = (Object.keys(SPACES) as (keyof typeof SPACES)[]).map((id) => {
    const [l, r] = ring(id, rate);
    const loud = (c: Float32Array, a: number, z: number) => c.slice(a * c.length, z * c.length).reduce((n, v) => n + v * v, 0);
    for (const c of [l, r]) assert.ok(loud(c, 0.9, 1) < loud(c, 0, 0.3) / 1000, `${id} is cut off`); // NaN fails too
    assert.notDeepEqual(l.slice(-50), r.slice(-50)); // wide, not one speaker's echo twice
    return l.length / rate;
  });
  assert.ok(rings[0] < rings[2] && rings[2] < rings[3]);
});

test("a backup's reverb and saved curves are checked", () => {
  const flat = Array(10).fill(0);
  assert.deepEqual(cleanMood({ space: "church", wet: 900, mine: { Mine: flat, short: [1], loud: Array(10).fill(40) } }), { space: "church", wet: 100, mine: { Mine: flat } });
  assert.deepEqual(cleanMood({ space: "moon", tone: "toString" }), {});
  assert.deepEqual(cleanMood({ blend: 900, feel: "yes", own: { tone: "warm", space: "moon", own: {} } }), { blend: 100, own: { tone: "warm", space: "off", wet: 40 } });
});

test("finds an artist's newest release", () => {
  const card = (id: string, kind: "album" | "video", subtitle: string) => ({ id, kind, title: id, subtitle });
  const shelf = (...cards: ReturnType<typeof card>[]) => ({ title: "", tracks: [], cards });
  assert.equal(newestOf([shelf(card("old", "album", "2019"), card("album", "album", "2024")), shelf(card("ep", "album", "EP • 2024")), shelf(card("clip", "video", "2026"))])?.id, "album");
  assert.equal(newestOf([shelf(card("x", "album", "Album"))]), undefined);
});

test("sounds stay under a quiet song and are left alone beside a loud one", () => {
  assert.equal(under(0.25), 1);
  assert.ok(under(0.003) < 0.6 && under(0.003) >= under(0.0001));
  assert.ok(under(0) >= 0.19); // never gone
});

test("Zen's timer keeps the time it has left over a pause", () => {
  const paused = zenTurn({ going: true, until: 900_000, kept: 0 }, 300_000);
  assert.deepEqual(paused, { going: false, until: 0, kept: 600_000 });
  assert.deepEqual(zenTurn(paused, 5_000_000), { going: true, until: 5_600_000, kept: 0 });
  // Without a timer there is still none afterwards.
  assert.deepEqual(zenTurn(zenTurn({ going: true, until: 0, kept: 0 }, 1000), 2000), { going: true, until: 0, kept: 0 });
  // Paused just as it ran out: it ends on the next play, and doesn't turn into no timer.
  assert.equal(zenTurn(zenTurn({ going: true, until: 1000, kept: 0 }, 1000), 2000).until, 2001);
});

test("Zen's breathing goes through its parts and leaves out the ones without time", () => {
  assert.deepEqual(breathAt(BREATHS.calm, 0), { step: 0, long: 4, left: 4 });
  assert.deepEqual(breathAt(BREATHS.calm, 4), { step: 2, long: 6, left: 6 }); // no holding
  assert.equal(breathAt(BREATHS.calm, 9.9).step, 2);
  assert.equal(breathAt(BREATHS.calm, 10).step, 0);
  assert.equal(breathAt(BREATHS.box, 15).step, 3);
});

test("performance mode stops movement without touching your settings, and Automatic is for weak PCs", () => {
  assert.equal(motionOf({ perf: "on", motion: "fast" }), "off");
  assert.equal(motionOf({ perf: "off", motion: "fast" }), "fast");
  assert.deepEqual([weak(4, 16), weak(16, 4), weak(8, 8), weak(8)], [true, true, false, false]);
});

test("no two moods sound the same, so each is found by its sounds", () => {
  for (const [name, mood] of Object.entries(MOODS)) assert.equal(moodName(mood), name);
  const all = Object.values(MOODS).slice(1), pairs = all.map(({ mix }) => heard(mix));
  assert.equal(all.length, 21);
  assert.equal(new Set(pairs).size, 21, "two moods have the same loudest sounds");
  assert.deepEqual(SOUND_IDS.filter((id) => !all.some(({ mix }) => mix[id])), [], "a sound without a scene");
  assert.deepEqual(KINDS.flatMap(([, ids]) => ids).sort(), [...SOUND_IDS].sort(), "a sound you can't pick, or can twice");
  for (const [name, mood] of Object.entries(ASIDE)) assert.equal(moodName(mood, ASIDE), name);
  assert.ok(!Object.values(ASIDE).some(({ mix }) => mix.piano || mix.guitar || mix.pad || mix.lofi), "no music beside a song");
});

test("every scene is there beside a song and changes it, and Off brings back your own sound", () => {
  assert.deepEqual(Object.keys(ASIDE), Object.keys(MOODS));
  assert.deepEqual(Object.keys(AIRS), Object.keys(MOODS).slice(1));
  assert.equal(new Set(Object.values(AIRS).map((a) => JSON.stringify(a))).size, 21);
  const mine = { tone: "normal", space: "church", wet: 70 } as const, start = { ...mine, feel: true, own: null };
  const one = { ...start, ...wear(start, "Deep sea") }, two = { ...one, ...wear(one, "Study") };
  assert.deepEqual([one.tone, one.space, two.tone, two.space, two.own], ["sea", "hall", "lofi", "off", mine]);
  assert.deepEqual(wear(two, "Off"), { mix: {}, ...mine, own: null });
  assert.deepEqual(wear({ ...start, feel: false }, "Deep sea"), { ...ASIDE["Deep sea"], ...mine, own: null }, "only the sounds");
});

test("a saved mood gets its new sounds, and a mix of your own stays", () => {
  assert.deepEqual(renew({ forest: 45, night: 25, wind: 15 }), MOODS["Golden wood"].mix);
  assert.deepEqual(renew({ forest: 45, night: 25 }), { forest: 45, night: 25 });
  assert.deepEqual(renew({}), {});
  assert.deepEqual(renew({ wind: 50, hum: 25 }), ASIDE["Above the clouds"].mix);
  assert.deepEqual(renew({ wind: 50, hum: 25 }, "Above the clouds"), MOODS["Above the clouds"].mix);
  const gone = { rain: 15, cafe: 60 };
  assert.deepEqual([renew(gone), renew(gone, "Late café")], [{}, MOODS["Late café"].mix]);
});

test("Zen's focus rounds turn from work to rest and back", () => {
  assert.deepEqual(focusAt(PLANS.usual, 0), { working: true, round: 1, long: 1500, left: 1500 });
  assert.deepEqual(focusAt(PLANS.usual, 1500), { working: false, round: 1, long: 300, left: 300 });
  assert.deepEqual(focusAt(PLANS.usual, 1800), { working: true, round: 2, long: 1500, left: 1500 });
});

test("your own GIF is a background a backup can bring back", () => {
  assert.deepEqual(clean({ back: "mine", scene: "mine", mine: 7, widgetLook: "line" }), { back: "mine", scene: "mine", mine: 7, widgetLook: "line" });
});

test("leaves YouTube alone for longer each time it asks for a break", () => {
  const min = 60_000, t0 = 1e12;
  let r = { until: 0, last: 0, tries: 0 };
  const waits = [1, 2, 3, 4, 5].reduce<number[]>((all) => {
    const now = r.last || t0;
    r = nextRest(r, now);
    const wait = (r.until - now) / min;
    r = { ...r, last: r.until, until: 0 };
    return [...all, wait];
  }, []);
  assert.deepEqual(waits, [15, 30, 60, 120, 120]);
  assert.equal((nextRest(r, r.last + 200 * min).until - r.last) / min - 200, 15); // hours without trouble: short again
  assert.match(blockText(0), /in an hour or so/);
  assert.ok(isBlock(RESTING) && isBlock("Sign in to confirm you’re not a bot") && !isBlock("Sign in to confirm your age") && !isBlock(undefined));
});

test("a search puts what has its words first, and finds your own songs", () => {
  const t = (id: string, title: string, by = "", album = "") => ({ id, title, artists: [{ name: by }], album: { name: album } });
  const songs = [t("a", "Tum Ho Mera Pyar", "K.K."), t("b", "Tum Hi Ho", "Arijit Singh")], videos = [t("c", "Tum Hi Ho - Lofi (Slowed)", "SR Lofi"), t("b", "Tum Hi Ho", "Arijit Singh")];
  assert.deepEqual(bestFirst("tum hi ho lofi", songs, videos).map((x) => x.id), ["c", "b", "a"]);
  assert.deepEqual(bestFirst("tumhiho", songs, videos).map((x) => x.id), ["a", "c", "b"], "nothing matches: the order they came in");
  assert.deepEqual(mine("beyonce hal", [t("d", "Halo", "Beyoncé"), t("d", "Halo", "Beyoncé"), ...songs]).map((x) => x.id), ["d"]);
  assert.deepEqual(mine("  ", songs), []);
});

test("your saved mixes", () => {
  const mixes = { Den: { mix: { fire: 40, piano: 30 }, scene: "Fireside" }, Keys: { mix: { piano: 50 }, scene: "Hilltop" } };
  assert.deepEqual(savedAside(mixes), { Den: { mix: { fire: 40 }, scene: "Fireside" } }, "no music beside a song");
  assert.deepEqual(hearing({ mix: { fire: 40 }, mixes }), { name: "Den", scene: "Fireside" });
  assert.deepEqual(hearing({ mix: { fire: 45 }, mixes }), { name: null, scene: null });
  assert.deepEqual(hearing({ mix: { rain: 60 }, mixes }), { name: "Rainy day", scene: "Rainy day" });
  for (const [name, { mix }] of Object.entries(MOODS).slice(1)) assert.equal(likest(mix), name);
  assert.equal(likest({ murmur: 70 }), "Late café");
  assert.deepEqual(renew({ window: 60 }), { rain: 60 });
  assert.deepEqual(cleanMood({ mixes: { ...mixes, "Rainy day": mixes.Den, None: { mix: {} }, Odd: null, Far: { mix: { waves: 500 }, scene: "Moon" } } }), { mixes: { ...mixes, Far: { mix: { waves: 100 }, scene: "Seaside" } } });
});

test("an artist's last songs, and days in a row", () => {
  const t = (id: string, by: string) => ({ id, title: id, artists: [{ name: by, id: by }] });
  const known = { a: t("a", "x"), b: t("b", "y"), c: t("c", "x") }, day = 86_400_000, now = new Date(2026, 5, 20, 12).getTime();
  const plays = [["a", 6], ["c", 3], ["a", 2], ["gone", 2], ["b", 1], ["a", 1], ["a", 1]].map(([id, back]) => ({ id: id as string, at: now - Number(back) * day }));
  assert.deepEqual(songsBy("x", plays, known, [t("d", "x"), t("a", "x"), t("e", "y")]).map((s) => s.id), ["a", "c", "d"]);
  assert.deepEqual(songsBy("x", plays, known, [t("d", "x")], 2).map((s) => s.id), ["a", "c"]);
  assert.equal(streak(plays, now), 3, "nothing yet today");
  assert.equal(streak([...plays, { id: "b", at: now }], now), 4);
  assert.equal(streak(plays, now + 2 * day), 0);
  assert.equal(streak([], now), 0);
});

test("records stand on the ruler by the day they were last played", () => {
  const on = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
  const plays = [{ id: "c", at: on(20, 9) }, { id: "a", at: on(26, 8) }, { id: "b", at: on(28, 9) }, { id: "a", at: on(28, 23) }];
  const { days, spots, last, count } = dayline([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "never" }], plays, on(29, 12));
  assert.deepEqual(days, [on(28, 0), on(20, 0)]);
  assert.deepEqual(spots, [0, 0.5, 1, 1.5]); // one without a time goes with the one before it
  assert.equal(last.get("a"), on(28, 23));
  assert.equal(count.get("a"), 2);
  assert.deepEqual(dayline([{ id: "never" }], [], on(29, 12)).days, [on(29, 0)]);
});

test("a silk takes the real colours of the cover", () => {
  const px = (...parts: [number[], number][]) => parts.flatMap(([c, n]) => Array.from({ length: n }, () => [...c, 255]).flat());
  assert.deepEqual(palette(px([[200, 40, 40], 600], [[30, 90, 200], 300], [[10, 10, 10], 124])), [[200, 40, 40], [30, 90, 200]]);
  assert.deepEqual(palette(px([[90, 90, 90], 1024])), [[90, 90, 90]]); // black and white
  const hues = (album: number[]) => dye(SILKS.silk.colours, album, false).map((c) => c.match(/[\d.]+/g)!.map(Number));
  assert.ok(hues([90, 90, 90]).every(([, rich]) => rich === 0));
  assert.ok(Math.abs(hues([200, 40, 40, 30, 90, 200])[4][0] - 219) < 12); // its second colour is in there
});

test("the cover that flies when the player opens is one the player has", () => {
  const seen = readFileSync("src/ui/coverFlight.ts", "utf8").match(/const BIG = "(.+)"/)![1].match(/\.[a-z][\w-]*/g)!;
  const drawn = ["effects", "shell", "centre", "common", "deck"].map((f) => `src/ui/${f}.tsx`).filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8")).join("");
  for (const c of seen) assert.ok(drawn.includes(c.slice(1).replace(/^cover-.+/, "cover-")), c);
});

test("no :has() rule makes every new row restyle the whole page", () => {
  // Chromium does that for a :has() with nothing but a pseudo-class in it, and for one that then picks its children by :not() or *: 10 to 30 ms each time.
  for (const f of readdirSync("src").filter((f) => f.endsWith(".css"))) {
    const bad = readFileSync(`src/${f}`, "utf8").match(/:has\(:[a-z-]+\)\)? *> *\*|:has\([^{},]*\) *> *(\*|:not\()[^{]*/g);
    assert.equal(bad, null, f);
  }
});
