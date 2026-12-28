import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useSetSlots, type Entry } from "../data";
import {
  buildSegments,
  describeSelection,
  firstEmptySlot,
  initialSelection,
  selectionReducer,
  slotsForDay,
} from "../day";
import { addDays, dateStr, parseDate, shortDate } from "../time";
import { Header, type View } from "./Header";
import { HourList } from "./HourList";
import { SlotPicker } from "./SlotPicker";
import { Alert } from "./term";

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
// inline picker that fills it. The selection rules live in day.ts.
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
  const currentSlot = now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0);
  const slots = useMemo(() => slotsForDay(entries, date), [entries, date]);
  const segments = useMemo(() => buildSegments(slots), [slots]);

  // Opens on the current hour for today, the first empty time otherwise.
  const [sel, dispatch] = useReducer(selectionReducer, null, () =>
    initialSelection(
      segments,
      date === today ? currentSlot : firstEmptySlot(slots, currentSlot),
    ),
  );
  const selection = describeSelection(sel, slots);
  const [notice, setNotice] = useState("");
  const setSlots = useSetSlots(setNotice);

  const dayTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of entries) {
      if (e.date === date) totals.set(e.category, (totals.get(e.category) ?? 0) + e.minutes);
    }
    return totals;
  }, [entries, date]);

  /** Fill (category) or clear (null) the selection, then move on. */
  function applyToSelected(category: string | null) {
    setNotice("");
    setSlots.mutate({
      date,
      slots: selection.slots,
      category,
      note: category ? sel.note.trim() : "",
    });
    dispatch({ type: "advance" });
  }

  /** Save the open selection if its category or note changed. */
  function saveIfChanged(): boolean {
    if (!sel.open || !selection.unsaved || !sel.chosen) return false;
    applyToSelected(sel.chosen);
    return true;
  }

  /** Close the picker, saving first if anything changed. */
  function closePicker() {
    if (!saveIfChanged()) dispatch({ type: "close" });
  }

  function tapSlot(slot: number, extend: boolean) {
    const action = { type: "tap", slot, extend, segments, slots } as const;
    // Tapping the open selection closes it (and saves).
    if (sel.open && !selectionReducer(sel, action).open) return closePicker();
    // Opening another block saves the one you were on first.
    if (!extend) saveIfChanged();
    dispatch(action);
  }

  function dragRange(from: number, to: number, first: boolean) {
    if (first) saveIfChanged();
    dispatch({ type: "range", from, to, segments, slots });
  }

  const pickerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef(new Map<number, HTMLButtonElement>());

  // Escape, or a click anywhere outside the picker that isn't on an hour
  // row (rows handle their own clicks), closes the picker and saves. The
  // latest closePicker is read via a ref so the listeners don't need
  // re-adding on every keystroke.
  const closeRef = useRef(closePicker);
  closeRef.current = closePicker;
  useEffect(() => {
    if (!sel.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (pickerRef.current?.contains(target) || target.closest("[data-slot]")) return;
      closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [sel.open]);

  // Keep the focused hour in view (instantly on open, smoothly after).
  const firstScroll = useRef(true);
  useEffect(() => {
    const row = rowRefs.current.get(sel.focus);
    if (!row) return;
    // "nearest" scrolls only if the hour is off screen, so opening the
    // day view doesn't jump the page when the hour is already visible.
    row.scrollIntoView({ block: "nearest", behavior: firstScroll.current ? "auto" : "smooth" });
    firstScroll.current = false;
  }, [sel.focus]);

  useEffect(() => {
    if (!sel.open) return;
    pickerRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [sel.open, sel.start, sel.end]);

  const picker = sel.open ? (
    <SlotPicker
      // A new selection starts the picker's own toggles fresh.
      key={`${sel.start}-${sel.end}`}
      rootRef={pickerRef}
      selectionLabel={selection.label}
      startLabel={selection.startLabel}
      endLabel={selection.endLabel}
      hours={selection.hours}
      onToggleTrimStart={() => dispatch({ type: "toggleTrimStart" })}
      onToggleTrimEnd={() => dispatch({ type: "toggleTrimEnd" })}
      selectionFilled={selection.filled}
      chosen={sel.chosen}
      onChoose={(category) => dispatch({ type: "choose", category })}
      noteDraft={sel.note}
      onNoteChange={(note) => dispatch({ type: "note", note })}
      allCategories={allCategories}
      colorFor={colorFor}
      dayTotals={dayTotals}
      onDelete={() => applyToSelected(null)}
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
        {notice && <Alert className="mt-2">{notice}</Alert>}
      </Header>

      {entriesError ? (
        <div className="mt-6">
          <Alert>Couldn't load your log.</Alert>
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
          currentSlot={date === today ? currentSlot : null}
          pickerOpen={sel.open}
          selStart={sel.start}
          selEnd={sel.end}
          onTapSlot={tapSlot}
          onDragRange={dragRange}
          colorFor={colorFor}
          rowRefs={rowRefs}
          picker={picker}
        />
      )}
    </>
  );
}
