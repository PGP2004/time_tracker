import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, fmtHours, parseDate, shortDate } from "../time";
import { Prompt } from "./term";

export type DayRange = { start: string; end: string };

type StatsBoxProps = {
  /** Minutes per category, per day, for the shown month. */
  byDay: Map<string, Map<string, number>>;
  /** Selected days, or null for the whole month. */
  selection: DayRange | null;
  year: number;
  monthName: string;
  colorFor: (category: string) => string;
  onShowMonth: () => void;
};

// The stats box under the calendar: per-category totals as
// tqdm-style text bars for the selected day/range, or the month.
export function StatsBox({
  byDay,
  selection,
  year,
  monthName,
  colorFor,
  onShowMonth,
}: StatsBoxProps) {
  const stats = useMemo(() => {
    const totals = new Map<string, number>();
    for (const [day, dayTotals] of byDay) {
      if (selection && (day < selection.start || day > selection.end)) continue;
      for (const [category, minutes] of dayTotals) {
        totals.set(category, (totals.get(category) ?? 0) + minutes);
      }
    }
    const rows = [...totals]
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a, b) => b.minutes - a.minutes);
    return { rows, total: rows.reduce((sum, r) => sum + r.minutes, 0) };
  }, [selection, byDay]);

  const isRange = !!selection && selection.start !== selection.end;
  // "Dec 26", "Dec 20–26" (same month), or "Dec 20–Jan 2".
  const label = !selection
    ? monthName
    : !isRange
      ? shortDate(selection.start, year)
      : selection.start.slice(0, 7) === selection.end.slice(0, 7)
        ? `${shortDate(selection.start, year)}–${parseDate(selection.end).getDate()}`
        : `${shortDate(selection.start, year)}–${shortDate(selection.end, year)}`;

  const barCells = useBarCells(stats.rows, stats.total);

  return (
    <section
      aria-label={`${label} stats`}
      className="mt-3 border-2 border-[var(--box)] bg-black px-4 py-3"
    >
      {/* One line: the selection is the flag — `$ stats --Dec 23–26
          [month]` — or `$ stats --month` with the month at right. */}
      <div className="flex flex-nowrap items-baseline gap-x-2">
        <span className="whitespace-nowrap">
          <Prompt cmd="stats" />
          {selection ? (
            <>
              <span className="text-[var(--syn-yellow)]">--</span>
              <span className="text-[var(--syn-green)]">{label}</span>
            </>
          ) : (
            <span className="text-[var(--syn-yellow)]">--month</span>
          )}
        </span>
        {selection ? (
          <button
            type="button"
            aria-label="Back to month stats"
            onClick={onShowMonth}
            className="ml-auto min-h-0 shrink-0 whitespace-nowrap px-0.5 py-1 leading-none active:text-[var(--accent)]"
          >
            [month]
          </button>
        ) : (
          <span className="ml-auto shrink-0 whitespace-nowrap text-[var(--syn-green)]">
            {label}
          </span>
        )}
      </div>
      {stats.rows.length === 0 ? (
        <p className="mt-2 text-[var(--dim)]">
          {!selection
            ? "> nothing logged this month"
            : isRange
              ? "> nothing logged in this range"
              : "> nothing logged this day"}
        </p>
      ) : (
        <>
          <ul ref={barCells.listRef} className="mt-2 flex flex-col gap-1.5">
            {stats.rows.map((row) => {
              const fraction = stats.total > 0 ? row.minutes / stats.total : 0;
              const percent = Math.round(fraction * 100);
              const bar = tqdmBar(fraction, barCells.cells);
              return (
                <li key={row.name} className="whitespace-nowrap">
                  <span className="sr-only">
                    {row.name}: {percent}% of logged time, {fmt(row.minutes)} of{" "}
                    {fmt(stats.total)}
                  </span>
                  <span aria-hidden className="flex items-baseline">
                    <span
                      className="shrink-0 truncate text-[var(--text)]"
                      style={{ width: `${barCells.labelChars + 1}ch` }}
                    >
                      {row.name}
                      <span className="text-[var(--dim)]">:</span>
                    </span>
                    <span className="w-[5ch] shrink-0 text-right text-[var(--syn-yellow)]">
                      {percent}%
                    </span>
                    <span className="shrink-0 text-[var(--dim)]">|</span>
                    {/* The bar gives way first: if it's wider than the
                        space left, it's clipped so the totals stay in view. */}
                    <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
                      <span style={{ color: colorFor(row.name) }}>{bar.filled}</span>
                      <span className="text-[var(--dim)]">{bar.empty}</span>
                    </span>
                    <span className="shrink-0 text-[var(--dim)]">|</span>
                    <span
                      className="shrink-0 text-right text-[var(--syn-yellow)]"
                      style={{ width: `${barCells.rightChars + 1}ch` }}
                    >
                      {ratio(row.minutes, stats.total)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-baseline justify-end gap-3 border-t-2 border-[var(--border)] pt-2">
            <span className="shrink-0 text-[var(--syn-yellow)]">{fmt(stats.total)}</span>
          </div>
        </>
      )}
    </section>
  );
}

const ratio = (minutes: number, total: number) => `${fmtHours(minutes)}/${fmtHours(total)}`;

// Bars stretch to the list's width: whatever character cells are
// left after the label, percent, pipes, and hours/total columns.
// Pixel Code advances 2/3em per character at the fixed 14px; a
// narrower fallback mono only shortens the bar, never overflows it.
const CELL_PX = 14 * (2 / 3);

function useBarCells(rows: { name: string; minutes: number }[], total: number) {
  const listRef = useRef<HTMLUListElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rows.length]);

  const labelChars = Math.min(10, Math.max(0, ...rows.map((r) => r.name.length)));
  const rightChars = Math.max(0, ...rows.map((r) => ratio(r.minutes, total).length));
  // label + ":" + " " + "100%" + "|" + bar + "|" + " " + hours/total
  const fixedChars = labelChars + 1 + 1 + 4 + 1 + 1 + 1 + rightChars;
  const cells =
    width > 0 ? Math.max(6, Math.min(40, Math.floor(width / CELL_PX) - fixedChars)) : 10;
  return { listRef, cells, labelChars, rightChars };
}

// Filled cells, one partial cell for the remainder, dashes for the
// rest — "▉▉▉▉▌------". Pixel Code has no █, so a full cell is ▉,
// and the partials are the four block glyphs narrower than it, so a
// cell fills in fifths. Exported for tests.
const PARTIALS = ["", "▎", "▍", "▌", "▊"];
const STEPS = PARTIALS.length;

export function tqdmBar(fraction: number, cells: number): { filled: string; empty: string } {
  const steps = Math.min(
    cells * STEPS,
    Math.max(fraction > 0 ? 1 : 0, Math.round(fraction * cells * STEPS)),
  );
  const full = Math.floor(steps / STEPS);
  const partial = PARTIALS[steps % STEPS] ?? "";
  const used = full + (partial ? 1 : 0);
  return {
    filled: "▉".repeat(full) + partial,
    empty: "-".repeat(Math.max(0, cells - used)),
  };
}
