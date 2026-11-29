⚠️ Unfinished future product — work in progress, not ready for use.

# Kairos Desktop — YouTube Music Desktop

A standalone, logged-out YouTube Music desktop client, wearing the Kairos design.

No Google account, no sign-in, no cookies. The catalogue comes from YouTube's
anonymous InnerTube API (the same endpoints music.youtube.com serves to
logged-out visitors), and songs play through a server-side audio proxy — the
serverless function resolves each track anonymously and streams the audio
through to the browser same-origin, so playback doesn't depend on the YouTube
embed player or on IP-bound stream URLs.

This is the Vercel-deployable port of the app. It was originally built as a
Muse Spaces app; that version's `@hatch/space-sdk` dependency is a local
Muse runtime package and cannot install on Vercel, so this tree replaces it
with plain Vite + React and Vercel Serverless Functions. The client code
(`src/`) is the same app — Kairos Look system, 19 scenic seekbar scenes,
six presets, Light / Dark / Pure-black themes.

## Features

- **Home / Search / Library** — real YouTube Music shelves and search, with
  Songs / Videos / Albums / Artists / Playlists filters and a Top result;
  artist, album and playlist pages; mood quick-picks; play-any-link.
- **Full player** — desktop app shell (pinned sidebar and toolbar, only the
  content pane scrolls, persistent bottom player bar) and a Tidal / YouTube
  Music-style full-screen stage with Video / Artwork toggle, Up Next,
  synced lyrics (LRCLIB, tap-to-seek) and an About rail.
- **Radio queue** — playing one track seeds a radio queue from YouTube's own
  Up Next, so music continues past the results.
- **Kairos design** — warm cream / dark / pure-black themes, Kairos rose
  accent that follows the playing artwork, self-hosted Urbanist / Inter /
  Outfit / Manrope / Rubik / Plus Jakarta fonts, dot-grid backdrop tinted by
  the cover, frosted chrome, and the Kairos Look system: six one-tap presets
  (Sakura, Aurora, Night Drive, Forest, Ocean, Space) and all 19 scenic
  seekbar scenes with live previews, motion, colour-sync, knob and transport
  shapes — all on the Look page, applying instantly.
- **Local library only** — likes, playlists, saved albums/artists and
  history live in the browser's localStorage; nothing leaves the machine.

## Playback

Songs play through `api/stream.ts`: the function resolves the track's
stream anonymously via InnerTube (ANDROID / IOS player endpoints,
preferring the uncapped progressive itag 18 format), then streams the
bytes through to the browser with the browser's Range header passed
straight to googlevideo — nothing is downloaded in full and nothing is
stored. First play takes a few seconds while the stream is resolved;
seeking sends a new Range request. The YouTube embed remains only as
the full player's optional Video view, and any video failure falls
back to the song's audio.

Note: the design follows the ytmdesktop2 pattern (a YouTube Music
desktop client), but music.youtube.com sends `X-Frame-Options:
SAMEORIGIN`, so it cannot be framed in a plain browser page — only
Electron can strip that header. The audio-proxy path gets the same
result (the whole catalogue plays, logged-out) through a route a web
page is allowed.

## Running it

```sh
npm install
npm run dev      # local dev server (Vite + /api via `vercel dev`)
npm run build    # production build (tsc + Vite) -> dist/
```

For local API development, use the Vercel CLI (`vercel dev`), which
serves the `api/` functions alongside the Vite app.

## Deploying on Vercel

Import this repo in Vercel (framework: Vite — `vercel.json` already
sets `buildCommand: npm run build`, `outputDirectory: dist`). No
environment variables are needed. The `api/` directory is deployed as
Node Serverless Functions automatically.

## Stack

- React 19 + TypeScript + Tailwind CSS 4 + Vite (client, `src/`)
- Vercel Serverless Functions, Node runtime (`api/`)
- Anonymous InnerTube catalogue + LRCLIB lyrics + server-side audio proxy
- localStorage library (no database)
