import { Innertube, UniversalCache } from "youtubei.js/web";
import { httpFetch } from "../lib/http";
import { useSettings } from "../theme/settings";

let instance: Promise<Innertube> | null = null;

/** Starts a new session next time, for example in another country. */
export const resetYt = () => void (instance = null);

/** One shared YouTube session for the whole app, created on first use. */
export function yt(): Promise<Innertube> {
  instance ??= Innertube.create({
    fetch: httpFetch,
    // The player script is only needed to decode signed links; ANDROID_VR links
    // aren't signed, so skipping it saves a ~1 MB download on every launch.
    retrieve_player: false,
    // Remembers the anonymous session (visitor id) between launches.
    cache: new UniversalCache(true),
    lang: "en",
    location: useSettings.getState().country || undefined,
  }).catch((e) => {
    instance = null; // let the next call try again
    throw e;
  });
  return instance;
}
