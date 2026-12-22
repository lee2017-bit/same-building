"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import BuildingNotFound from "@/components/BuildingNotFound";
import CopyField from "@/components/CopyField";
import Facade from "@/components/Facade";
import RentForm from "@/components/RentForm";
import ResultsPanel from "@/components/ResultsPanel";
import { backend, friendlyDataError } from "@/lib/backend";
import { GUIDELINE_PCT_2026, aboveGuideline, increaseBand, rentBand } from "@/lib/format";
import type { Building, Summary, YourBands } from "@/lib/types";

type Loaded = { building: Building; hasSubmitted: boolean; summary: Summary };
type State = { status: "loading" } | { status: "error"; message: string; notMember?: boolean } | ({ status: "ready" } & Loaded);

async function load(id: number): Promise<State> {
  const [b, m, s] = await Promise.all([
    backend().from("buildings").select("id, name, city, declared_units, k, is_demo").eq("id", id).maybeSingle(),
    backend().from("memberships").select("has_submitted").eq("building_id", id).maybeSingle(),
    backend().rpc("get_summary", { building_id: id }),
  ]);
  if (s.error) {
    const notMember = /not a member/i.test(s.error.message ?? "");
    return { status: "error", message: friendlyDataError(s.error), notMember };
  }
  if (b.error || m.error) return { status: "error", message: friendlyDataError(b.error ?? m.error) };
  if (!b.data) return { status: "error", message: "We couldn't find that building.", notMember: true };
  return {
    status: "ready",
    building: b.data as Building,
    hasSubmitted: Boolean((m.data as { has_submitted?: boolean } | null)?.has_submitted),
    summary: s.data as Summary,
  };
}

export default function BuildingClient({ id }: { id: number }) {
  const params = useSearchParams();
  const justJoined = params.get("joined") === "1";
  const [state, setState] = useState<State>({ status: "loading" });
  const [withdrawCode, setWithdrawCode] = useState<string | null>(null);
  // The member's own bands, kept only in this tab's memory right after they submit, to compare.
  const [yours, setYours] = useState<YourBands | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const next = await load(id);
    setRefreshing(false);
    setState((prev) => (next.status === "error" && prev.status === "ready" && !next.notMember ? prev : next));
  }, [id]);

  useEffect(() => {
    void refresh();
    const onFocus = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [refresh]);

  if (state.status === "loading") {
    return (
      <p role="status" className="mx-auto max-w-5xl px-4 py-10 text-ink-soft">
        Loading the building…
      </p>
    );
  }
  if (state.status === "error" && state.notMember) {
    return <BuildingNotFound />;
  }
  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <h1 className="font-display text-3xl font-semibold">Something went wrong</h1>
        <p role="alert" className="mt-4 rounded-lg bg-brick-500/10 p-3 text-brick-800">
          {state.message}
        </p>
        <div className="mt-4 flex gap-4">
          <button onClick={() => void refresh()} className="font-semibold text-brick-700 underline">
            Try again
          </button>
          <Link href="/buildings" className="font-semibold text-brick-700 underline">
            My buildings
          </Link>
        </div>
      </div>
    );
  }

  const { building, hasSubmitted, summary } = state;
  const guideline = Number(summary.guideline_pct ?? GUIDELINE_PCT_2026);
  const unlocked = summary.status === "unlocked" && !!summary.snapshot;
  const unlocksAt = summary.next_update_at ?? summary.k;

  async function submit({ current, next, bedrooms }: { current: number; next: number; bedrooms: number }) {
    const { data, error } = await backend().rpc("submit_rent", { building_id: id, current_rent: current, new_rent: next, bedrooms });
    if (error) throw new Error(friendlyDataError(error));
    setWithdrawCode((data as { withdraw_code: string }).withdraw_code);
    setYours({ rent_band: rentBand(current), increase_band: increaseBand(current, next), above_guideline: aboveGuideline(current, next, guideline) });
    await refresh();
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      {justJoined && !hasSubmitted && (
        <p role="status" className="mb-4 rounded-lg bg-moss-50 p-3 text-ink">
          You&apos;ve joined {building.name}. Welcome, neighbour.
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brick-600">{building.city}</p>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl" data-testid="building-name">
            {building.name}
          </h1>
        </div>
        <button
          onClick={() => void refresh()}
          disabled={refreshing}
          className="rounded-full border border-ink-soft/30 px-4 py-2 text-sm font-semibold hover:bg-paper-2 disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {summary.exceeds_declared_units && (
        <div role="alert" className="mt-5 rounded-xl border-l-4 border-glow-500 bg-glow-200/50 p-4" data-testid="overcount-warning">
          <p className="font-semibold">More people have shared than this building has units.</p>
          <p className="mt-1 text-sm text-ink-soft">
            The building was set up with {building.declared_units} units, but {summary.n_submitted} submissions have been made. Some may not be
            from real tenants (for example, someone with several email addresses). Read the results with care.
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,15rem)_1fr] lg:grid-cols-[minmax(0,17rem)_1fr]">
        <div className="mx-auto w-full max-w-[13rem] md:max-w-none">
          <div className="rounded-2xl bg-dusk-900 p-2">
            <Facade
              windows={building.declared_units}
              lit={summary.n_submitted}
              seed={building.id}
              label={`Illustration of ${building.name}. ${summary.n_submitted} windows are lit, one for each neighbour who has shared. Lit windows don't show who.`}
              className="h-auto w-full"
            />
          </div>
          <p className="mt-3 text-center text-sm text-ink-soft" data-testid="lit-count">
            <strong className="text-ink">{summary.n_submitted}</strong> of {building.declared_units} units have shared
          </p>
          <p className="mt-1 text-center text-xs text-ink-soft">Lit windows are placed at random. They never show which unit shared.</p>
        </div>

        <div className="space-y-6">
          {withdrawCode && (
            <section aria-labelledby="wd-heading" className="rise-in space-y-4 rounded-2xl border-2 border-brick-500 bg-white p-5 sm:p-6" data-testid="withdraw-code-panel">
              <h2 id="wd-heading" className="font-display text-xl font-semibold">
                Thank you — your numbers are in. Save your withdraw code.
              </h2>
              <CopyField label="Your one-time withdraw code" value={withdrawCode} testId="withdraw-code" />
              <div role="alert" className="rounded-xl bg-brick-500/10 p-4 text-sm text-ink">
                <p className="font-semibold">This code is shown only once.</p>
                <p className="mt-1">
                  It&apos;s the only way to remove your numbers later, because we don&apos;t link your numbers to your account. Keep it somewhere
                  private, like a password manager. Anyone in this building who has it could withdraw your submission.
                </p>
              </div>
              <button onClick={() => setWithdrawCode(null)} className="text-sm font-semibold text-brick-700 underline">
                I&apos;ve saved it — hide the code
              </button>
            </section>
          )}

          {!hasSubmitted ? (
            <section aria-labelledby="share-heading" className="rounded-2xl border border-paper-2 bg-white/80 p-5 sm:p-6">
              <h2 id="share-heading" className="font-display text-xl font-semibold">
                Share your numbers
              </h2>
              <p className="mt-1 mb-4 text-sm text-ink-soft">
                Only rounded bands are saved ($100 rent band, 1-point increase band, bedrooms), with no name, email or time on them. You can share
                once.
              </p>
              <RentForm submitLabel="Share privately" busyLabel="Saving…" onSubmit={submit} offerPhoto />
            </section>
          ) : (
            !withdrawCode && (
              <p className="rounded-xl bg-moss-50 p-4 text-ink" data-testid="already-shared">
                You&apos;ve shared your numbers for this building. Thank you.
              </p>
            )
          )}

          <ResultsPanel
            unlocked={unlocked}
            nSubmitted={summary.n_submitted}
            k={unlocksAt}
            guideline={guideline}
            snapshot={summary.snapshot}
            yours={yours}
            footnote={
              <p className="rounded-lg bg-paper p-3 text-sm text-ink-soft" data-testid="next-update">
                These results are from when {summary.snapshot?.n} neighbours had shared. They update at {summary.next_update_at} submissions
                (then every few more), not after every one, so a change always mixes several new neighbours together.
              </p>
            }
          />
          {!unlocked && (
            <p className="text-sm text-ink-soft">
              The picture unlocks at {unlocksAt} so that no single person&apos;s numbers can be seen. Share the invite link with more neighbours to get
              there sooner.
            </p>
          )}

          <WithdrawForm onDone={() => void refresh()} />

          <p className="text-sm text-ink-soft">
            Lost the invite link? For privacy we can&apos;t show it again. Ask the neighbour who shared it with you.
          </p>
        </div>
      </div>
    </div>
  );
}

function WithdrawForm({ onDone }: { onDone: () => void }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!/^wd-[0-9a-f]{32}$/i.test(code.trim())) {
      setMsg({ ok: false, text: "Withdraw codes start with “wd-” followed by 32 letters and numbers." });
      return;
    }
    setBusy(true);
    const { error } = await backend().rpc("withdraw_submission", { withdraw_code: code.trim() });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: friendlyDataError(error) });
    setCode("");
    setMsg({
      ok: true,
      text: "Your submission was removed. Published results change at the next update point (or lock again if fewer than 5 remain). You can't share again for this building.",
    });
    onDone();
  }

  return (
    <details className="rounded-2xl border border-paper-2 bg-white/60 p-5">
      <summary className="cursor-pointer font-semibold">Withdraw my numbers</summary>
      <form onSubmit={submit} noValidate className="mt-4 space-y-3">
        <label htmlFor={`${id}-code`} className="block text-sm text-ink-soft">
          Enter the one-time withdraw code you were shown after sharing.
        </label>
        <input
          id={`${id}-code`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="wd-…"
          className="block w-full rounded-lg border border-ink-soft/30 bg-white px-3 py-2.5 font-mono text-sm"
        />
        {msg && (
          <p role={msg.ok ? "status" : "alert"} className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-moss-50" : "bg-brick-500/10 text-brick-800"}`}>
            {msg.text}
          </p>
        )}
        <button type="submit" disabled={busy} className="rounded-full border border-brick-600 px-5 py-2 font-semibold text-brick-700 hover:bg-brick-500/10 disabled:opacity-60">
          {busy ? "Withdrawing…" : "Withdraw"}
        </button>
      </form>
    </details>
  );
}
