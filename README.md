# Time Log

A dead-simple, terminal-styled time log: tap an hour (or stretch a
range), pick a category, add a note. Three views, switched with
`[day] calendar settings`:

- **day** — the 24 hours as small boxes; a continuous marked
  stretch compresses into one box, empty hours are thin slivers.
  Tapping an hour opens an inline `$ fill …` picker; tapping a
  second hour stretches the selection across the range. Selection
  always snaps to whole blocks, so a marked stretch is never cut
  in half.
- **calendar** — month grid plus a stats box with tqdm-style
  per-category bars. Stats default to the whole month
  (`$ stats --month`); tapping a day switches the box to that day
  (`$ stats --Dec 26 [month]`), dragging across days selects the
  swath between drag start and end (`$ stats --Dec 23–26 [month]`,
  one continuous outline around the range), `[month]` goes back,
  and double-tapping a day opens it in day view. A day is just a
  1-day range — same selection, same box. Today is a small blue
  dot right of its number, so it never clashes with the selection
  highlight.
- **settings** — pick each activity type's box color from ten
  neon swatches, and add/delete activity types. Deleting a type
  keeps its logged hours; re-adding the name brings it back.

It normally runs as a Muse web artifact (Space), where
`server/src/actions.ts` is the backend and entries live in the
Space's database. It can also run on a personal computer or as a
small website — see below. Working on it with Claude Code?
`CLAUDE.md` has the project context and invariants.

## Run it on your own computer

### 1. Install Bun

Prerequisite: [Bun](https://bun.sh) 1.3 or newer.

macOS / Linux:

```sh
curl -fsSL https://bun.sh/install | bash
```

Windows (PowerShell):

```powershell
powershell -c "irm bun.sh/install.ps1|iex"
```

Check it worked: `bun --version`

### 2. Get the SDK tarball (the one caveat)

Everything installs from npm **except** `@hatch/space-sdk`, the
Muse Space SDK the client and server actions are written
against. It isn't published on npm; in `package.json` it's pinned
to a tarball path inside the Muse environment
(`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`),
which won't exist on your computer.

To handle it locally:

1. Copy `space-sdk.tgz` out of the Muse environment (the path
   above) onto your computer.
2. Put it in a `vendor/` folder in this project:
   `vendor/space-sdk.tgz`
3. In `package.json`, change the `@hatch/space-sdk` line to:

   ```json
   "@hatch/space-sdk": "file:./vendor/space-sdk.tgz",
   ```

4. If a `bun.lock` came with the source, delete it — it contains
   paths from the Muse machine. `bun install` regenerates it,
   and every other dependency is pinned to an exact version in
   `package.json`, so nothing drifts.

(If the SDK is ever published to npm, just point that line at the
published version instead and skip the tarball. To drop the SDK
dependency entirely, see "Decoupling from the SDK" below — the
touchpoints are few and small.)

### 3. Install and run

From the project folder:

```sh
bun install     # install dependencies
bun run dev     # build the client, then serve it
```

Then open <http://localhost:3000>.

`bun run dev` builds the client bundle into `client/dist/`
(via `local/build-client.mjs`, a plain Bun build — the SDK's own
build helper only runs inside Muse's pipeline) and starts
`local/server.ts`, a small Bun server that serves the
bundle and answers the same action RPC (`POST /actions`) the
Muse runtime answers in production, backed by a local SQLite
file, `time-log.local.db` (created on first run, starts empty).
It binds to `127.0.0.1` only — the action endpoint has no auth,
so it is deliberately not reachable from other devices on your
network. Stop it with Ctrl-C.

### Other scripts

```sh
bun run build:client:local  # client bundle only (standalone)
bun run build:server        # server actions only
bun run start               # serve the existing client/dist build (no rebuild)
bun run typecheck           # typecheck client, server, and local server
```

### Environment variables (local server)

- `PORT` — port to listen on (default `3000`), e.g.
  `PORT=8080 bun run dev`
- `TIME_LOG_DB` — path to the SQLite file (default
  `./time-log.local.db`). To bring your existing entries over,
  copy the Space's `app.db` to your computer and either rename it
  to `time-log.local.db` in the project folder or point
  `TIME_LOG_DB` at the copy. The local server creates any missing
  tables, so an `app.db` copy just works.

## Spin it up as a little website

The local server is already a complete web app — one Bun process
serving the static bundle plus `POST /actions`, with SQLite on
disk. To put it on the internet you need a host that runs a
long-lived Bun process with a persistent disk. That rules out
pure static hosting and most serverless (the SQLite file needs a
real filesystem that survives restarts), and points at:

- **A small VPS** (Hetzner, DigitalOcean, a home server, …):
  install Bun, clone/copy the project, `bun install`,
  `bun run build:client:local`, then run `bun run start` under a
  process manager (systemd, pm2) behind a reverse proxy
  (Caddy is the easy one — automatic HTTPS).
- **A container/app platform with volumes** (Fly.io, Railway,
  Render with a persistent disk): same build, mount a volume for
  the database file and point `TIME_LOG_DB` at it. Without a
  volume the log resets on every deploy/restart.

Two changes are required before exposing it — neither is done
for you, on purpose:

1. **Bind address.** `local/server.ts` listens on `127.0.0.1`
   only. Behind a reverse proxy on the same machine, keep it that
   way and let the proxy face the internet. On a platform that
   routes straight to the process, change `hostname` to
   `"0.0.0.0"` and set `PORT` to whatever the platform expects.
2. **Auth.** There is none. Anyone who can reach the URL can read
   and rewrite the whole log. Put something in front: the
   reverse proxy's basic auth, Cloudflare Access, Tailscale, or
   a login check in `local/server.ts` itself. For a personal log,
   proxy-level auth is plenty.

Backups are just the SQLite file: copy `time-log.local.db`
(or whatever `TIME_LOG_DB` points at) somewhere safe on a cron.

## Architecture

```
browser ── React client (client/src) ──POST /actions──┬─ Muse runtime ── app.db
                                                      └─ local/server.ts ── time-log.local.db
```

- The client is a single-page React app. `App.tsx` owns all
  state (view, day cursor, hour selection, picker) and the
  queries/mutations; components are presentational except
  `CalendarView` (month grid, drag-range selection, stats) and
  `SettingsView` (its own mutations). Server data comes through
  TanStack Query; the hour-fill mutation is optimistic.
- The only client↔server boundary is the action RPC:
  `POST /actions` with `{ action, args }`, answered with the
  action's JSON result or `{ message }` on error. In Muse the
  runtime answers it by running `server/src/actions.ts` against
  the Space database; locally `local/server.ts` answers the same
  shapes with raw SQL (`bun:sqlite`). **When you change an
  action, change it in both places** so local keeps matching
  production. Shared constants (default categories, swatches)
  live in `server/src/categories.ts`, imported by client, server,
  and local server so the three can't drift.
- Types flow one way: `client/src/api.ts` imports the `Actions`
  type from the server (type-only, no server code in the bundle),
  so client calls are checked against the real backend contract.
- Dates are local calendar days (`YYYY-MM-DD` strings) and slots
  are hours 0–23 in the viewer's timezone. There is no timezone
  conversion anywhere — a log row belongs to the day you were
  looking at when you filled it.

## Project structure

```
client/
  index.html            app shell
  build.mjs             client bundle (via the SDK's build helper)
  src/
    main.tsx            React root
    App.tsx             state + wiring: selection, picker, mutations
    api.ts              typed action client (types from server actions)
    theme.css           Pixel Code font, syntax colors, animations
    lib/time.ts         date/hour formatting, category colors,
                        tqdm bar rendering
    components/
      Header.tsx        sticky top block + `[day] calendar settings`
      HourList.tsx      the 24 hour boxes for a day
      SlotPicker.tsx    inline `$ fill …` category/note picker
      CalendarView.tsx  month grid + tqdm stats box
      SettingsView.tsx  swatch colors + add/delete activity types
      PixelSpaceBackground.tsx  animated pixel night-sky backdrop
    assets/
      background.gif    the backdrop gif
      fonts/            Pixel Code (OFL, see LICENSE-PixelCode.txt)
server/src/
  actions.ts            the backend contract (see below)
  categories.ts         default types + swatches, shared by client,
                        server, and local server
  schema.ts             Drizzle schema
drizzle/                SQL migrations
local/
  server.ts             standalone local server; mirrors the action
                        shapes in server/src/actions.ts
  build-client.mjs      standalone client build for local runs
space.json              Muse Space metadata
CLAUDE.md               context + invariants for Claude Code
```

## Data model and actions

Three tables:

- `time_entries` — one row per logged hour (or row): local
  calendar `date`, `category`, `minutes`, an optional one-hour
  `slot` (0–23) within the day, and a `note`. A partial unique
  index on `(date, slot)` keeps one entry per hour.
- `category_colors` — the user's chosen swatch per category,
  overriding the default color.
- `category_state` — activity types added/deleted in settings
  (`added` / `hidden`); defaults and types already in the log
  need no row. Deleting hides a type without touching its hours;
  re-adding the name restores it (original spelling kept, so
  hours and color line back up). Category matching is
  case-insensitive throughout.

Actions (`server/src/actions.ts`, mirrored by `local/server.ts`):
`listEntries`, `setSlots` (fill/clear whole hours — what the UI
uses), `addEntry` / `updateEntry` / `deleteEntry` (row-level, for
programmatic use), `listCategoryColors`, `setCategoryColor`,
`listCategoryState`, `addCategory`, `deleteCategory`.

Schema changes in Muse go through a new file in `drizzle/`
(never edit an applied migration) plus `server/src/schema.ts`;
the local server creates tables with `CREATE TABLE IF NOT
EXISTS`, so add new tables/columns there too (existing local
databases need a manual `ALTER TABLE` or a fresh file).

## Decoupling from the SDK

If the tarball dance gets old, the SDK surface is small enough to
replace outright. Every touchpoint:

| Where | SDK piece | Plain replacement |
| --- | --- | --- |
| `client/src/api.ts` | `createActionClient`, `ApiResponse` | A ~15-line `fetch` wrapper POSTing `{action, args}` to `/actions`; type `Entry` by hand |
| `client/src/main.tsx` | `spaceQueryClient`, root div attrs | `new QueryClient()`; plain `<div id="root">` (update `index.html` + the querySelector) |
| `client/src/App.tsx` | `SafeAreaTopScrim` | Delete it, or a fixed div with `env(safe-area-inset-top)` padding |
| `SlotPicker.tsx`, `SettingsView.tsx` | `actionFields` macro | Hardcode the input limits (`maxLength={200}` note, `maxLength={40}` category) |
| `server/src/actions.ts` | `defineAction`, `ctx.db`, `ctx.invalidateQueries` | Only needed in Muse; locally `local/server.ts` already is the backend. For a standalone site, delete `server/` + `drizzle/` and keep `local/` (move `categories.ts` somewhere neutral first) |
| `client/build.mjs` | `buildClient` | `local/build-client.mjs` already does this build |
| `client/src/theme.css` | `tailwindcss-safe-area` import, `--space-*` tokens | Drop the import; replace `pt-safe` / `top-safe-offset-3` utilities with plain padding / `env()` |

After that, `@hatch/space-sdk` leaves `package.json` and the app
is plain Bun + React + SQLite, deployable anywhere.
