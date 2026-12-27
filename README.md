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

Plain Bun + React + SQLite. Working on it with Claude Code?
`CLAUDE.md` has the project context and invariants.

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
browser ── React client (client/src) ── POST /actions ── server/index.ts ── SQLite
```

Each file owns one thing:

- `App.tsx` is the shell: which view shows, which day/month it points
  at, and the clock. Each view owns its own UI state.
- `data.ts` owns all server state: the typed RPC client, queries,
  cache keys, and mutations (optimistic updates written once).
  Components never touch the client or cache directly.
- `server/actions.ts` is the backend contract. `data.ts` imports its
  `Actions` type (type-only), so client calls are checked against the
  real zod schemas and return types.
- `shared/categories.ts` holds the category rules both sides use.
- Dates are local calendar days (`YYYY-MM-DD`) and slots are hours
  0–23 in the viewer's timezone. No timezone conversion anywhere.

## Project structure

```
client/
  index.html              app shell
  build.mjs               client build (Bun.build + Tailwind)
  src/
    main.tsx              React root
    App.tsx               shell: view switch, day/month cursor, clock
    data.ts               typed call() to the server + every query/mutation
    css-vars.d.ts         types for CSS variables set from style props
    time.ts               date/hour formatting
    day.ts                hours, blocks, and the selection rules (pure)
    panelLayout.ts        drag to move/resize the panel (saved locally)
    theme.css             Pixel Code font, syntax colors, animations
    components/
      Header.tsx          sticky top block + view toggle
      DayView.tsx         a day: hour blocks, selection, block logic
      HourList.tsx        the day's rows
      SlotPicker.tsx      inline `$ fill …` category/note picker
      CalendarView.tsx    month grid
      useDayRangeSelection.ts  tap/drag/double-tap day selection
      StatsBox.tsx        tqdm stats for the month / selected range
      SettingsView.tsx    swatch colors + add/delete types
      term.tsx            shared $ prompt, [buttons], inputs, errors
    assets/               background.gif, fonts/
server/
  index.ts                HTTP: static files + POST /actions
  actions.ts              SQLite schema + every action (zod-validated)
shared/
  categories.ts           types, swatches, default colors, limits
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
