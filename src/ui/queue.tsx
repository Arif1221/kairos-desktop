// Up next: what plays after this song, and tools to change it.

import { useEffect, useRef } from "react";
import { usePlayer } from "../player/store";
import { toggle } from "../player/engine";
import { useLibrary } from "../library/store";
import { time, totalTime } from "../lib/format";
import { toast } from "./toast";
import { Art, askText, Grip, trackMenu, useMenu } from "./common";
import { useReorder } from "./reorder";
import { IClose } from "./icons";

export function QueueView() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const radio = usePlayer((s) => s.radio);
  const { playAt, removeAt, moveInQueue, setUpcoming, patch } = usePlayer.getState();
  const showMenu = useMenu((s) => s.show);
  const { handle, mark } = useReorder(moveInQueue);
  const curRef = useRef<HTMLDivElement>(null);
  // Braces matter: newer Chromium returns a Promise here, and React would call it as the cleanup.
  useEffect(() => {
    curRef.current?.scrollIntoView({ block: "start" });
  }, []);
  const after = queue.slice(index + 1);
  const change = (tracks: typeof queue, said: string) => {
    const playing = queue[index]?.id;
    setUpcoming(tracks);
    toast(said, {
      label: "Undo",
      run: () => usePlayer.getState().queue[usePlayer.getState().index]?.id === playing && setUpcoming(after),
    });
  };
  return (
    <>
      <div className="queue-tools">
        <span className="muted">{after.length ? `${after.length === 1 ? "1 song" : `${after.length} songs`} left · ${totalTime(after.map((t) => t.duration))}` : "Nothing after this song"}</span>
        <button className="pill sm" disabled={after.length < 2} onClick={() => change([...after].sort(() => Math.random() - 0.5), "Mixed up what's next")}>Shuffle</button>
        <button className="pill sm" disabled={!after.length} onClick={() => change([], "Cleared what's next")}>Clear</button>
        <button
          className="pill sm"
          onClick={async () => {
            const name = await askText("Save the queue", "My queue", "Save");
            if (name != null) {
              useLibrary.getState().saveAsPlaylist(name, queue);
              toast(`Saved as ${name || "New playlist"}`);
            }
          }}
        >
          Save as playlist
        </button>
        <button className={`pill sm ${radio ? "on" : ""}`} aria-pressed={radio} title="Add similar songs as you listen" onClick={() => patch({ radio: !radio })}>Radio</button>
      </div>
      <div className="queue" data-list>
        {queue.map((t, i) => (
          <div
            key={`${t.id}-${i}`}
            data-row={i}
            ref={i === index ? curRef : undefined}
            className={`qrow ${i === index ? "current" : ""} ${i < index ? "past" : ""} ${mark(i)}`}
            onDoubleClick={() => playAt(i)}
            onContextMenu={(e) =>
              showMenu(e, trackMenu(t, i === index ? [] : ["sep", { label: "Remove from queue", danger: true, onClick: () => removeAt(i) }]))
            }
          >
            <button className="qrow-play" onClick={() => (i === index ? toggle() : playAt(i))} title="Play">
              <Art src={t.thumb} />
            </button>
            <div className="t-text">
              <div className="t-title">{t.title}</div>
              <div className="t-artists">{t.artists.map((a) => a.name).join(", ")}</div>
            </div>
            <span className="t-dur">{time(t.duration)}</span>
            <span className="qrow-tools">
              {i !== index && <button className="icon-btn" title="Remove from queue" onClick={() => removeAt(i)}><IClose size={16} /></button>}
              <Grip {...handle(i)} />
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
