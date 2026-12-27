import { useEffect, useRef, useState, type PointerEvent } from "react";
import backgroundGif from "./assets/background.gif";
import { CalendarView } from "./components/CalendarView";
import { DayView } from "./components/DayView";
import type { View } from "./components/Header";
import { SettingsView } from "./components/SettingsView";
import { useCategories, useColorFor, useEntries } from "./data";
import { dateStr, parseDate } from "./time";

// The shell: which view is showing, which day and month they point
// at, and the clock. Each view owns its own UI state.
export function App() {
  const { entries, error, refetch } = useEntries();
  const colorFor = useColorFor();
  const allCategories = useCategories(entries);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = dateStr(now);

  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(today);
  const [monthCursor, setMonthCursor] = useState(() => ({
    year: now.getFullYear(),
    month: now.getMonth(),
  }));

  function changeView(next: View) {
    if (next === "calendar") {
      const d = parseDate(date);
      setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
    }
    setView(next);
  }

  function openDay(day: string) {
    setDate(day);
    setView("day");
  }

  const panel = useResizableWidth();

  return (
    <div className="relative min-h-screen text-[var(--text)]">
      {/* Animated pixel night sky behind everything, kept chunky. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black">
        <img
          src={backgroundGif}
          alt=""
          className="h-full w-full object-cover [image-rendering:pixelated]"
        />
      </div>
      <main
        className="relative z-10 mx-auto w-full px-3 pb-4 pt-[env(safe-area-inset-top)] sm:px-4"
        style={{ maxWidth: panel.width }}
      >
        <div className="relative mt-3 border-2 border-[var(--box)] bg-black px-4 pb-8 sm:px-5">
          {/* Drag the right edge to resize the panel (desktop only). */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize panel"
            className="group absolute inset-y-0 -right-3 z-20 hidden w-4 cursor-ew-resize touch-none sm:block"
            {...panel.handleProps}
          >
            <div className="mx-auto h-full w-0.5 bg-[var(--accent)] opacity-0 group-hover:opacity-100" />
          </div>
          {view === "day" ? (
            <DayView
              key={date}
              date={date}
              now={now}
              entries={entries}
              entriesError={error}
              onRetry={() => refetch()}
              allCategories={allCategories}
              colorFor={colorFor}
              onChangeDate={setDate}
              view={view}
              onViewChange={changeView}
            />
          ) : view === "calendar" ? (
            <CalendarView
              entries={entries}
              monthCursor={monthCursor}
              setMonthCursor={setMonthCursor}
              today={today}
              onOpenDay={openDay}
              onSelectDay={setDate}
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

// Panel width, set by dragging its right edge and remembered between
// visits. The panel stays centered, so the edge moves by half the
// width change — dragging grows it by twice the pointer movement.
const WIDTH_KEY = "time-log:panel-width";
const DEFAULT_WIDTH = 576;
const MIN_WIDTH = 360;

function clampWidth(width: number) {
  return Math.round(Math.max(MIN_WIDTH, Math.min(width, window.innerWidth)));
}

function useResizableWidth() {
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(WIDTH_KEY));
    return saved > 0 ? clampWidth(saved) : DEFAULT_WIDTH;
  });
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    localStorage.setItem(WIDTH_KEY, String(width));
  }, [width]);

  const handleProps = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { startX: e.clientX, startWidth: width };
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!drag.current) return;
      setWidth(clampWidth(drag.current.startWidth + (e.clientX - drag.current.startX) * 2));
    },
    onPointerUp: () => {
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onDoubleClick: () => setWidth(DEFAULT_WIDTH),
  };

  return { width, handleProps };
}

