import type { ReactNode } from "react";

export type View = "day" | "calendar" | "settings";

const VIEWS: View[] = ["day", "calendar", "settings"];
const navButtonClass = "shrink-0 px-0.5 py-1 leading-none active:opacity-60";

// `[day] calendar settings`: the selected view is blue and bracketed;
// hidden brackets keep their space so nothing shifts on switch.
function ViewToggle({
  view,
  onViewChange,
}: {
  view: View;
  onViewChange: (view: View) => void;
}) {
  return (
    <div className="flex w-full items-center gap-2" role="group" aria-label="View">
      {VIEWS.map((value) => {
        const selected = view === value;
        return (
          <button
            key={value}
            type="button"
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
    <header className="sticky top-[var(--header-top,calc(env(safe-area-inset-top)+0.75rem))] z-10 -mx-4 border-b-2 border-[var(--border)] bg-black px-4 pb-1.5 text-[17px] leading-[26px] sm:-mx-5 sm:px-5">
      {/* Min height = top padding + a 2.5rem button, so the row is the
          same height in settings, which has no [<] [>] arrows. */}
      <div className="flex min-h-[calc(0.625rem+2.5rem)] items-center gap-1 pt-2.5 sm:gap-2">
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
      <ViewToggle view={view} onViewChange={onViewChange} />
      {children}
    </header>
  );
}
