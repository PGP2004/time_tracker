// The SQLite store for running Time Log on your own computer or server.
// One log per database file; shared/actions.ts holds the rules.

import { Database } from "bun:sqlite";
import type { CategoryColor, CategoryState, Entry, Store } from "../shared/actions";

export function sqliteStore(path: string): Store {
  // Tables are created on first run. A copy of the old Muse `app.db`
  // works too: its tables already exist and these are no-ops.
  const db = new Database(path, { create: true });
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
  db.run(`CREATE TABLE IF NOT EXISTS category_colors (category TEXT PRIMARY KEY, color TEXT NOT NULL)`);
  db.run(`CREATE TABLE IF NOT EXISTS category_state (category TEXT PRIMARY KEY, state TEXT NOT NULL)`);

  const insertEntry = db.prepare(
    `INSERT INTO time_entries (date, category, minutes, slot, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const setColor = (category: string, color: string) =>
    db.run(
      `INSERT INTO category_colors (category, color) VALUES (?, ?)
       ON CONFLICT(category) DO UPDATE SET color = excluded.color`,
      [category, color],
    );
  const setState = (category: string, state: CategoryState["state"] | null) => {
    db.run("DELETE FROM category_state WHERE category = ?", [category]);
    if (state) db.run("INSERT INTO category_state (category, state) VALUES (?, ?)", [category, state]);
  };

  return {
    async entries() {
      return db
        .query<Entry, []>(
          `SELECT id, date, category, minutes, slot, note FROM time_entries
           ORDER BY date DESC, id DESC`,
        )
        .all();
    },

    async replaceSlots(date, slots, fill) {
      const placeholders = slots.map(() => "?").join(", ");
      db.transaction(() => {
        db.run(`DELETE FROM time_entries WHERE date = ? AND slot IN (${placeholders})`, [
          date,
          ...slots,
        ]);
        if (fill) {
          for (const slot of slots) {
            insertEntry.run(date, fill.category, 60, slot, fill.note, Date.now());
          }
        }
      })();
    },

    async colors() {
      return db.query<CategoryColor, []>("SELECT category, color FROM category_colors").all();
    },

    async setColor(category, color) {
      setColor(category, color);
    },

    async states() {
      return db.query<CategoryState, []>("SELECT category, state FROM category_state").all();
    },

    async setState(category, state) {
      db.transaction(() => setState(category, state))();
    },
  };
}
