// Makes a sound (sounds.ts) away from the page: it is up to three seconds of work.

import { makeSound, type SoundId } from "./sounds";

self.onmessage = (e: MessageEvent<SoundId>) => {
  const all = makeSound(e.data);
  postMessage({ id: e.data, all }, { transfer: all.flat().map((c) => c.buffer) });
};
