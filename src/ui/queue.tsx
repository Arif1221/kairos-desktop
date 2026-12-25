// Up next: what plays after this song, and tools to change it.

import { usePlayer } from "../player/store";
import { toggle } from "../player/engine";
import { useLibrary } from "../library/store";
import { time, totalTime } from "../lib/format";
import { toast } from "./toast";
import { Art, askText, Grip, trackMenu, useMenu } from "./common";
import { useReorder } from "./reorder";
import { useRows } from "./rows";
import { QueueEnd } from "./states";
import { IClose, IPlus, IRadio, IShuffle, ITrash } from "./icons";

export function QueueView() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const radio = usePlayer((s) => s.radio);
  const { playAt, removeAt, moveInQueue, setUpcoming } = usePlayer.getState();
  const showMenu = useMenu((s) => s.show);
  const { handle, mark, held } = useReorder(moveInQueue);
  const rows = useRows(queue.length, held, index); // opens at the playing song
  const after = queue.slice(index + 1);
  const change = (tracks: typeof queue, said: string) => {
    const playing = queue[index]?.id;
    setUpcoming(tracks);
    toast(said, {
      label: "Undo",
      run: () => usePlayer.getState().queue[usePlayer.getState().index]?.id === playing && setUpcoming(after),
    });
  };
  const save = async () => {
    const name = await askText("Save the queue", "My queue", "Save");
    if (name == null) return;
    useLibrary.getState().saveAsPlaylist(name, queue);
    toast(`Saved as ${name || "New playlist"}`);
  };
  return (
    <>
      <div className="queue-tools">
        <span className="muted">{after.length ? `${after.length === 1 ? "1 song" : `${after.length} songs`} left · ${totalTime(after.map((t) => t.duration))}` : "Last song"}</span>
        <button className={`icon-btn ${radio ? "on" : ""}`} title="Add similar songs as you listen" aria-label="Add similar songs as you listen" aria-pressed={radio} onClick={() => (usePlayer.getState().patch({ radio: !radio }), toast(radio ? "No more similar songs" : "Similar songs will follow"))}><IRadio size={19} /></button>
        {after.length > 1 && <button className="icon-btn" title="Shuffle what's next" aria-label="Shuffle what's next" onClick={() => change([...after].sort(() => Math.random() - 0.5), "Mixed up what's next")}><IShuffle size={18} /></button>}
        <button className="icon-btn" title="Save as playlist" aria-label="Save as playlist" onClick={() => void save()}><IPlus size={20} /></button>
        {after.length > 0 && <button className="icon-btn" title="Clear what's next" aria-label="Clear what's next" onClick={() => change([], "Cleared what's next")}><ITrash size={18} /></button>}
      </div>
      <div className="queue">
        <div data-list data-long={rows.long || undefined} ref={rows.ref} style={rows.style}>
        {queue.slice(rows.from, rows.to).map((t, n) => ({ t, i: rows.from + n })).map(({ t, i }) => (
          <div
            key={`${t.id}-${i}`}
            data-row={i}
            className={`qrow ${i === index ? "current" : ""} ${i < index ? "past" : ""} ${mark(i)}`}
            onDoubleClick={() => playAt(i)}
            onContextMenu={(e) =>
              showMenu(e, trackMenu(t, i === index ? [] : ["sep", { label: "Remove from queue", danger: true, onClick: () => removeAt(i) }]))
            }
          >
            <button className="qrow-play" onClick={() => (i === index ? toggle() : playAt(i))} title="Play">
              <Art small src={t.thumb} />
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
        <QueueEnd />
      </div>
    </>
  );
}
