"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import BuildingNotFound from "@/components/BuildingNotFound";
import RequireSignIn from "@/components/RequireSignIn";
import BuildingClient from "./BuildingClient";

export default function BuildingPage() {
  const { id } = useParams<{ id: string }>();
  const n = Number(id);
  if (!/^\d+$/.test(id ?? "") || !Number.isSafeInteger(n) || n <= 0) {
    return <BuildingNotFound detail="That isn't a building address we recognise. The link may be mistyped or cut short." />;
  }
  return (
    <RequireSignIn>
      {() => (
        <Suspense fallback={<p className="px-4 py-10 text-ink-soft">Loading…</p>}>
          <BuildingClient id={n} />
        </Suspense>
      )}
    </RequireSignIn>
  );
}
