// Turns what YouTube sends into a normal music or video file, with the song's details inside.
// Nothing is encoded again: the sound and picture are copied as they are, so it's quick and loses no quality.
//   Opus sound (WebM) -> .opus     AAC sound -> .m4a     picture + AAC sound -> .mp4

import {
  ALL_FORMATS, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource, Input, Mp4OutputFormat, OggOutputFormat, Output,
  type EncodedPacket, type MetadataTags, type Source, type Target,
} from "mediabunny";

export type Tags = { title: string; artist: string; album?: string; albumArtist?: string; lyrics?: string; cover?: { data: Uint8Array; mimeType: string } };
export type FileKind = "opus" | "m4a" | "mp4";

/** What the file will be, from the types of the streams that go into it. */
export const kindOfFile = (soundMime: string, withPicture: boolean): FileKind => (withPicture ? "mp4" : /webm|ogg|opus/.test(soundMime) ? "opus" : "m4a");

const toTags = (t: Tags): MetadataTags => ({
  title: t.title,
  artist: t.artist,
  ...(t.album && { album: t.album, albumArtist: t.albumArtist ?? t.artist }),
  ...(t.lyrics && { lyrics: t.lyrics }),
  ...(t.cover && { images: [{ data: t.cover.data, mimeType: t.cover.mimeType, kind: "coverFront" as const }] }),
});

export async function writeFile(kind: FileKind, sound: Source, picture: Source | null, target: Target, tags: Tags): Promise<void> {
  const inputs = [sound, ...(picture ? [picture] : [])].map((source) => new Input({ source, formats: ALL_FORMATS }));
  const output = new Output({ format: kind === "opus" ? new OggOutputFormat() : new Mp4OutputFormat({ fastStart: false }), target });
  try {
    const audio = await inputs[0].getPrimaryAudioTrack();
    const video = picture ? await inputs[1].getPrimaryVideoTrack() : null;
    const audioCodec = audio && (await audio.getCodec());
    const videoCodec = video && (await video.getCodec());
    if (!audio || !audioCodec || (picture && (!video || !videoCodec))) throw new Error("Couldn't read what YouTube sent.");
    const lanes: { next: AsyncGenerator<EncodedPacket, void, unknown>; add: (p: EncodedPacket) => Promise<void> }[] = [];
    const audioOut = new EncodedAudioPacketSource(audioCodec);
    const audioConfig = (await audio.getDecoderConfig()) ?? undefined;
    if (video && videoCodec) {
      const videoOut = new EncodedVideoPacketSource(videoCodec);
      const config = (await video.getDecoderConfig()) ?? undefined;
      output.addVideoTrack(videoOut);
      lanes.push({ next: new EncodedPacketSink(video).packets(), add: (p) => videoOut.add(p, { decoderConfig: config }) });
    }
    output.addAudioTrack(audioOut);
    lanes.push({ next: new EncodedPacketSink(audio).packets(), add: (p) => audioOut.add(p, { decoderConfig: audioConfig }) });
    output.setMetadataTags(toTags(tags));
    await output.start();
    // Both are read side by side in time order, so neither has to be held in memory.
    let rested = performance.now();
    const heads = await Promise.all(lanes.map((l) => l.next.next()));
    for (;;) {
      let k = -1;
      heads.forEach((h, i) => {
        if (!h.done && (k < 0 || h.value.timestamp < (heads[k].value as EncodedPacket).timestamp)) k = i;
      });
      if (k < 0) break;
      await lanes[k].add(heads[k].value as EncodedPacket);
      heads[k] = await lanes[k].next.next();
      // Let the app draw and answer clicks in between.
      if (performance.now() - rested > 8) {
        await new Promise((r) => setTimeout(r));
        rested = performance.now();
      }
    }
    await output.finalize();
  } catch (e) {
    if (output.state !== "finalized") await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    for (const i of inputs) i.dispose();
  }
}

/** A name Windows accepts, without the extension: "Artist - Title". */
export function fileName(artist: string, title: string): string {
  const name = `${artist ? `${artist} - ` : ""}${title}`.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140).replace(/[. ]+$/, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? `${name}_` : name || "Song";
}
