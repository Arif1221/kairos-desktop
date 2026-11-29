DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE likes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  duration_sec INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE playlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE playlist_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  playlist_id INTEGER NOT NULL,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  duration_sec INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  duration_sec INTEGER,
  played_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE saved (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  browse_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
