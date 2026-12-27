import { describe, expect, test } from "bun:test";
import { sqliteStore } from "../server/store";
import { makeActions } from "./actions";

// The shared rules, run against a throwaway in-memory SQLite store.
const actions = makeActions(sqliteStore(":memory:"));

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
