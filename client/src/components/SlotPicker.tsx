import type { RefObject } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import { fmt } from "../lib/time";

const FIELDS = actionFields<typeof Actions>();

type SlotPickerProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  /** e.g. "4p" or "9a–3p (6h)" */
  selectionLabel: string;
  selectionCategory: string | null;
  selectionFilled: boolean;
  noteDraft: string;
  onNoteChange: (note: string) => void;
  /** Enter in the note field: re-save with the existing category. */
  onNoteEnter: () => void;
  categoriesOpen: boolean;
  onToggleCategories: () => void;
  allCategories: string[];
  /** Resolved category color (user's settings choice or default). */
  colorFor: (category: string) => string;
  dayTotals: Map<string, number>;
  onPick: (category: string) => void;
  onErase: () => void;
  customOpen: boolean;
  onToggleCustom: () => void;
  customName: string;
  onCustomNameChange: (name: string) => void;
  customError: string;
  onSubmitCustom: () => void;
  onClose: () => void;
};

// Category selection and note entry live in an inline terminal
// block inside the listing, right under the selected hour —
// no separate popup. The [select category] flow stays inside it.
export function SlotPicker({
  rootRef,
  selectionLabel,
  selectionCategory,
  selectionFilled,
  noteDraft,
  onNoteChange,
  onNoteEnter,
  categoriesOpen,
  onToggleCategories,
  allCategories,
  colorFor,
  dayTotals,
  onPick,
  onErase,
  customOpen,
  onToggleCustom,
  customName,
  onCustomNameChange,
  customError,
  onSubmitCustom,
  onClose,
}: SlotPickerProps) {
  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={`Fill ${selectionLabel}`}
      className="scroll-mb-6 border-2 border-[var(--box)] bg-black px-4 pb-4 pt-3"
    >
      <div className="flex items-center justify-between">
        <span>
          <span className="text-[var(--dim)]">{"$ "}</span>
          <span className="italic text-[var(--syn-purple)]">{"fill "}</span>
          <span className="text-[var(--syn-yellow)]">{selectionLabel}</span>
          {selectionCategory && (
            <span className="text-[var(--text)]">
              <span className="text-[var(--dim)]">{" · "}</span>
              {selectionCategory}
            </span>
          )}
          {/* Blinking block cursor on the active fill command,
              waiting for a category/note to complete it. */}
          <span
            aria-hidden
            className="term-cursor ml-2 inline-block h-4 w-2 align-[-2px] bg-[var(--accent)]"
          />
        </span>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="-mr-1 px-1 leading-none text-[var(--dim)] active:text-[var(--text)]"
        >
          ✕
        </button>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <span aria-hidden className="shrink-0 italic text-[var(--syn-purple)]">
          {">"}
        </span>
        <input
          {...FIELDS.setSlots.note}
          value={noteDraft}
          aria-label="Note"
          placeholder="note"
          onChange={(e) => onNoteChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onNoteEnter();
          }}
          className="min-w-0 flex-1 border-2 border-[var(--border)] bg-[var(--input)] px-2.5 py-2 text-[var(--syn-green)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {/* Plain normal text; blue only while clicked, or while
            [select category] is the selected/open one. */}
        <button
          type="button"
          aria-expanded={categoriesOpen}
          onClick={onToggleCategories}
          className={`inline-flex items-center border-2 border-[var(--border)] px-3 py-1.5 active:text-[var(--accent)] ${
            categoriesOpen
              ? "text-[var(--accent)]"
              : "text-[var(--text)]"
          }`}
        >
          {categoriesOpen ? "[hide categories]" : "[select category]"}
        </button>
        {selectionFilled && (
          <button
            type="button"
            aria-label={`Clear ${selectionLabel}`}
            onClick={onErase}
            className="inline-flex items-center border-2 border-[var(--border)] px-3 py-1.5 text-[var(--text)] active:text-[var(--accent)]"
          >
            [erase]
          </button>
        )}
      </div>
      {categoriesOpen && (
        <>
          <div
            className="mt-2 flex flex-wrap gap-1.5"
            role="group"
            aria-label="What did you do"
          >
            {allCategories.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Fill ${selectionLabel} with ${c}`}
                onClick={() => onPick(c)}
                className="inline-flex items-center gap-2 border-2 bg-[var(--input)] px-3 py-1.5 text-[var(--text)] active:opacity-60"
                style={{ borderColor: colorFor(c) }}
              >
                <span>{c}</span>
                {(dayTotals.get(c) ?? 0) > 0 && (
                  <span className="text-[var(--dim)]">
                    {fmt(dayTotals.get(c) ?? 0)}
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              aria-expanded={customOpen}
              onClick={onToggleCustom}
              className="inline-flex items-center border-2 border-[var(--border)] px-3 py-1.5 text-[var(--syn-green)] active:opacity-60"
            >
              [+ custom]
            </button>
          </div>

          {customOpen && (
            <form
              className="mt-1"
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitCustom();
              }}
            >
              <div className="flex gap-1.5">
                <input
                  {...FIELDS.setSlots.category}
                  value={customName}
                  autoFocus
                  aria-label="Custom category"
                  placeholder="custom"
                  onChange={(e) => onCustomNameChange(e.target.value)}
                  className="min-w-0 flex-1 border-2 border-[var(--border)] bg-[var(--input)] px-2.5 py-2 text-[var(--accent)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="shrink-0 border-2 border-[var(--border)] bg-[var(--input)] px-4 py-2 text-[var(--syn-green)]"
                >
                  [fill]
                </button>
              </div>
              {customError && (
                <p role="alert" className="mt-1.5 text-[var(--red)]">
                  {customError}
                </p>
              )}
            </form>
          )}
        </>
      )}
    </div>
  );
}
