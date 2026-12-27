import { beforeAll, describe, expect, test } from "bun:test";

// Use a throwaway in-memory database, set before the module opens it.
process.env.TIME_LOG_DB = ":memory:";
let actions: typeof import("./actions").actions;
beforeAll(async () => {
  ({ actions } = await import("./actions"));
});

describe("listCategories", () => {
  test("keeps every custom type, not just the 10 most recent", () => {
    for (let i = 0; i < 15; i++) {
      actions.setSlots.handle({ date: "2026-12-01", slots: [i], category: `Custom ${i}` });
    }
    const { categories } = actions.listCategories.handle({});
    for (let i = 0; i < 15; i++) expect(categories).toContain(`Custom ${i}`);
  });

  test("deleting hides a type case-insensitively; re-adding restores it", () => {
    actions.deleteCategory.handle({ category: "custom 3" });
    expect(actions.listCategories.handle({}).categories).not.toContain("Custom 3");
    actions.addCategory.handle({ category: "CUSTOM 3" });
    expect(actions.listCategories.handle({}).categories).toContain("Custom 3");
  });

  test("built-ins come first", () => {
    const { categories } = actions.listCategories.handle({});
    expect(categories.slice(0, 6)).toEqual(["Work", "Sleep", "Social", "Scroll", "Read", "Exercise"]);
  });
});

describe("validation", () => {
  test("rejects colors outside the swatches", () => {
    expect(() => actions.setCategoryColor.handle({ category: "Work", color: "#000" })).toThrow();
  });
});
