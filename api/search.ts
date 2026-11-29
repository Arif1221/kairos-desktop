import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SEARCH_PARAMS, innertube, shelvesFromResponse } from "./_lib/innertube.js";
import { methodNotAllowed, readBody, sendError, sendJson } from "./_lib/http.js";

const FILTERS = ["all", "songs", "videos", "albums", "artists", "playlists"] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const body = await readBody(req);
    const query = typeof body.query === "string" ? body.query.trim() : "";
    const filter = typeof body.filter === "string" && (FILTERS as readonly string[]).includes(body.filter)
      ? body.filter
      : "all";
    if (!query || query.length > 200) {
      return sendJson(res, 400, { error: "A search query is required" });
    }
    const payload: Record<string, unknown> = { query };
    const params = SEARCH_PARAMS[filter];
    if (params) payload.params = params;
    const data = await innertube("search", payload);
    let shelves = shelvesFromResponse(data, filter === "all");
    if (filter !== "all" && shelves.length > 0) {
      const label = filter[0]!.toUpperCase() + filter.slice(1);
      shelves = shelves.map((s, i) => (i === 0 ? { ...s, title: s.title || label } : s));
    }
    return sendJson(res, 200, { shelves });
  } catch (err) {
    return sendError(res, err);
  }
}
