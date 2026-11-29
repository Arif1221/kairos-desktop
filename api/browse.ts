import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  findRenderer,
  innertube,
  runsText,
  shelvesFromResponse,
  thumbFromRenderer,
} from "./_lib/innertube.js";
import { methodNotAllowed, sendError, sendJson } from "./_lib/http.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  try {
    const browseId = typeof req.query.browseId === "string" ? req.query.browseId : "";
    if (!browseId || browseId.length > 200) {
      return sendJson(res, 400, { error: "A browse id is required" });
    }
    const data = await innertube("browse", { browseId });
    const detail = findRenderer(data, "musicDetailHeaderRenderer");
    const immersive = findRenderer(data, "musicImmersiveHeaderRenderer");
    const visual = findRenderer(data, "musicVisualHeaderRenderer");
    const headerRenderer = detail ?? immersive ?? visual;
    let header = { title: "", subtitle: "", description: "", thumb: "" };
    if (headerRenderer) {
      header = {
        title: runsText(headerRenderer.title),
        subtitle: runsText(headerRenderer.subtitle),
        description: runsText(headerRenderer.description),
        thumb: thumbFromRenderer(headerRenderer),
      };
    }
    if (!header.description) {
      const descShelf = findRenderer(data, "musicDescriptionShelfRenderer");
      if (descShelf) header.description = runsText(descShelf.description);
    }
    const shelves = shelvesFromResponse(data);
    if (!header.title && shelves.length > 0) {
      header.title = shelves[0]!.items[0]?.title ?? "";
    }
    return sendJson(res, 200, { header, shelves });
  } catch (err) {
    return sendError(res, err);
  }
}
