import type { VercelRequest, VercelResponse } from "@vercel/node";
import { bestThumb, findRenderer, innertube, parseDuration, runsList, runsText } from "./_lib/innertube.js";
import { methodNotAllowed, sendError, sendJson } from "./_lib/http.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  try {
    const videoId = typeof req.query.videoId === "string" ? req.query.videoId : "";
    if (!videoId || videoId.length > 32) {
      return sendJson(res, 400, { error: "A video id is required" });
    }
    const data = await innertube("next", {
      videoId,
      playlistId: `RDAMVM${videoId}`,
      isAudioOnly: true,
    });
    const panel = findRenderer(data, "playlistPanelRenderer");
    const contents = Array.isArray(panel?.contents) ? panel.contents : [];
    const tracks: {
      videoId: string;
      title: string;
      artist: string;
      album: string;
      thumb: string;
      durationSec: number | null;
    }[] = [];
    for (const c of contents) {
      const vr = (c as Record<string, unknown>)?.playlistPanelVideoRenderer as
        | Record<string, unknown>
        | undefined;
      if (!vr || typeof vr.videoId !== "string") continue;
      const byline = runsList(vr.longBylineText)
        .map((p) => p.text)
        .join("")
        .split("•")
        .map((s) => s.trim())
        .filter(Boolean);
      tracks.push({
        videoId: vr.videoId,
        title: runsText(vr.title),
        artist: byline[0] ?? "",
        album: byline[1] ?? "",
        thumb: bestThumb(vr.thumbnail) || `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
        durationSec: parseDuration(runsText(vr.lengthText)),
      });
    }
    return sendJson(res, 200, { tracks });
  } catch (err) {
    return sendError(res, err);
  }
}
