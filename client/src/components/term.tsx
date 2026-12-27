// The terminal look's building blocks, shared by every view: the
// `$ command` line, bordered [buttons], inputs, error lines, and the
// type-a-name form. Change the look here, not in each view.

import type { ButtonHTMLAttributes, ReactNode } from "react";

/** `$ command` — the dim prompt and italic purple command word. */
export function Prompt({ cmd }: { cmd: string }) {
  return (
    <>
      <span className="text-[var(--dim)]">{"$ "}</span>
      <span className="italic text-[var(--syn-purple)]">{`${cmd} `}</span>
    </>
  );
}

/** A bordered `[button]`. Extra classes set size and color. */
export function TermButton({
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`shrink-0 border-2 border-[var(--border)] active:text-[var(--accent)] ${className}`}
      {...props}
    />
  );
}

export const inputClass =
  "min-w-0 flex-1 border-2 border-[var(--border)] bg-black px-2.5 py-2 caret-[var(--accent)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]";

/** A red error line, announced to screen readers. */
export function Alert({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={`text-[var(--red)] ${className}`}>
      {children}
    </p>
  );
}

/** One-line name input + submit button + error, e.g. `[add]` a type. */
export function NameForm({
  value,
  onChange,
  onSubmit,
  error,
  maxLength,
  placeholder,
  label,
  submitLabel,
  autoFocus,
  textClass,
  buttonTextClass = textClass,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  error: string;
  maxLength: number;
  placeholder: string;
  label: string;
  submitLabel: string;
  autoFocus?: boolean;
  /** Text color of the input (and the button, unless set separately). */
  textClass: string;
  buttonTextClass?: string;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex gap-1.5">
        <input
          maxLength={maxLength}
          value={value}
          autoFocus={autoFocus}
          aria-label={label}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} ${textClass}`}
        />
        <TermButton type="submit" className={`px-4 py-2 ${buttonTextClass}`}>
          {submitLabel}
        </TermButton>
      </div>
      {error && <Alert className="mt-1.5">{error}</Alert>}
    </form>
  );
}
