// Makes a sound (sounds.ts) away from the page: it is up to three seconds of work.

import { makeSound, type SoundId } from "./sounds";

self.onmessage = (e: MessageEvent<SoundId>) => {
  const pair = makeSound(e.data);
  postMessage({ id: e.data, pair }, { transfer: pair.map((c) => c.buffer) });
};
