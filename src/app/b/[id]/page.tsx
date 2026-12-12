"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import RequireSignIn from "@/components/RequireSignIn";
import BuildingClient from "./BuildingClient";

export default function BuildingPage() {
  const { id } = useParams<{ id: string }>();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) {
    return (
      <p role="alert" className="mx-auto max-w-xl px-4 py-10 text-brick-800">
        That isn&apos;t a building address we recognise.
      </p>
    );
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
