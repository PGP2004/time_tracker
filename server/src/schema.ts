import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const timeEntries = sqliteTable("time_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Local calendar day the time was spent, YYYY-MM-DD. */
  date: text("date").notNull(),
  category: text("category").notNull(),
  minutes: integer("minutes").notNull(),
  /** One-hour slot within the day, 0–23 (the hour it starts). Null for rows logged without a time of day. */
  slot: integer("slot"),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** The user's chosen color for a category, overriding the default. */
export const categoryColors = sqliteTable("category_colors", {
  category: text("category").primaryKey(),
  color: text("color").notNull(),
});

/**
 * Activity types the user added or deleted in settings. Defaults
 * and types already used in the log need no row; "added" keeps a
 * new type listed before it's ever logged, and "hidden" removes a
 * type from the picker/settings without touching its logged hours
 * (re-adding the same name brings it back).
 */
export const categoryState = sqliteTable("category_state", {
  category: text("category").primaryKey(),
  state: text("state", { enum: ["added", "hidden"] }).notNull(),
});
