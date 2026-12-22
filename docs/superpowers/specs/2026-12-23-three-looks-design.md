# Three looks with a blurred cover background

Status: waiting for approval.

## Why
The owner dislikes the overall look: pills everywhere, a beige haze, text sizes that jump, empty space, doubled controls.
They were shown three directions (Studio, Gallery, Sleeve) and asked for all three, with a blurred background.

## Goals
- Settings > Look offers Studio, Gallery and Sleeve. Switching is instant and doesn't interrupt the music.
- The playing cover, blurred, sits behind every page in every look.
- Every page and existing feature works in every look.
- As smooth as after the lag fix (about 140 fps in the same Edge test).

## Non-goals
New features, changes to playback, search or downloads, or a native rewrite.

## Must not happen
Constantly moving backgrounds, unreadable text over a bright cover, or two sets of player controls on screen.

## The looks
- Studio: sidebar, song lists, slim bottom bar, 4px corners. Starts dark.
- Gallery: menu along the top, large square covers, bottom bar with a thin progress line. Starts light.
- Sleeve (default): the playing album and its controls fill the left third in the cover's colour; pages, lyrics, Up next
  and video open on the right. No bottom bar and no separate full player. At 1100px and below it becomes a bottom bar.
- Studio and Gallery keep the full player, opened from the bar. The bar hides while it is open.

## Blurred background
- The cover is shrunk to a tiny image, blurred once per song and stretched over the window. No live CSS blur, no animation.
- A tint of the theme's background goes on top so text keeps at least 4.5:1 contrast on any cover.
- The existing Soft / Strong / Off setting controls it. With nothing playing, the background is plain.

## Approaches
1. One set of page components, with each look as layout and style rules, plus a small amount of layout code for
   Gallery's menu and Sleeve's panel. Chosen: features stay in one place.
2. Separate screens per look. More freedom, but every later change has to be made three times.
3. Colours only on today's layout. Quick, but it leaves the layout the owner dislikes.

## Our calls (not asked for by the owner)
- The looks replace the templates Kairos, Meadow, Midnight and Mono. Saved choices of those move to Sleeve.
- Picking a look sets its starting theme; Light, Dark and Pure black can still be chosen in any look.
- Seek bar scenes stay available in the full player and Sleeve; Classic becomes the default for new installs.

## Done when
Home, search, album, artist, library, downloads, settings, lyrics, Up next and video are checked in all three looks,
light and dark, at 1536px and 1000px wide; the type check and build pass; the frame rate is measured again.

## Changes made while building (from feedback)

- The player (full player, Sleeve's panel, bottom bar) always uses the blurred cover with white text, in light and dark themes.
- The cover is blurred lightly, so the artwork can still be made out. The tint over it is worked out per cover to keep text readable.
- Lyrics tools are behind "Lyrics options"; radio and copy link are in the player's "More" menu.
- The full player keeps the cover beside the lyrics at every window size.
