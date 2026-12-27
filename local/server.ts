// Standalone local server: serves the built client and answers the
// same action RPC the Muse runtime answers in production
// (POST /actions with { action, args }), backed by a local SQLite
// file. This is only for running Time Log on your own computer —
// in Muse, `server/src/actions.ts` is the real backend and this
// file is never loaded. Keep the action shapes below in sync with
// `server/src/actions.ts` (shared constants come from
// `server/src/categories.ts`).
//
//   bun run dev     build the client, then serve on :3000
//   bun run start   serve the existing client/dist build
//
// Env: PORT (default 3000), TIME_LOG_DB (default ./time-log.local.db)

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { z } from "zod";
import { DEFAULT_CATEGORIES, SWATCH_COLORS } from "../server/src/categories";

const rootDir = join(import.meta.dir, "..");
const distDir = join(rootDir, "client", "dist");
const port = Number(process.env.PORT ?? 3000);
const dbPath = process.env.TIME_LOG_DB ?? join(rootDir, "time-log.local.db");

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT: ${process.env.PORT}`);
  process.exit(1);
}

// Same tables as the drizzle/ migrations, created on first run.
// Pointing TIME_LOG_DB at a copy of the Space's app.db also works:
// the tables already exist there and these are no-ops.
const db = new Database(dbPath, { create: true });
db.run(`
  CREATE TABLE IF NOT EXISTS time_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    category TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    slot INTEGER,
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )
`);
db.run(`
  CREATE UNIQUE INDEX IF NOT EXISTS time_entries_date_slot_idx
  ON time_entries (date, slot) WHERE slot IS NOT NULL
`);
db.run(`
  CREATE TABLE IF NOT EXISTS category_colors (
    category TEXT PRIMARY KEY,
    color TEXT NOT NULL
  )
`);
db.run(`
  CREATE TABLE IF NOT EXISTS category_state (
    category TEXT PRIMARY KEY,
    state TEXT NOT NULL
  )
`);

type Row = {
  id: number;
  date: string;
  category: string;
  minutes: number;
  slot: number | null;
  note: string;
};

type CategoryStateRow = { category: string; state: "added" | "hidden" };

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const categoryField = z.string().trim().min(1).max(40);

const entryInput = z.object({
  date: dateField,
  category: z.string().trim().min(1, "Pick or type a category.").max(40),
  minutes: z
    .number()
    .int("Use whole minutes.")
    .min(1, "Time has to be at least 1 minute.")
    .max(1440, "That's more than a day — split it into two rows."),
  note: z.string().trim().max(200).default(""),
});

function categoryStates(): CategoryStateRow[] {
  return db
    .query<CategoryStateRow, []>("SELECT category, state FROM category_state")
    .all();
}

/** The added/hidden row for a category, matched case-insensitively. */
function findCategoryState(category: string) {
  return categoryStates().find(
    (r) => r.category.toLowerCase() === category.toLowerCase(),
  );
}

const actions = {
  listEntries: () => ({
    entries: db
      .query<Row, []>(
        `SELECT id, date, category, minutes, slot, note FROM time_entries
         ORDER BY date DESC, id DESC`,
      )
      .all(),
  }),

  addEntry: (args: unknown) => {
    const input = entryInput.parse(args);
    const row = db
      .query<Row, [string, string, number, string, number]>(
        `INSERT INTO time_entries (date, category, minutes, note, created_at)
         VALUES (?, ?, ?, ?, ?)
         RETURNING id, date, category, minutes, slot, note`,
      )
      .get(input.date, input.category, input.minutes, input.note, Date.now());
    if (!row) throw new Error("Couldn't add that row. Try again.");
    return { entry: row };
  },

  updateEntry: (args: unknown) => {
    const input = entryInput
      .extend({ id: z.number().int().positive() })
      .parse(args);
    db.run(
      `UPDATE time_entries SET date = ?, category = ?, minutes = ?, note = ?
       WHERE id = ?`,
      [input.date, input.category, input.minutes, input.note, input.id],
    );
    return { ok: true };
  },

  setSlots: (args: unknown) => {
    const input = z
      .object({
        date: dateField,
        slots: z.array(z.number().int().min(0).max(23)).min(1).max(24),
        category: categoryField.nullable(),
        note: z.string().trim().max(200).default(""),
      })
      .parse(args);
    const slots = [...new Set(input.slots)];
    const placeholders = slots.map(() => "?").join(", ");
    db.run(
      `DELETE FROM time_entries WHERE date = ? AND slot IN (${placeholders})`,
      [input.date, ...slots],
    );
    if (input.category) {
      const insert = db.prepare(
        `INSERT INTO time_entries (date, category, minutes, slot, note, created_at)
         VALUES (?, ?, 60, ?, ?, ?)`,
      );
      for (const slot of slots) {
        insert.run(input.date, input.category, slot, input.note, Date.now());
      }
    }
    return { ok: true };
  },

  deleteEntry: (args: unknown) => {
    const { id } = z.object({ id: z.number().int().positive() }).parse(args);
    db.run("DELETE FROM time_entries WHERE id = ?", [id]);
    return { ok: true };
  },

  listCategoryColors: () => ({
    colors: db
      .query<{ category: string; color: string }, []>(
        "SELECT category, color FROM category_colors",
      )
      .all(),
  }),

  setCategoryColor: (args: unknown) => {
    const input = z
      .object({ category: categoryField, color: z.enum(SWATCH_COLORS) })
      .parse(args);
    db.run(
      `INSERT INTO category_colors (category, color) VALUES (?, ?)
       ON CONFLICT(category) DO UPDATE SET color = excluded.color`,
      [input.category, input.color],
    );
    return { ok: true };
  },

  listCategoryState: () => ({ states: categoryStates() }),

  addCategory: (args: unknown) => {
    const { category } = z
      .object({
        category: z.string().trim().min(1, "Type a category first.").max(40),
      })
      .parse(args);
    // The built-in types need no row; adding one only matters
    // to un-delete it.
    const isDefault = DEFAULT_CATEGORIES.some(
      (d) => d.toLowerCase() === category.toLowerCase(),
    );
    const existing = findCategoryState(category);
    if (existing?.state === "added") return { ok: true };
    if (existing?.state === "hidden") {
      db.run("DELETE FROM category_state WHERE category = ?", [
        existing.category,
      ]);
    }
    if (!isDefault) {
      // Keep the original spelling when restoring a deleted type,
      // so its logged hours and color choice line back up.
      db.run("INSERT INTO category_state (category, state) VALUES (?, 'added')", [
        existing?.category ?? category,
      ]);
    }
    return { ok: true };
  },

  deleteCategory: (args: unknown) => {
    const { category } = z.object({ category: categoryField }).parse(args);
    const existing = findCategoryState(category);
    if (existing) {
      db.run("DELETE FROM category_state WHERE category = ?", [
        existing.category,
      ]);
    }
    db.run("INSERT INTO category_state (category, state) VALUES (?, 'hidden')", [
      existing?.category ?? category,
    ]);
    return { ok: true };
  },
} as const;

type ActionName = keyof typeof actions;

async function handleAction(request: Request): Promise<Response> {
  let body: { action?: unknown; args?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ message: "Expected a JSON body." }, { status: 400 });
  }
  const name = body.action as ActionName;
  const handler = actions[name];
  if (!handler) {
    return Response.json(
      { message: `Unknown action: ${String(body.action)}` },
      { status: 404 },
    );
  }
  try {
    return Response.json(handler(body.args ?? {}));
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? (error.issues[0]?.message ?? "Invalid input.")
        : error instanceof Error
          ? error.message
          : "Something went wrong.";
    return Response.json({ message }, { status: 400 });
  }
}

function serveStatic(pathname: string): Response {
  let relative: string;
  try {
    relative = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const filePath = normalize(join(distDir, relative));
  if (!filePath.startsWith(distDir + sep) || !existsSync(filePath)) {
    // SPA fallback: unknown paths get the app shell.
    return new Response(Bun.file(join(distDir, "index.html")));
  }
  return new Response(Bun.file(filePath));
}

if (!existsSync(join(distDir, "index.html"))) {
  console.error(
    "client/dist is missing — run `bun run build:client` first (or `bun run dev`).",
  );
  process.exit(1);
}

Bun.serve({
  // Loopback only: the action endpoint is unauthenticated, so it
  // must not be reachable from other devices on the network.
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/actions") {
      if (request.method !== "POST") {
        return Response.json({ message: "Use POST." }, { status: 405 });
      }
      return handleAction(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }
    return serveStatic(url.pathname);
  },
});

console.log(`Time Log running at http://localhost:${port}`);
console.log(`Local database: ${dbPath}`);
