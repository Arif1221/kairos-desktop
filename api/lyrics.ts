import type { VercelRequest, VercelResponse } from "@vercel/node";
import { methodNotAllowed, readBody, sendError, sendJson } from "./_lib/http.js";

interface LrcHit {
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const body = await readBody(req);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const artist = typeof body.artist === "string" ? body.artist : "";
    const durationSec = typeof body.durationSec === "number" ? body.durationSec : null;
    if (!title) return sendJson(res, 400, { error: "A title is required" });
    const cleanTitle = title
      .replace(/\s*\((feat\.|featuring|with)[^)]*\)/gi, "")
      .replace(/\s*-\s*(official|music)?\s*video.*$/gi, "")
      .trim();
    const params = new URLSearchParams({ track_name: cleanTitle });
    if (artist) params.set("artist_name", artist.split(/[,&]/)[0]?.trim() ?? artist);
    const r = await fetch(`https://lrclib.net/api/search?${params.toString()}`, {
      headers: { "User-Agent": "YouTubeMusicDesktop/1.0" },
    });
    if (!r.ok) return sendJson(res, 200, { found: false, lines: [], plain: "" });
    const hits = (await r.json()) as LrcHit[];
    if (!Array.isArray(hits) || hits.length === 0) {
      return sendJson(res, 200, { found: false, lines: [], plain: "" });
    }
    const scored = [...hits].sort((a, b) => {
      const da = durationSec != null && a.duration ? Math.abs(a.duration - durationSec) : 30;
      const db = durationSec != null && b.duration ? Math.abs(b.duration - durationSec) : 30;
      return (a.syncedLyrics ? 0 : 10) + da - ((b.syncedLyrics ? 0 : 10) + db);
    });
    const hit = scored[0];
    if (!hit || hit.instrumental) {
      return sendJson(res, 200, { found: false, lines: [], plain: "" });
    }
    const lines: { timeSec: number; text: string }[] = [];
    if (hit.syncedLyrics) {
      for (const raw of hit.syncedLyrics.split("\n")) {
        const m = /^\[(\d+):([0-5]\d)(?:\.(\d+))?\]\s?(.*)$/.exec(raw);
        if (!m) continue;
        const timeSec = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(`0.${m[3]}`) : 0);
        lines.push({ timeSec, text: m[4] ?? "" });
      }
      lines.sort((a, b) => a.timeSec - b.timeSec);
    }
    return sendJson(res, 200, {
      found: lines.length > 0 || !!hit.plainLyrics,
      lines,
      plain: hit.plainLyrics ?? "",
    });
  } catch (err) {
    return sendError(res, err);
  }
}
