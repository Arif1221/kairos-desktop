// Drizzle schema for YouTube Music Desktop.
//
// The user's own library only — YouTube catalogue data is fetched live and
// anonymously from the InnerTube API and never stored. Every row here was
// created by the user's own tap (like, save, playlist add, play).

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const likes = sqliteTable("likes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  videoId: text("video_id").notNull().unique(),
  title: text("title").notNull(),
  artist: text("artist").notNull().default(""),
  album: text("album").notNull().default(""),
  thumb: text("thumb").notNull().default(""),
  durationSec: integer("duration_sec"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const playlists = sqliteTable("playlists", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const playlistItems = sqliteTable("playlist_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  playlistId: integer("playlist_id").notNull(),
  videoId: text("video_id").notNull(),
  title: text("title").notNull(),
  artist: text("artist").notNull().default(""),
  album: text("album").notNull().default(""),
  thumb: text("thumb").notNull().default(""),
  durationSec: integer("duration_sec"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const history = sqliteTable("history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  videoId: text("video_id").notNull(),
  title: text("title").notNull(),
  artist: text("artist").notNull().default(""),
  album: text("album").notNull().default(""),
  thumb: text("thumb").notNull().default(""),
  durationSec: integer("duration_sec"),
  playedAt: integer("played_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const saved = sqliteTable("saved", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  browseId: text("browse_id").notNull().unique(),
  kind: text("kind", { enum: ["album", "artist", "playlist"] }).notNull(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  thumb: text("thumb").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
