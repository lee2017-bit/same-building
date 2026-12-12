"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import RequireSignIn from "@/components/RequireSignIn";
import { backend, friendlyDataError } from "@/lib/backend";

function Join({ code }: { code: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const { data, error } = await backend().rpc("join_building", { invite_code: code });
      if (error) return setError(friendlyDataError(error));
      // Replace, so the invite code leaves the address bar and the history.
      router.replace(`/b/${(data as { building_id: number }).building_id}?joined=1`);
    })();
  }, [code, router]);

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="font-display text-3xl font-semibold">Joining your building</h1>
      {error ? (
        <div className="mt-6 space-y-4">
          <p role="alert" className="rounded-lg bg-brick-500/10 p-3 text-brick-800">
            {error}
          </p>
          <Link href="/buildings" className="font-semibold text-brick-700 underline">
            Go to my buildings
          </Link>
        </div>
      ) : (
        <p role="status" className="mt-6 text-ink-soft">
          Checking your invite…
        </p>
      )}
    </div>
  );
}

export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  return <RequireSignIn>{() => <Join code={decodeURIComponent(code)} />}</RequireSignIn>;
}
