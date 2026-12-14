"use client";

import { useId, useState } from "react";
import Link from "next/link";
import CopyField from "@/components/CopyField";
import RequireSignIn from "@/components/RequireSignIn";
import { backend, friendlyDataError } from "@/lib/backend";

type Created = { building_id: number; invite_code: string };
type FieldErrors = { name?: string; units?: string };

function NewBuilding() {
  const id = useId();
  const [name, setName] = useState("");
  const [units, setUnits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [created, setCreated] = useState<Created | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    const n = Number(units);
    // Check both fields and show each problem under its own field.
    const errors: FieldErrors = {};
    if (!trimmed || trimmed.length > 200) errors.name = "Please give the building a name, like its street address (up to 200 characters).";
    if (units === "" || !Number.isInteger(n) || n < 1 || n > 5000) errors.units = "Please enter how many units the building has (1 to 5,000).";
    setFieldErrors(errors);
    if (errors.name || errors.units) {
      document.getElementById(errors.name ? `${id}-name` : `${id}-units`)?.focus();
      return;
    }
    setBusy(true);
    const { data, error } = await backend().rpc("create_building", { name: trimmed, city: "Toronto", declared_units: n });
    setBusy(false);
    if (error) return setError(friendlyDataError(error));
    setCreated(data as Created);
  }

  if (created) {
    const link = `${window.location.origin}/join/${created.invite_code}`;
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="font-display text-3xl font-semibold">Your building is ready</h1>
        <div className="mt-6 space-y-5 rounded-2xl border border-paper-2 bg-white/80 p-5 sm:p-6">
          <CopyField label="Invite link for your neighbours" value={link} testId="invite-link" />
          <div role="alert" className="rounded-xl border-l-4 border-brick-500 bg-brick-500/10 p-4 text-ink">
            <p className="font-semibold">Copy this link now. It won&apos;t be shown again.</p>
            <p className="mt-1 text-sm">
              We only keep a scrambled fingerprint of it, so we can&apos;t show it to you later. Share it where your neighbours will see it — a lobby
              notice, a building group chat. Anyone with the link can join and see the building&apos;s summary, so don&apos;t post it publicly.
            </p>
          </div>
          <Link href={`/b/${created.building_id}`} className="inline-block rounded-full bg-brick-600 px-6 py-3 font-semibold text-white hover:bg-brick-700">
            I&apos;ve copied it — go to the building
          </Link>
        </div>
      </div>
    );
  }

  const inputCls = "mt-1 block w-full rounded-lg border border-ink-soft/30 bg-white px-3 py-2.5 text-lg focus:border-brick-500";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-3xl font-semibold">Start your building</h1>
      <p className="mt-2 text-ink-soft">You&apos;ll get a private invite link to share with neighbours. Nothing is shown until 5 have shared.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4 rounded-2xl border border-paper-2 bg-white/80 p-5 sm:p-6">
        <div>
          <label htmlFor={`${id}-name`} className="font-semibold">
            Building name
          </label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
            placeholder="e.g. 120 Example Avenue"
            className={inputCls}
            aria-invalid={!!fieldErrors.name}
            aria-describedby={fieldErrors.name ? `${id}-name-err ${id}-name-hint` : `${id}-name-hint`}
          />
          {fieldErrors.name && (
            <p id={`${id}-name-err`} className="mt-1 text-sm text-brick-700" data-testid="building-name-error">
              {fieldErrors.name}
            </p>
          )}
          <p id={`${id}-name-hint`} className="mt-1 text-sm text-ink-soft">
            Members of the building see this name. Use something your neighbours will recognise.
          </p>
        </div>
        <div>
          <span className="font-semibold">City</span>
          <p className="mt-1 rounded-lg bg-paper-2 px-3 py-2.5 text-lg text-ink-soft">Toronto (only Toronto for now)</p>
        </div>
        <div>
          <label htmlFor={`${id}-units`} className="font-semibold">
            Number of units in the building
          </label>
          <input
            id={`${id}-units`}
            inputMode="numeric"
            value={units}
            onChange={(e) => setUnits(e.target.value.replace(/[^\d]/g, ""))}
            placeholder="e.g. 24"
            className={inputCls}
            aria-invalid={!!fieldErrors.units}
            aria-describedby={fieldErrors.units ? `${id}-units-err ${id}-units-hint` : `${id}-units-hint`}
          />
          {fieldErrors.units && (
            <p id={`${id}-units-err`} className="mt-1 text-sm text-brick-700" data-testid="building-units-error">
              {fieldErrors.units}
            </p>
          )}
          <p id={`${id}-units-hint`} className="mt-1 text-sm text-ink-soft">
            Your best guess is fine. If more people share than there are units, everyone sees a warning.
          </p>
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-brick-500/10 p-3 text-brick-800">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="rounded-full bg-brick-600 px-6 py-3 text-lg font-semibold text-white hover:bg-brick-700 disabled:opacity-60">
          {busy ? "Creating…" : "Create building"}
        </button>
      </form>
    </div>
  );
}

export default function NewBuildingPage() {
  return <RequireSignIn>{() => <NewBuilding />}</RequireSignIn>;
}
