// The backend contract: every action the app can call, each with a zod
// input schema and a handler. The rules live here and run against a
// `Store`: Supabase in the app (client/src/supabaseStore.ts), an
// in-memory one in the tests.

import { z } from "zod";
import {
  CATEGORY_MAX,
  DEFAULT_CATEGORIES,
  NOTE_MAX,
  SWATCH_COLORS,
  sameCategory,
} from "./categories";

/** A day is 48 half-hour slots (0–47). */
export const SLOTS_PER_DAY = 48;
export const SLOT_MINUTES = 30;
const slotField = z.number().int().min(0).max(SLOTS_PER_DAY - 1);

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const categoryName = (emptyMessage?: string) =>
  z.string().trim().min(1, emptyMessage).max(CATEGORY_MAX);
const categoryField = categoryName();

/** Row shapes, for validating what a store reads back. */
export const entrySchema = z.object({
  id: z.number().int(),
  date: dateField,
  category: categoryField,
  minutes: z.number().int().min(1).max(1440),
  slot: slotField.nullable(),
  note: z.string().max(NOTE_MAX),
});
export const colorSchema = z.object({ category: categoryField, color: z.string() });
export const stateSchema = z.object({
  category: categoryField,
  state: z.enum(["added", "hidden"]),
});

/** One logged row (an hour, when `slot` is set). */
export type Entry = z.infer<typeof entrySchema>;
export type CategoryColor = z.infer<typeof colorSchema>;
export type CategoryState = z.infer<typeof stateSchema>;

/** Where a log is kept. Each method is one simple read or write. */
export interface Store {
  /** Every entry, newest day first (same day: newest id first). */
  entries(): Promise<Entry[]>;
  /** Remove the given hours of a day; then, with `fill`, log each one. */
  replaceSlots(
    date: string,
    slots: number[],
    fill: { category: string; note: string } | null,
  ): Promise<void>;
  /** Categories that appear in the log, most recently used first. */
  usedCategories(): Promise<string[]>;
  colors(): Promise<CategoryColor[]>;
  setColor(category: string, color: string): Promise<void>;
  states(): Promise<CategoryState[]>;
  /** Set or (with null) remove the state row for this exact spelling. */
  setState(category: string, state: CategoryState["state"] | null): Promise<void>;
}

/**
 * An action: its input schema, its handler, and `handle`, which takes
 * raw (untrusted) input, validates it, and runs the handler.
 */
function action<S extends z.ZodType, R>(input: S, run: (args: z.output<S>) => Promise<R>) {
  return { input, run, handle: async (raw: unknown): Promise<R> => run(input.parse(raw)) };
}

const noArgs = z.object({});

export function makeActions(store: Store) {
  /** The added/hidden row for a category, matched case-insensitively. */
  const findState = async (category: string) =>
    (await store.states()).find((s) => sameCategory(s.category, category));

  /**
   * The spelling a category already has (built-in, in the log, or
   * added/deleted in settings), matched case-insensitively, or `name`
   * itself if it's new — so "work" never becomes a second Work.
   */
  const knownSpelling = async (name: string) => {
    const [used, states] = await Promise.all([store.usedCategories(), store.states()]);
    const known = [...DEFAULT_CATEGORIES, ...used, ...states.map((s) => s.category)];
    return known.find((c) => sameCategory(c, name)) ?? name;
  };

  return {
    listEntries: action(noArgs, async () => ({ entries: await store.entries() })),

    /** Fill (category set) or clear (category null) half hours (0–47) of a day. */
    setSlots: action(
      z.object({
        date: dateField,
        slots: z.array(slotField).min(1).max(SLOTS_PER_DAY),
        category: categoryField.nullable(),
        note: z.string().trim().max(NOTE_MAX).default(""),
      }),
      async ({ date, slots, category, note }) => {
        const hours = [...new Set(slots)];
        if (!category) {
          await store.replaceSlots(date, hours, null);
          return { ok: true };
        }
        const name = await knownSpelling(category);
        // Logging hours with a deleted type brings it back.
        if ((await findState(name))?.state === "hidden") await store.setState(name, null);
        await store.replaceSlots(date, hours, { category: name, note });
        return { ok: true };
      },
    ),

    listCategoryColors: action(noArgs, async () => ({ colors: await store.colors() })),

    setCategoryColor: action(
      z.object({ category: categoryField, color: z.enum(SWATCH_COLORS) }),
      async ({ category, color }) => {
        await store.setColor(category, color);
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
    listCategories: action(noArgs, async () => {
      const [states, used] = await Promise.all([store.states(), store.usedCategories()]);
      const hidden = states.filter((s) => s.state === "hidden").map((s) => s.category);
      const added = states.filter((s) => s.state === "added").map((s) => s.category);
      const categories: string[] = [];
      for (const name of [...DEFAULT_CATEGORIES, ...used, ...added]) {
        const seen = [...categories, ...hidden].some((c) => sameCategory(c, name));
        if (!seen) categories.push(name);
      }
      return { categories };
    }),

    /** Adds a type, or restores a deleted one with its original spelling. */
    addCategory: action(
      z.object({ category: categoryName("Type a category first.") }),
      async ({ category }) => {
        const name = (await findState(category))?.category ?? category;
        // Built-ins need no row; adding one only un-deletes it.
        const isDefault = DEFAULT_CATEGORIES.some((d) => sameCategory(d, category));
        await store.setState(name, isDefault ? null : "added");
        return { ok: true };
      },
    ),

    /** Hides a type; its logged hours stay and re-adding restores it. */
    deleteCategory: action(z.object({ category: categoryField }), async ({ category }) => {
      await store.setState((await findState(category))?.category ?? category, "hidden");
      return { ok: true };
    }),
  };
}

export type Actions = ReturnType<typeof makeActions>;

/** A user-facing message for an error thrown by an action. */
export function errorMessage(error: unknown): string {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Invalid input.";
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
