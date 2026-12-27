import { describe, expect, test } from "bun:test";
import { tqdmBar } from "./components/StatsBox";
import type { Entry } from "./data";
import {
  blockAt,
  buildSegments,
  describeSelection,
  initialSelection,
  selectionReducer,
  type Selection,
  type Slots,
} from "./day";

let id = 0;
function slotsOf(...fills: [hour: number, category: string, note?: string][]): Slots {
  const slots: Slots = new Map();
  for (const [hour, category, note = ""] of fills) {
    const entry: Entry = { id: ++id, date: "2026-12-26", category, minutes: 60, slot: hour, note };
    slots.set(hour, entry);
  }
  return slots;
}

describe("blocks", () => {
  test("consecutive hours with the same category and note form one block", () => {
    const slots = slotsOf([9, "Work"], [10, "Work"], [11, "Work", "standup"], [12, "Sleep"]);
    const segments = buildSegments(slots);
    expect(blockAt(segments, 10)).toEqual([9, 10]);
    expect(blockAt(segments, 11)).toEqual([11, 11]);
    expect(blockAt(segments, 3)).toEqual([3, 3]);
    expect(segments).toHaveLength(9 + 2 + 1 + 11);
  });
});

describe("selection", () => {
  const slots = slotsOf([9, "Work"], [10, "Work"], [11, "Sleep"]);
  const segments = buildSegments(slots);
  const tap = (s: Selection, hour: number, extend = false) =>
    selectionReducer(s, { type: "tap", hour, extend, segments, slots });

  test("tapping a block selects the whole block and opens the picker", () => {
    const s = tap(initialSelection(0), 10);
    expect(s).toMatchObject({ start: 9, end: 10, open: true, anchored: true });
  });

  test("a second tap stretches across, snapping to block bounds", () => {
    const s = tap(tap(initialSelection(0), 7), 10);
    expect(s).toMatchObject({ start: 7, end: 10, open: true, anchored: false });
  });

  test("tapping the selected block again closes the picker", () => {
    const s = tap(tap(initialSelection(0), 10), 9);
    expect(s.open).toBe(false);
  });

  test("advance moves to the hour after the selection", () => {
    const s = selectionReducer(tap(initialSelection(0), 10), { type: "advance" });
    expect(s).toMatchObject({ start: 11, end: 11, open: false, note: "" });
  });

  test("a mixed selection has no category, so the picker starts with none chosen", () => {
    const mixed = tap(tap(initialSelection(0), 9), 11);
    expect(describeSelection(mixed, slots).category).toBeNull();
    const work = tap(initialSelection(0), 9);
    expect(describeSelection(work, slots).category).toBe("Work");
  });
});

describe("tqdm bar", () => {
  test("every fill step in a cell looks different (none reuses the full glyph)", () => {
    const steps = [0.2, 0.4, 0.6, 0.8, 1].map((f) => tqdmBar(f, 1).filled);
    expect(new Set(steps).size).toBe(steps.length);
  });

  test("always fills exactly the given number of cells", () => {
    for (const f of [0, 0.01, 0.33, 0.5, 0.99, 1]) {
      const { filled, empty } = tqdmBar(f, 10);
      expect([...filled].length + empty.length).toBe(10);
    }
  });
});
