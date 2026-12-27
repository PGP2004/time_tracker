import { beforeAll, describe, expect, test } from "bun:test";

// Use a throwaway in-memory database, set before the module opens it.
process.env.TIME_LOG_DB = ":memory:";
let actions: typeof import("./actions").actions;
beforeAll(async () => {
  ({ actions } = await import("./actions"));
});

const call = <K extends keyof typeof actions>(name: K, args: unknown) => {
  const a = actions[name];
  return a.run(a.input.parse(args) as never) as ReturnType<(typeof actions)[K]["run"]>;
};

describe("listCategories", () => {
  test("keeps every custom type, not just the 10 most recent", () => {
    for (let i = 0; i < 15; i++) {
      call("setSlots", { date: "2026-12-01", slots: [i], category: `Custom ${i}` });
    }
    const { categories } = call("listCategories", {});
    for (let i = 0; i < 15; i++) expect(categories).toContain(`Custom ${i}`);
  });

  test("deleting hides a type case-insensitively; re-adding restores it", () => {
    call("deleteCategory", { category: "custom 3" });
    expect(call("listCategories", {}).categories).not.toContain("Custom 3");
    call("addCategory", { category: "CUSTOM 3" });
    expect(call("listCategories", {}).categories).toContain("Custom 3");
  });

  test("built-ins come first", () => {
    const { categories } = call("listCategories", {});
    expect(categories.slice(0, 6)).toEqual(["Work", "Sleep", "Social", "Scroll", "Read", "Exercise"]);
  });
});

describe("validation", () => {
  test("rejects colors outside the swatches", () => {
    expect(() => call("setCategoryColor", { category: "Work", color: "#000" })).toThrow();
  });
});
