// A day as data: half-hour slots (0–47), the blocks they form, and the
// selection. Pure functions only (no React), so they're easy to test.
//
// A block is a run of consecutive half hours with the same category
// and note; empty time is split into whole hours (or the empty half of
// one). Blocks are what the day view shows and selects, so a selection
// always covers whole blocks.

import { SLOTS_PER_DAY } from "../../shared/actions";
import type { Entry } from "./data";
import { slotLabel } from "./time";

const NOON = 24;

export type Slots = Map<number, Entry>;

/** One row of the day list: a filled block, or a stretch of empty time. */
export type Segment = { start: number; end: number; entry: Entry | null };

export function slotsForDay(entries: Entry[], date: string): Slots {
  const map: Slots = new Map();
  for (const e of entries) {
    if (e.date === date && e.slot !== null) map.set(e.slot, e);
  }
  return map;
}

const sameBlock = (a: Entry, b: Entry | undefined) =>
  !!b && a.category === b.category && a.note === b.note;

export function buildSegments(slots: Slots): Segment[] {
  const segs: Segment[] = [];
  let slot = 0;
  while (slot < SLOTS_PER_DAY) {
    const entry = slots.get(slot) ?? null;
    let end = slot;
    if (entry) {
      while (end + 1 < SLOTS_PER_DAY && sameBlock(entry, slots.get(end + 1))) end++;
    } else if (slot % 2 === 0 && !slots.has(slot + 1)) {
      end = slot + 1; // a fully empty hour is one row
    }
    segs.push({ start: slot, end, entry });
    slot = end + 1;
  }
  return segs;
}

/** The day as two columns: midnight to noon, noon to midnight. */
export function splitAtNoon(segments: Segment[]): [Segment[], Segment[]] {
  const am: Segment[] = [];
  const pm: Segment[] = [];
  for (const seg of segments) {
    if (seg.start < NOON) am.push({ ...seg, end: Math.min(seg.end, NOON - 1) });
    if (seg.end >= NOON) pm.push({ ...seg, start: Math.max(seg.start, NOON) });
  }
  return [am, pm];
}

/** The [start, end] slots of the block containing `slot`. */
export function blockAt(segments: Segment[], slot: number): [number, number] {
  const seg = segments.find((s) => slot >= s.start && slot <= s.end);
  return seg ? [seg.start, seg.end] : [slot, slot];
}

export function firstEmptySlot(slots: Slots, fallback: number): number {
  for (let slot = 0; slot < SLOTS_PER_DAY; slot++) {
    if (!slots.has(slot)) return slot;
  }
  return fallback;
}

/** "4p", "4:30p" — and "4p–6p (2h)", "4p–4:30p (0.5h)" for a range. */
function rangeLabel(start: number, end: number): string {
  const hours = (end - start + 1) / 2;
  return hours === 1 && start % 2 === 0
    ? slotLabel(start)
    : `${slotLabel(start)}–${slotLabel(end + 1)} (${hours}h)`;
}

// --- Selection -----------------------------------------------------

export type Selection = {
  start: number;
  end: number;
  /** Start half an hour later / end half an hour earlier (the picker's
   *  start and end time buttons). */
  trimStart: boolean;
  trimEnd: boolean;
  /** Whether the `$ fill` picker is open. */
  open: boolean;
  /** The category chosen in the picker (saved when it closes). */
  chosen: string | null;
  /** The picker's note draft. */
  note: string;
  /** The slot to keep scrolled into view. */
  focus: number;
};

type SelectionAction =
  /** Tap a row: open its block, or with `extend` (shift) stretch to it. */
  | { type: "tap"; slot: number; extend: boolean; segments: Segment[]; slots: Slots }
  /** Drag across rows: select from one to the other. */
  | { type: "range"; from: number; to: number; segments: Segment[]; slots: Slots }
  | { type: "note"; note: string }
  | { type: "choose"; category: string }
  | { type: "toggleTrimStart" }
  | { type: "toggleTrimEnd" }
  | { type: "close" }
  /** After saving: move on to the rest of the next hour, picker closed. */
  | { type: "advance" };

export function initialSelection(segments: Segment[], slot: number): Selection {
  const [start, end] = blockAt(segments, slot);
  return { ...closedFields, start, end, focus: start };
}

const closedFields = {
  open: false,
  chosen: null,
  note: "",
  trimStart: false,
  trimEnd: false,
} as const;

/** The slots a selection actually covers, after trimming. */
export function selectedRange(s: Selection): [number, number] {
  return [s.trimStart ? s.start + 1 : s.start, s.trimEnd ? s.end - 1 : s.end];
}

/** Toggling a trim is allowed only if at least half an hour is left. */
function toggleTrim(s: Selection, which: "trimStart" | "trimEnd"): Selection {
  const next = { ...s, [which]: !s[which] };
  const [start, end] = selectedRange(next);
  return end >= start ? next : s;
}

export function selectionReducer(s: Selection, action: SelectionAction): Selection {
  switch (action.type) {
    case "note":
      return { ...s, note: action.note };
    case "choose":
      return { ...s, chosen: action.category };
    case "toggleTrimStart":
      return toggleTrim(s, "trimStart");
    case "toggleTrimEnd":
      return toggleTrim(s, "trimEnd");
    case "close":
      return { ...s, ...closedFields };
    case "advance": {
      const next = Math.min(SLOTS_PER_DAY - 1, selectedRange(s)[1] + 1);
      const end = Math.min(SLOTS_PER_DAY - 1, next | 1); // to the end of that hour
      return { ...s, ...closedFields, start: next, end, focus: next };
    }
    case "range":
      return opened(s, action.from, action.to, action.segments, action.slots);
    case "tap": {
      const { slot, extend, segments, slots } = action;
      if (extend) {
        const stretched = opened(s, Math.min(s.start, slot), Math.max(s.end, slot), segments, slots);
        // Stretching keeps what you'd already chosen and typed.
        return s.open && s.chosen ? { ...stretched, chosen: s.chosen, note: s.note } : stretched;
      }
      // Tapping the open selection closes it; any other row opens that one.
      if (s.open && slot >= s.start && slot <= s.end) return { ...s, ...closedFields };
      return opened(s, slot, slot, segments, slots);
    }
  }
}

/** Open the picker on the blocks from `a` to `b`, snapped outward. */
function opened(s: Selection, a: number, b: number, segments: Segment[], slots: Slots): Selection {
  const start = blockAt(segments, Math.min(a, b))[0];
  const end = blockAt(segments, Math.max(a, b))[1];
  const base: Selection = { ...s, ...closedFields, open: true, start, end, focus: b };
  return {
    ...base,
    // Start from what's there: the range's shared category, and the
    // first block's note.
    chosen: describeSelection(base, slots).category,
    note: slots.get(start)?.note ?? "",
  };
}

/** What the picker shows about a selection, and what saving would do. */
export function describeSelection(s: Selection, slots: Slots) {
  const [start, end] = selectedRange(s);
  const covered = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  const first = slots.get(start)?.category;
  const note = s.note.trim();
  return {
    slots: covered,
    label: rangeLabel(start, end),
    startLabel: slotLabel(start),
    endLabel: slotLabel(end + 1),
    hours: covered.length / 2,
    filled: covered.some((slot) => slots.has(slot)),
    /** The category, only when every selected slot shares it. */
    category: first && covered.every((slot) => slots.get(slot)?.category === first) ? first : null,
    /** Whether closing the picker should save: a category is chosen and
     *  the selection doesn't already hold exactly that and the note. */
    unsaved:
      s.chosen !== null &&
      !covered.every(
        (slot) => slots.get(slot)?.category === s.chosen && slots.get(slot)?.note === note,
      ),
  };
}
