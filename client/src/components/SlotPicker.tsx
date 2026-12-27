import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { CATEGORY_MAX, NOTE_MAX, sameCategory } from "../../../shared/categories";
import { fmt } from "../time";

type SlotPickerProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  /** e.g. "4p" or "9a–3p (6h)" */
  selectionLabel: string;
  /** The selection's category, when the whole selection shares one. */
  selectionCategory: string | null;
  selectionFilled: boolean;
  noteDraft: string;
  onNoteChange: (note: string) => void;
  /** Enter in the note field: re-save with the existing category. */
  onNoteEnter: () => void;
  allCategories: string[];
  colorFor: (category: string) => string;
  /** Minutes per category already logged on this day. */
  dayTotals: Map<string, number>;
  onPick: (category: string) => void;
  onErase: () => void;
  onClose: () => void;
};

// The inline `$ fill …` block under the selected hour. It opens
// compact (selection, note, [select category]); the category list
// and the custom-type form only drop down on request.
export function SlotPicker({
  rootRef,
  selectionLabel,
  selectionCategory,
  selectionFilled,
  noteDraft,
  onNoteChange,
  onNoteEnter,
  allCategories,
  colorFor,
  dayTotals,
  onPick,
  onErase,
  onClose,
}: SlotPickerProps) {
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customError, setCustomError] = useState("");

  // Grow the note box to fit its text.
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = noteRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [noteDraft]);

  function submitCustom() {
    const name = customName.trim();
    if (!name) {
      setCustomError("Type a category first.");
      return;
    }
    // Reuse the existing spelling if this category already exists.
    onPick(allCategories.find((c) => sameCategory(c, name)) ?? name);
  }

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
      <div className="mt-1 flex items-start gap-2">
        <span aria-hidden className="shrink-0 pt-2.5 italic text-[var(--syn-purple)]">
          {">"}
        </span>
        {/* Wraps and grows with the note. Enter saves; Shift+Enter
            adds a line. */}
        <textarea
          ref={noteRef}
          rows={1}
          maxLength={NOTE_MAX}
          value={noteDraft}
          aria-label="Note"
          placeholder="note"
          onChange={(e) => onNoteChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onNoteEnter();
            }
          }}
          className="min-w-0 flex-1 resize-none overflow-hidden border-2 border-[var(--border)] bg-[var(--input)] px-2.5 py-2 text-[var(--syn-green)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-expanded={categoriesOpen}
          onClick={() => {
            if (categoriesOpen) setCustomOpen(false);
            setCategoriesOpen(!categoriesOpen);
          }}
          className={`inline-flex items-center border-2 border-[var(--border)] px-3 py-1.5 active:text-[var(--accent)] ${
            categoriesOpen ? "text-[var(--accent)]" : "text-[var(--text)]"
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
            {allCategories.map((c) => {
              const logged = dayTotals.get(c) ?? 0;
              return (
                <button
                  key={c}
                  type="button"
                  aria-label={`Fill ${selectionLabel} with ${c}`}
                  onClick={() => onPick(c)}
                  className="inline-flex items-center gap-2 border-2 bg-[var(--input)] px-3 py-1.5 text-[var(--text)] active:opacity-60"
                  style={{ borderColor: colorFor(c) }}
                >
                  <span>{c}</span>
                  {logged > 0 && <span className="text-[var(--dim)]">{fmt(logged)}</span>}
                </button>
              );
            })}
            <button
              type="button"
              aria-expanded={customOpen}
              onClick={() => {
                setCustomOpen(!customOpen);
                setCustomError("");
              }}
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
                submitCustom();
              }}
            >
              <div className="flex gap-1.5">
                <input
                  maxLength={CATEGORY_MAX}
                  value={customName}
                  autoFocus
                  aria-label="Custom category"
                  placeholder="custom"
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    setCustomError("");
                  }}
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
