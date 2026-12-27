import { describe, expect, test } from "bun:test";
import { makeActions, type CategoryColor, type CategoryState, type Entry, type Store } from "./actions";

/** A plain in-memory Store, so the rules are tested without a database. */
function memoryStore(): Store {
  let entries: Entry[] = [];
  let colors: CategoryColor[] = [];
  let states: CategoryState[] = [];
  let nextId = 1;
  return {
    async entries() {
      return [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    },
    async replaceSlots(date, slots, fill) {
      entries = entries.filter((e) => !(e.date === date && e.slot !== null && slots.includes(e.slot)));
      if (fill) {
        for (const slot of slots) {
          entries.push({ id: nextId++, date, slot, minutes: 60, ...fill });
        }
      }
    },
    async usedCategories() {
      const newestFirst = await this.entries();
      return [...new Set(newestFirst.map((e) => e.category))];
    },
    async colors() {
      return [...colors];
    },
    async setColor(category, color) {
      colors = [...colors.filter((c) => c.category !== category), { category, color }];
    },
    async states() {
      return [...states];
    },
    async setState(category, state) {
      states = states.filter((s) => s.category !== category);
      if (state) states.push({ category, state });
    },
  };
}

const actions = makeActions(memoryStore());

describe("listCategories", () => {
  test("keeps every custom type, not just the 10 most recent", async () => {
    for (let i = 0; i < 15; i++) {
      await actions.setSlots.handle({ date: "2026-12-01", slots: [i], category: `Custom ${i}` });
    }
    const { categories } = await actions.listCategories.handle({});
    for (let i = 0; i < 15; i++) expect(categories).toContain(`Custom ${i}`);
  });

  test("deleting hides a type case-insensitively; re-adding restores it", async () => {
    await actions.deleteCategory.handle({ category: "custom 3" });
    expect((await actions.listCategories.handle({})).categories).not.toContain("Custom 3");
    await actions.addCategory.handle({ category: "CUSTOM 3" });
    expect((await actions.listCategories.handle({})).categories).toContain("Custom 3");
  });

  test("built-ins come first", async () => {
    const { categories } = await actions.listCategories.handle({});
    expect(categories.slice(0, 6)).toEqual(["Work", "Sleep", "Social", "Scroll", "Read", "Exercise"]);
  });
});

describe("validation", () => {
  test("rejects colors outside the swatches", async () => {
    await expect(actions.setCategoryColor.handle({ category: "Work", color: "#000" })).rejects.toThrow();
  });
});

describe("setSlots", () => {
  test("a name matching a type ignoring case uses that type's spelling", async () => {
    await actions.setSlots.handle({ date: "2026-12-02", slots: [8], category: "work" });
    const { entries } = await actions.listEntries.handle({});
    expect(entries.find((e) => e.date === "2026-12-02")?.category).toBe("Work");
  });

  test("logging hours with a deleted type brings it back", async () => {
    await actions.deleteCategory.handle({ category: "Read" });
    expect((await actions.listCategories.handle({})).categories).not.toContain("Read");
    await actions.setSlots.handle({ date: "2026-12-03", slots: [8], category: "read" });
    expect((await actions.listCategories.handle({})).categories).toContain("Read");
    const { entries } = await actions.listEntries.handle({});
    expect(entries.find((e) => e.date === "2026-12-03")?.category).toBe("Read");
  });
});
