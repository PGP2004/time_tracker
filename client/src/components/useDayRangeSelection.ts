import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DayRange } from "./StatsBox";

// Everything about picking days: tap, double-tap to open, shift-click
// to extend, and drag across the grid to select a range.

type MonthGrid = {
  monthPrefix: string;
  daysInMonth: number;
  leadingBlanks: number;
  gridRows: number;
};

/** A second tap on the same day within this many ms opens it. */
const DOUBLE_TAP_MS = 450;
/** How far a press must move before it's a drag, not a tap (fingers wobble). */
const TOUCH_DRAG_PX = 10;
const MOUSE_DRAG_PX = 4;

const orderedRange = (a: string, b: string): DayRange =>
  a <= b ? { start: a, end: b } : { start: b, end: a };

export function useDayRangeSelection(
  month: MonthGrid,
  { onSelectDay, onOpenDay }: { onSelectDay: (day: string) => void; onOpenDay: (day: string) => void },
) {
  // One selection abstraction for the stats box and the highlight:
  // a range of days, where a single tapped day is just a 1-day
  // range (start === end). Null (the default) is the whole month.
  // Tapping the single selected day again (or [month]) goes back
  // to the month breakdown. The day-view cursor lives in App and
  // is synced on tap/drag-end; it never drives this highlight, so
  // month view has no box at all — today is just its dot.
  const [selection, setSelection] = useState<DayRange | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const { monthPrefix, daysInMonth, leadingBlanks, gridRows } = month;

  // Single tap selects a day; a second tap on the same day within
  // DOUBLE_TAP_MS opens it in day view. Shift-click extends the current
  // selection to the clicked day (keyboard/mouse alternative to
  // dragging).
  const lastTap = useRef<{ day: string; at: number } | null>(null);
  function tapDay(day: string, extend: boolean) {
    onSelectDay(day);
    if (extend) {
      lastTap.current = null;
      setSelection((current) => orderedRange(current?.start ?? day, day));
      return;
    }
    const nowMs = Date.now();
    const last = lastTap.current;
    if (last && last.day === day && nowMs - last.at < DOUBLE_TAP_MS) {
      lastTap.current = null;
      onOpenDay(day);
      return;
    }
    lastTap.current = { day, at: nowMs };
    setSelection((current) => {
      // Tapping the single selected day again returns to month.
      if (current && current.start === day && current.end === day) {
        return null;
      }
      return { start: day, end: day };
    });
  }

  // Tap vs drag is decided here, in pointer events on the grid —
  // not in the buttons' click, which pointer capture retargets
  // away from the cell. The grid is `touch-action: pan-y`, so a
  // vertical swipe scrolls the page (the browser fires
  // pointercancel, which selects nothing), while a sideways drag
  // is delivered as pointer moves and, once it locks in, can roam
  // in any direction to stretch the range across weeks. A small
  // movement threshold keeps finger wobble from turning a tap
  // into a drag, and the day under the pointer comes from grid
  // geometry (clamped to the month) rather than hit-testing, so
  // dragging past an edge or over the blank cells still extends
  // the range smoothly instead of hitting a dead zone.
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    /** Day the range stretches from (selection start on shift-drag). */
    anchor: string;
    /** Day actually pressed, or null on a blank cell (drag-only). */
    downDay: string | null;
    current: string;
    startX: number;
    startY: number;
    threshold: number;
    active: boolean;
    rect: { left: number; top: number; width: number; height: number };
  } | null>(null);

  function dayAtPoint(
    x: number,
    y: number,
    rect: { left: number; top: number; width: number; height: number },
    clamp: boolean,
  ): string | null {
    const col = Math.floor(((x - rect.left) / rect.width) * 7);
    const row = Math.floor(((y - rect.top) / rect.height) * gridRows);
    if (!clamp && (col < 0 || col > 6 || row < 0 || row >= gridRows)) return null;
    const clampedCol = Math.min(6, Math.max(0, col));
    const clampedRow = Math.min(gridRows - 1, Math.max(0, row));
    const dayNum = clampedRow * 7 + clampedCol - leadingBlanks + 1;
    if (!clamp && (dayNum < 1 || dayNum > daysInMonth)) return null;
    const clampedDay = Math.min(daysInMonth, Math.max(1, dayNum));
    return `${monthPrefix}${String(clampedDay).padStart(2, "0")}`;
  }

  function onGridPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0) return;
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return;
    const downDay = dayAtPoint(e.clientX, e.clientY, rect, false);
    const startDay = downDay ?? dayAtPoint(e.clientX, e.clientY, rect, true);
    if (!startDay) return;
    drag.current = {
      pointerId: e.pointerId,
      anchor: e.shiftKey && selection ? selection.start : startDay,
      downDay,
      current: startDay,
      startX: e.clientX,
      startY: e.clientY,
      threshold: e.pointerType === "touch" ? TOUCH_DRAG_PX : MOUSE_DRAG_PX,
      active: false,
      rect,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onGridPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== e.pointerId) return;
    // Latest coalesced point, so fast drags don't lag a frame.
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const point = coalesced[coalesced.length - 1];
    const x = point?.clientX ?? e.clientX;
    const y = point?.clientY ?? e.clientY;
    let justActivated = false;
    if (!state.active) {
      if (Math.hypot(x - state.startX, y - state.startY) < state.threshold) {
        return;
      }
      state.active = true;
      justActivated = true;
      lastTap.current = null;
      setIsDragging(true);
    }
    const day = dayAtPoint(x, y, state.rect, true);
    if (!day) return;
    if (justActivated || day !== state.current) {
      state.current = day;
      // Live highlight + stats. The day-view cursor syncs only on
      // release, so dragging doesn't re-render the whole app.
      setSelection(orderedRange(state.anchor, day));
    }
  }

  function finishDrag(day: string) {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    setIsDragging(false);
    setSelection(orderedRange(state.anchor, day));
    onSelectDay(day);
    lastTap.current = null;
  }

  function onGridPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
    if (state.active || moved >= state.threshold) {
      // A fast flick may deliver no move events; the release point
      // still decides where the range ends.
      finishDrag(dayAtPoint(e.clientX, e.clientY, state.rect, true) ?? state.current);
      return;
    }
    drag.current = null;
    if (state.downDay) tapDay(state.downDay, e.shiftKey);
  }

  function onGridPointerCancel(e: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== e.pointerId) return;
    // Scrolling (or a pinch) took the gesture. An unstarted drag
    // selects nothing; a live range keeps what was highlighted.
    if (state.active) {
      finishDrag(state.current);
    } else {
      drag.current = null;
    }
  }


  return {
    selection,
    clearSelection: () => setSelection(null),
    isDragging,
    tapDay,
    gridRef,
    gridHandlers: {
      onPointerDown: onGridPointerDown,
      onPointerMove: onGridPointerMove,
      onPointerUp: onGridPointerUp,
      onPointerCancel: onGridPointerCancel,
      onLostPointerCapture: onGridPointerCancel,
    },
  };
}
