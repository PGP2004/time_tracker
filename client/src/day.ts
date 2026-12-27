// A day's hours as data: slots, the blocks they form, and the hour
// selection. Pure functions only (no React), so they're easy to test.
//
// A block is a run of consecutive hours with the same category and
// note. It's the unit the day view shows and selects: a selection
// always snaps to whole blocks, so a block is never cut in half.

import type { Entry } from "./data";
import { hourLabel } from "./time";

export type Slots = Map<number, Entry>;

/** One row of the day list: a filled block, or a single empty hour. */
export type Segment = { start: number; end: number; entry: Entry | null };

export function slotsForDay(entries: Entry[], date: string): Slots {
  const map: Slots = new Map();
  for (const e of entries) {
    if (e.date === date && e.slot !== null) map.set(e.slot, e);
  }
  return map;
}

export function buildSegments(slots: Slots): Segment[] {
  const segs: Segment[] = [];
  let hour = 0;
  while (hour < 24) {
    const entry = slots.get(hour) ?? null;
    let end = hour;
    if (entry) {
      while (end + 1 < 24) {
        const next = slots.get(end + 1);
        if (!next || next.category !== entry.category || next.note !== entry.note) break;
        end++;
      }
    }
    segs.push({ start: hour, end, entry });
    hour = end + 1;
  }
  return segs;
}

/** The [start, end] hours of the block containing `hour`. */
export function blockAt(segments: Segment[], hour: number): [number, number] {
  const seg = segments.find((s) => hour >= s.start && hour <= s.end);
  return seg ? [seg.start, seg.end] : [hour, hour];
}

export function firstEmptySlot(slots: Slots, fallback: number): number {
  for (let hour = 0; hour < 24; hour++) {
    if (!slots.has(hour)) return hour;
  }
  return fallback;
}

// --- Selection -----------------------------------------------------

export type Selection = {
  start: number;
  end: number;
  /** True after selecting one hour/block: the next tap on a different
   *  hour stretches the selection instead of moving it. */
  anchored: boolean;
  /** Whether the `$ fill` picker is open. */
  open: boolean;
  /** The picker's note draft. */
  note: string;
  /** The hour to keep scrolled into view. */
  focus: number;
};

export type SelectionAction =
  | { type: "tap"; hour: number; extend: boolean; segments: Segment[]; slots: Slots }
  | { type: "note"; note: string }
  | { type: "close" }
  /** After a fill: move on to the next hour, picker closed. */
  | { type: "advance" };

export function initialSelection(hour: number): Selection {
  return { start: hour, end: hour, anchored: false, open: false, note: "", focus: hour };
}

const closed = (s: Selection): Selection => ({ ...s, open: false, note: "", anchored: false });

export function selectionReducer(s: Selection, action: SelectionAction): Selection {
  switch (action.type) {
    case "note":
      return { ...s, note: action.note };
    case "close":
      return closed(s);
    case "advance": {
      const next = Math.min(23, s.end + 1);
      return { ...closed(s), start: next, end: next, focus: next };
    }
    case "tap":
      return tap(s, action);
  }
}

function tap(
  s: Selection,
  { hour, extend, segments, slots }: Extract<SelectionAction, { type: "tap" }>,
): Selection {
  const [blockStart, blockEnd] = blockAt(segments, hour);
  const inside = hour >= s.start && hour <= s.end;
  const focused = { ...s, focus: hour };
  // Stretch to cover this hour, snapping outward to block bounds.
  const stretched: Selection = {
    ...focused,
    start: blockAt(segments, Math.min(s.start, blockStart))[0],
    end: blockAt(segments, Math.max(s.end, blockEnd))[1],
    anchored: false,
  };
  // Select just this hour's block, starting from its note.
  const block: Selection = {
    ...focused,
    start: blockStart,
    end: blockEnd,
    anchored: true,
    note: slots.get(blockStart)?.note ?? "",
  };

  if (!s.open) {
    return extend && !inside
      ? { ...stretched, open: true, note: slots.get(s.start)?.note ?? "" }
      : { ...block, open: true };
  }
  if ((s.anchored || extend) && !inside) return stretched;
  if (s.anchored && inside) return closed(focused);
  return block;
}

/** What the picker shows about a selection. */
export function describeSelection(s: Selection, slots: Slots) {
  const hours = Array.from({ length: s.end - s.start + 1 }, (_, i) => s.start + i);
  const first = slots.get(s.start)?.category;
  return {
    hours,
    label:
      s.start === s.end
        ? hourLabel(s.start)
        : `${hourLabel(s.start)}–${hourLabel(s.end + 1)} (${hours.length}h)`,
    filled: hours.some((h) => slots.has(h)),
    /** The category, only when every selected hour shares it. */
    category: first && hours.every((h) => slots.get(h)?.category === first) ? first : null,
  };
}
