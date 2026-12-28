import { useEffect, useState } from "react";
import backgroundGif from "./assets/background.gif";
import { CalendarView } from "./components/CalendarView";
import { DayView } from "./components/DayView";
import { PanelViews, type View } from "./components/Header";
import { LoginView } from "./components/LoginView";
import { Panel } from "./components/Panel";
import { SettingsView } from "./components/SettingsView";
import { useAuth, useCategories, useColorFor, useEntries } from "./data";
import { PANEL_WIDTH, useMediaQuery } from "./panelLayout";
import { dateStr, parseDate } from "./time";

/** Wide enough for the calendar and the day side by side. */
const TWO_PANELS_QUERY = `(min-width: ${PANEL_WIDTH * 2 + 48}px)`;

// The shell: the night-sky backdrop, then the login screen or (signed
// in) the log, in one panel or two.
export function App() {
  const auth = useAuth();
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
      {auth.status === "signedOut" && (
        <Panel name="main">
          <LoginView />
        </Panel>
      )}
      {auth.status === "signedIn" && <TimeLog email={auth.email} />}
    </div>
  );
}

// The log: which view is showing, which day and month they point at,
// and the clock. Each view owns its own UI state. On a wide screen the
// calendar (or settings) and the day get a panel each, and picking a
// day in the calendar shows it in the day panel; otherwise one panel
// switches between all three.
function TimeLog({ email }: { email: string }) {
  const { entries, error, refetch } = useEntries();
  const colorFor = useColorFor();
  const allCategories = useCategories();
  const twoPanels = useMediaQuery(TWO_PANELS_QUERY);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = dateStr(now);

  /** One panel: the view showing. */
  const [view, setView] = useState<View>("day");
  /** Two panels: what the left panel shows (the right is always the day). */
  const [sideView, setSideView] = useState<View>("calendar");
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

  /** Show a month in the calendar: the one containing `day`. */
  function showMonthOf(day: string) {
    const d = parseDate(day);
    setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  function changeView(next: View) {
    if (next === "calendar") showMonthOf(date);
    setView(next);
  }

  const dayView = (
    <DayView
      key={date}
      date={date}
      now={now}
      entries={entries}
      entriesError={error}
      onRetry={() => refetch()}
      allCategories={allCategories}
      colorFor={colorFor}
      onChangeDate={(day) => {
        setDate(day);
        // With the calendar beside it, keep it on the day's month.
        if (twoPanels) showMonthOf(day);
      }}
      view="day"
      onViewChange={changeView}
    />
  );
  const calendarView = (onViewChange: (next: View) => void) => (
    <CalendarView
      entries={entries}
      monthCursor={monthCursor}
      setMonthCursor={setMonthCursor}
      today={today}
      onOpenDay={(day) => {
        setDate(day);
        if (!twoPanels) setView("day");
      }}
      onSelectDay={setDate}
      colorFor={colorFor}
      view="calendar"
      onViewChange={onViewChange}
    />
  );
  const settingsView = (onViewChange: (next: View) => void) => (
    <SettingsView
      allCategories={allCategories}
      colorFor={colorFor}
      account={email}
      view="settings"
      onViewChange={onViewChange}
    />
  );

  if (twoPanels) {
    return (
      <div className="grid">
        <PanelViews.Provider value={["calendar", "settings"]}>
          <Panel name="side" homeX={-PANEL_WIDTH / 2}>
            {sideView === "settings" ? settingsView(setSideView) : calendarView(setSideView)}
          </Panel>
        </PanelViews.Provider>
        <PanelViews.Provider value={["day"]}>
          <Panel name="day" homeX={PANEL_WIDTH / 2}>
            {dayView}
          </Panel>
        </PanelViews.Provider>
      </div>
    );
  }
  return (
    <Panel name="main">
      {view === "day" ? dayView : view === "calendar" ? calendarView(changeView) : settingsView(changeView)}
    </Panel>
  );
}
