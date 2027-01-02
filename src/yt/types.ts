// Plain shapes the screens use. The YouTube library's own classes are big and
// change between versions, so music.ts converts them into these once, in one place.

export type ArtistRef = { name: string; id?: string };

export type Track = {
  id: string; // YouTube video id (11 characters), or "lf…" for a file on this PC
  title: string;
  artists: ArtistRef[];
  album?: { id?: string; name: string };
  duration?: number; // seconds
  thumb?: string;
};

export type CardKind = "album" | "playlist" | "artist" | "song" | "video";

export type Card = {
  kind: CardKind;
  id: string;
  title: string;
  subtitle: string;
  thumb?: string;
  track?: Track; // set for song and video cards, so they can play directly
};

export type Shelf = { title: string; cards: Card[]; tracks: Track[] };

export type Collection = {
  kind: "album" | "playlist";
  id: string;
  title: string;
  subtitle: string;
  artists: ArtistRef[];
  thumb?: string;
  description?: string;
  tracks: Track[];
  /** An album as the list of its songs: the one name of it that other apps know too. */
  list?: string;
  /** An album's other versions, and more like it. */
  shelves?: Shelf[];
};

export type ArtistPage = {
  id: string;
  name: string;
  thumb?: string;
  description?: string;
  topSongs: Track[];
  /** The list with all their songs. */
  songsId?: string;
  /** "2.6B plays", by song id. */
  counts?: Record<string, string>;
  shelves: Shelf[];
};

export type SearchResults = {
  top: Track[]; // the best of all kinds of songs and videos
  lead?: Card; // the one YouTube Music is surest about, when that's not a song
  songs: Track[];
  videos: Track[];
  albums: Card[];
  artists: Card[];
  playlists: Card[];
  missing: boolean; // a part of it didn't load
};

export type AudioSource = {
  url: string;
  mime: string;
  length: number;
  userAgent: string;
  client: string; // which YouTube app client gave the link
};

export const artistNames = (t: { artists: ArtistRef[] }) =>
  t.artists.map((a) => a.name).join(", ");
