"use client";

import { useId, useState } from "react";
import { backend, backendConfigured, friendlyAuthError } from "@/lib/backend";
import { notifySessionChanged } from "@/lib/useSession";

type Mode = "signin" | "signup";
type FieldErrors = { email?: string; password?: string };

/**
 * Email + password with the Gen 3 SDK (`backend.auth.signUp.email` / `signIn.email`).
 * Email verification follows the backend's `requireEmailVerification` setting:
 * - off (the default): sign-up returns a session and the user is signed in at once;
 * - on: sign-up returns no session and emails a link back to `callbackURL`
 *   (locally the email lands in the stack's Mailpit inbox, deployed it comes from the shared sender).
 */
export default function AuthForm({ next, onSignedIn, intro }: { next: string; onSignedIn: () => void; intro?: React.ReactNode }) {
  const id = useId();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const callbackURL = typeof window !== "undefined" ? new URL(next, window.location.origin).toString() : undefined;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!backendConfigured()) {
      setError("The app isn't connected to its backend right now.");
      return;
    }
    // Check both fields and show each problem under its own field.
    const errors: FieldErrors = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = "Please enter a valid email address.";
    if (password.length < 8) errors.password = "Passwords are at least 8 characters.";
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      document.getElementById(errors.email ? `${id}-email` : `${id}-password`)?.focus();
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await backend().auth.signUp.email({ email, password, callbackURL });
        if (error) return setError(friendlyAuthError(error));
        if (!data.session) {
          // Verification is required: no session until the emailed link is opened.
          setSentTo(email);
          return;
        }
      } else {
        const { error } = await backend().auth.signIn.email({ email, password });
        if (error) {
          if (error.code === "EMAIL_NOT_VERIFIED") {
            await backend().auth.resendVerificationEmail({ email, callbackURL });
          }
          return setError(friendlyAuthError(error));
        }
      }
      notifySessionChanged();
      onSignedIn();
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!sentTo) return;
    await backend().auth.resendVerificationEmail({ email: sentTo, callbackURL });
    setResent(true);
  }

  if (sentTo) {
    return (
      <div role="status" className="space-y-3 rounded-2xl border border-paper-2 bg-white/80 p-6">
        <h2 className="font-display text-xl font-semibold">Check your email</h2>
        <p className="text-ink-soft">
          We sent a link to <strong className="text-ink">{sentTo}</strong>. Open it to confirm your address — it brings you back here, signed in.
        </p>
        <p className="text-sm text-ink-soft">
          Nothing after a few minutes? Check your spam folder, or{" "}
          <button onClick={resend} className="font-semibold text-brick-700 underline" disabled={resent}>
            {resent ? "we sent it again" : "send it again"}
          </button>
          .
        </p>
      </div>
    );
  }

  const inputCls = "mt-1 block w-full rounded-lg border border-ink-soft/30 bg-white px-3 py-2.5 text-lg focus:border-brick-500";

  return (
    <div className="rounded-2xl border border-paper-2 bg-white/80 p-5 sm:p-6">
      <div role="tablist" aria-label="Sign in or create an account" className="mb-5 grid grid-cols-2 rounded-full bg-paper-2 p-1">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
              setFieldErrors({});
            }}
            className={`rounded-full px-3 py-2 text-sm font-semibold ${mode === m ? "bg-white text-ink shadow" : "text-ink-soft"}`}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      {intro}
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label htmlFor={`${id}-email`} className="font-semibold">
            Email
          </label>
          <input
            id={`${id}-email`}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? `${id}-email-err` : undefined}
            className={inputCls}
          />
          {fieldErrors.email && (
            <p id={`${id}-email-err`} className="mt-1 text-sm text-brick-700" data-testid="email-error">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-password`} className="font-semibold">
            Password
          </label>
          <input
            id={`${id}-password`}
            type="password"
            name="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? `${id}-pw-err ${id}-pw-hint` : `${id}-pw-hint`}
            className={inputCls}
          />
          {fieldErrors.password && (
            <p id={`${id}-pw-err`} className="mt-1 text-sm text-brick-700" data-testid="password-error">
              {fieldErrors.password}
            </p>
          )}
          <p id={`${id}-pw-hint`} className="mt-1 text-sm text-ink-soft">
            At least 8 characters.
          </p>
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-brick-500/10 p-3 text-brick-800">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-brick-600 px-6 py-3 text-lg font-semibold text-white hover:bg-brick-700 disabled:opacity-60"
        >
          {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
        </button>
        <p className="text-sm text-ink-soft">
          Your email is used only to sign in and to allow one submission per account. It is never attached to your rent.
        </p>
      </form>
    </div>
  );
}
