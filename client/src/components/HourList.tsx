import { Fragment, useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { slotLabel } from "../time";
import { splitAtNoon, type Segment } from "../day";

type HourListProps = {
  date: string;
  segments: Segment[];
  /** The half hour it is now, if this is today. */
  currentSlot: number | null;
  pickerOpen: boolean;
  selStart: number;
  selEnd: number;
  onTapSlot: (slot: number, extend: boolean) => void;
  /** Mouse drag across rows: from the pressed row to the one under the
   *  pointer (`first` on the drag's first move). */
  onDragRange: (from: number, to: number, first: boolean) => void;
  /** Resolved category color (user's settings choice or default). */
  colorFor: (category: string) => string;
  /** Row elements by slot, so DayView can scroll the selection into view. */
  rowRefs: RefObject<Map<number, HTMLButtonElement>>;
  /** The inline picker, rendered under the selected segment. */
  picker: ReactNode;
};

// The day as small boxes: a continuous marked stretch compresses into
// one box, and each empty hour shrinks to a thin sliver. Laid out as
// one column, or two (morning, afternoon) when the panel is wide.
export function HourList({
  date,
  segments,
  currentSlot,
  pickerOpen,
  selStart,
  selEnd,
  onTapSlot,
  onDragRange,
  colorFor,
  rowRefs,
  picker,
}: HourListProps) {
  const [am, pm] = splitAtNoon(segments);

  // Drag to select a range (mouse). A drag ends with a click on the row
  // it was released over, which must not also count as a tap. While
  // dragging, the picker stays hidden: it sits under the selection's
  // last row, so it would block dragging further down.
  const drag = useRef<{ from: number; to: number } | null>(null);
  const skipClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!dragging) return;
    // The button may be released anywhere, not just over the list.
    const end = () => {
      drag.current = null;
      setDragging(false);
    };
    window.addEventListener("pointerup", end);
    return () => window.removeEventListener("pointerup", end);
  }, [dragging]);
  const rowSlot = (target: EventTarget | null) => {
    const row = target instanceof Element ? target.closest<HTMLElement>("[data-slot]") : null;
    return row ? Number(row.dataset.slot) : null;
  };
  const dragHandlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      const slot = rowSlot(e.target);
      if (e.pointerType !== "mouse" || e.button !== 0 || slot === null) return;
      drag.current = { from: slot, to: slot };
      skipClick.current = false;
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || !(e.buttons & 1)) return;
      const slot = rowSlot(document.elementFromPoint(e.clientX, e.clientY));
      if (slot === null || slot === d.to) return;
      const first = d.to === d.from;
      d.to = slot;
      skipClick.current = true;
      setDragging(true);
      onDragRange(d.from, slot, first);
    },
  };

  function renderSegment(seg: Segment) {
    const selected = pickerOpen && seg.start >= selStart && seg.end <= selEnd;
    const isNow = currentSlot !== null && currentSlot >= seg.start && currentSlot <= seg.end;
    const range = `${slotLabel(seg.start)}–${slotLabel(seg.end + 1)}`;
    const registerRef = (el: HTMLButtonElement | null) => {
      for (let slot = seg.start; slot <= seg.end; slot++) {
        if (el) rowRefs.current.set(slot, el);
        else rowRefs.current.delete(slot);
      }
    };
    const entry = seg.entry;
    const color = entry ? colorFor(entry.category) : undefined;
    const label = [
      entry ? range : slotLabel(seg.start),
      isNow && "now",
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
        data-slot={seg.start}
        onClick={(e) => {
          if (skipClick.current) {
            skipClick.current = false;
            return;
          }
          onTapSlot(seg.start, e.shiftKey);
        }}
        // Filled blocks are full rows with the category's color on the
        // border (selection thickens it); empty hours are thin slivers.
        // With a set panel height, rows stretch to fill it, each in
        // proportion to the hours it covers.
        className={`flex scroll-mb-6 items-center gap-2 border-2 bg-black px-3 text-left text-[var(--text)] group-data-[fill]/panel:grow-[var(--hours)] ${
          entry
            ? "min-h-11 py-1.5"
            : `h-7 min-h-7 ${selected ? "border-[var(--accent)]" : "border-[var(--border)]"}`
        }`}
        style={{
          "--hours": (seg.end - seg.start + 1) / 2,
          borderColor: color,
          boxShadow: color && selected ? `inset 0 0 0 3px ${color}` : undefined,
        }}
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
          <span>{slotLabel(seg.start)}</span>
        )}
      </button>
    );
    return (
      <Fragment key={seg.start}>
        {row}
        {pickerOpen && !dragging && selEnd >= seg.start && selEnd <= seg.end ? picker : null}
      </Fragment>
    );
  }

  // Two columns of 12 hours (12a–11a, 12p–11p) once the panel is wide
  // enough; one column below that. The width is the panel's own
  // (a container query), so resizing the panel switches it.
  return (
    <div
      role="group"
      aria-label={`Hours of ${date}`}
      className="@container mt-4 flex select-none flex-col group-data-[fill]/panel:flex-1"
      {...dragHandlers}
    >
      <div className="grid flex-1 gap-x-3 gap-y-1.5 @[34rem]:grid-cols-2">
        {[am, pm].map((column, i) => (
          <div key={i === 0 ? "am" : "pm"} className="flex flex-col gap-1.5">
            {column.map(renderSegment)}
          </div>
        ))}
      </div>
    </div>
  );
}
