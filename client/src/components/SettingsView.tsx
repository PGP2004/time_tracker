import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api } from "../api";
import type { Actions } from "../../../server/src/actions";
import { COLOR_SWATCHES } from "../lib/time";
import { Header, type View } from "./Header";

const FIELDS = actionFields<typeof Actions>();

type SettingsViewProps = {
  /** Default categories plus any custom ones already in the log. */
  allCategories: string[];
  /** Resolved category color (user's settings choice or default). */
  colorFor: (category: string) => string;
  view: View;
  onViewChange: (view: View) => void;
};

// Settings: pick each activity's box color from the ten-swatch
// neon palette, and add or delete activity types. Tap a swatch,
// it saves and sticks everywhere. The category name previews as it
// appears in the day list: colored box, normal text. Deleting a
// type only removes it from the picker/settings — its logged
// hours stay, and re-adding the name brings it back.
export function SettingsView({
  allCategories,
  colorFor,
  view,
  onViewChange,
}: SettingsViewProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [newType, setNewType] = useState("");
  const [typeError, setTypeError] = useState("");

  const invalidateTypes = () =>
    queryClient.invalidateQueries({ queryKey: ["categoryState"] });
  const addType = useMutation({
    mutationFn: (category: string) => api.addCategory({ category }),
    onSuccess: () => {
      setNewType("");
      setTypeError("");
    },
    onError: (err) => setTypeError(err.message),
    onSettled: invalidateTypes,
  });
  const deleteType = useMutation({
    mutationFn: (category: string) => api.deleteCategory({ category }),
    onError: (err) => setTypeError(err.message),
    onSettled: invalidateTypes,
  });

  function submitNewType() {
    const name = newType.trim();
    if (!name) {
      setTypeError("Type a category first.");
      return;
    }
    if (allCategories.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setTypeError("That type is already there.");
      return;
    }
    setTypeError("");
    addType.mutate(name);
  }

  const setColor = useMutation({
    mutationFn: (vars: { category: string; color: string }) =>
      api.setCategoryColor({
        category: vars.category,
        color: vars.color as (typeof COLOR_SWATCHES)[number]["color"],
      }),
    onMutate: async (vars) => {
      setError("");
      await queryClient.cancelQueries({ queryKey: ["categoryColors"] });
      const previous = queryClient.getQueryData<{
        colors: { category: string; color: string }[];
      }>(["categoryColors"]);
      queryClient.setQueryData<{
        colors: { category: string; color: string }[];
      }>(["categoryColors"], (old) => ({
        colors: [
          ...(old?.colors ?? []).filter((c) => c.category !== vars.category),
          { category: vars.category, color: vars.color },
        ],
      }));
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["categoryColors"], context.previous);
      }
      setError(err.message);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["categoryColors"] }),
  });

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
        <ul className="mt-3 flex flex-col gap-4">
          {allCategories.map((category) => {
            const current = colorFor(category);
            return (
              <li key={category}>
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="flex min-w-0 items-start gap-2 border-2 px-2.5 py-0.5 text-[var(--text)]"
                    style={{ borderColor: current }}
                  >
                    <span
                      aria-hidden
                      className="mt-[7px] h-2 w-2 shrink-0"
                      style={{ backgroundColor: current }}
                    />
                    <span className="min-w-0 break-words">{category}</span>
                  </p>
                  <button
                    type="button"
                    aria-label={`Delete ${category} type`}
                    onClick={() => deleteType.mutate(category)}
                    className="shrink-0 border-2 border-[var(--border)] px-2 py-0.5 text-[var(--text)] active:text-[var(--accent)]"
                  >
                    [delete]
                  </button>
                </div>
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
                        onClick={() =>
                          setColor.mutate({
                            category,
                            color: swatch.color,
                          })
                        }
                        className="h-8 min-h-0 w-8 shrink-0 border-2 active:opacity-60"
                        style={{
                          backgroundColor: swatch.color,
                          borderColor: selected
                            ? "var(--box)"
                            : "rgba(195, 208, 228, 0.35)",
                          // Selected is just a highlight ring around
                          // the swatch box — no dot in the middle.
                          outline: selected
                            ? "2px solid var(--box)"
                            : undefined,
                          outlineOffset: selected ? "2px" : undefined,
                        }}
                      />
                    );
                  })}
                </div>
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
                {...FIELDS.addCategory.category}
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
