// Tells the user when a newer Kairos is on GitHub Releases. It only checks and
// links to the release page; installing stays the user's choice.

import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { create } from "zustand";
import { httpFetch, inTauri } from "./http";

const REPO = "Arif1221/kairos-desktop";
const SKIP_KEY = "kairos.skipVersion";

type Update = { version: string; tag: string; url: string; notes: string } | null;
export const useUpdate = create<{ update: Update }>(() => ({ update: null }));

/** "v0.2.0" > "0.1.9"? Compares numbers part by part. */
export function newer(a: string, b: string): boolean {
  const pa = a.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  }
  return false;
}

export async function checkForUpdate(manual = false): Promise<Update> {
  if (!inTauri) return null;
  try {
    const r = await httpFetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Kairos-Music-desktop" },
    });
    if (!r.ok) return null;
    const rel = (await r.json()) as { tag_name?: string; html_url?: string; body?: string; draft?: boolean; prerelease?: boolean };
    const mine = await getVersion();
    if (!rel.tag_name || rel.draft || rel.prerelease || !newer(rel.tag_name, mine)) return null;
    if (!manual && localStorage.getItem(SKIP_KEY) === rel.tag_name) return null;
    const url = rel.html_url?.startsWith(`https://github.com/${REPO}/`) ? rel.html_url : `https://github.com/${REPO}/releases/latest`;
    const update = { version: rel.tag_name.replace(/^v/, ""), tag: rel.tag_name, url, notes: (rel.body ?? "").slice(0, 400) };
    useUpdate.setState({ update });
    return update;
  } catch {
    return null;
  }
}

export function openUpdate() {
  const u = useUpdate.getState().update;
  if (u) void openUrl(u.url);
}

export function skipUpdate() {
  const u = useUpdate.getState().update;
  if (u) localStorage.setItem(SKIP_KEY, u.tag);
  useUpdate.setState({ update: null });
}
