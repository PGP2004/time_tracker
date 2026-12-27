import type { ReactNode } from "react";

export type View = "day" | "calendar" | "settings";

// The top box is plain off-white throughout — no syntax colors —
// except the selected view, which is blue.
const navButtonClass =
  "shrink-0 px-0.5 py-1 leading-none active:opacity-60";

// Just the things to click: day, calendar, settings — all words.
// The selected one gets [] around it (and stays blue); the brackets
// keep their space when hidden so nothing shifts on switch.
function ViewToggle({
  view,
  onViewChange,
}: {
  view: View;
  onViewChange: (view: View) => void;
}) {
  return (
    <div className="flex w-full items-center gap-2" role="group" aria-label="View">
      {(
        [
          ["day", "Day"],
          ["calendar", "Calendar"],
          ["settings", "Settings"],
        ] as [View, string][]
      ).map(([value, label]) => {
        const selected = view === value;
        return (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={selected}
            onClick={() => onViewChange(value)}
            className={`min-h-0 px-0.5 py-1.5 active:opacity-60 ${
              selected ? "text-[var(--accent)]" : ""
            }`}
          >
            <span aria-hidden className={selected ? "" : "opacity-0"}>
              [
            </span>
            {value}
            <span aria-hidden className={selected ? "" : "opacity-0"}>
              ]
            </span>
          </button>
        );
      })}
    </div>
  );
}

type HeaderProps = {
  /** The `<h1>` for the current day or month. */
  title: ReactNode;
  titleGapClass?: string;
  /** Prev/next arrows; settings leaves them out entirely. */
  prevLabel?: string;
  nextLabel?: string;
  onPrev?: () => void;
  onNext?: () => void;
  view: View;
  onViewChange: (view: View) => void;
  /** Optional line under the command row (e.g. an error notice). */
  children?: ReactNode;
};

// Sticky top block shared by all views, a bit bigger than the
// listing text: `[<] > Today Dec 26 [>]` over `[day] calendar settings`.
export function Header({
  title,
  titleGapClass = "gap-1.5",
  prevLabel,
  nextLabel,
  onPrev,
  onNext,
  view,
  onViewChange,
  children,
}: HeaderProps) {
  return (
    <header className="sticky top-safe-offset-3 z-10 -mx-4 border-b-2 border-[var(--border)] bg-black px-4 pb-1.5 text-[17px] leading-[26px] sm:-mx-5 sm:px-5">
      <div className="flex items-center gap-1 pt-2.5 sm:gap-2">
        {onPrev && (
          <button
            type="button"
            aria-label={prevLabel}
            onClick={onPrev}
            className={navButtonClass}
          >
            {"[<]"}
          </button>
        )}
        <div className={`flex min-w-0 flex-1 items-baseline ${titleGapClass}`}>
          <span aria-hidden className="italic">
            {">"}
          </span>
          {title}
        </div>
        {onNext && (
          <button
            type="button"
            aria-label={nextLabel}
            onClick={onNext}
            className={navButtonClass}
          >
            {"[>]"}
          </button>
        )}
      </div>
      <div className="flex items-center">
        <ViewToggle view={view} onViewChange={onViewChange} />
      </div>
      {children}
    </header>
  );
}
