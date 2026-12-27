import { useState } from "react";
import { signIn } from "../data";
import { Alert, inputClass, Prompt, TermButton } from "./term";

// Hosted build only: log in or create an account. Once signed in,
// Supabase remembers the session in this browser.
export function LoginView() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(mode: "login" | "signup") {
    setError("");
    setBusy(true);
    try {
      await signIn(mode, email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit("login");
      }}
    >
      <p className="text-[17px] leading-[26px]">time log</p>
      <p className="mt-4">
        <Prompt cmd="login" />
      </p>
      <div className="mt-2 flex flex-col gap-1.5">
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          aria-label="Email"
          placeholder="email"
          onChange={(e) => setEmail(e.target.value)}
          className={`${inputClass} text-[var(--text)]`}
        />
        <input
          type="password"
          autoComplete="current-password"
          required
          minLength={6}
          value={password}
          aria-label="Password"
          placeholder="password"
          onChange={(e) => setPassword(e.target.value)}
          className={`${inputClass} text-[var(--text)]`}
        />
      </div>
      <div className="mt-2 flex gap-1.5">
        <TermButton type="submit" disabled={busy} className="px-3 py-1.5 text-[var(--syn-green)]">
          [log in]
        </TermButton>
        <TermButton
          disabled={busy}
          onClick={(e) => {
            // Same fields, but create the account; the form's own
            // validation still runs first.
            if (e.currentTarget.form?.reportValidity()) void submit("signup");
          }}
          className="px-3 py-1.5 text-[var(--text)]"
        >
          [sign up]
        </TermButton>
      </div>
      {error && <Alert className="mt-2">{error}</Alert>}
    </form>
  );
}
