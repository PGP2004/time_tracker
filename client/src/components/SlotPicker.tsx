import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { CATEGORY_MAX, NOTE_MAX, sameCategory } from "../../../shared/categories";
import { fmt } from "../time";
import { inputClass, NameForm, Prompt, TermButton } from "./term";

type SlotPickerProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  /** e.g. "4p" or "9a–3p (6h)" */
  selectionLabel: string;
  /** The selection's category, when the whole selection shares one. */
  selectionCategory: string | null;
  selectionFilled: boolean;
  noteDraft: string;
  onNoteChange: (note: string) => void;
  allCategories: string[];
  colorFor: (category: string) => string;
  /** Minutes per category already logged on this day. */
  dayTotals: Map<string, number>;
  /** Fill the selection with this category and the note. */
  onSave: (category: string) => void;
  /** Clear the selection. */
  onDelete: () => void;
};

// The inline `$ fill …` block under the selected hour. Pick a
// category (it starts as the selection's own, if it has one), write a
// note, then [save]. It opens compact; the category list and the
// custom-type form only drop down on request. It closes by tapping the
// selected hour again, or Escape.
export function SlotPicker({
  rootRef,
  selectionLabel,
  selectionCategory,
  selectionFilled,
  noteDraft,
  onNoteChange,
  allCategories,
  colorFor,
  dayTotals,
  onSave,
  onDelete,
}: SlotPickerProps) {
  const [chosen, setChosen] = useState<string | null>(selectionCategory);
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
    setChosen(allCategories.find((c) => sameCategory(c, name)) ?? name);
    setCustomName("");
    setCustomOpen(false);
  }

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={`Fill ${selectionLabel}`}
      className="scroll-mb-6 border-2 border-[var(--box)] bg-black px-4 pb-4 pt-3"
    >
      <p>
        <Prompt cmd="fill" />
        <span className="text-[var(--syn-yellow)]">{selectionLabel}</span>
        {chosen && (
          <span className="text-[var(--text)]">
            <span className="text-[var(--dim)]">{" · "}</span>
            {chosen}
          </span>
        )}
        <span
          aria-hidden
          className="term-cursor ml-2 inline-block h-4 w-2 align-[-2px] bg-[var(--accent)]"
        />
      </p>
      <div className="mt-1 flex items-start gap-2">
        <span aria-hidden className="shrink-0 pt-2.5 italic text-[var(--syn-purple)]">
          {">"}
        </span>
        {/* Wraps and grows with the note. */}
        <textarea
          ref={noteRef}
          rows={1}
          maxLength={NOTE_MAX}
          value={noteDraft}
          aria-label="Note"
          placeholder="note"
          onChange={(e) => onNoteChange(e.target.value)}
          className={`${inputClass} resize-none overflow-hidden text-[var(--text)]`}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <TermButton
          aria-expanded={categoriesOpen}
          onClick={() => {
            if (categoriesOpen) setCustomOpen(false);
            setCategoriesOpen(!categoriesOpen);
          }}
          className={`px-3 py-1.5 ${categoriesOpen ? "text-[var(--accent)]" : "text-[var(--text)]"}`}
        >
          {categoriesOpen ? "[hide categories]" : "[select category]"}
        </TermButton>
        <TermButton
          disabled={!chosen}
          onClick={() => chosen && onSave(chosen)}
          className="px-3 py-1.5 text-[var(--syn-green)] disabled:text-[var(--dim)]"
        >
          [save]
        </TermButton>
        {selectionFilled && (
          <TermButton
            aria-label={`Delete ${selectionLabel}`}
            onClick={onDelete}
            className="px-3 py-1.5 text-[var(--text)]"
          >
            [del]
          </TermButton>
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
              const isChosen = chosen !== null && sameCategory(c, chosen);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => setChosen(c)}
                  className="inline-flex items-center gap-2 border-2 bg-black px-3 py-1.5 text-[var(--text)] active:opacity-60"
                  // The chosen one's border thickens, like a selected hour block.
                  style={{
                    borderColor: colorFor(c),
                    boxShadow: isChosen ? `inset 0 0 0 2px ${colorFor(c)}` : undefined,
                  }}
                >
                  <span>{c}</span>
                  {logged > 0 && <span className="text-[var(--dim)]">{fmt(logged)}</span>}
                </button>
              );
            })}
            <TermButton
              aria-expanded={customOpen}
              onClick={() => {
                setCustomOpen(!customOpen);
                setCustomError("");
              }}
              className="px-3 py-1.5 text-[var(--syn-green)]"
            >
              [+ custom]
            </TermButton>
          </div>

          {customOpen && (
            <div className="mt-1">
              <NameForm
                value={customName}
                onChange={(name) => {
                  setCustomName(name);
                  setCustomError("");
                }}
                onSubmit={submitCustom}
                error={customError}
                maxLength={CATEGORY_MAX}
                placeholder="custom"
                label="Custom category"
                submitLabel="[use]"
                autoFocus
                textClass="text-[var(--accent)]"
                buttonTextClass="text-[var(--syn-green)]"
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
