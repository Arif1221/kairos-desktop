// fetch() that runs in Rust (Tauri's HTTP plugin) instead of the webview.
// A webview page may not call youtube.com directly (CORS); Rust has no such rule.

import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { inTauri } from "./inTauri";
import { resting, RESTING, takeRest } from "./rest";
import { useSettings } from "../theme/settings";

export { inTauri };

const YOUTUBE = /(^|\.)(youtube\.com|googleapis\.com)$/;
// X-Youtube-Client-Name values of YouTube's websites (WEB, MWEB, embedded,
// creator, music.youtube.com). Any other value is an app client.
const WEB_CLIENT_IDS = new Set(["1", "2", "56", "62", "67"]);

// youtubei.js leaves User-Agent unset in its browser build; without one the
// plugin would send "tauri-plugin-http/…", which looks like a bot.
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0";

/**
 * Fixes the headers before a request leaves the app.
 *
 * Bug this prevents (found on Windows, Dec 2026): when a request has no Origin,
 * Tauri adds the app's own one (http://tauri.localhost, or http://localhost:1420
 * in dev). YouTube's API answers any foreign Origin with 403 Forbidden. The
 * browser build of youtubei.js sets no Origin (browsers forbid it), so every
 * call failed. We now send YouTube's own Origin to YouTube, and none elsewhere.
 */
export function prepareHeaders(url: string, given?: HeadersInit): Headers {
  const h = new Headers(given);
  const host = new URL(url).hostname;
  const ua = h.get("User-Agent");
  const clientId = h.get("X-Youtube-Client-Name");
  const appClient = (clientId && !WEB_CLIENT_IDS.has(clientId)) || (ua && !ua.startsWith("Mozilla/"));
  if (YOUTUBE.test(host) && appClient) {
    // An app client (ANDROID_VR, iOS, visionOS) sends no Origin, so neither do we.
    h.set("Origin", "");
  } else if (YOUTUBE.test(host)) {
    const site = host.endsWith("googleapis.com") ? "https://www.youtube.com" : `https://${host}`;
    h.set("Origin", site);
    if (!h.has("Referer")) h.set("Referer", `${site}/`);
    if (!ua) h.set("User-Agent", DESKTOP_UA);
  } else {
    h.set("Origin", ""); // an empty Origin tells Tauri to send none at all
  }
  return h;
}

export const OFFLINE = "Offline mode is on. Turn it off in Settings, Online.";

export async function httpFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  if (useSettings.getState().offline) throw new Error(OFFLINE);
  const req = input instanceof Request ? input : null;
  const url = req ? req.url : input.toString();
  if (!YOUTUBE.test(new URL(url, "http://localhost").hostname)) return send(url, req, input, init);
  if (resting()) throw new Error(RESTING);
  const res = await send(url, req, input, init);
  if (res.status === 429) takeRest();
  return res;
}

async function send(url: string, req: Request | null, input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  if (!inTauri) return fetch(input, init);
  const method = init.method ?? req?.method ?? "GET";
  let body = init.body ?? null;
  if (body == null && req && method !== "GET" && method !== "HEAD") body = await req.arrayBuffer();
  // youtubei.js passes its headers in `init`, not on the Request: a browser Request
  // would silently drop headers like Origin and User-Agent.
  return tauriFetch(url, {
    method,
    headers: prepareHeaders(url, init.headers ?? req?.headers),
    body,
    signal: init.signal ?? req?.signal ?? undefined,
  });
}
