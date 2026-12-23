# Taskbar buttons, desktop widget, richer background and anime pets

Status: approved in chat on 23 Dec 2026, built the same day.

## What was asked
A new icon, no scroll lag, a better background, anime characters instead of animals (keep the cat and the ghost),
more fun with pets, a desktop widget, and music controls in the taskbar preview.

## Decisions
- **Scroll lag**: Chromium repaints every row of a list on each scroll step. Lists over 80 rows now draw only the
  rows near the screen (`ui/rows.ts`), and rows ask for 120px covers.
- **Background**: the picture is darkened or lightened by its amount of light, keeping its hue, so far less grey has
  to go over it (`regrade` in `theme/accent.ts`). Still, no motion. Text keeps at least 7:1 on every cover.
- **Taskbar**: Windows' own thumbnail toolbar, in Rust (`taskbar.rs`). The page does the actual play, pause and skip.
- **Widget**: a second window with its own small page (`widget.html`). It must never import the player or library
  stores: they would play sound twice and overwrite each other's saves. The two talk through events (`widget/messages.ts`).
- **Pets**: drawn as SVG in one file, all with the same class names, so every movement works for each. The first
  chibi version looked like cartoon stickers to the owner; the second has anime proportions, line art and cel shading.

- **Measured on the owner's PC** (144 Hz, 125% scaling, Intel graphics), because a 60 Hz test hid the lag. Below 150%
  scaling Chromium redraws a see-through scroller on every step unless it has `will-change: transform`: Home went from
  119 to 143 frames a second. Keep that rule on any new scroller that lies over the cover.
- **Pet movement**: jointed figures (`petArt.tsx`), one layer per joint, going from pose to pose on each beat
  (`petMoves.ts`). Animating parts inside one SVG redraws all of it every frame.

## Approaches not taken
- Windows 11's Widgets board: needs a packaged Store-style app and only shows fixed card layouts.
- Animated or live-blurred background: it brings the lag back.
- Bitmap character art: larger, and arms, eyes and mouth couldn't move on their own.
