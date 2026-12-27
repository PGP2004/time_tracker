# Time Log

A dead-simple, terminal-styled time log: tap an hour (or stretch a
range), pick a category, add a note. Three views, switched with
`[day] calendar settings`:

- **day** — the 24 hours as small boxes; a continuous marked
  stretch compresses into one box, empty hours are thin slivers.
  Tapping an hour opens an inline `$ fill …` picker: choose a
  category, add a note, `[save]` (or `[del]` to clear). Tapping a
  second hour stretches the selection across the range; tapping the
  selection again closes the picker. Selection always snaps to whole
  blocks, so a marked stretch is never cut in half.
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

Two ways to use it, from one codebase:

- **Hosted** at <https://pgp2004.github.io/time_tracker/>: sign up
  with an email and password; your log is saved to your account
  (Supabase) and follows you to any device.
- **Your own server**: run it locally with Bun and a SQLite file
  (below).

Working on it with Claude Code? `CLAUDE.md` has the project context
and invariants.

## Run it

Needs [Bun](https://bun.sh) 1.3 or newer
(`curl -fsSL https://bun.sh/install | bash`).

```sh
bun install
bun run dev        # build the client, then serve it
```

Then open <http://localhost:3000>. Your log lives in
`time-log.local.db` (created on first run, gitignored).

The server binds to `127.0.0.1` only — the action endpoint has no
auth, so it is deliberately not reachable from other devices on
your network.

### Scripts

```sh
bun run dev        # build + serve
bun run build      # build the client into client/dist/
bun run start      # serve the existing build (no rebuild)
bun run typecheck  # typecheck client and server
bun test           # unit tests (day logic, stats bars, server actions)
```

### Environment variables

- `PORT` — port to listen on (default `3000`).
- `TIME_LOG_DB` — path to the SQLite file (default
  `./time-log.local.db`). A copy of the old Muse `app.db` works
  as-is: point this at it, or rename it to `time-log.local.db`.

## Putting it online

The server is one long-lived Bun process plus a SQLite file, so it
needs a host with a persistent disk: a small VPS (run
`bun run build && bun run start` under systemd/pm2 behind Caddy),
or an app platform with volumes (Fly.io, Railway, Render) with
`TIME_LOG_DB` pointing into the volume. Pure static hosting and
most serverless platforms won't work.

Before exposing it:

1. **Bind address.** Behind a reverse proxy on the same machine,
   keep `127.0.0.1`. On a platform that routes straight to the
   process, change `hostname` in `server/index.ts` to `"0.0.0.0"`.
2. **Auth.** There is none — anyone who can reach the URL can read
   and rewrite the whole log. Put proxy basic auth, Cloudflare
   Access, Tailscale, or a login check in front.

Backups are just the SQLite file.

## Architecture

```
own server:  browser ── POST /actions ── server/index.ts ── shared/actions ── SQLite
hosted:      browser ── shared/actions (in the page) ── Supabase (row level security)
```

Each file owns one thing:

- `App.tsx` is the shell: which view shows, which day/month it points
  at, and the clock. Each view owns its own UI state.
- `data.ts` owns all backend state: calls to the actions, queries,
  cache keys, mutations (optimistic updates written once), and
  sign-in state. Components never touch the backend or cache directly.
- `shared/actions.ts` is the backend contract: every action, run
  against a `Store` (SQLite on your server, Supabase when hosted).
- `shared/categories.ts` holds the category rules both sides use.
- Dates are local calendar days (`YYYY-MM-DD`) and slots are hours
  0–23 in the viewer's timezone. No timezone conversion anywhere.

## Project structure

```
client/
  index.html              app shell
  build.mjs               client build (--hosted for the Supabase version)
  src/
    main.tsx              React root
    App.tsx               shell: panel, login gate, view switch, clock
    data.ts               calls to the actions + every query/mutation + auth
    hosted.ts             which build this is; the Supabase client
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
server/
  index.ts                HTTP: static files + POST /actions
  store.ts                the SQLite store
shared/
  actions.ts              every action (zod-validated) + the Store interface
  categories.ts           types, swatches, default colors, limits
supabase/
  migrations/             hosted tables, row level security, functions
  config.jsonc            the auth settings this app manages
.github/workflows/
  pages.yml               build the hosted version and deploy to Pages
```

## Data model and actions

Three tables:

- `time_entries` — one row per logged hour: local `date`,
  `category`, `minutes`, an optional `slot` (0–23), and a `note`.
  A partial unique index on `(date, slot)` keeps one entry per hour.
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
