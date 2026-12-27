import { useEffect, useMemo, useRef, useState } from "react";
import { useSetSlots, type Entry } from "../data";
import { addDays, dateStr, hourLabel, parseDate, shortDate } from "../time";
import { Header, type View } from "./Header";
import { HourList } from "./HourList";
import { SlotPicker } from "./SlotPicker";

type DayViewProps = {
  /** The day shown. App keys this component by it, so state resets per day. */
  date: string;
  now: Date;
  entries: Entry[];
  entriesError: Error | null;
  onRetry: () => void;
  allCategories: string[];
  colorFor: (category: string) => string;
  onChangeDate: (date: string) => void;
  view: View;
  onViewChange: (view: View) => void;
};

// One day as a list of hour blocks, plus the hour selection and the
// inline picker that fills it. Selection is a continuous range of
// hours that always snaps to whole blocks: tap one hour (or block)
// to select it, tap another to stretch across everything between.
export function DayView({
  date,
  now,
  entries,
  entriesError,
  onRetry,
  allCategories,
  colorFor,
  onChangeDate,
  view,
  onViewChange,
}: DayViewProps) {
  const today = dateStr(now);
  const currentHour = now.getHours();
  const slots = useMemo(() => slotsForDay(entries, date), [entries, date]);
  const segments = useMemo(() => buildSegments(slots), [slots]);

  // Opens on the current hour for today, the first empty hour otherwise.
  const [initialSlot] = useState(() =>
    date === today ? currentHour : firstEmptySlot(slots, currentHour),
  );
  const [selStart, setSelStart] = useState(initialSlot);
  const [selEnd, setSelEnd] = useState(initialSlot);
  const [focusSlot, setFocusSlot] = useState(initialSlot);
  // True after tapping a single hour/block: the next tap on a
  // different hour stretches the selection instead of moving it.
  const [anchored, setAnchored] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [notice, setNotice] = useState("");
  const setSlots = useSetSlots(setNotice);

  const dayTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of entries) {
      if (e.date === date) totals.set(e.category, (totals.get(e.category) ?? 0) + e.minutes);
    }
    return totals;
  }, [entries, date]);

  const selectedSlots = Array.from({ length: selEnd - selStart + 1 }, (_, i) => selStart + i);
  const selectionLabel =
    selStart === selEnd
      ? hourLabel(selStart)
      : `${hourLabel(selStart)}–${hourLabel(selEnd + 1)} (${selEnd - selStart + 1}h)`;
  const selectionFilled = selectedSlots.some((s) => slots.has(s));
  const firstCategory = slots.get(selStart)?.category;
  const selectionCategory =
    firstCategory && selectedSlots.every((s) => slots.get(s)?.category === firstCategory)
      ? firstCategory
      : null;

  function closePicker() {
    setPickerOpen(false);
    setNoteDraft("");
    setAnchored(false);
  }

  function selectRange(start: number, end: number) {
    setSelStart(start);
    setSelEnd(end);
  }

  function applyToSelected(category: string | null) {
    setNotice("");
    setSlots.mutate({
      date,
      slots: selectedSlots,
      category,
      note: category ? noteDraft.trim() : "",
    });
    // Move on to the next hour, ready for the next fill.
    const next = Math.min(23, selEnd + 1);
    selectRange(next, next);
    setFocusSlot(next);
    closePicker();
  }

  function tapHour(hour: number, extend: boolean) {
    const [blockStart, blockEnd] = blockAt(segments, hour);
    const insideSelection = hour >= selStart && hour <= selEnd;
    // Stretch outward to block bounds on both ends.
    const stretchTo = () => {
      selectRange(
        blockAt(segments, Math.min(selStart, blockStart))[0],
        blockAt(segments, Math.max(selEnd, blockEnd))[1],
      );
      setAnchored(false);
    };
    const selectBlock = () => {
      setNoteDraft(slots.get(blockStart)?.note ?? "");
      selectRange(blockStart, blockEnd);
      setAnchored(true);
    };
    if (!pickerOpen) {
      if (extend && !insideSelection) {
        setNoteDraft(slots.get(selStart)?.note ?? "");
        stretchTo();
      } else {
        selectBlock();
      }
      setPickerOpen(true);
    } else if ((anchored || extend) && !insideSelection) {
      stretchTo();
    } else if (anchored && insideSelection) {
      closePicker();
    } else {
      selectBlock();
    }
    setFocusSlot(hour);
  }

  useEffect(() => {
    if (!pickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePicker();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerOpen]);

  // Keep the focused hour in view: centered on open, nudged after that.
  const rowRefs = useRef(new Map<number, HTMLButtonElement>());
  const pickerRef = useRef<HTMLDivElement>(null);
  const firstScroll = useRef(true);
  useEffect(() => {
    const row = rowRefs.current.get(focusSlot);
    if (!row) return;
    row.scrollIntoView({
      block: firstScroll.current ? "center" : "nearest",
      behavior: firstScroll.current ? "auto" : "smooth",
    });
    firstScroll.current = false;
  }, [focusSlot]);

  useEffect(() => {
    if (!pickerOpen) return;
    pickerRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [pickerOpen, selStart, selEnd]);

  const picker = pickerOpen ? (
    <SlotPicker
      rootRef={pickerRef}
      selectionLabel={selectionLabel}
      selectionCategory={selectionCategory}
      selectionFilled={selectionFilled}
      noteDraft={noteDraft}
      onNoteChange={setNoteDraft}
      onNoteEnter={() => {
        // Re-save the hour's existing category with the edited note.
        const existing = slots.get(selStart)?.category;
        if (existing) applyToSelected(existing);
      }}
      allCategories={allCategories}
      colorFor={colorFor}
      dayTotals={dayTotals}
      onPick={applyToSelected}
      onErase={() => applyToSelected(null)}
      onClose={closePicker}
    />
  ) : null;

  return (
    <>
      <Header
        title={
          <h1 className="min-w-0 truncate whitespace-nowrap">
            {date === today
              ? "Today"
              : parseDate(date).toLocaleDateString(undefined, { weekday: "short" })}{" "}
            <span>{shortDate(date, now.getFullYear())}</span>
          </h1>
        }
        prevLabel="Previous day"
        nextLabel="Next day"
        onPrev={() => onChangeDate(addDays(date, -1))}
        onNext={() => onChangeDate(addDays(date, 1))}
        view={view}
        onViewChange={onViewChange}
      >
        {notice && (
          <p role="alert" className="mt-2 text-[var(--red)]">
            {notice}
          </p>
        )}
      </Header>

      {entriesError ? (
        <div className="mt-6">
          <p role="alert" className="text-[var(--red)]">
            Couldn't load your log.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 py-1 underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      ) : (
        <HourList
          date={date}
          segments={segments}
          isToday={date === today}
          currentHour={currentHour}
          pickerOpen={pickerOpen}
          selStart={selStart}
          selEnd={selEnd}
          onTapHour={tapHour}
          colorFor={colorFor}
          rowRefs={rowRefs}
          picker={picker}
        />
      )}
    </>
  );
}

// --- Hour slots and blocks ---------------------------------------
// A block is a run of consecutive hours with the same category and
// note. It is the unit the day view shows and selects, so a block is
// never cut in half.

/** One row of the day list: a filled block, or a single empty hour. */
export type Segment = { start: number; end: number; entry: Entry | null };

function slotsForDay(entries: Entry[], date: string): Map<number, Entry> {
  const map = new Map<number, Entry>();
  for (const e of entries) {
    if (e.date === date && e.slot !== null) map.set(e.slot, e);
  }
  return map;
}

function buildSegments(slots: Map<number, Entry>): Segment[] {
  const segs: Segment[] = [];
  let hour = 0;
  while (hour < 24) {
    const entry = slots.get(hour) ?? null;
    let end = hour;
    if (entry) {
      while (end + 1 < 24) {
        const next = slots.get(end + 1);
        if (!next || next.category !== entry.category || next.note !== entry.note) break;
        end++;
      }
    }
    segs.push({ start: hour, end, entry });
    hour = end + 1;
  }
  return segs;
}

/** The [start, end] hours of the block containing `hour`. */
function blockAt(segments: Segment[], hour: number): [number, number] {
  const seg = segments.find((s) => hour >= s.start && hour <= s.end);
  return seg ? [seg.start, seg.end] : [hour, hour];
}

function firstEmptySlot(slots: Map<number, Entry>, fallback: number): number {
  for (let hour = 0; hour < 24; hour++) {
    if (!slots.has(hour)) return hour;
  }
  return fallback;
}
