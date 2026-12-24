// Which of your playlists the music comes from, so the side menu can show it.

import { create } from "zustand";
import { usePlayer } from "../player/store";
import { useLibrary } from "./store";

export const useNowFrom = create<{ id: string | null }>(() => ({ id: null }));

usePlayer.subscribe((now, old) => {
  if (now.seq === old.seq) return;
  const { playlists, liked } = useLibrary.getState();
  const lists = [...playlists, { id: "liked", tracks: liked }];
  // Playing a playlist hands over its own list, whichever button started it.
  const started = lists.find((p) => p.tracks.length && p.tracks === (now.original ?? now.queue));
  const { id } = useNowFrom.getState();
  if (started) return useNowFrom.setState({ id: started.id });
  if (!id) return;
  // Still the same list while its songs go by. Similar songs after its end, or anything else, are not.
  const song = now.queue[now.index]?.id;
  if (!lists.find((p) => p.id === id)?.tracks.some((t) => t.id === song)) useNowFrom.setState({ id: null });
});
