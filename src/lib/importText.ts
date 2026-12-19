// Reading what the user pastes into Import a playlist.

/** A playlist id from a YouTube or YouTube Music link, if the text is one. */
export function playlistIdFrom(text: string): string | null {
  try {
    const u = new URL(text.trim());
    if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return null;
    const id = u.searchParams.get("list");
    return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Lines worth searching: drops blanks, numbering and CSV quote marks. */
export function songLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\d+[.)]\s*/, "").replace(/^"|"$/g, "").replace(/","/g, " - ").trim())
    .filter((l) => l.length > 1)
    .slice(0, 500);
}

const STOP = new Set(["the", "and", "song", "songs", "feat", "with", "from", "official", "video", "audio", "lyric", "lyrics", "version", "live", "music", "full"]);

/** True when a search result plausibly is the typed song: they share a real word. */
export function looksLike(line: string, title: string, artists: string): boolean {
  const words = (s: string) => new Set(s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length >= 3 && !STOP.has(w)));
  const want = words(line);
  if (!want.size) return true; // very short names: trust the search
  const have = words(`${title} ${artists}`);
  for (const w of want) if (have.has(w)) return true;
  return false;
}
