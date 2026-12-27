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
const noteField = z.string().trim().max(NOTE_MAX).default("");

const entryInput = z.object({
  date: dateField,
  category: categoryName("Pick or type a category."),
  minutes: z
    .number()
    .int("Use whole minutes.")
    .min(1, "Time has to be at least 1 minute.")
    .max(1440, "That's more than a day — split it into two rows."),
  note: noteField,
});

function categoryStates(): CategoryStateRow[] {
  return db
    .query<CategoryStateRow, []>("SELECT category, state FROM category_state")
    .all();
}

/** The added/hidden row for a category, matched case-insensitively. */
function findCategoryState(category: string) {
  return categoryStates().find((r) => sameCategory(r.category, category));
}

function action<S extends z.ZodType, R>(
  input: S,
  run: (args: z.output<S>) => R,
) {
  return { input, run };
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

  addEntry: action(entryInput, (input) => {
    const row = db
      .query<Entry, [string, string, number, string, number]>(
        `INSERT INTO time_entries (date, category, minutes, note, created_at)
         VALUES (?, ?, ?, ?, ?)
         RETURNING id, date, category, minutes, slot, note`,
      )
      .get(input.date, input.category, input.minutes, input.note, Date.now());
    if (!row) throw new Error("Couldn't add that row. Try again.");
    return { entry: row };
  }),

  updateEntry: action(
    entryInput.extend({ id: z.number().int().positive() }),
    (input) => {
      db.run(
        `UPDATE time_entries SET date = ?, category = ?, minutes = ?, note = ?
         WHERE id = ?`,
        [input.date, input.category, input.minutes, input.note, input.id],
      );
      return { ok: true };
    },
  ),

  /** Fill (category set) or clear (category null) whole hours of a day. */
  setSlots: action(
    z.object({
      date: dateField,
      slots: z.array(z.number().int().min(0).max(23)).min(1).max(24),
      category: categoryField.nullable(),
      note: noteField,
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

  deleteEntry: action(
    z.object({ id: z.number().int().positive() }),
    ({ id }) => {
      db.run("DELETE FROM time_entries WHERE id = ?", [id]);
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

  listCategoryState: action(noArgs, () => ({ states: categoryStates() })),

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
