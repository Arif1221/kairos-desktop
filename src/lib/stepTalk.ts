// How two devices get their libraries the same, over a line that carries messages. No network and no library here, so it's tested.
// Kairos on Android has the same in online/StepTalk.kt: change them together.
//
// Each sends what it has. Who gets one puts the two together: when the other side doesn't have all of it yet, it answers with the
// whole, and otherwise says that they are the same. So both always hear how it ended; one that hears nothing says so, and can ask again.

import { inParts, joiner } from "./inStep.ts";
import type { Piece } from "./remote.ts";

export type StepWord = Piece | { same: string } | { sorry: true };
export type Library<Came> = {
  text: () => Promise<{ text: string; sign: string }>;
  /** Puts the other's library into this one. `answer`: what it doesn't have yet. Null when it isn't a library. */
  take: (text: string) => Promise<{ sign: string; answer: string | null; came: Came } | null>;
};
/** What to show: comparing now, the same since this moment (and what came over), or why it didn't work. */
export type StepNews<Came> = { now: "busy" } | { now: "same"; came?: Came } | { now: "failed"; why: "silent" | "send" | "library" | "other" };

export function stepTalk<Came>(library: Library<Came>, send: (w: StepWord) => Promise<unknown>, tell: (n: StepNews<Came>) => void, patience = 40_000) {
  const join = joiner();
  let sign = ""; // of the library both had last, as far as this side knows
  let came: Came | undefined; // since the last time they were the same
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = () => (clearTimeout(timer), (timer = setTimeout(() => fail("silent"), patience)));
  const fail = (why: Extract<StepNews<Came>, { now: "failed" }>["why"]) => { clearTimeout(timer); sign = ""; tell({ now: "failed", why }); };
  const done = () => { clearTimeout(timer); const c = came; came = undefined; tell({ now: "same", ...(c !== undefined && { came: c }) }); };
  const sendAll = async (text: string) => {
    wait();
    for (const p of inParts(text, crypto.randomUUID())) { await send(p); wait(); }
  };
  return {
    /** Sends this library, unless the other has the same one already. */
    async offer(again = false) {
      try {
        const mine = await library.text();
        if (!again && mine.sign === sign) return;
        sign = mine.sign;
        tell({ now: "busy" });
        await sendAll(mine.text).catch((e) => { console.warn("[kairos] sync", e); fail("send"); });
      } catch (e) {
        console.warn("[kairos] sync", e);
        fail("library");
      }
    },
    async heard(w: StepWord) {
      if ("sorry" in w) return fail("other");
      if ("same" in w) {
        if (w.same !== sign) return; // it changed here meanwhile: the answer to that is still to come
        return done();
      }
      wait();
      const text = join(w);
      if (text === null) { if (w.i === 0) tell({ now: "busy" }); return; }
      try {
        const got = await library.take(text);
        if (!got) throw new Error("not a library");
        sign = got.sign;
        came ??= got.came;
        if (got.answer) return await sendAll(got.answer);
        await send({ same: got.sign });
        done();
      } catch (e) {
        console.warn("[kairos] sync", e);
        fail("library");
        await send({ sorry: true }).catch(() => undefined);
      }
    },
    close: () => clearTimeout(timer),
  };
}
