"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import RequireSignIn from "@/components/RequireSignIn";
import { backend, friendlyDataError } from "@/lib/backend";
import type { Building } from "@/lib/types";

type Row = Building & { has_submitted: boolean };

function MyBuildings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // RLS: buildings answers only the caller's buildings; memberships only the caller's own rows.
      const [b, m] = await Promise.all([
        backend().from("buildings").select("id, name, city, declared_units, k, is_demo").order("id"),
        backend().from("memberships").select("building_id, has_submitted"),
      ]);
      if (cancelled) return;
      if (b.error || m.error) return setError(friendlyDataError(b.error ?? m.error));
      const submitted = new Map((m.data as { building_id: number; has_submitted: boolean }[]).map((r) => [r.building_id, r.has_submitted]));
      setRows((b.data as Building[]).map((x) => ({ ...x, has_submitted: submitted.get(x.id) ?? false })));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">My buildings</h1>
        <Link href="/buildings/new" className="rounded-full bg-brick-600 px-5 py-2.5 font-semibold text-white hover:bg-brick-700">
          Start a building
        </Link>
      </div>
      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-brick-500/10 p-3 text-brick-800">
          {error}
        </p>
      )}
      {!rows && !error && (
        <p role="status" className="mt-6 text-ink-soft">
          Loading your buildings…
        </p>
      )}
      {rows && rows.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-ink-soft/40 p-6 text-ink-soft">
          <p className="font-semibold text-ink">You haven&apos;t joined a building yet.</p>
          <p className="mt-1">Start one for your building, or open the invite link a neighbour shared with you.</p>
        </div>
      )}
      {rows && rows.length > 0 && (
        <ul className="mt-6 space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/b/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-paper-2 bg-white/80 p-4 hover:border-brick-400">
                <span>
                  <span className="block font-semibold text-ink">{r.name}</span>
                  <span className="text-sm text-ink-soft">
                    {r.city} · {r.declared_units} units
                  </span>
                </span>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${r.has_submitted ? "bg-moss-50 text-moss-600" : "bg-glow-200 text-ink"}`}>
                  {r.has_submitted ? "You've shared" : "Not shared yet"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function BuildingsPage() {
  return <RequireSignIn>{() => <MyBuildings />}</RequireSignIn>;
}
