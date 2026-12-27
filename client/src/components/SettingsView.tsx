import { useState } from "react";
import {
  CATEGORY_MAX,
  COLOR_SWATCHES,
  sameCategory,
} from "../../../shared/categories";
import { useAddCategory, useDeleteCategory, useSetCategoryColor } from "../data";
import { Header, type View } from "./Header";

type SettingsViewProps = {
  allCategories: string[];
  colorFor: (category: string) => string;
  view: View;
  onViewChange: (view: View) => void;
};

// Pick each activity type's box color from the ten swatches, and add
// or delete types. Deleting only hides a type — its logged hours
// stay, and re-adding the name brings it back.
export function SettingsView({
  allCategories,
  colorFor,
  view,
  onViewChange,
}: SettingsViewProps) {
  const [error, setError] = useState("");
  const [newType, setNewType] = useState("");
  const [typeError, setTypeError] = useState("");
  // The category whose swatches are showing; one at a time, none by default.
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const setColor = useSetCategoryColor(setError);
  const addType = useAddCategory({
    onSuccess: () => {
      setNewType("");
      setTypeError("");
    },
    onError: setTypeError,
  });
  const deleteType = useDeleteCategory(setTypeError);

  function submitNewType() {
    const name = newType.trim();
    if (!name) {
      setTypeError("Type a category first.");
      return;
    }
    if (allCategories.some((c) => sameCategory(c, name))) {
      setTypeError("That type is already there.");
      return;
    }
    setTypeError("");
    addType.mutate(name);
  }

  return (
    <>
      <Header
        title={<h1 className="truncate">settings</h1>}
        view={view}
        onViewChange={onViewChange}
      />
      <div className="mt-4 border-2 border-[var(--box)] bg-black px-4 py-3">
        <p>
          <span className="text-[var(--dim)]">{"$ "}</span>
          <span className="italic text-[var(--syn-purple)]">{"colors"}</span>
        </p>
        {error && (
          <p role="alert" className="mt-2 text-[var(--red)]">
            {error}
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-3">
          {allCategories.map((category) => {
            const current = colorFor(category);
            const open = openCategory === category;
            return (
              <li key={category}>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`${category} color`}
                    onClick={() => setOpenCategory(open ? null : category)}
                    className="flex min-h-0 min-w-0 items-start gap-2 border-2 px-2.5 py-0.5 text-left text-[var(--text)] active:opacity-60"
                    style={{ borderColor: current }}
                  >
                    <span
                      aria-hidden
                      className="mt-[7px] h-2 w-2 shrink-0"
                      style={{ backgroundColor: current }}
                    />
                    <span className="min-w-0 break-words">{category}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${category} type`}
                    onClick={() => deleteType.mutate(category)}
                    className="shrink-0 border-2 border-[var(--border)] px-2 py-0.5 text-[var(--text)] active:text-[var(--accent)]"
                  >
                    [delete]
                  </button>
                </div>
                {open && (
                  <div
                    className="mt-2 grid w-fit grid-cols-5 gap-1.5"
                    role="group"
                    aria-label={`${category} color`}
                  >
                    {COLOR_SWATCHES.map((swatch) => {
                      const selected = current === swatch.color;
                      return (
                        <button
                          key={swatch.color}
                          type="button"
                          aria-label={`Set ${category} color to ${swatch.name}`}
                          aria-pressed={selected}
                          onClick={() => {
                            setError("");
                            setColor.mutate({ category, color: swatch.color });
                          }}
                          className="h-8 min-h-0 w-8 shrink-0 border-2 active:opacity-60"
                          style={{
                            backgroundColor: swatch.color,
                            borderColor: selected
                              ? "var(--box)"
                              : "rgba(195, 208, 228, 0.35)",
                            outline: selected
                              ? "2px solid var(--box)"
                              : undefined,
                            outlineOffset: selected ? "2px" : undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-5 border-t-2 border-[var(--border)] pt-3">
          <p>
            <span className="text-[var(--dim)]">{"$ "}</span>
            <span className="italic text-[var(--syn-purple)]">{"types"}</span>
          </p>
          <form
            className="mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitNewType();
            }}
          >
            <div className="flex gap-1.5">
              <input
                maxLength={CATEGORY_MAX}
                value={newType}
                aria-label="New activity type"
                placeholder="new type"
                onChange={(e) => {
                  setNewType(e.target.value);
                  setTypeError("");
                }}
                className="min-w-0 flex-1 border-2 border-[var(--border)] bg-black px-2.5 py-2 text-[var(--text)] caret-[var(--accent)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="shrink-0 border-2 border-[var(--border)] bg-black px-4 py-2 text-[var(--text)] active:text-[var(--accent)]"
              >
                [add]
              </button>
            </div>
            {typeError && (
              <p role="alert" className="mt-1.5 text-[var(--red)]">
                {typeError}
              </p>
            )}
          </form>
        </div>
      </div>
    </>
  );
}
