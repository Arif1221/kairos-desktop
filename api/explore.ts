import type { VercelRequest, VercelResponse } from "@vercel/node";
import { feedCache, FEED_TTL_MS, innertube, shelvesFromResponse } from "./_lib/innertube.js";
import { methodNotAllowed, sendError, sendJson } from "./_lib/http.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  try {
    const refresh = req.query.refresh === "1" || req.query.refresh === "true";
    const cached = feedCache.get("explore");
    if (!refresh && cached && Date.now() - cached.at < FEED_TTL_MS) {
      return sendJson(res, 200, cached.data);
    }
    const data = await innertube("browse", { browseId: "FEmusic_explore" });
    const result = { shelves: shelvesFromResponse(data) };
    feedCache.set("explore", { at: Date.now(), data: result });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendError(res, err);
  }
}
