import { useState } from "react";
import {
  CATEGORY_MAX,
  COLOR_SWATCHES,
  sameCategory,
} from "../../../shared/categories";
import { useAddCategory, useDeleteCategory, useSetCategoryColor, useSignOut } from "../data";
import { Header, type View } from "./Header";
import { Alert, NameForm, Prompt, TermButton } from "./term";

type SettingsViewProps = {
  allCategories: string[];
  colorFor: (category: string) => string;
  /** The signed-in email (hosted build), or null on your own server. */
  account: string | null;
  view: View;
  onViewChange: (view: View) => void;
};

// Pick each activity type's box color from the ten swatches, and add
// or delete types. Deleting only hides a type — its logged hours
// stay, and re-adding the name brings it back. Hosted: the account.
export function SettingsView({
  allCategories,
  colorFor,
  account,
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
          <Prompt cmd="colors" />
        </p>
        {error && <Alert className="mt-2">{error}</Alert>}
        <ul className="mt-3 flex flex-col gap-3">
          {allCategories.map((category) => {
            const current = colorFor(category);
            const open = openCategory === category;
            return (
              <li
                key={category}
                // Open: a box in the type's color around the whole row,
                // full width. The negative margin keeps the label from
                // shifting when the border and padding appear.
                className={open ? "-mx-[14px] border-2 px-3 py-3" : undefined}
                style={open ? { borderColor: current } : undefined}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={`${category} settings`}
                  onClick={() => setOpenCategory(open ? null : category)}
                  className="flex min-h-0 min-w-0 max-w-full items-start gap-2 border-2 px-2.5 py-0.5 text-left text-[var(--text)] active:opacity-60"
                  style={{ borderColor: current }}
                >
                  <span
                    aria-hidden
                    className="mt-[7px] h-2 w-2 shrink-0"
                    style={{ backgroundColor: current }}
                  />
                  <span className="min-w-0 break-words">{category}</span>
                </button>
                {open && (
                  <div className="mt-3 flex items-start gap-3">
                    <div
                      className="grid w-fit grid-cols-5 gap-2"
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
                            // A framed tile: a border in the swatch's own color,
                            // a black gap, then the fill. The selected one also
                            // gets an off-white ring outside, with a matching gap.
                            className={`h-8 min-h-0 w-8 shrink-0 border-2 shadow-[inset_0_0_0_2px_#000] transition-[filter] hover:brightness-125 active:opacity-60 ${
                              selected ? "outline-2 outline-offset-2 outline-[var(--box)]" : ""
                            }`}
                            style={{ backgroundColor: swatch.color, borderColor: swatch.color }}
                          />
                        );
                      })}
                    </div>
                    <TermButton
                      aria-label={`Delete ${category} type`}
                      onClick={() => {
                        setOpenCategory(null);
                        deleteType.mutate(category);
                      }}
                      className="ml-auto px-2 py-0.5 text-[var(--text)]"
                    >
                      [delete]
                    </TermButton>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-5 border-t-2 border-[var(--border)] pt-3">
          <p>
            <Prompt cmd="types" />
          </p>
          <div className="mt-2">
            <NameForm
              value={newType}
              onChange={(name) => {
                setNewType(name);
                setTypeError("");
              }}
              onSubmit={submitNewType}
              error={typeError}
              maxLength={CATEGORY_MAX}
              placeholder="new type"
              label="New activity type"
              submitLabel="[add]"
              textClass="text-[var(--text)]"
            />
          </div>
        </div>
        {account !== null && <AccountLine email={account} />}
      </div>
    </>
  );
}

/** `$ account you@x [log out]` (hosted build). */
function AccountLine({ email }: { email: string }) {
  const signOut = useSignOut();
  return (
    <div className="mt-5 border-t-2 border-[var(--border)] pt-3">
      <p className="flex items-baseline gap-2">
        <span className="min-w-0 truncate">
          <Prompt cmd="account" />
          <span className="text-[var(--syn-green)]">{email}</span>
        </span>
        <TermButton onClick={signOut} className="ml-auto px-3 py-1.5 text-[var(--text)]">
          [log out]
        </TermButton>
      </p>
    </div>
  );
}
