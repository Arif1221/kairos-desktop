# Kairos Desktop — YouTube Music Desktop

A standalone, logged-out YouTube Music desktop client, wearing the Kairos design.

No Google account, no sign-in, no cookies. The catalogue comes from YouTube's
anonymous InnerTube API (the same endpoints music.youtube.com serves to
logged-out visitors), and songs play through a server-side audio proxy — the
server resolves each track anonymously, downloads the audio itself, and the
browser plays a same-origin stream, so playback doesn't depend on the YouTube
embed player or on IP-bound stream URLs.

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
  history live in the app's own database; nothing leaves the machine.

## Playback

Songs are played from a server-side audio proxy (`server/src/actions.ts`):
the server resolves the track's stream anonymously via InnerTube, downloads
the uncapped progressive audio itself (parallel Range chunks, retries, cached
as blobs for the newest 48 tracks), and serves it same-origin. First play
takes a few seconds ("Fetching the audio"); replays are instant. The YouTube
embed remains only as the full player's optional Video view, and any video
failure falls back to the song's audio.

Note: the design follows the ytmdesktop2 pattern (a YouTube Music desktop
client), but music.youtube.com sends `X-Frame-Options: SAMEORIGIN`, so it
cannot be framed in a plain browser page — only Electron can strip that
header. The audio-proxy path gets the same result (the whole catalogue
plays, logged-out) through a route a web page is allowed.

## Running it

This source is the Muse Spaces (TypeScript) app as built — `bun` based:

```sh
bun install
bun run build
```

`package.json` references `@hatch/space-sdk` from the local Muse runtime
(`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`); the server
actions, drizzle migrations (`drizzle/`) and the `space.json` runtime manifest
are part of that hosting. Outside the Muse runtime, the client (`client/src/`)
and the InnerTube / audio-proxy logic in `server/src/actions.ts` are the
portable core.

## Stack

- React 19 + TypeScript + Tailwind CSS 4 (client, `client/src/`)
- Bun server actions + Drizzle (`server/src/`, `drizzle/`)
- Anonymous InnerTube catalogue + LRCLIB lyrics + server-side audio proxy
