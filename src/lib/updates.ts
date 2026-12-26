// Finds a newer Kairos on GitHub Releases, and downloads and installs it when the
// user asks. src-tauri/src/update.rs does the download, the check and the install.

import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { create } from "zustand";
import { httpFetch, inTauri } from "./http";

const REPO = "Arif1221/kairos-desktop";
const SKIP_KEY = "kairos.skipVersion";

type Update = { version: string; tag: string; url: string; notes: string } | null;
type Stage = "found" | "loading" | "ready" | "failed";
export const useUpdate = create<{ update: Update; stage: Stage; share: number; error: string; hidden: boolean }>(() => ({
  update: null, stage: "found", share: 0, error: "", hidden: false,
}));

/** "v0.2.0" > "0.1.9"? Compares numbers part by part. */
export function newer(a: string, b: string): boolean {
  const pa = a.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  }
  return false;
}

/** GitHub writes the notes in Markdown with links; the app shows them as plain lines. */
export const tidy = (body: string) =>
  body
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\*\*Full Changelog\*\*.*/g, "")
    .replace(/ by @\S+ in https:\/\/\S+/g, "")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*[*-]\s+/gm, "• ")
    .replace(/\*\*|`/g, "")
    .trim()
    .slice(0, 1500);

/** Quiet when it runs by itself; a manual check throws if GitHub can't be read. */
export async function checkForUpdate(manual = false): Promise<Update> {
  if (!inTauri) return null;
  try {
    const r = await httpFetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Kairos-Music-desktop" },
    });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    const rel = (await r.json()) as { tag_name?: string; html_url?: string; body?: string; draft?: boolean; prerelease?: boolean };
    const mine = await getVersion();
    if (!rel.tag_name || rel.draft || rel.prerelease || !newer(rel.tag_name, mine)) return null;
    if (!manual && localStorage.getItem(SKIP_KEY) === rel.tag_name) return null;
    const url = rel.html_url?.startsWith(`https://github.com/${REPO}/`) ? rel.html_url : `https://github.com/${REPO}/releases/latest`;
    const update = { version: rel.tag_name.replace(/^v/, ""), tag: rel.tag_name, url, notes: tidy(rel.body ?? "") };
    const had = useUpdate.getState();
    // A newer one than the one already downloaded starts over.
    useUpdate.setState({ update, hidden: false, ...(had.update?.tag !== update.tag && had.stage !== "loading" && { stage: "found" as const }) });
    return update;
  } catch (e) {
    if (manual) throw e;
    return null;
  }
}

export async function downloadUpdate() {
  if (useUpdate.getState().stage === "loading") return;
  useUpdate.setState({ stage: "loading", share: 0, error: "" });
  const progress = new Channel<{ done: number; total: number }>();
  progress.onmessage = ({ done, total }) => useUpdate.setState({ share: total ? done / total : 0 });
  try {
    await invoke("update_download", { progress });
    useUpdate.setState({ stage: "ready", hidden: false });
  } catch (e) {
    useUpdate.setState({ stage: "failed", error: String(e), hidden: false });
  }
}

/** Closes Kairos, updates it and opens it again. */
export const installUpdate = () => invoke("update_install").catch((e) => useUpdate.setState({ stage: "failed", error: String(e) }));

/** The project's pages on GitHub. */
export const openRepo = (page: "releases" | "tree/main" | "blob/main/CREDITS.md") => void openUrl(`https://github.com/${REPO}/${page}`);

/** The person who makes Kairos. */
export const MAKER = {
  Instagram: "https://www.instagram.com/seeking.starlight",
  GitHub: "https://github.com/Arif1221",
  LinkedIn: "https://www.linkedin.com/in/skarifhossain-it",
};
export const openMaker = (name: keyof typeof MAKER) => void openUrl(MAKER[name]);

/** The release page, for when updating in the app doesn't work. */
export function openUpdate() {
  const u = useUpdate.getState().update;
  if (u) void openUrl(u.url);
}

/** Hides the note. Before a download it also stops asking about this version. */
export function skipUpdate() {
  const { update, stage } = useUpdate.getState();
  if (update && stage === "found") localStorage.setItem(SKIP_KEY, update.tag);
  useUpdate.setState({ hidden: true });
}
