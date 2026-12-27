# Data Plan

No external data sources: the artifact is populated by user input and its own actions. If that changes, finalize the plan again with a `data_plan` object carrying the `markdown` body.

## Background gif

The full-screen backdrop is the animated pixel night-sky gif the user
picked from https://imgur.com/gallery/c-ObamWNY (direct file
https://i.imgur.com/mgYHxgT.gif , 540×405). At the user's request
(2026-12-26: "Add the gift in hr background tot he main app") the file
was copied into `client/src/assets/background.gif` and rendered
full-screen with pixelated scaling behind the solid black panel by
`PixelSpaceBackground.tsx`, replacing the hand-drawn SVG nebula.

## Font asset

The reference screenshot's font is PixelCode (Pixel Code) by qwerasd205,
SIL OFL 1.1, from https://github.com/qwerasd205/PixelCode . With the
user's explicit approval (2026-12-26: "Yes, copy the PixelCode font
files in"), `dist/woff2/PixelCode.woff2` (regular 400) and
`dist/woff2/PixelCode-Italic.woff2` (italic 400) were copied into
`client/src/assets/fonts/`, along with the repo's `LICENSE` as
`LICENSE-PixelCode.txt`, and embedded via `@font-face` in
`client/src/theme.css`. It replaces Victor Mono everywhere; the unified
one-size/one-weight listing system is unchanged.

## Category colors

At the user's request (2026-12-26: "Make the colors go the activity be
from antigravity color scheme UI and also add exercise"), category
colors in `client/src/lib/time.ts` use the Google Antigravity brand
scheme: blue `#3186FF`, green `#08B962`, red `#F94543`, and yellow
`#FABC12` as reported for the Antigravity brand mark at
https://www.cubic.dev/pr/manaflow-ai/cmux/pull/81247?utm_source=github ,
plus purple `#a259ff` and pink `#ff5fa2` picked from the mark's
blue→purple→pink→orange gradient for Sleep and Social. "Exercise"
joined the default categories in green.
