# Time Log — context for Claude Code

A dead-simple, terminal-styled personal time log. Tap an hour (or
stretch a range), pick a category, add a note. A static Bun + React
site on GitHub Pages (`.github/workflows/pages.yml` deploys every push
to `main`), one account per person: the actions in `shared/actions.ts`
run in the browser against Supabase (`client/src/supabaseStore.ts`),
and row level security keeps each log private. See README.md for
architecture and the data model.

This file is the invariants — the things that look arbitrary but
were each asked for specifically. Don't "fix" them.

## Commands

```sh
bun install
bun run dev         # build + preview on http://localhost:3000
bun run build       # build the static site into client/dist/
bun run typecheck   # strict
bun test            # unit tests
```

Verify changes with `bun run typecheck`, `bun test`, and by running
`bun run dev` and exercising the UI. Tests cover
only the tricky pure logic (`day.ts` blocks and selection, the category
rules in `shared/actions.ts`); skip tests for formatting and visuals.

## Hard rules

- **One backend contract.** Every action lives in
  `shared/actions.ts` as `action(zodSchema, handler)`, written against
  the `Store` interface — never against Supabase directly.
  A store method is one simple read or write; rules go in the action.
- **Category rules live in `shared/categories.ts`** — default
  categories, the ten swatches, default colors, the input limits
  (`CATEGORY_MAX` 40, `NOTE_MAX` 200), and `sameCategory`, used by
  by the UI and the actions. Keep it dependency-free.
- **Schema changes**: a new file in `supabase/migrations/` (never
  edit an applied one), applied with `supabase db push --remote`.
  Every table needs `user_id` and an "own rows" policy.
- **The publishable key in `client/src/supabase.ts` is public by
  design**; row level security is what protects data. Never put the
  secret key or database password in the repo.
- **Dates are local `YYYY-MM-DD` strings, slots are half hours 0–47.**
  No timezone conversion, no UTC dates. `parseDate` appends
  `T00:00:00` on purpose.
- **Category identity is case-insensitive**; the first-seen
  spelling wins so colors and logged hours keep lining up. `setSlots`
  maps a typed name to its existing spelling (`knownSpelling`), and
  logging hours with a deleted type un-deletes it.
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
  terminal syntax: `$ fill 4p`, `[select category]`, `[del]`, `$ stats --Dec 23–26 [total: 9h]`.
- **Header**: title at left with no prefix (`Today Dec 26`,
  `Dec 2026`, `settings`), `[<] [>]` side by side at right; settings
  has no arrows but the same row height.
- **Stats flag format**: the selection itself is the flag, one
  line always, and the total always sits right after it —
  `$ stats --month [total: 21h]` (month name at right) with no
  selection, `$ stats --Dec 26 [total: 4h]` / `--Dec 23–26` with
  `[month]` at right. Rows show only their own hours; the total is
  never repeated per row. Never `--range`, never `Dec 23–Dec 23`.
- **A day is a 1-day range.** Calendar selection is one
  abstraction (`{start, end} | null`, null = month) driving both
  the highlight and the stats. The selection is a blue (`--accent`)
  outline, one continuous 3px perimeter around the whole swath
  (per-cell edge bands only where the neighbor isn't selected),
  never a box per cell, plus blue day numbers — no fill. Month view
  shows no selection by default; today is a small blue dot right of
  its number, nothing more.
- **Day view blocks**: a continuous marked stretch (same category
  + note) is one box; empty hours are thin slivers. Selection
  snaps to block bounds — part of a block can never be selected
  or overwritten. The picker opens compact (selection, note,
  `[select category] [del]`); the category list only drops down on
  request. No save button: the chosen category and note save when the
  picker closes — tap the selection again, Escape, or click anywhere
  outside the picker (tapping another block saves and opens that one) —
  and only if something changed. Ranges: drag across rows (mouse) or
  shift-click. The `[start]–[end]` time buttons each trim their end by
  half an hour (tap again to undo). Enter in the note adds a line.
- **Calendar gestures**: tap = select day/range stats,
  double-tap = open day, drag = select range (live highlight,
  `touch-action: pan-y` so vertical swipes still scroll;
  shift-click extends for mouse/keyboard). Pointer handling is
  on the grid, not the buttons — pointer capture retargets
  clicks, so don't move it.
- **Stats bars** are tqdm-style text (`▉▉▌------` between pipes),
  sized to the measured container width in character cells.
  Pixel Code has no `█`, so a full cell is `▉` and partials
  (`▎▍▌▊`) step in fifths. Keep bars as text, not divs/SVG.
- **Settings**: a type is just its colored label; clicking it opens
  a full-width box in that type's color with the swatches and
  `[delete]` beside them. One open at a time, none by default.
- **Panel** (desktop): drag the header to move it, any edge or
  corner to resize in that direction only; with a set height the
  content stretches to fill. Saved in localStorage.

## Code map

- `client/src/App.tsx` — shell only: view, day/month cursor, clock.
- `client/src/data.ts` — `call(action, args)`, queries, mutations,
  the shared `optimistic()` helper, and sign-in state. All backend and
  cache access goes through here.
- `client/src/css-vars.d.ts` — types for the CSS variables set from
  `style` props (`--hours`, `--header-top`). Add new ones here
  instead of casting.
- `client/src/day.ts` — pure day logic: slots, blocks, and the
  selection reducer (tap/stretch/close/advance). Tested in `day.test.ts`.
- `client/src/components/DayView.tsx` — wires the selection reducer,
  the picker, and `setSlots`. Keyed by date in App, so state resets per day.
- `client/src/components/SlotPicker.tsx` — owns its own toggles and
  custom-type form; DayView owns the note draft and the selection.
- `client/src/components/CalendarView.tsx` — month grid and the
  draggable divider above the stats (`useCalendarHeight`).
  `useDayRangeSelection.ts` owns tap/drag/double-tap selection;
  `StatsBox.tsx` the stats aggregation + tqdm bars.
- `client/src/components/LoginView.tsx` — the `$ login` screen.
- `client/src/components/{Header,HourList,SettingsView}.tsx`.
- `client/src/components/term.tsx` — shared terminal pieces: `Prompt`
  (`$ cmd`), `TermButton`, `inputClass`, `Alert`, `NameForm`. Use these
  instead of re-writing the classes in a view.
- `client/src/time.ts` — date/hour formatting.
- `client/src/panelLayout.ts` — drag to move/resize the main panel
  (desktop), saved in localStorage.
- `shared/actions.ts` — every action + the `Store` interface
  (tested with an in-memory store in `actions.test.ts`).
- `client/src/supabase.ts` — the Supabase project: client + actions.
- `client/src/supabaseStore.ts` — the Supabase store (paged reads,
  rows validated with the shared schemas).
- `supabase/` — migrations and the auth settings this app manages
  (`config.jsonc` declares only those; `supabase config push`).
- `shared/categories.ts` — built-ins, swatches, default colors,
  limits, `sameCategory`.

## No workarounds

Fix the cause, not the symptom: change a config setting rather than
code around it, validate untrusted input (requests, localStorage) with
zod rather than casting, and name magic numbers. Actions are called
through `handle(raw)`, which validates its input.

## Gotchas

- Optimistic updates roll back on error and surface the action's
  error message, and only the last overlapping save refetches
  (`optimistic()` in data.ts) — keep new mutations on that pattern.
- `useAuth` clears the whole query cache whenever the signed-in
  person changes, inside the auth callback (before React renders the
  new state). Don't move that into an effect.
- New database functions: `security invoker`, `search_path = ''`,
  and execute granted to `authenticated` only.
- Supabase returns at most 1000 rows per request; `supabaseStore`
  pages through entries. Keep any new list reads paged.
