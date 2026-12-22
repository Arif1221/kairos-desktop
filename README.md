⚠️ Work in progress: a fresh start (Dec 2026), not released yet.

# Kairos Music for Windows

Kairos Music as a desktop app: search YouTube Music, play albums, artists and
playlists, follow time-synced lyrics, and keep your own liked songs and
playlists. No Google account, no ads, no server.

It works like the Android app: everything is fetched **from your own PC**, so
there's no web server for YouTube to block and no bandwidth bill.

## How it works

```
React screens (src/)                     Rust (src-tauri/)
──────────────────────                   ─────────────────────────────
youtubei.js ── fetch() ────────────────▶ HTTP plugin ──▶ music.youtube.com
  search, home, albums, artists,           (no CORS rules in Rust)
  playlists, Up next, audio link
                                          stream.rs
<audio src="stream://localhost/<id>"> ─▶ fetches the audio link in
                                          1 MB byte ranges ──▶ googlevideo.com
```

- **Catalogue:** [youtubei.js](https://github.com/LuanRT/YouTube.js) talks to
  YouTube Music's own API. A webview isn't allowed to call youtube.com
  directly (CORS), so its requests are sent by Rust through Tauri's HTTP plugin.
- **Audio:** the link comes from one of YouTube's app clients (`AUDIO_CLIENTS`
  in `src/yt/music.ts`: visionOS, then iOS, then Android VR), which give
  ready-to-use links. Those links only work with the same User-Agent, which
  `<audio>` can't set, so `src-tauri/src/stream.rs` fetches the bytes and hands
  them to `<audio>`. Before playing, Rust checks YouTube will serve the whole
  file; if a client is refused, before or during playback, the app moves to the
  next client and carries on from the same second. Seeking works through HTTP
  Range requests. While `npm run tauri dev` runs, the terminal shows each
  request as `[stream] <id>: …`.
- **Lyrics:** time-synced from [LRCLIB](https://lrclib.net), plain lyrics from
  YouTube Music when LRCLIB has none.
- **Your library:** liked songs, playlists, history and the queue are kept in
  the app's local storage on your PC.

## Features

- Home, search (songs, videos, albums, artists, playlists), album, artist and
  playlist pages
- Player bar, full-screen Now Playing with synced lyrics (click a line to jump)
  and the Up next queue
- Radio: playing one song keeps adding similar songs
- Shuffle, repeat (all / one), queue editing, play next, add to queue
- Liked songs, your own playlists, recently played
- Accent colour taken from the album art, blurred cover background,
  Dark / Light / Pure black themes
- Keyboard shortcuts (Space, ←/→, Shift+←/→, ↑/↓, M, L, Ctrl+K, Esc),
  mouse back/forward buttons, and Windows media keys / volume flyout

## Run it on Windows

One-time setup (about 15 minutes):

1. Install [Node.js 22 LTS](https://nodejs.org).
2. Install Rust with [rustup](https://rustup.rs) (choose the default
   `x86_64-pc-windows-msvc` toolchain).
3. Install **Microsoft C++ Build Tools** with the "Desktop development with
   C++" workload (rustup offers this if it's missing).
4. WebView2 is already part of Windows 10 and 11.

Then, in this folder:

```sh
npm install
npm run tauri dev      # opens the app with live reload
npm run tauri build    # makes the installer in src-tauri/target/release/bundle/nsis/
```

If the first run says ``linker `link.exe` not found``, the C++ Build Tools
(step 3) are missing; install them, then open a new terminal.

No PC setup? The **Windows build** workflow (Actions tab → Run workflow) builds
the installer on GitHub and attaches it to the run.

## Releasing

Releases are automatic. On every push to `main`, the **Release** workflow
checks the version in `package.json`; if there's no GitHub release for it yet,
it builds the Windows installer and publishes release `v<version>` with notes
made from the commits. To cut a release:

```sh
npm version 0.2.0 --no-git-tag-version   # the app version comes from package.json
git commit -am "Kairos Music 0.2.0"
git push                                  # to main
```

The app finds the new release by itself and offers **Update now**: it downloads the
installer, checks it against the SHA-256 GitHub publishes for the file, and runs it.
Keep the installer's name ending in `-setup.exe`, or the app won't find it.

Pushes that keep the same version don't release anything. The installer is
not code-signed yet, so Windows SmartScreen shows "Unknown publisher" on
first install (More info → Run anyway).

## No web deploy

This is a desktop app, so nothing is deployed to the web. `vercel.json` turns
off Vercel's automatic deployments for every branch, in case the repo is still
linked to a Vercel project from the old web version.

## Project layout

| Path | What it does |
|---|---|
| `src/yt/music.ts` | All YouTube Music calls, converted into simple types (`src/yt/types.ts`) |
| `src/yt/client.ts` | Creates the shared youtubei.js session |
| `src/lib/http.ts` | `fetch()` that goes through Rust |
| `src/player/store.ts` | Queue, shuffle, repeat, volume (zustand) |
| `src/player/engine.ts` | The `<audio>` element, link refresh, radio, media keys |
| `src/lib/lyrics.ts` | LRCLIB lookup and the LRC parser |
| `src/theme/accent.ts` | Accent colour from album art |
| `src/ui/` | Screens and components |
| `src-tauri/src/stream.rs` | The `stream://` audio protocol |

## Known risks

- **YouTube changes things.** In Aug 2026 YouTube started cutting off
  `ANDROID_VR` links after the first few MB, which is why the app now tries
  several clients. If audio stops for every song, update `AUDIO_CLIENTS` in
  `src/yt/music.ts`. Keep `youtubei.js`
  up to date (`npm update youtubei.js`).
- **"Confirm you're not a bot".** YouTube sometimes asks this of an internet
  connection (mostly servers and VPNs). Home connections rarely see it; the
  app shows a clear message and doesn't skip through your queue.
- This app uses YouTube's unofficial API. Keep it for personal use.

## Stack

Tauri 2 · Rust · React 19 · TypeScript · Vite · zustand · youtubei.js

## Developer

Made by **SK Arif Hossain**: design, code and releases.
[Instagram](https://www.instagram.com/seeking.starlight) · [GitHub](https://github.com/Arif1221) · [LinkedIn](https://www.linkedin.com/in/skarifhossain-it)

## License

GPL-3.0, like the other Kairos apps.
