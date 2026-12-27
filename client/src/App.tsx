import { useEffect, useState } from "react";
import backgroundGif from "./assets/background.gif";
import { CalendarView } from "./components/CalendarView";
import { DayView } from "./components/DayView";
import type { View } from "./components/Header";
import { LoginView } from "./components/LoginView";
import { SettingsView } from "./components/SettingsView";
import { useAuth, useCategories, useColorFor, useEntries } from "./data";
import { usePanelLayout } from "./panelLayout";
import { dateStr, parseDate } from "./time";

// The shell: the backdrop and the movable panel; inside it, the login
// screen or (signed in) the log itself.
export function App() {
  const auth = useAuth();
  const panel = usePanelLayout();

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
        style={panel.style}
      >
        {/* The panel is mostly-opaque black, so the night sky shows faintly
            in its empty space; the boxes inside stay solid black. */}
        <div
          ref={panel.frameRef}
          className="relative mt-3 border-2 border-[var(--box)] bg-black/80 sm:[&_header]:cursor-move sm:[&_header_button]:cursor-pointer"
          style={panel.frameStyle}
          {...panel.frameProps}
        >
          {/* Desktop only: drag the header to move the panel, an edge or
              corner to resize it. Double-click to reset. */}
          {panel.resizeHandles.map((h) => (
            <div
              key={h.key}
              aria-hidden
              className={`absolute z-20 hidden touch-none hover:bg-[rgba(130,170,255,0.35)] sm:block ${h.className}`}
              {...h.props}
            />
          ))}
          <div {...panel.bodyProps}>
            {auth.status === "signedOut" && <LoginView />}
            {auth.status === "signedIn" && <TimeLog email={auth.email} />}
          </div>
        </div>
      </main>
    </div>
  );
}

// The log: which view is showing, which day and month they point at,
// and the clock. Each view owns its own UI state.
function TimeLog({ email }: { email: string }) {
  const { entries, error, refetch } = useEntries();
  const colorFor = useColorFor();
  const allCategories = useCategories();

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = dateStr(now);

  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(today);
  // At midnight, someone looking at today moves on to the new today.
  const [lastToday, setLastToday] = useState(today);
  if (today !== lastToday) {
    setLastToday(today);
    if (date === lastToday) setDate(today);
  }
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

  if (view === "day") {
    return (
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
    );
  }
  if (view === "calendar") {
    return (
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
    );
  }
  return (
    <SettingsView
      allCategories={allCategories}
      colorFor={colorFor}
      account={email}
      view={view}
      onViewChange={changeView}
    />
  );
}
