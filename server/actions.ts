// The backend contract: every action the client can call, each with
// a zod input schema and a handler. The client imports `Actions`
// type-only (see client/src/api.ts), so its calls are checked
// against these schemas and return types without any server code
// ending up in the browser bundle.

import { Database } from "bun:sqlite";
import { join } from "node:path";
import { z } from "zod";
import {
  CATEGORY_MAX,
  DEFAULT_CATEGORIES,
  NOTE_MAX,
  SWATCH_COLORS,
  sameCategory,
} from "../shared/categories";

export const dbPath =
  process.env.TIME_LOG_DB ?? join(import.meta.dir, "..", "time-log.local.db");

// Tables are created on first run. Pointing TIME_LOG_DB at a copy
// of the old Muse `app.db` also works: the tables already exist
// there and these are no-ops.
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

/** One logged row, as returned by `listEntries`. */
export type Entry = {
  id: number;
  date: string;
  category: string;
  minutes: number;
  slot: number | null;
  note: string;
};

type CategoryStateRow = { category: string; state: "added" | "hidden" };

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const categoryName = (emptyMessage?: string) =>
  z.string().trim().min(1, emptyMessage).max(CATEGORY_MAX);
const categoryField = categoryName();

function categoryStates(): CategoryStateRow[] {
  return db
    .query<CategoryStateRow, []>("SELECT category, state FROM category_state")
    .all();
}

/** The added/hidden row for a category, matched case-insensitively. */
function findCategoryState(category: string) {
  return categoryStates().find((r) => sameCategory(r.category, category));
}

/**
 * An action: its input schema, its handler, and `handle`, which takes
 * raw (untrusted) input, validates it, and runs the handler.
 */
function action<S extends z.ZodType, R>(input: S, run: (args: z.output<S>) => R) {
  return { input, run, handle: (raw: unknown): R => run(input.parse(raw)) };
}

const noArgs = z.object({});

export const actions = {
  listEntries: action(noArgs, () => ({
    entries: db
      .query<Entry, []>(
        `SELECT id, date, category, minutes, slot, note FROM time_entries
         ORDER BY date DESC, id DESC`,
      )
      .all(),
  })),

  /** Fill (category set) or clear (category null) whole hours of a day. */
  setSlots: action(
    z.object({
      date: dateField,
      slots: z.array(z.number().int().min(0).max(23)).min(1).max(24),
      category: categoryField.nullable(),
      note: z.string().trim().max(NOTE_MAX).default(""),
    }),
    (input) => {
      const slots = [...new Set(input.slots)];
      const placeholders = slots.map(() => "?").join(", ");
      db.transaction(() => {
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
      })();
      return { ok: true };
    },
  ),

  listCategoryColors: action(noArgs, () => ({
    colors: db
      .query<{ category: string; color: string }, []>(
        "SELECT category, color FROM category_colors",
      )
      .all(),
  })),

  setCategoryColor: action(
    z.object({ category: categoryField, color: z.enum(SWATCH_COLORS) }),
    (input) => {
      db.run(
        `INSERT INTO category_colors (category, color) VALUES (?, ?)
         ON CONFLICT(category) DO UPDATE SET color = excluded.color`,
        [input.category, input.color],
      );
      return { ok: true };
    },
  ),

  /**
   * Activity types on offer, in picker order: the built-ins, then
   * custom types from the log (most recently used first), then types
   * added in settings — minus any deleted in settings. Deleting only
   * hides a type; its hours stay. The first-seen spelling wins, so
   * colors and logged hours keep lining up.
   */
  listCategories: action(noArgs, () => {
    const states = categoryStates();
    const hidden = states.filter((s) => s.state === "hidden").map((s) => s.category);
    const added = states.filter((s) => s.state === "added").map((s) => s.category);
    const used = db
      .query<{ category: string }, []>(
        `SELECT category FROM time_entries
         GROUP BY category ORDER BY MAX(date) DESC, MAX(id) DESC`,
      )
      .all()
      .map((r) => r.category);
    const categories: string[] = [];
    for (const name of [...DEFAULT_CATEGORIES, ...used, ...added]) {
      const seen = [...categories, ...hidden].some((c) => sameCategory(c, name));
      if (!seen) categories.push(name);
    }
    return { categories };
  }),

  addCategory: action(
    z.object({ category: categoryName("Type a category first.") }),
    ({ category }) => {
      // The built-in types need no row; adding one only matters
      // to un-delete it.
      const isDefault = DEFAULT_CATEGORIES.some((d) => sameCategory(d, category));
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
        db.run(
          "INSERT INTO category_state (category, state) VALUES (?, 'added')",
          [existing?.category ?? category],
        );
      }
      return { ok: true };
    },
  ),

  /** Hides a type; its logged hours stay and re-adding restores it. */
  deleteCategory: action(z.object({ category: categoryField }), ({ category }) => {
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
  }),
};

export type Actions = typeof actions;
