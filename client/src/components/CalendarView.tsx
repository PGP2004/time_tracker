import { useMemo } from "react";
import type { Entry } from "../data";
import { fmt, parseDate } from "../time";
import { Header, type View } from "./Header";
import { StatsBox } from "./StatsBox";
import { useDayRangeSelection } from "./useDayRangeSelection";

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
                  // Selected days sit above neighbors so the outline shows.
                  inSelection ? "z-10" : ""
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
                    // Selected days have blue numbers, matching the outline.
                    className={`leading-none ${
                      inSelection
                        ? "text-[var(--accent)]"
                        : day > today
                          ? "text-[var(--dim)]"
                          : ""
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
