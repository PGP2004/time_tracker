// The Supabase store: each signed-in person's
// log lives in Supabase, and row level security (see
// supabase/migrations) limits every query to their own rows, so this
// code never filters by user. Rows coming back are validated with the
// shared schemas rather than trusted.

import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { colorSchema, entrySchema, stateSchema, type Store } from "../../shared/actions";

/** Supabase caps a response at 1000 rows, so long logs come in pages. */
const PAGE_SIZE = 1000;

function check(error: PostgrestError | null) {
  if (error) throw new Error(error.message);
}

export function supabaseStore(db: SupabaseClient): Store {
  return {
    async entries() {
      const rows: unknown[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await db
          .from("time_entries")
          .select("id, date, category, minutes, slot, note")
          .order("date", { ascending: false })
          .order("id", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);
        check(error);
        rows.push(...(data ?? []));
        if (!data || data.length < PAGE_SIZE) break;
      }
      return entrySchema.array().parse(rows);
    },

    async replaceSlots(date, slots, fill) {
      const { error } = await db.rpc("replace_slots", {
        p_date: date,
        p_slots: slots,
        p_category: fill?.category ?? null,
        p_note: fill?.note ?? "",
      });
      check(error);
    },

    async usedCategories() {
      const { data, error } = await db.rpc("used_categories");
      check(error);
      return z.array(z.string()).parse(data ?? []);
    },

    async colors() {
      const { data, error } = await db.from("category_colors").select("category, color");
      check(error);
      return colorSchema.array().parse(data ?? []);
    },

    async setColor(category, color) {
      const { error } = await db
        .from("category_colors")
        .upsert({ category, color }, { onConflict: "user_id,category" });
      check(error);
    },

    async states() {
      const { data, error } = await db.from("category_state").select("category, state");
      check(error);
      return stateSchema.array().parse(data ?? []);
    },

    async setState(category, state) {
      const { error } = state
        ? await db
            .from("category_state")
            .upsert({ category, state }, { onConflict: "user_id,category" })
        : await db.from("category_state").delete().eq("category", category);
      check(error);
    },
  };
}
