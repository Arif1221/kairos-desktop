import type { VercelRequest, VercelResponse } from "@vercel/node";

/** Read a JSON body from a Node-style Vercel request (or a parsed one). */
export async function readBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function sendJson(res: VercelResponse, status: number, data: unknown): void {
  res
    .status(status)
    .setHeader("Content-Type", "application/json")
    .setHeader("X-Kairos-Build", "20261129-tvhtml5");
  res.send(JSON.stringify(data));
}

export function sendError(res: VercelResponse, err: unknown): void {
  const message = err instanceof Error ? err.message : "Request failed";
  const status = /failed \(4\d\d\)/.test(message) ? 502 : 500;
  console.error(err);
  sendJson(res, status, { error: message });
}

export function methodNotAllowed(res: VercelResponse, allow: string): void {
  res.status(405).setHeader("Allow", allow).send("Method Not Allowed");
}
