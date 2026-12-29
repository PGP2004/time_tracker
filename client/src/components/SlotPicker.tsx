import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { CATEGORY_MAX, NOTE_MAX, sameCategory } from "../../../shared/categories";
import { fmt } from "../time";
import { inputClass, NameForm, Prompt, TermButton } from "./term";

/** The start/end time buttons: bordered, a little roomier than text. */
const timeButtonClass = "min-h-0 px-2 py-0.5 text-[var(--syn-yellow)]";

type SlotPickerProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  /** e.g. "4p", "4:30p–5p (0.5h)", or "9a–3p (6h)" */
  selectionLabel: string;
  /** The selection's start and end times, e.g. "4p" and "5p". */
  startLabel: string;
  endLabel: string;
  hours: number;
  /** Start half an hour later (or back), end half an hour earlier (or back). */
  onToggleTrimStart: () => void;
  onToggleTrimEnd: () => void;
  selectionFilled: boolean;
  /** The category chosen so far; saved by [save]. */
  chosen: string | null;
  onChoose: (category: string) => void;
  noteDraft: string;
  onNoteChange: (note: string) => void;
  allCategories: string[];
  colorFor: (category: string) => string;
  /** Minutes per category already logged on this day. */
  dayTotals: Map<string, number>;
  /** Save the chosen category and note, and close. */
  onSave: () => void;
  /** Clear the selection. */
  onDelete: () => void;
};

// The inline `$ fill …` block under the selected time. Pick a category
// (it starts as the selection's own, if it has one) and write a note;
// only [save] saves them and only [del] clears. Closing the picker (tap
// the selection again, Escape, or click anywhere else) discards the
// draft. Tapping other hours stretches the selection to them. The start and end times are buttons:
// each moves its end in by half an hour (tap again to undo). It opens
// compact; the category list and custom-type form drop down on request.
export function SlotPicker({
  rootRef,
  selectionLabel,
  startLabel,
  endLabel,
  hours,
  onToggleTrimStart,
  onToggleTrimEnd,
  selectionFilled,
  chosen,
  onChoose,
  noteDraft,
  onNoteChange,
  allCategories,
  colorFor,
  dayTotals,
  onSave,
  onDelete,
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
    onChoose(allCategories.find((c) => sameCategory(c, name)) ?? name);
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
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span>
          <Prompt cmd="fill" />
        </span>
        <TermButton
          aria-label={`Starts ${startLabel}; tap to start half an hour later or earlier`}
          onClick={onToggleTrimStart}
          className={timeButtonClass}
        >
          {startLabel}
        </TermButton>
        <span className="text-[var(--dim)]">–</span>
        <TermButton
          aria-label={`Ends ${endLabel}; tap to end half an hour earlier or later`}
          onClick={onToggleTrimEnd}
          className={timeButtonClass}
        >
          {endLabel}
        </TermButton>
        <span className="text-[var(--dim)]">({hours}h)</span>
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
          disabled={!chosen}
          onClick={onSave}
          className="px-3 py-1.5 text-[var(--syn-green)] disabled:opacity-40"
        >
          [save]
        </TermButton>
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
                  onClick={() => onChoose(c)}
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
