// fetch() that runs in Rust (Tauri's HTTP plugin) instead of the webview.
// A webview page may not call youtube.com directly (CORS); Rust has no such rule.

import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function httpFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  if (!inTauri) return fetch(input, init);
  const req = input instanceof Request ? input : null;
  const url = req ? req.url : input.toString();
  const method = init.method ?? req?.method ?? "GET";
  let body = init.body ?? null;
  if (body == null && req && method !== "GET" && method !== "HEAD") body = await req.arrayBuffer();
  // youtubei.js passes its headers in `init`, not on the Request: a browser Request
  // would silently drop headers like Origin and User-Agent, which YouTube checks.
  return tauriFetch(url, {
    method,
    headers: init.headers ?? req?.headers,
    body,
    signal: init.signal ?? req?.signal ?? undefined,
  });
}
