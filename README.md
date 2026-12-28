# Time Log

A dead-simple, terminal-styled time log: tap an hour (or stretch a
range), pick a category, add a note. Three views, switched with
`[day] calendar settings`:

- **day** — the 24 hours as small boxes (in two columns when the panel
  is wide); a continuous marked stretch compresses into one box, empty
  hours are thin slivers. Tapping an hour opens an inline `$ fill …`
  picker: choose a category and add a note, then `[save]` (closing the
  picker by clicking outside it saves too), or `[del]` clears. While
  it's open, tap another hour to stretch the selection to it. The picker's start and end time
  buttons trim half an hour off either end. Selection always snaps to
  whole blocks, so a marked stretch is never cut in half.
- **calendar** — month grid plus a stats box with tqdm-style
  per-category bars. Stats default to the whole month
  (`$ stats --month [total: 21h]`); tapping a day switches the box to
  that day (`$ stats --Dec 26 [total: 4h]`), dragging across days
  selects the range, `[month]` goes back, and double-tapping a day
  opens it in day view.
- **settings** — click an activity type to pick its color from ten
  neon swatches or delete it, and add new types. Deleting a type
  keeps its logged hours; re-adding the name brings it back.

On desktop the panel can be moved (drag the header) and resized
(drag any edge or corner); it remembers its size and position.

Live at <https://pgp2004.github.io/time_tracker/>: sign up with an
email and password, and your log is saved to your account (Supabase),
so it follows you to any device.

Working on it with Claude Code? `CLAUDE.md` has the project context
and invariants.

## Develop

Needs [Bun](https://bun.sh) 1.3 or newer
(`curl -fsSL https://bun.sh/install | bash`).

```sh
bun install
bun run dev        # build, then preview at http://localhost:3000
bun run build      # build the static site into client/dist/
bun run typecheck
bun test           # unit tests (day logic, stats bars, action rules)
```

The local preview talks to the same Supabase project as the live
site, so log in with your real account.

**Deploying** is automatic: every push to `main` runs the typecheck
and tests, builds, and publishes to GitHub Pages
(`.github/workflows/pages.yml`).

**Database changes** go in a new file in `supabase/migrations/`,
applied with `supabase db push --remote`.

**Is the key in `client/src/supabase.ts` a secret?** No. It's the
publishable key, which every Supabase web app ships. It can only do
what row level security allows: sign up, and read or write your own
rows. The secret key and database password are never in the repo.

## Architecture

```
browser ── React UI ── data.ts ── shared/actions ── Supabase (row level security)
```

Each file owns one thing:

- `App.tsx` is the shell: which view shows, which day/month it points
  at, and the clock. Each view owns its own UI state.
- `data.ts` owns all backend state: calls to the actions, queries,
  cache keys, mutations (optimistic updates written once), and
  sign-in state. Components never touch the backend or cache directly.
- `shared/actions.ts` is the backend contract: every action, run
  against a `Store` (Supabase in the app, an in-memory one in tests).
- `shared/categories.ts` holds the category rules both sides use.
- Dates are local calendar days (`YYYY-MM-DD`) and slots are hours
  0–23 in the viewer's timezone. No timezone conversion anywhere.

## Project structure

```
client/
  index.html              app shell
  build.mjs               build the static site into client/dist/
  serve.ts                local preview of client/dist (bun run dev)
  src/
    main.tsx              React root
    App.tsx               shell: panel, login gate, view switch, clock
    data.ts               calls to the actions + every query/mutation + auth
    supabase.ts           the Supabase project: sign-in + the actions
    supabaseStore.ts      the Supabase store
    day.ts                hours, blocks, and the selection rules (pure)
    time.ts               date/hour formatting
    panelLayout.ts        drag to move/resize the panel (saved locally)
    css-vars.d.ts         types for CSS variables set from style props
    theme.css             Pixel Code font, syntax colors, animations
    components/           Header, DayView, HourList, SlotPicker,
                          CalendarView, useDayRangeSelection, StatsBox,
                          SettingsView, LoginView, term (shared pieces)
    assets/               background.gif, fonts/
shared/
  actions.ts              every action (zod-validated) + the Store interface
  categories.ts           types, swatches, default colors, limits
supabase/
  migrations/             tables, row level security, functions
  config.jsonc            the auth settings this app manages
.github/workflows/
  pages.yml               test, build, and deploy to GitHub Pages
```

## Data model and actions

Three tables:

- `time_entries` — one row per logged hour: local `date`,
  `category`, `minutes`, an optional `slot` (0–23), and a `note`.
  Every row has a `user_id`; row level security limits each person to
  their own rows. A partial unique index on `(user_id, date, slot)`
  keeps one entry per hour.
- `category_colors` — the chosen swatch per category.
- `category_state` — activity types added/deleted in settings
  (`added` / `hidden`). Deleting hides a type without touching its
  hours; re-adding restores it with its original spelling. Category
  matching is case-insensitive throughout.

Actions: `listEntries`, `setSlots` (fill/clear whole hours),
`listCategories` (the picker's type list, built from defaults, the log,
and settings), `listCategoryColors`, `setCategoryColor`, `addCategory`,
`deleteCategory`.

## Credits

- Background: animated pixel night-sky gif from
  <https://imgur.com/gallery/c-ObamWNY>.
- Font: [Pixel Code](https://github.com/qwerasd205/PixelCode) by
  qwerasd205, SIL OFL 1.1 (see `client/src/assets/fonts/LICENSE-PixelCode.txt`).
- Category colors: Google Antigravity brand blue/green/red/yellow,
  plus purple and pink from its gradient.
