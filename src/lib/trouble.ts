// What went wrong with a song, worked out from the technical message, and how to say it.

/** `offline`: no internet. `mode`: Offline mode is on. `blocked`: YouTube turns this connection away. `gone`: this song can't be played here. `cut`: YouTube stops it partway. `file`: a music file that won't play. */
export type Trouble = "offline" | "mode" | "blocked" | "gone" | "cut" | "file" | "other";

/** YouTube is turning this whole connection away (a "Sorry" page, or its bot question). Its age question is about one video. */
export const BLOCKED = /not a bot|sign in to confirm (?!your age)|status code (403|429)/i;
/** The song itself: taken down, private, only in other countries, or behind an age check. */
export const GONE = /unavailable|not available|isn't available|private video|video is private|removed|terminated|your age|age-restricted|in your country|won't play this/i;
const NO_NET = /error sending request|failed to fetch|networkerror|network error|dns error|failed to lookup|connection (refused|reset|closed|aborted)|timed out|unreachable/i;

export function troubleOf(message: string, online: boolean, offlineMode: boolean): Trouble {
  if (offlineMode) return "mode";
  if (!online) return "offline";
  if (BLOCKED.test(message)) return "blocked";
  if (NO_NET.test(message)) return "offline";
  if (/cutting this song short|refused/i.test(message)) return "cut";
  if (GONE.test(message)) return "gone";
  return "other";
}

export const TROUBLES: Record<Trouble, { title: string; text: string }> = {
  offline: { title: "No internet", text: "This song starts by itself when you're back online." },
  mode: { title: "Offline mode is on", text: "This song isn't on this PC. Turn Offline mode off to stream it." },
  blocked: { title: "YouTube needs a break", text: "It saw too many requests from this connection. Songs on this PC still play. Try again in an hour or so." },
  gone: { title: "This song can't be played", text: "YouTube took it down or doesn't offer it here, and no other upload of it was found." },
  cut: { title: "YouTube is cutting this song short", text: "No other full upload of it was found. Try again later." },
  file: { title: "This file won't play", text: "It may have been moved, or Kairos can't read its format." },
  other: { title: "This song didn't start", text: "Try again, or go on to the next one." },
};
/** Where to go on from `index` when only some songs can play. -1 when none can. */
export function nextThat<T>(queue: T[], index: number, wrap: boolean, can: (t: T) => boolean): number {
  for (let k = 1; k <= queue.length; k++) {
    const i = index + k;
    if (i >= queue.length && !wrap) return -1;
    if (can(queue[i % queue.length])) return i % queue.length;
  }
  return -1;
}
