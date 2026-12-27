import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Entry } from "../data";
import { fmt, parseDate } from "../time";
import { Header, type View } from "./Header";
import { StatsBox, type DayRange } from "./StatsBox";

export function CalendarView({
  entries,
  monthCursor,
  setMonthCursor,
  today,
  onOpenDay,
  onSelectDay,
  colorFor,
  view,
  onViewChange,
}: {
  entries: Entry[];
  monthCursor: { year: number; month: number };
  setMonthCursor: (cursor: { year: number; month: number }) => void;
  today: string;
  onOpenDay: (day: string) => void;
  onSelectDay: (day: string) => void;
  /** Resolved category color (user's settings choice or default). */
  colorFor: (category: string) => string;
  view: View;
  onViewChange: (view: View) => void;
}) {
  const { year, month } = monthCursor;
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7;

  const byDay = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const e of entries) {
      if (!e.date.startsWith(monthPrefix)) continue;
      const day = map.get(e.date) ?? new Map<string, number>();
      day.set(e.category, (day.get(e.category) ?? 0) + e.minutes);
      map.set(e.date, day);
    }
    return map;
  }, [entries, monthPrefix]);

  const gridRows = Math.ceil((leadingBlanks + daysInMonth) / 7);

  const { selection, clearSelection, isDragging, tapDay, gridRef, gridHandlers } =
    useDayRangeSelection(
      { monthPrefix, daysInMonth, leadingBlanks, gridRows },
      { onSelectDay, onOpenDay },
    );

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1);
    setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
    // A different month starts back on the month breakdown.
    clearSelection();
  }

  const monthName = new Date(year, month, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
  const selectionIsRange = !!selection && selection.start !== selection.end;

  // Selection bounds as day numbers (a selection never leaves the
  // shown month), for the per-cell outline edges below.
  const selectionStartNum = selection ? Number(selection.start.slice(8, 10)) : 0;
  const selectionEndNum = selection ? Number(selection.end.slice(8, 10)) : 0;

  return (
    <>
      <Header
        title={<h1 className="truncate">{monthName}</h1>}
        titleGapClass="gap-2"
        prevLabel="Previous month"
        nextLabel="Next month"
        onPrev={() => shiftMonth(-1)}
        onNext={() => shiftMonth(1)}
        view={view}
        onViewChange={onViewChange}
      />

      <div className="mt-4 flex flex-col border-2 border-[var(--box)] bg-black group-data-[fill]/panel:flex-1">
        <div
          className="grid grid-cols-7 border-b-2 border-[var(--border)]"
          aria-hidden
        >
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div
              key={d}
              className="border-r-2 border-[var(--border)] py-1.5 text-center italic"
            >
              {d}
            </div>
          ))}
        </div>

        <div
          ref={gridRef}
          // pan-y: vertical swipes scroll the page, sideways drags
          // select a range (then can roam vertically). pinch-zoom
          // stays available; double-tap zoom doesn't fight the
          // double-tap-to-open gesture.
          className={`grid flex-1 auto-rows-[minmax(2.25rem,1fr)] grid-cols-7 select-none [-webkit-touch-callout:none] [touch-action:pan-y_pinch-zoom] ${
            isDragging ? "cursor-grabbing" : "cursor-pointer"
          }`}
          role="group"
          aria-label={monthName}
          {...gridHandlers}
          onContextMenu={(e) => e.preventDefault()}
        >
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div
              key={`blank-${i}`}
              aria-hidden
              className="aspect-square border-b-2 border-r-2 border-[var(--border)] group-data-[fill]/panel:aspect-auto"
            />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dayNum) => {
            const day = `${monthPrefix}${String(dayNum).padStart(2, "0")}`;
            const totals = byDay.get(day);
            const total = totals ? [...totals.values()].reduce((a, b) => a + b, 0) : 0;
            const segments = totals
              ? [...totals.entries()]
                  .map(([name, minutes]) => ({ name, minutes }))
                  .sort((a, b) => b.minutes - a.minutes)
              : [];
            const isToday = day === today;
            const inSelection =
              !!selection &&
              dayNum >= selectionStartNum &&
              dayNum <= selectionEndNum;
            // One continuous outline around the whole swath: a
            // selected cell draws an edge band only where the
            // neighbor across that edge isn't selected, so bands
            // join into a single perimeter (staircase included)
            // instead of a thick box per cell. A 1-day selection
            // draws all four — the same box, just smaller swath.
            // Bands straddle the 2px grid lines on the top/left
            // (offset -2) and cover them on the bottom/right, so
            // the perimeter is a uniform 3px with no gray ticks.
            const col = (leadingBlanks + dayNum - 1) % 7;
            const edgeTop = inSelection && dayNum - 7 < selectionStartNum;
            const edgeBottom = inSelection && dayNum + 7 > selectionEndNum;
            const edgeLeft =
              inSelection && (col === 0 || dayNum - 1 < selectionStartNum);
            const edgeRight =
              inSelection && (col === 6 || dayNum + 1 > selectionEndNum);
            return (
              <button
                key={day}
                type="button"
                aria-label={`${parseDate(day).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}${isToday ? ", today" : ""}${
                  inSelection
                    ? selectionIsRange
                      ? ", in selected range"
                      : ", selected"
                    : ""
                }, ${
                  total > 0
                    ? `${fmt(total)} filled: ${segments
                        .map((s) => `${s.name} ${fmt(s.minutes)}`)
                        .join(", ")}`
                    : "nothing filled"
                }`}
                aria-pressed={inSelection}
                onClick={(e) => {
                  // Pointer taps/drags are handled on the grid;
                  // click only fires here for keyboard/AT (detail 0).
                  if (e.detail === 0) tapDay(day, e.shiftKey);
                }}
                className={`relative flex aspect-square flex-col group-data-[fill]/panel:aspect-auto border-b-2 border-r-2 border-[var(--border)] px-0.5 py-1 text-left transition-colors duration-100 focus-visible:z-20 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--syn-yellow)] sm:p-1.5 ${
                  // Uniform fill for the whole selection; today
                  // gets a small dot beside its date instead of a
                  // competing border.
                  inSelection ? "z-10 bg-[rgba(130,170,255,0.14)]" : ""
                }`}
              >
                {[
                  edgeTop && { top: -2, height: 3, left: edgeLeft ? -2 : 0, right: 0 },
                  edgeBottom && { bottom: 0, height: 3, left: edgeLeft ? -2 : 0, right: 0 },
                  edgeLeft && { left: -2, width: 3, top: edgeTop ? -2 : 0, bottom: 0 },
                  edgeRight && { right: 0, width: 3, top: edgeTop ? -2 : 0, bottom: 0 },
                ].map(
                  (style, i) =>
                    style && (
                      <span
                        key={i}
                        aria-hidden
                        className="pointer-events-none absolute bg-[var(--accent)]"
                        style={style}
                      />
                    ),
                )}
                <span className="flex items-center gap-1.5">
                  <span
                    className={`leading-none ${
                      day > today ? "text-[var(--dim)]" : ""
                    }`}
                  >
                    {dayNum}
                  </span>
                  {isToday && (
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 shrink-0 bg-[var(--accent)]"
                    />
                  )}
                </span>
                <span className="flex-1" />
              </button>
            );
          })}
        </div>
      </div>

      <StatsBox
        byDay={byDay}
        selection={selection}
        year={year}
        monthName={monthName}
        colorFor={colorFor}
        onShowMonth={clearSelection}
      />
    </>
  );
}

// --- Day range selection --------------------------------------------
// Everything about picking days: tap, double-tap to open, shift-click
// to extend, and drag across the grid to select a range.

type MonthGrid = {
  monthPrefix: string;
  daysInMonth: number;
  leadingBlanks: number;
  gridRows: number;
};

const orderedRange = (a: string, b: string): DayRange =>
  a <= b ? { start: a, end: b } : { start: b, end: a };

function useDayRangeSelection(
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
  // 450ms opens it in day view. Shift-click extends the current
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
    if (last && last.day === day && nowMs - last.at < 450) {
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
      threshold: e.pointerType === "touch" ? 10 : 4,
      active: false,
      rect,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture is an enhancement; moves over the grid still land.
    }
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
