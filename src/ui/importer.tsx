// Import a playlist: from a link, a file or a pasted list. Check the matches, then save.

import { memo, useEffect, useRef, useState } from "react";
import { clearImport, findSong, retryFailed, searchWaiting, setRow, startImport, stopImport, useImport, type Row } from "../library/imports";
import { download } from "../library/offline";
import { useLibrary } from "../library/store";
import { time } from "../lib/format";
import { usePlayer } from "../player/store";
import type { Track } from "../yt/types";
import { Art } from "./common";
import { useNav } from "./nav";
import { toast } from "./toast";

const names = (t: Track) => t.artists.map((a) => a.name).join(", ");
const songs = (n: number) => (n === 1 ? "1 song" : `${n} songs`);

export function Import() {
  const started = useImport((s) => s.reading || s.rows.length > 0);
  return (
    <div className="page">
      <h1 className="greeting">
        Import a <b>playlist</b>
      </h1>
      {started ? <Review /> : <Start />}
    </div>
  );
}

function Start() {
  const { text, error } = useImport();
  const setError = (error: string) => useImport.setState({ error });
  const file = useRef<HTMLInputElement>(null);
  return (
    <form className="import-start" onSubmit={(e) => (e.preventDefault(), void startImport(text))}>
      <p className="muted">Paste a public playlist or album link from Spotify, Apple Music, Deezer, YouTube or YouTube Music. Links from a phone's Share button work too. Or paste a list of songs, one per line.</p>
      <p className="fine">More than 100 songs on Spotify, or a private playlist? Open it in the Spotify desktop app, click a song, press Ctrl+A then Ctrl+C, and paste here.</p>
      <textarea
        className="import-box"
        aria-label="Playlist link or list of songs"
        value={text}
        onChange={(e) => useImport.setState({ text: e.target.value, error: "" })}
        placeholder={"https://open.spotify.com/playlist/…\n\nor\n\nArijit Singh - Kesariya\nThe Weeknd - Blinding Lights"}
        spellCheck={false}
        autoFocus
      />
      {error && <p className="import-error" role="alert">{error}</p>}
      <div className="tabs">
        <button className="btn primary" disabled={!text.trim()}>Find the songs</button>
        <button type="button" className="btn" onClick={() => file.current?.click()}>Open a file</button>
        <span className="fine">CSV, TXT or M3U</span>
      </div>
      <input
        ref={file}
        type="file"
        hidden
        accept=".csv,.tsv,.txt,.m3u,.m3u8"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // so the same file can be opened again
          if (!f) return;
          if (f.size > 5_000_000) return setError("That file is too big to be a list of songs.");
          void startImport(await f.text(), f.name);
        }}
      />
    </form>
  );
}

type Filter = "all" | "check" | "missing";
const isMissing = (r: Row) => r.state === "missing" || r.state === "failed";

function Review() {
  const { name, from, rows, reading, busy, note } = useImport();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<number | null>(null);
  const [into, setInto] = useState("");
  const [keep, setKeep] = useState(false);
  const playlists = useLibrary((s) => s.playlists);
  const go = useNav((s) => s.go);
  if (reading) return <p className="center-msg" role="status">Reading the list from {from}…</p>;

  const waiting = rows.filter((r) => r.state === "waiting").length;
  const checks = rows.filter((r) => r.state === "check").length;
  const missing = rows.filter(isMissing).length;
  const failed = rows.filter((r) => r.state === "failed").length;
  const chosen = rows.filter((r) => r.use && r.track).map((r) => r.track!);
  const shown = rows.map((r, i) => ({ r, i })).filter(({ r }) => filter === "all" || (filter === "check" ? r.state === "check" : isMissing(r)));

  const save = () => {
    const lib = useLibrary.getState();
    const target = playlists.find((p) => p.id === into);
    let id: string;
    if (target) {
      id = target.id;
      const added = chosen.filter((t) => lib.addToPlaylist(id, t)).length;
      toast(`Added ${songs(added)} to “${target.name}”`);
    } else {
      id = lib.saveAsPlaylist(name, chosen);
      toast(`Saved ${songs(useLibrary.getState().playlists.find((p) => p.id === id)!.tracks.length)} to “${name.trim() || "New playlist"}”`);
    }
    if (keep) download(chosen);
    clearImport();
    go({ name: "local", id });
  };

  return (
    <>
      <section className="import-card">
        <div className="import-top">
          <div>
            <h2>{waiting ? `Finding songs: ${rows.length - waiting} of ${rows.length}` : `Found ${rows.length - missing} of ${rows.length}`}</h2>
            <p className="muted">
              From {from}
              {checks > 0 && ` · ${checks} to check`}
              {missing > 0 && ` · ${missing} not found`}
            </p>
          </div>
          <div className="tabs">
            {busy ? (
              <button className="btn" onClick={stopImport}>Pause</button>
            ) : waiting > 0 ? (
              <button className="btn primary" onClick={() => void searchWaiting()}>Continue</button>
            ) : failed > 0 && (
              <button className="btn" onClick={retryFailed}>Try {songs(failed)} again</button>
            )}
            <button className="btn ghost" onClick={clearImport}>Start over</button>
          </div>
        </div>
        {waiting > 0 && <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={rows.length - waiting}><i style={{ transform: `scaleX(${1 - waiting / rows.length})` }} /></div>}
        {note && <p className="fine">{note}</p>}
        <div className="import-save">
          <select className="select" aria-label="Save to" value={into} onChange={(e) => setInto(e.target.value)}>
            <option value="">New playlist</option>
            {playlists.map((p) => <option key={p.id} value={p.id}>Add to {p.name}</option>)}
          </select>
          {!into && <input className="text-input" value={name} maxLength={100} onChange={(e) => useImport.setState({ name: e.target.value })} aria-label="Playlist name" />}
          <label className="import-keep"><input type="checkbox" className="row-pick" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Download them too</label>
          <button className="btn primary" disabled={!chosen.length || waiting > 0} onClick={save}>Save {songs(chosen.length)}</button>
        </div>
      </section>
      {(checks > 0 || missing > 0) && (
        <div className="tabs">
          {([["all", "All", rows.length], ["check", "To check", checks], ["missing", "Not found", missing]] as const).map(([id, label, n]) => (
            <button key={id} className={`chip ${filter === id ? "on" : ""}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} {n}</button>
          ))}
        </div>
      )}
      <div className="import-rows">
        {!shown.length && <p className="center-msg">Nothing left here.</p>}
        {shown.map(({ r, i }) => <ImportRow key={i} r={r} i={i} open={open === i} setOpen={setOpen} />)}
      </div>
    </>
  );
}

const SAID: Record<Row["state"], string> = { waiting: "Waiting", found: "", check: "Is this right?", missing: "Not found", failed: "Search didn't work" };

// memo: a long list would otherwise draw every row again for each song found.
const ImportRow = memo(function ImportRow({ r, i, open, setOpen }: { r: Row; i: number; open: boolean; setOpen: (i: number | null) => void }) {
  const asked = [r.want.title, r.want.artist].filter(Boolean).join(" · ");
  return (
    <div className={`import-row ${r.state} ${r.track && !r.use ? "off" : ""}`}>
      <div className="import-line">
        <input type="checkbox" className="row-pick" aria-label={`Import ${r.want.title}`} disabled={!r.track} checked={r.use} onChange={(e) => setRow(i, { use: e.target.checked })} />
        <Art src={r.track?.thumb} className="t-art" />
        <div className="t-text">
          <div className="t-title" title={r.track?.title ?? r.want.title}>{r.track?.title ?? r.want.title}</div>
          <div className="t-artists">{r.track ? names(r.track) : r.want.artist}</div>
        </div>
        <div className="import-asked" title={asked}>{r.state === "check" ? `You asked for: ${asked}` : ""}</div>
        <span className="import-said">{SAID[r.state]}</span>
        {r.state === "check" && <button className="btn sm" onClick={() => setRow(i, { state: "found", use: true })}>Yes</button>}
        {r.state !== "waiting" && <button className="btn sm ghost" aria-expanded={open} onClick={() => setOpen(open ? null : i)}>{r.track ? "Change" : "Search"}</button>}
      </div>
      {open && <Chooser r={r} pick={(t) => (setRow(i, { track: t, use: true, state: "found" }), setOpen(null))} />}
    </div>
  );
});

/** Other matches for one song, with a search of your own. */
function Chooser({ r, pick }: { r: Row; pick: (t: Track) => void }) {
  const [q, setQ] = useState(`${r.want.title} ${r.want.artist}`.trim());
  const [list, setList] = useState(r.options);
  const [busy, setBusy] = useState(false);
  const search = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      setList((await findSong({ title: text, artist: "" })).options);
    } catch {
      toast("Search didn't work. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!r.options.length) void search(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="import-choose">
      <form className="tabs" onSubmit={(e) => (e.preventDefault(), void search(q))}>
        <input className="text-input" type="search" aria-label="Search for this song" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
      </form>
      {!list.length && !busy && <p className="muted">No songs found. Try other words.</p>}
      {list.map((t) => (
        <div key={t.id} className={`import-option ${t.id === r.track?.id ? "on" : ""}`}>
          <Art src={t.thumb} className="t-art" />
          <div className="t-text">
            <div className="t-title">{t.title}</div>
            <div className="t-artists">{names(t)}{t.album ? ` · ${t.album.name}` : ""}</div>
          </div>
          <span className="t-dur">{time(t.duration)}</span>
          <button className="btn sm ghost" onClick={() => usePlayer.getState().playTrack(t)}>Listen</button>
          <button className="btn sm" disabled={t.id === r.track?.id} onClick={() => pick(t)}>{t.id === r.track?.id ? "Chosen" : "Use this"}</button>
        </div>
      ))}
    </div>
  );
}
