import { Fragment, type CSSProperties, type ReactNode, type RefObject } from "react";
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
    <div aria-label={`Hours of ${date}`} className="mt-4 flex flex-col gap-1.5 group-data-[fill]/panel:flex-1">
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
        const color = entry ? colorFor(entry.category) : undefined;
        const label = [
          entry ? range : hourLabel(seg.start),
          isNow && "current hour",
          entry ? entry.category : "empty",
          entry?.note,
          selected && "selected",
        ]
          .filter(Boolean)
          .join(", ");
        const row = (
          <button
            type="button"
            ref={registerRef}
            aria-pressed={selected}
            aria-label={label}
            onClick={(e) => onTapHour(seg.start, e.shiftKey)}
            // Filled blocks are full rows with the category's color on the
            // border (selection thickens it); empty hours are thin slivers.
            // With a set panel height, rows stretch to fill it, each in
            // proportion to the hours it covers.
            className={`flex scroll-mb-6 items-center gap-2 border-2 bg-black px-3 text-left text-[var(--text)] group-data-[fill]/panel:grow-[var(--hours)] ${
              entry
                ? "min-h-11 py-1.5"
                : `h-7 min-h-7 ${selected ? "border-[var(--accent)]" : "border-[var(--border)]"}`
            }`}
            style={
              {
                "--hours": seg.end - seg.start + 1,
                borderColor: color,
                boxShadow: color && selected ? `inset 0 0 0 3px ${color}` : undefined,
              } as CSSProperties
            }
          >
            <span aria-hidden className="flex w-3 shrink-0 items-center justify-center">
              {selected ? ">" : ""}
            </span>
            {entry ? (
              <>
                <span className="min-w-0 flex-1 truncate">
                  {entry.category}
                  {entry.note && (
                    <>
                      <span className="text-[var(--dim)]">{" · "}</span>
                      {entry.note}
                    </>
                  )}
                </span>
                <span className="shrink-0">{range}</span>
              </>
            ) : (
              <span>{hourLabel(seg.start)}</span>
            )}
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
