import {
  defineAction,
  z,
  type ActionsModule,
  type Ctx,
} from "@hatch/space-sdk";
import { and, desc, eq, inArray } from "drizzle-orm";
import { DEFAULT_CATEGORIES, SWATCH_COLORS } from "./categories";
import * as schema from "./schema";

const entryShape = z.object({
  id: z.number(),
  date: z.string(),
  category: z.string(),
  minutes: z.number(),
  note: z.string(),
  slot: z.number().nullable(),
});

type EntryRow = typeof schema.timeEntries.$inferSelect;

function toEntry(row: EntryRow): z.infer<typeof entryShape> {
  return {
    id: row.id,
    date: row.date,
    category: row.category,
    minutes: row.minutes,
    note: row.note,
    slot: row.slot,
  };
}

/** The added/hidden row for a category, matched case-insensitively. */
async function findCategoryState(ctx: Ctx, category: string) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.categoryState);
  return rows.find(
    (r) => r.category.toLowerCase() === category.toLowerCase(),
  );
}

const entryInput = {
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  category: z.string().trim().min(1, "Pick or type a category.").max(40),
  minutes: z
    .number()
    .int("Use whole minutes.")
    .min(1, "Time has to be at least 1 minute.")
    .max(1440, "That's more than a day — split it into two rows."),
  note: z.string().trim().max(200).default(""),
};

export const Actions = {
  listEntries: defineAction({
    description: "Lists every logged time entry, newest day first.",
    request: z.object({}),
    response: z.object({ entries: z.array(entryShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.timeEntries)
        .orderBy(desc(schema.timeEntries.date), desc(schema.timeEntries.id));
      return { entries: rows.map(toEntry) };
    },
  }),

  addEntry: defineAction({
    description: "Adds one row to the time log: a date, a category, minutes spent, and an optional note.",
    request: z.object(entryInput),
    response: z.object({ entry: entryShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.timeEntries)
        .values({
          date: args.date,
          category: args.category,
          minutes: args.minutes,
          note: args.note,
        })
        .returning();
      if (!row) throw new Error("Couldn't add that row. Try again.");
      ctx.invalidateQueries();
      return { entry: toEntry(row) };
    },
  }),

  updateEntry: defineAction({
    description: "Edits one existing time-log row.",
    request: z.object({ id: z.number().int().positive(), ...entryInput }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.timeEntries)
        .set({
          date: args.date,
          category: args.category,
          minutes: args.minutes,
          note: args.note,
        })
        .where(eq(schema.timeEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setSlots: defineAction({
    description:
      "Sets what was done during one or more one-hour slots of a day (slot = hour 0–23) with an optional note, or clears them when category is null.",
    request: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
      slots: z.array(z.number().int().min(0).max(23)).min(1).max(24),
      category: z.string().trim().min(1).max(40).nullable(),
      note: z.string().trim().max(200).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const slots = [...new Set(args.slots)];
      await db
        .delete(schema.timeEntries)
        .where(
          and(
            eq(schema.timeEntries.date, args.date),
            inArray(schema.timeEntries.slot, slots),
          ),
        );
      if (args.category) {
        await db.insert(schema.timeEntries).values(
          slots.map((slot) => ({
            date: args.date,
            category: args.category as string,
            minutes: 60,
            note: args.note,
            slot,
          })),
        );
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listCategoryColors: defineAction({
    description: "Lists the user's chosen color for each category that has one set.",
    request: z.object({}),
    response: z.object({
      colors: z.array(z.object({ category: z.string(), color: z.string() })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.categoryColors);
      return { colors: rows.map((r) => ({ category: r.category, color: r.color })) };
    },
  }),

  setCategoryColor: defineAction({
    description: "Sets a category's color to one of the preset swatches.",
    request: z.object({
      category: z.string().trim().min(1).max(40),
      // Exactly the ten swatches offered in settings.
      color: z.enum(SWATCH_COLORS),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.categoryColors)
        .values({ category: args.category, color: args.color })
        .onConflictDoUpdate({
          target: schema.categoryColors.category,
          set: { color: args.color },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listCategoryState: defineAction({
    description:
      "Lists activity types the user added or deleted in settings; defaults and types already in the log need no row.",
    request: z.object({}),
    response: z.object({
      states: z.array(
        z.object({
          category: z.string(),
          state: z.enum(["added", "hidden"]),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.categoryState);
      return {
        states: rows.map((r) => ({ category: r.category, state: r.state })),
      };
    },
  }),

  addCategory: defineAction({
    description:
      "Adds an activity type so it shows in the picker and settings, or brings back a previously deleted one by name.",
    request: z.object({
      category: z.string().trim().min(1, "Type a category first.").max(40),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // The built-in types need no row; adding one only matters
      // to un-delete it.
      const isDefault = DEFAULT_CATEGORIES.some(
        (d) => d.toLowerCase() === args.category.toLowerCase(),
      );
      const existing = await findCategoryState(ctx, args.category);
      if (existing?.state === "added") return { ok: true };
      if (existing?.state === "hidden") {
        await db
          .delete(schema.categoryState)
          .where(eq(schema.categoryState.category, existing.category));
      }
      if (!isDefault) {
        // Keep the original spelling when restoring a deleted type,
        // so its logged hours and color choice line back up.
        await db.insert(schema.categoryState).values({
          category: existing?.category ?? args.category,
          state: "added",
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCategory: defineAction({
    description:
      "Deletes an activity type from the picker and settings. Its logged hours stay in the log, and re-adding the name brings the type back.",
    request: z.object({
      category: z.string().trim().min(1).max(40),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await findCategoryState(ctx, args.category);
      if (existing) {
        await db
          .delete(schema.categoryState)
          .where(eq(schema.categoryState.category, existing.category));
      }
      await db.insert(schema.categoryState).values({
        category: existing?.category ?? args.category,
        state: "hidden",
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteEntry: defineAction({
    description: "Deletes one time-log row.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.timeEntries)
        .where(eq(schema.timeEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
