import { describe, expect, test } from "bun:test";
import { SLOT_MINUTES } from "../../shared/actions";
import type { Entry } from "./data";
import {
  blockAt,
  buildSegments,
  describeSelection,
  initialSelection,
  selectedRange,
  selectionReducer,
  splitAtNoon,
  type Selection,
  type Slots,
} from "./day";

let id = 0;
/** Fill half-hour slots: [slot, category, note?]. */
function slotsOf(...fills: [slot: number, category: string, note?: string][]): Slots {
  const slots: Slots = new Map();
  for (const [slot, category, note = ""] of fills) {
    const entry: Entry = { id: ++id, date: "2026-12-26", category, minutes: SLOT_MINUTES, slot, note };
    slots.set(slot, entry);
  }
  return slots;
}

describe("blocks", () => {
  test("consecutive halves with the same category and note form one block", () => {
    // 9a–10a Work, 10a–10:30a Work "standup", 10:30a–11a empty
    const segments = buildSegments(slotsOf([18, "Work"], [19, "Work"], [20, "Work", "standup"]));
    expect(blockAt(segments, 19)).toEqual([18, 19]);
    expect(blockAt(segments, 20)).toEqual([20, 20]);
    expect(blockAt(segments, 21)).toEqual([21, 21]); // the empty half of 10a
  });

  test("a fully empty hour is one row", () => {
    const segments = buildSegments(new Map());
    expect(segments).toHaveLength(24);
    expect(blockAt(segments, 7)).toEqual([6, 7]);
  });
});

describe("two columns", () => {
  test("a block crossing noon shows as a piece in each column", () => {
    const slots = slotsOf([22, "Work"], [23, "Work"], [24, "Work"], [25, "Work"]);
    const [am, pm] = splitAtNoon(buildSegments(slots));
    expect(am.find((s) => s.entry)).toMatchObject({ start: 22, end: 23 });
    expect(pm.find((s) => s.entry)).toMatchObject({ start: 24, end: 25 });
  });
});

describe("selection", () => {
  const slots = slotsOf([18, "Work"], [19, "Work"], [20, "Work"], [21, "Work"], [22, "Sleep"], [23, "Sleep"]);
  const segments = buildSegments(slots);
  const start = initialSelection(segments, 0);
  const tap = (s: Selection, slot: number, extend = false) =>
    selectionReducer(s, { type: "tap", slot, extend, segments, slots });

  test("tapping a block selects it, opens the picker, and starts from its category", () => {
    expect(tap(start, 20)).toMatchObject({ start: 18, end: 21, open: true, chosen: "Work" });
  });

  test("shift-tapping stretches across, snapping to block bounds", () => {
    expect(tap(tap(start, 14), 20, true)).toMatchObject({ start: 14, end: 21, open: true });
  });

  test("dragging selects from one row to another", () => {
    const dragged = selectionReducer(start, { type: "range", from: 20, to: 14, segments, slots });
    expect(dragged).toMatchObject({ start: 14, end: 21, open: true });
  });

  test("tapping the selected block again closes the picker", () => {
    expect(tap(tap(start, 20), 18).open).toBe(false);
  });

  test("tapping another block while open opens that one instead", () => {
    expect(tap(tap(start, 20), 14)).toMatchObject({ start: 14, end: 15, open: true });
  });

  test("the start and end buttons each trim half an hour, and undo", () => {
    const hour = tap(start, 14); // the empty 7a hour: slots 14–15
    const endEarly = selectionReducer(hour, { type: "toggleTrimEnd" });
    expect(selectedRange(endEarly)).toEqual([14, 14]);
    expect(selectedRange(selectionReducer(endEarly, { type: "toggleTrimEnd" }))).toEqual([14, 15]);
    const startLate = selectionReducer(hour, { type: "toggleTrimStart" });
    expect(selectedRange(startLate)).toEqual([15, 15]);
    // Trimming both ends of one hour would leave nothing, so it's refused.
    expect(selectedRange(selectionReducer(endEarly, { type: "toggleTrimStart" }))).toEqual([14, 14]);
  });

  test("advance moves to the rest of the next hour", () => {
    const half = selectionReducer(tap(start, 14), { type: "toggleTrimEnd" }); // 7a–7:30a
    expect(selectionReducer(half, { type: "advance" })).toMatchObject({ start: 15, end: 15, open: false });
    const whole = tap(start, 14); // 7a–8a
    expect(selectionReducer(whole, { type: "advance" })).toMatchObject({ start: 16, end: 17 });
  });

  test("closing saves only when something changed", () => {
    const work = tap(start, 18);
    expect(describeSelection(work, slots).unsaved).toBe(false);
    const renamed = selectionReducer(work, { type: "choose", category: "Read" });
    expect(describeSelection(renamed, slots).unsaved).toBe(true);
    const noted = selectionReducer(work, { type: "note", note: "deep work" });
    expect(describeSelection(noted, slots).unsaved).toBe(true);
    expect(describeSelection(tap(start, 0), slots).unsaved).toBe(false); // empty, nothing chosen
  });
});
