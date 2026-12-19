// Import a playlist: paste a YouTube / YouTube Music playlist link, or a list
// of songs (one per line, like "Artist - Title", as other apps export them).

import { useRef, useState } from "react";
import { yt } from "../yt/client";
import * as music from "../yt/music";
import type { Track } from "../yt/types";
import { useLibrary } from "../library/store";
import { useNav } from "./nav";
import { toast } from "./toast";
import { TrackList } from "./common";
import { looksLike, playlistIdFrom, songLines } from "../lib/importText";

type Row = { line: string; track: Track | null; state: "waiting" | "found" | "missing" };

export function Import() {
  const [text, setText] = useState("");
  const [name, setName] = useState("Imported playlist");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  const go = useNav((s) => s.go);

  const run = async () => {
    const listId = playlistIdFrom(text);
    setBusy(true);
    stop.current = false;
    try {
      if (listId) {
        const pl = await music.playlist(await yt(), listId);
        setName(pl.title || name);
        setRows(pl.tracks.map((t) => ({ line: t.title, track: t, state: "found" })));
        return;
      }
      const lines = songLines(text);
      const out: Row[] = lines.map((line) => ({ line, track: null, state: "waiting" }));
      setRows([...out]);
      const client = await yt();
      for (let i = 0; i < lines.length && !stop.current; i++) {
        try {
          const top = (await music.searchSongs(client, lines[i]))[0] ?? null;
          const hit = top && looksLike(lines[i], top.title, top.artists.map((a) => a.name).join(" ")) ? top : null;
          out[i] = { line: lines[i], track: hit, state: hit ? "found" : "missing" };
        } catch {
          out[i] = { line: lines[i], track: null, state: "missing" };
        }
        setRows([...out]);
      }
    } catch (e) {
      toast(`Couldn't read that playlist: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const found = rows.filter((r) => r.track).map((r) => r.track!);
  const missing = rows.filter((r) => r.state === "missing");
  const save = () => {
    const id = useLibrary.getState().saveAsPlaylist(name.trim() || "Imported playlist", found);
    toast(`Saved ${found.length} songs to “${name.trim() || "Imported playlist"}”`);
    go({ name: "local", id });
  };

  return (
    <div className="page">
      <h1 className="greeting">
        Import a <b>playlist</b>
      </h1>
      <p className="setting-note">
        Paste a YouTube or YouTube Music playlist link, or a list of songs with one per line, like “Artist - Title”. A list copied from another music app works too.
      </p>
      <textarea className="import-box" value={text} onChange={(e) => setText(e.target.value)} placeholder={"The Weeknd - Blinding Lights\nArijit Singh - Kesariya\n…"} spellCheck={false} />
      <div className="tabs">
        <button className="btn primary" disabled={busy || !text.trim()} onClick={() => void run()}>
          {busy ? `Finding songs ${rows.filter((r) => r.state !== "waiting").length}/${rows.length}` : "Find the songs"}
        </button>
        {busy && <button className="btn ghost" onClick={() => (stop.current = true)}>Stop</button>}
      </div>
      {rows.length > 0 && !busy && (
        <section className="shelf">
          <h2>
            Found {found.length} of {rows.length}
          </h2>
          {missing.length > 0 && <p className="setting-note">Not found: {missing.slice(0, 12).map((r) => r.line).join(" · ")}{missing.length > 12 ? ` and ${missing.length - 12} more` : ""}</p>}
          <div className="tabs import-save">
            <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Playlist name" />
            <button className="btn primary" disabled={!found.length} onClick={save}>Save as playlist</button>
          </div>
          <TrackList tracks={found} />
        </section>
      )}
    </div>
  );
}
