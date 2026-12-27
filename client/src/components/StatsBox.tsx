import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, fmtHours, parseDate, shortDate } from "../time";
import { Prompt } from "./term";

export type DayRange = { start: string; end: string };

type StatsBoxProps = {
  /** Take the panel's remaining height (and scroll), when the calendar
   *  above has a dragged height and the panel a set one. */
  fillRest: boolean;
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
  fillRest,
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
  // "Dec 26", or "Dec 20–26" for a range (a selection stays in one month).
  const label = !selection
    ? monthName
    : !isRange
      ? shortDate(selection.start, year)
      : `${shortDate(selection.start, year)}–${parseDate(selection.end).getDate()}`;

  const barCells = useBarCells(stats.rows);
  // The total always sits right after the flag: "--month [total: 21h]".
  const totalTag =
    stats.total > 0 ? (
      <span className="text-[var(--dim)]">
        {" [total: "}
        <span className="text-[var(--syn-yellow)]">{fmtHours(stats.total)}</span>
        {"]"}
      </span>
    ) : null;

  return (
    <section
      aria-label={`${label} stats`}
      className={`border-2 border-[var(--box)] bg-black px-4 py-3 ${
        fillRest ? "group-data-[fill]/panel:min-h-0 group-data-[fill]/panel:flex-1 overflow-y-auto" : ""
      }`}
    >
      {/* One line: `$ stats --month [total: 21h]` with the month at right,
          or `$ stats --Dec 23–26 [total: 9h]` with [month] at right. */}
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
          {totalTag}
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
        <ul className="mt-2 flex flex-col gap-1.5">
          {stats.rows.map((row, i) => {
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
                  <span
                    ref={i === 0 ? barCells.slotRef : undefined}
                    className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap"
                  >
                    {i === 0 && (
                      // Measures the bar glyphs' real width (see useBarCells).
                      <span ref={barCells.probeRef} aria-hidden className="invisible absolute">
                        <span>▉</span>
                        <span>-</span>
                      </span>
                    )}
                    <span style={{ color: colorFor(row.name) }}>{bar.filled}</span>
                    <span className="text-[var(--dim)]">{bar.empty}</span>
                  </span>
                  <span className="shrink-0 text-[var(--dim)]">|</span>
                  <span
                    className="shrink-0 text-right text-[var(--syn-yellow)]"
                    style={{ width: `${barCells.rightChars + 1}ch` }}
                  >
                    {fmtHours(row.minutes)}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Bars fill all the space between the pipes: measure that slot (it
// flexes to whatever the label, percent, and hours columns leave) and
// the bar glyphs' real width, and fit as many whole cells as possible.
// The glyphs may come from a fallback font, so they're measured, not
// assumed.
function useBarCells(rows: { name: string; minutes: number }[]) {
  const slotRef = useRef<HTMLSpanElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const [cells, setCells] = useState(10);
  useEffect(() => {
    const slot = slotRef.current;
    const probe = probeRef.current;
    if (!slot || !probe) return;
    const measure = () => {
      const cell = Math.max(
        ...[...probe.children].map((c) => c.getBoundingClientRect().width),
      );
      if (cell > 0) setCells(Math.max(1, Math.floor(slot.clientWidth / cell)));
    };
    measure();
    void document.fonts.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    return () => observer.disconnect();
    // The measured row remounts when the list changes (its key is the
    // top category), so re-attach whenever that row's identity changes.
  }, [rows.length, rows[0]?.name]);

  const labelChars = Math.min(10, Math.max(0, ...rows.map((r) => r.name.length)));
  const rightChars = Math.max(0, ...rows.map((r) => fmtHours(r.minutes).length));
  return { slotRef, probeRef, cells, labelChars, rightChars };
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
