import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resolveStream } from "./_lib/innertube.js";
import { sendJson } from "./_lib/http.js";

/**
 * Audio proxy — GET /api/stream?videoId=<id>
 *
 * The signed googlevideo URLs YouTube mints are bound to the IP that
 * resolved them, so handing one to the browser 403s. This function
 * resolves the stream server-side (anonymous InnerTube ANDROID/IOS
 * player call, preferring the uncapped progressive itag 18 format) and
 * streams the bytes through to the browser, same-origin, with the
 * browser's Range header passed straight through to googlevideo.
 *
 * Nothing is downloaded in full and nothing is stored: the upstream
 * response body is piped to the client as it arrives, so a track plays
 * progressively and a Vercel function only has to live as long as the
 * download takes (itag 18 files are ~10–25 MB and stream in seconds
 * from googlevideo). The <audio> element's Range requests are what make
 * seeking work — each one re-resolves (cached per warm instance) and
 * streams just that byte range.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.status(405).setHeader("Allow", "GET").send("Method Not Allowed");
    return;
  }
  const videoId = typeof req.query.videoId === "string" ? req.query.videoId : "";
  if (!videoId || videoId.length > 32) {
    return sendJson(res, 400, { error: "A video id is required" });
  }
  let stream;
  try {
    stream = await resolveStream(videoId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "This track can't be streamed.";
    console.error(`[stream] ${videoId}: resolve failed — ${message}`);
    return sendJson(res, 502, { error: message });
  }

  const range = typeof req.headers.range === "string" ? req.headers.range : undefined;
  let upstream: Response;
  try {
    upstream = await fetch(stream.url, {
      headers: {
        ...(range ? { Range: range } : {}),
        "User-Agent": stream.userAgent,
      },
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    console.error(`[stream] ${videoId}: upstream fetch failed`, err);
    return sendJson(res, 502, { error: "The audio couldn't be fetched. Try again." });
  }
  if (!upstream.ok && upstream.status !== 206) {
    const status = upstream.status === 403 ? 502 : upstream.status;
    console.error(`[stream] ${videoId}: upstream HTTP ${upstream.status}`);
    await upstream.body?.cancel().catch(() => undefined);
    return sendJson(res, status, {
      error: "The audio couldn't be fetched. Try again.",
    });
  }

  res.setHeader("Content-Type", stream.blobType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "no-store");
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) res.setHeader("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) res.setHeader("Content-Range", contentRange);
  res.status(upstream.status);

  const body = upstream.body;
  if (!body) {
    return sendJson(res, 502, { error: "The audio couldn't be fetched. Try again." });
  }
  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        if (!res.write(Buffer.from(value))) {
          await new Promise<void>((resolve) => res.once("drain", resolve));
        }
      }
    }
    res.end();
  } catch (err) {
    console.error(`[stream] ${videoId}: pipe failed`, err);
    res.destroy();
  }
}
