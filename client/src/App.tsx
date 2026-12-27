import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type Entry } from "./api";
import { CalendarView } from "./components/CalendarView";
import { Header, type View } from "./components/Header";
import { HourList } from "./components/HourList";
import { PixelSpaceBackground } from "./components/PixelSpaceBackground";
import { SettingsView } from "./components/SettingsView";
import { SlotPicker } from "./components/SlotPicker";
import {
  CATEGORIES,
  addDays,
  categoryColor,
  dateStr,
  hourLabel,
  parseDate,
  type Segment,
} from "./lib/time";

export function App() {
  const queryClient = useQueryClient();
  const entriesQuery = useQuery({
    queryKey: ["entries"],
    queryFn: () => api.listEntries({}),
  });
  const entries = useMemo(() => entriesQuery.data?.entries ?? [], [entriesQuery.data]);
  // The user's per-category color choices from settings, saved
  // server-side; categories without one use the Antigravity default.
  const colorsQuery = useQuery({
    queryKey: ["categoryColors"],
    queryFn: () => api.listCategoryColors({}),
  });
  const colorOverrides = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of colorsQuery.data?.colors ?? []) map.set(c.category, c.color);
    return map;
  }, [colorsQuery.data]);
  const colorFor = (category: string) =>
    colorOverrides.get(category) ?? categoryColor(category);
  // Activity types added/deleted in settings, saved server-side.
  const categoryStateQuery = useQuery({
    queryKey: ["categoryState"],
    queryFn: () => api.listCategoryState({}),
  });

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = dateStr(now);
  const currentHour = now.getHours();

  // Opens on the current day with the current hour already selected.
  // Selection is a continuous range of hours: tap one hour to start,
  // tap another to stretch the selection across everything between.
  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(() => dateStr(new Date()));
  const [selStart, setSelStart] = useState(() => new Date().getHours());
  const [selEnd, setSelEnd] = useState(() => new Date().getHours());
  // True after tapping a single hour: the next tap on a different hour
  // extends the selection into a range instead of moving it.
  const [anchored, setAnchored] = useState(false);
  const [focusSlot, setFocusSlot] = useState(() => new Date().getHours());
  // The picker lives in a little box that only shows up when an
  // hour is tapped, instead of sitting in the header. It opens
  // compact — just the selection, the note, and a [Select
  // category] button — so tapping a box doesn't dump every
  // category on screen. The list only drops down on request.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customError, setCustomError] = useState("");
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [notice, setNotice] = useState("");

  const slotMap = useMemo(() => {
    const map = new Map<number, Entry>();
    for (const e of entries) {
      if (e.date === date && e.slot !== null) map.set(e.slot, e);
    }
    return map;
  }, [entries, date]);

  // The day as a plain list of small boxes (the Time Log 2 system):
  // a continuous marked stretch compresses into one small box, and
  // each empty hour shrinks to a thin sliver.
  const segments = useMemo(() => {
    const segs: Segment[] = [];
    let hour = 0;
    while (hour < 24) {
      const entry = slotMap.get(hour);
      if (!entry) {
        segs.push({ start: hour, end: hour, entry: null });
        hour++;
      } else {
        let end = hour;
        while (end + 1 < 24) {
          const next = slotMap.get(end + 1);
          if (!next || next.category !== entry.category || next.note !== entry.note) break;
          end++;
        }
        segs.push({ start: hour, end, entry });
        hour = end + 1;
      }
    }
    return segs;
  }, [slotMap]);

  const dayTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of entries) {
      if (e.date === date) totals.set(e.category, (totals.get(e.category) ?? 0) + e.minutes);
    }
    return totals;
  }, [entries, date]);
  // Activity types on offer: defaults, custom ones already used in
  // the log (most recently used first), and types added in settings
  // — minus any deleted in settings. Deleting only hides a type
  // here; its logged hours stay. Existing spellings win dedupe so
  // colors and entries keep lining up.
  const allCategories = useMemo(() => {
    const states = categoryStateQuery.data?.states ?? [];
    const hidden = new Set(
      states.filter((s) => s.state === "hidden").map((s) => s.category.toLowerCase()),
    );
    const added = states
      .filter((s) => s.state === "added")
      .map((s) => s.category);
    const custom: string[] = [];
    for (const e of entries) {
      if (!CATEGORIES.includes(e.category) && !custom.includes(e.category)) {
        custom.push(e.category);
      }
    }
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const name of [...CATEGORIES, ...custom.slice(0, 10), ...added]) {
      const key = name.toLowerCase();
      if (seen.has(key) || hidden.has(key)) continue;
      seen.add(key);
      merged.push(name);
    }
    return merged;
  }, [entries, categoryStateQuery.data]);

  const selectedSlots = useMemo(
    () => Array.from({ length: selEnd - selStart + 1 }, (_, i) => selStart + i),
    [selStart, selEnd],
  );
  const selectionLabel =
    selStart === selEnd
      ? hourLabel(selStart)
      : `${hourLabel(selStart)}–${hourLabel(selEnd + 1)} (${selEnd - selStart + 1}h)`;
  const selectionFilled = selectedSlots.some((s) => slotMap.has(s));
  // The selection's current category, when the whole selection is
  // one category — shown in the picker header so the compact box
  // still says what's there without expanding the list.
  const selectionCategory = (() => {
    const first = slotMap.get(selStart)?.category;
    if (!first) return null;
    return selectedSlots.every((s) => slotMap.get(s)?.category === first)
      ? first
      : null;
  })();

  // A marked stretch is one block, not a stack of hour boxes: its
  // bounds are the full run of continuous hours with the same
  // category and note. Selection always snaps to these bounds, so
  // you can never select (or overwrite) part of a block.
  function blockBounds(hour: number): [number, number] {
    const entry = slotMap.get(hour);
    if (!entry) return [hour, hour];
    const same = (other: Entry | undefined) =>
      !!other && other.category === entry.category && other.note === entry.note;
    let start = hour;
    while (same(slotMap.get(start - 1))) start--;
    let end = hour;
    while (same(slotMap.get(end + 1))) end++;
    return [start, end];
  }

  const tempId = useRef(0);
  const setSlots = useMutation({
    mutationFn: (vars: {
      date: string;
      slots: number[];
      category: string | null;
      note: string;
    }) => api.setSlots(vars),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ["entries"] });
      const previous = queryClient.getQueryData<{ entries: Entry[] }>(["entries"]);
      queryClient.setQueryData<{ entries: Entry[] }>(["entries"], (old) => {
        const kept = (old?.entries ?? []).filter(
          (e) => !(e.date === vars.date && e.slot !== null && vars.slots.includes(e.slot)),
        );
        if (!vars.category) return { entries: kept };
        const added: Entry[] = vars.slots.map((slot) => ({
          id: --tempId.current,
          date: vars.date,
          category: vars.category as string,
          minutes: 60,
          note: vars.note,
          slot,
        }));
        return { entries: [...kept, ...added] };
      });
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(["entries"], context.previous);
      setNotice(error.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["entries"] }),
  });

  function closePicker() {
    setPickerOpen(false);
    setCategoriesOpen(false);
    setCustomOpen(false);
    setNoteDraft("");
    setAnchored(false);
  }

  function applyToSelected(category: string | null) {
    setNotice("");
    setSlots.mutate({
      date,
      slots: selectedSlots,
      category,
      note: category ? noteDraft.trim() : "",
    });
    const next = Math.min(23, selEnd + 1);
    setSelStart(next);
    setSelEnd(next);
    setFocusSlot(next);
    closePicker();
  }

  function tapHour(hour: number, extend: boolean) {
    // Tapping anywhere on a marked block selects the whole block;
    // an empty hour selects just itself.
    const [blockStart, blockEnd] = blockBounds(hour);
    const insideSelection = hour >= selStart && hour <= selEnd;
    // Stretching the selection to cover this hour snaps outward to
    // block boundaries on both ends, so no block is ever cut in half.
    const stretchTo = () => {
      const lo = Math.min(selStart, blockStart);
      const hi = Math.max(selEnd, blockEnd);
      setSelStart(blockBounds(lo)[0]);
      setSelEnd(blockBounds(hi)[1]);
      setAnchored(false);
    };
    const selectBlock = () => {
      setNoteDraft(slotMap.get(blockStart)?.note ?? "");
      setSelStart(blockStart);
      setSelEnd(blockEnd);
      setAnchored(true);
      // A fresh box starts compact again, categories tucked away.
      setCategoriesOpen(false);
      setCustomOpen(false);
    };
    if (!pickerOpen) {
      // Tapping an hour opens the picker box on it (or its block).
      if (extend && !insideSelection) {
        setNoteDraft(slotMap.get(selStart)?.note ?? "");
        stretchTo();
      } else {
        selectBlock();
      }
      setPickerOpen(true);
    } else if ((anchored || extend) && !insideSelection) {
      // Second tap while the box is open: stretch the selection
      // across the continuous range, box stays up.
      stretchTo();
    } else if (anchored && insideSelection) {
      // Tapping the selected hour/block again puts the box away.
      closePicker();
    } else {
      // A range is already picked: start over from this hour/block.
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

  function submitCustom() {
    const name = customName.trim();
    if (!name) {
      setCustomError("Type a category first.");
      return;
    }
    if (name.length > 40) {
      setCustomError("Keep it under 40 characters.");
      return;
    }
    // Reuse the existing spelling if this category already exists.
    const existing = allCategories.find((c) => c.toLowerCase() === name.toLowerCase());
    setCustomError("");
    setCustomName("");
    setCustomOpen(false);
    applyToSelected(existing ?? name);
  }

  function firstEmptySlot(day: string): number {
    const filled = new Set(
      entries.filter((e) => e.date === day && e.slot !== null).map((e) => e.slot),
    );
    for (let hour = 0; hour < 24; hour++) {
      if (!filled.has(hour)) return hour;
    }
    return currentHour;
  }

  // Move the day cursor (and its slot selection) to a day: the
  // current hour for today, the first empty hour otherwise.
  function focusDay(day: string) {
    const slot = day === today ? currentHour : firstEmptySlot(day);
    setDate(day);
    setSelStart(slot);
    setSelEnd(slot);
    setFocusSlot(slot);
    closePicker();
  }

  function openDay(day: string) {
    focusDay(day);
    setView("day");
  }

  // Single tap in the calendar only selects the day (highlight moves,
  // view stays); opening it takes a double-tap. The slot selection
  // follows along so switching to day view lands in the right place.
  function selectDay(day: string) {
    focusDay(day);
  }

  // Keep the selected hour in view: centered on first open, nudged after that.
  const rowRefs = useRef(new Map<number, HTMLButtonElement>());
  const pickerRef = useRef<HTMLDivElement>(null);
  const firstScroll = useRef(true);
  useEffect(() => {
    if (view !== "day") return;
    const row = rowRefs.current.get(focusSlot);
    if (!row) return;
    row.scrollIntoView({
      block: firstScroll.current ? "center" : "nearest",
      behavior: firstScroll.current ? "auto" : "smooth",
    });
    firstScroll.current = false;
  }, [view, focusSlot, date]);

  useEffect(() => {
    if (!pickerOpen || view !== "day") return;
    pickerRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [pickerOpen, view, selStart, selEnd]);

  function changeView(next: View) {
    if (next === "calendar") {
      const d = parseDate(date);
      setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
    }
    setView(next);
  }

  const picker = pickerOpen ? (
    <SlotPicker
      rootRef={pickerRef}
      selectionLabel={selectionLabel}
      selectionCategory={selectionCategory}
      selectionFilled={selectionFilled}
      noteDraft={noteDraft}
      onNoteChange={setNoteDraft}
      onNoteEnter={() => {
        // Enter re-saves the hour's existing category with the
        // edited note; otherwise pick a category below.
        const existing = slotMap.get(selStart)?.category;
        if (existing) applyToSelected(existing);
      }}
      categoriesOpen={categoriesOpen}
      onToggleCategories={() => {
        if (categoriesOpen) setCustomOpen(false);
        setCategoriesOpen((open) => !open);
      }}
      allCategories={allCategories}
      colorFor={colorFor}
      dayTotals={dayTotals}
      onPick={applyToSelected}
      onErase={() => applyToSelected(null)}
      customOpen={customOpen}
      onToggleCustom={() => {
        setCustomOpen((open) => !open);
        setCustomError("");
      }}
      customName={customName}
      onCustomNameChange={(name) => {
        setCustomName(name);
        setCustomError("");
      }}
      customError={customError}
      onSubmitCustom={submitCustom}
      onClose={closePicker}
    />
  ) : null;

  const shownDate = parseDate(date);

  return (
    <div className="relative min-h-screen text-[var(--text)]">
      <PixelSpaceBackground />
      <SafeAreaTopScrim backgroundColor="rgba(0, 0, 0, 0.55)" />
      <main className="relative z-10 mx-auto w-full max-w-xl px-3 pb-4 pt-safe sm:px-4">
        {/* The whole UI sits on one solid black panel over the
            animated pixel night-sky gif, like a terminal listing. */}
        <div className="mt-3 border-2 border-[var(--box)] bg-black px-4 pb-8 sm:px-5">
          {view === "day" ? (
            <>
              <Header
                title={
                  // One header element: "Today Dec 26" on a single
                  // line, date riding beside the day name.
                  <h1 className="min-w-0 truncate whitespace-nowrap">
                    {date === today
                      ? "Today"
                      : shownDate.toLocaleDateString(undefined, {
                          weekday: "short",
                        })}{" "}
                    <span>
                      {shownDate.toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        ...(shownDate.getFullYear() === now.getFullYear()
                          ? {}
                          : { year: "numeric" }),
                      })}
                    </span>
                  </h1>
                }
                prevLabel="Previous day"
                nextLabel="Next day"
                onPrev={() => openDay(addDays(date, -1))}
                onNext={() => openDay(addDays(date, 1))}
                view={view}
                onViewChange={changeView}
              >
                {notice && (
                  <p role="alert" className="mt-2 text-[var(--red)]">
                    {notice}
                  </p>
                )}
              </Header>

              {entriesQuery.error ? (
                <div className="mt-6">
                  <p role="alert" className="text-[var(--red)]">
                    Couldn't load your log.
                  </p>
                  <button
                    type="button"
                    onClick={() => entriesQuery.refetch()}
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
          ) : view === "calendar" ? (
            <CalendarView
              entries={entries}
              monthCursor={monthCursor}
              setMonthCursor={setMonthCursor}
              today={today}
              onOpenDay={openDay}
              onSelectDay={selectDay}
              colorFor={colorFor}
              view={view}
              onViewChange={changeView}
            />
          ) : (
            <SettingsView
              allCategories={allCategories}
              colorFor={colorFor}
              view={view}
              onViewChange={changeView}
            />
          )}
        </div>
      </main>
    </div>
  );
}
