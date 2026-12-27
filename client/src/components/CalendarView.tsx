import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Entry } from "../api";
import {
  fmt,
  fmtHours,
  parseDate,
  tqdmBar,
} from "../lib/time";
import { Header, type View } from "./Header";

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

  // One selection abstraction for the stats box and the highlight:
  // a range of days, where a single tapped day is just a 1-day
  // range (start === end). Null (the default) is the whole month.
  // Tapping the single selected day again (or [month]) goes back
  // to the month breakdown. The day-view cursor lives in App and
  // is synced on tap/drag-end; it never drives this highlight, so
  // month view has no box at all — today is just its dot.
  const [selection, setSelection] = useState<{
    start: string;
    end: string;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1);
    setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
    // A different month starts back on the month breakdown.
    setSelection(null);
  }

  const orderedRange = (a: string, b: string) =>
    a <= b ? { start: a, end: b } : { start: b, end: a };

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

  // Stats for the box under the calendar (calendar view only):
  // per-category totals, biggest first, for the selected day/range
  // — or the whole month when nothing is selected.
  const stats = useMemo(() => {
    const totals = new Map<string, number>();
    for (const [day, dayTotals] of byDay) {
      if (selection && (day < selection.start || day > selection.end)) {
        continue;
      }
      for (const [category, minutes] of dayTotals) {
        totals.set(category, (totals.get(category) ?? 0) + minutes);
      }
    }
    const rows = [...totals.entries()]
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes);
    return { rows, total: rows.reduce((sum, r) => sum + r.minutes, 0) };
  }, [selection, byDay]);

  const monthName = new Date(year, month, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });

  const selectionIsRange = !!selection && selection.start !== selection.end;
  const shortDate = (day: string) =>
    parseDate(day).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(parseDate(day).getFullYear() === year ? {} : { year: "numeric" }),
    });
  // "Dec 26" for one day, "Dec 20–26" (same month) or
  // "Dec 20–Jan 2" for a range.
  const statsLabel = !selection
    ? monthName
    : !selectionIsRange
      ? shortDate(selection.start)
      : selection.start.slice(0, 7) === selection.end.slice(0, 7)
        ? `${shortDate(selection.start)}–${parseDate(selection.end).getDate()}`
        : `${shortDate(selection.start)}–${shortDate(selection.end)}`;

  // tqdm bars stretch to the terminal width: measure the stats
  // list and give the bar whatever character cells are left after
  // the label, percent, pipes, and hours/total columns. PixelCode
  // advances 672/1008em per character at the page's fixed 14px, so
  // one cell is 14 * 2/3 px; a fallback mono is narrower, which
  // only shortens the bar, never overflows it.
  const statsListRef = useRef<HTMLUListElement>(null);
  const [statsWidth, setStatsWidth] = useState(0);
  useEffect(() => {
    const el = statsListRef.current;
    if (!el) return;
    const measure = () => setStatsWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [stats.rows.length]);

  const statsLabelChars = Math.min(
    10,
    Math.max(0, ...stats.rows.map((r) => r.name.length)),
  );
  const statsRightChars = Math.max(
    0,
    ...stats.rows.map(
      (r) => `${fmtHours(r.minutes)}/${fmtHours(stats.total)}`.length,
    ),
  );
  // label + ":" + " " + "100%" + "|" + bar + "|" + " " + hours/total
  const statsFixedChars = statsLabelChars + 1 + 1 + 4 + 1 + 1 + 1 + statsRightChars;
  const statsBarCells =
    statsWidth > 0
      ? Math.max(6, Math.min(40, Math.floor(statsWidth / (14 * (2 / 3))) - statsFixedChars))
      : 10;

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

      <div className="mt-4 border-2 border-[var(--box)] bg-black">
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
          className={`grid grid-cols-7 select-none [-webkit-touch-callout:none] [touch-action:pan-y_pinch-zoom] ${
            isDragging ? "cursor-grabbing" : "cursor-pointer"
          }`}
          role="group"
          aria-label={monthName}
          onPointerDown={onGridPointerDown}
          onPointerMove={onGridPointerMove}
          onPointerUp={onGridPointerUp}
          onPointerCancel={onGridPointerCancel}
          onLostPointerCapture={onGridPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
        >
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div
              key={`blank-${i}`}
              aria-hidden
              className="aspect-square border-b-2 border-r-2 border-[var(--border)]"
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
                className={`relative flex aspect-square min-h-0 flex-col border-b-2 border-r-2 border-[var(--border)] px-0.5 py-1 text-left transition-colors duration-100 focus-visible:z-20 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--syn-yellow)] sm:p-1.5 ${
                  // Uniform fill for the whole selection; today
                  // gets a small dot beside its date instead of a
                  // competing border.
                  inSelection ? "z-10 bg-[rgba(130,170,255,0.14)]" : ""
                }`}
              >
                {edgeTop && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bg-[var(--accent)]"
                    style={{ top: -2, height: 3, left: edgeLeft ? -2 : 0, right: 0 }}
                  />
                )}
                {edgeBottom && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bg-[var(--accent)]"
                    style={{ bottom: 0, height: 3, left: edgeLeft ? -2 : 0, right: 0 }}
                  />
                )}
                {edgeLeft && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bg-[var(--accent)]"
                    style={{ left: -2, width: 3, top: edgeTop ? -2 : 0, bottom: 0 }}
                  />
                )}
                {edgeRight && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bg-[var(--accent)]"
                    style={{ right: 0, width: 3, top: edgeTop ? -2 : 0, bottom: 0 }}
                  />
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

      {/* Stats box — calendar view only, never in day view. Shows
          the selected day/range breakdown, or the month's by
          default. */}
      <section
        aria-label={`${statsLabel} stats`}
        className="mt-3 border-2 border-[var(--box)] bg-black px-4 py-3"
      >
        {/* One line, always: the selection itself is the flag —
            `$ stats --Dec 23–26 [month]`, a single day just
            `$ stats --Dec 26 [month]`. No selection is the month:
            `$ stats --month` with the month name at the right. */}
        <div className="flex flex-nowrap items-baseline gap-x-2">
          <span className="whitespace-nowrap">
            <span className="text-[var(--dim)]">{"$ "}</span>
            <span className="italic text-[var(--syn-purple)]">{"stats "}</span>
            {selection ? (
              <>
                <span className="text-[var(--syn-yellow)]">--</span>
                <span className="text-[var(--syn-green)]">{statsLabel}</span>
              </>
            ) : (
              <span className="text-[var(--syn-yellow)]">--month</span>
            )}
          </span>
          {selection ? (
            <button
              type="button"
              aria-label="Back to month stats"
              onClick={() => setSelection(null)}
              className="ml-auto min-h-0 shrink-0 whitespace-nowrap px-0.5 py-1 leading-none active:text-[var(--accent)]"
            >
              [month]
            </button>
          ) : (
            <span className="ml-auto shrink-0 whitespace-nowrap text-[var(--syn-green)]">
              {statsLabel}
            </span>
          )}
        </div>
        {stats.rows.length === 0 ? (
          <p className="mt-2 text-[var(--dim)]">
            {!selection
              ? "> nothing logged this month"
              : selectionIsRange
                ? "> nothing logged in this range"
                : "> nothing logged this day"}
          </p>
        ) : (
          <>
            <ul ref={statsListRef} className="mt-2 flex flex-col gap-1.5">
              {stats.rows.map((row) => {
                const fraction =
                  stats.total > 0 ? row.minutes / stats.total : 0;
                const percent = Math.round(fraction * 100);
                const bar = tqdmBar(fraction, statsBarCells);
                const right = `${fmtHours(row.minutes)}/${fmtHours(stats.total)}`;
                return (
                  <li key={row.name} className="whitespace-nowrap">
                    <span className="sr-only">
                      {row.name}: {percent}% of logged time, {fmt(row.minutes)}{" "}
                      of {fmt(stats.total)}
                    </span>
                    {/* tqdm line: label, percent, |blocks------|, hours/total */}
                    <span aria-hidden className="flex items-baseline">
                      <span
                        className="shrink-0 truncate text-[var(--text)]"
                        style={{
                          width: `${statsLabelChars + 1}ch`,
                        }}
                      >
                        {row.name}
                        <span className="text-[var(--dim)]">:</span>
                      </span>
                      <span className="w-[5ch] shrink-0 text-right text-[var(--syn-yellow)]">
                        {percent}%
                      </span>
                      <span className="shrink-0 text-[var(--dim)]">|</span>
                      <span
                        className="shrink-0"
                        style={{ color: colorFor(row.name) }}
                      >
                        {bar.filled}
                      </span>
                      <span className="shrink-0 text-[var(--dim)]">
                        {bar.empty}|
                      </span>
                      <span
                        className="shrink-0 text-right text-[var(--syn-yellow)]"
                        style={{ width: `${statsRightChars + 1}ch` }}
                      >
                        {right}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex items-baseline justify-end gap-3 border-t-2 border-[var(--border)] pt-2">
              <span className="shrink-0 text-[var(--syn-yellow)]">
                {fmt(stats.total)}
              </span>
            </div>
          </>
        )}
      </section>
    </>
  );
}
