# Time Log — context for Claude Code

A dead-simple, terminal-styled personal time log. Tap an hour (or
stretch a range), pick a category, add a note. It runs in two
places from one codebase:

- **Muse Space** (production): `server/src/actions.ts` is the
  backend, data in the Space's `app.db`, client built by
  `client/build.mjs` through the `@hatch/space-sdk` build helper.
- **Local / own website**: `local/server.ts` (Bun + `bun:sqlite`)
  serves the bundle built by `local/build-client.mjs` and answers
  the same `POST /actions` RPC. See README.md for run/deploy
  instructions and the SDK-tarball caveat.

`README.md` covers architecture, data model, and how to decouple
from the SDK. This file is the invariants — the things that look
arbitrary but were each asked for specifically. Don't "fix" them.

## Commands

```sh
bun install                  # needs vendor/space-sdk.tgz first (README §2)
bun run dev                  # build client + serve on :3000 (127.0.0.1)
bun run start                # serve existing client/dist
bun run build:client:local   # standalone client build
bun run typecheck            # client + server + local, strict
```

There are no tests. Verify changes with `bun run typecheck` and
by running `bun run dev` and exercising the UI / `POST /actions`.

## Hard rules

- **Actions exist twice.** `server/src/actions.ts` (Muse) and
  `local/server.ts` (local) implement the same contract:
  `listEntries`, `setSlots`, `addEntry`, `updateEntry`,
  `deleteEntry`, `listCategoryColors`, `setCategoryColor`,
  `listCategoryState`, `addCategory`, `deleteCategory`. Change
  one, change the other, same shapes, same validation limits
  (category ≤ 40 chars, note ≤ 200, minutes 1–1440, slots 0–23).
- **Shared constants live in `server/src/categories.ts`** —
  default categories and the ten color swatches, imported by
  client, server, and local server. It must stay dependency-free
  (the local server imports it where the SDK may not exist).
- **Schema changes**: new file in `drizzle/` (never edit an
  applied migration) + `server/src/schema.ts` + the
  `CREATE TABLE IF NOT EXISTS` block in `local/server.ts`.
- **Dates are local `YYYY-MM-DD` strings, slots are hours 0–23.**
  No timezone conversion, no UTC dates. `parseDate` appends
  `T00:00:00` on purpose.
- **Category identity is case-insensitive**; the first-seen
  spelling wins so colors and logged hours keep lining up.
  Deleting a type only hides it (`category_state.hidden`) — its
  hours stay, and re-adding the name restores it.

## Design invariants (all deliberate)

- **One font, one size, one weight.** Pixel Code (embedded woff2
  in `client/src/assets/fonts/`, OFL) at 14px/22px for every line
  of text; the header block is 17px. Hierarchy comes from syntax
  color and real italics only — no bold, no size scale (theme.css
  pins every `--text-*` step to 14px). Don't add headings sizes,
  font weights, or a second font.
- **Terminal listing aesthetic.** Solid black panel over the
  animated pixel night-sky gif (`assets/background.gif`,
  pixelated scaling). Square corners everywhere (`border-radius:
  0 !important`). VS Code syntax colors as CSS vars in theme.css
  (`--syn-purple` keywords/italics, `--syn-yellow` times/flags,
  `--syn-green` strings, `--red` errors, `--accent` blue
  selection). Category color goes on box borders and stats bars,
  never on label text.
- **No instruction/explanation copy in the UI.** No hints, no
  "tap to…" lines, no empty-state essays. Labels are terse
  terminal syntax: `$ fill 4p`, `[select category]`, `[erase]`,
  `$ stats --Dec 23–26 [month]`.
- **Stats flag format**: the selection itself is the flag, one
  line always — `$ stats --month` (month name at right) with no
  selection, `$ stats --Dec 26 [month]` for one day,
  `$ stats --Dec 23–26 [month]` for a range. Never
  `--range`, never `Dec 23–Dec 23`.
- **A day is a 1-day range.** Calendar selection is one
  abstraction (`{start, end} | null`, null = month) driving both
  the highlight and the stats. The selection outline is one
  continuous 3px perimeter around the whole swath (per-cell edge
  bands only where the neighbor isn't selected), never a box per
  cell. Month view shows no selection box by default; today is a
  small blue dot right of its number, nothing more.
- **Day view blocks**: a continuous marked stretch (same category
  + note) is one box; empty hours are thin slivers. Selection
  snaps to block bounds — part of a block can never be selected
  or overwritten. The picker opens compact (selection, note,
  `[select category]`); the category list only drops down on
  request.
- **Calendar gestures**: tap = select day/range stats,
  double-tap = open day, drag = select range (live highlight,
  `touch-action: pan-y` so vertical swipes still scroll;
  shift-click extends for mouse/keyboard). Pointer handling is
  on the grid, not the buttons — pointer capture retargets
  clicks, so don't move it.
- **Stats bars** are tqdm-style text (`▉▉▌------` between pipes),
  sized to the measured container width in character cells.
  Pixel Code has no `█`; partials step in sixths. Keep bars as
  text, not divs/SVG.

## Code map

- `client/src/App.tsx` — all app state: view, day cursor, hour
  selection + block snapping, picker, optimistic `setSlots`.
- `client/src/components/CalendarView.tsx` — month grid, drag
  selection, stats aggregation + bar layout.
- `client/src/components/{Header,HourList,SlotPicker,SettingsView,PixelSpaceBackground}.tsx`
  — presentational, except SettingsView's own mutations.
- `client/src/lib/time.ts` — date/hour formatting, category
  default colors (Antigravity palette; custom types hash into
  it), tqdm bar rendering.
- `client/src/api.ts` — typed RPC client; `Actions` type imported
  type-only from the server. Keep it that way (no server code in
  the client bundle).
- `server/src/{actions,schema,categories}.ts` — Muse backend.
- `local/{server.ts,build-client.mjs}` — standalone runtime.
- `DATA-PLAN.md` — provenance of the gif, font, and palette.
- `space.json` — Muse Space metadata; irrelevant
  outside Muse, harmless to keep.

## Gotchas

- `@hatch/space-sdk` is not on npm (README §2). In the exported
  source its `package.json` line points at a Muse-internal path;
  locally it must point at `vendor/space-sdk.tgz`.
- The local server binds `127.0.0.1` and has **no auth** — don't
  expose it without putting auth in front (README, "Spin it up
  as a little website").
- `bun.lock` from the Muse environment contains machine-local
  paths; delete and regenerate it locally.
- Optimistic updates in App/SettingsView roll back on error and
  surface the server's `message` — keep new mutations on that
  pattern.
