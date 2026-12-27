import { Fragment, type ReactNode, type RefObject } from "react";
import { hourLabel } from "../time";
import type { Segment } from "./DayView";

type HourListProps = {
  date: string;
  segments: Segment[];
  isToday: boolean;
  currentHour: number;
  pickerOpen: boolean;
  selStart: number;
  selEnd: number;
  onTapHour: (hour: number, extend: boolean) => void;
  /** Resolved category color (user's settings choice or default). */
  colorFor: (category: string) => string;
  /** Row elements by hour, so App can scroll the selection into view. */
  rowRefs: RefObject<Map<number, HTMLButtonElement>>;
  /** The inline picker, rendered under the selected segment. */
  picker: ReactNode;
};

// The day as a plain list of small boxes: a continuous marked
// stretch compresses into one small box, and each empty hour
// shrinks to a thin sliver.
export function HourList({
  date,
  segments,
  isToday,
  currentHour,
  pickerOpen,
  selStart,
  selEnd,
  onTapHour,
  colorFor,
  rowRefs,
  picker,
}: HourListProps) {
  return (
    <div aria-label={`Hours of ${date}`} className="mt-4 flex flex-col gap-1.5">
      {segments.map((seg) => {
        const selected = pickerOpen && seg.start >= selStart && seg.end <= selEnd;
        const isNow = isToday && currentHour >= seg.start && currentHour <= seg.end;
        const range = `${hourLabel(seg.start)}–${hourLabel(seg.end + 1)}`;
        const registerRef = (el: HTMLButtonElement | null) => {
          for (let h = seg.start; h <= seg.end; h++) {
            if (el) rowRefs.current.set(h, el);
            else rowRefs.current.delete(h);
          }
        };
        const entry = seg.entry;
        const marker = (
          <span
            aria-hidden
            className="flex w-3 shrink-0 items-center justify-center"
          >
            {selected ? ">" : ""}
          </span>
        );
        const row = !entry ? (
          <button
            type="button"
            ref={registerRef}
            aria-pressed={selected}
            aria-label={`${hourLabel(seg.start)}${isNow ? ", current hour" : ""}, empty${selected ? ", selected" : ""}`}
            onClick={(e) => onTapHour(seg.start, e.shiftKey)}
            className={`flex h-7 min-h-7 scroll-mb-6 items-center gap-2 border-2 bg-black px-3 text-left text-[var(--text)] ${
              selected ? "border-[var(--accent)]" : "border-[var(--border)]"
            }`}
          >
            {marker}
            <span>{hourLabel(seg.start)}</span>
          </button>
        ) : (
          <button
            type="button"
            ref={registerRef}
            aria-pressed={selected}
            aria-label={`${range}${isNow ? ", current hour" : ""}, ${entry.category}${entry.note ? `, ${entry.note}` : ""}${selected ? ", selected" : ""}`}
            onClick={(e) => onTapHour(seg.start, e.shiftKey)}
            className="flex min-h-11 scroll-mb-6 items-center gap-2 border-2 bg-black px-3 py-1.5 text-left text-[var(--text)]"
            style={{
              // Only the box wears the category's color; the text
              // inside stays the normal color. Selection thickens
              // the border from inside.
              borderColor: colorFor(entry.category),
              boxShadow: selected
                ? `inset 0 0 0 3px ${colorFor(entry.category)}`
                : undefined,
            }}
          >
            {marker}
            <span className="min-w-0 flex-1 truncate">
              <span>{entry.category}</span>
              {entry.note && (
                <span>
                  <span className="text-[var(--dim)]">{" · "}</span>
                  <span>{entry.note}</span>
                </span>
              )}
            </span>
            <span className="shrink-0">{range}</span>
          </button>
        );
        return (
          <Fragment key={seg.start}>
            {row}
            {pickerOpen && selEnd >= seg.start && selEnd <= seg.end
              ? picker
              : null}
          </Fragment>
        );
      })}
    </div>
  );
}
