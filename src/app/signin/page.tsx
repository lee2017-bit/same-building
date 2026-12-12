"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { safeNext } from "@/lib/format";
import { useSession } from "@/lib/useSession";

function SignIn() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeNext(params.get("next"));
  const session = useSession();

  useEffect(() => {
    if (session.status === "signed-in") router.replace(next);
  }, [session.status, next, router]);

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="font-display text-3xl font-semibold">Sign in</h1>
      <p className="mt-2 mb-6 text-ink-soft">To start a building or join one, sign in with your email. The demo needs no account.</p>
      {session.status === "loading" ? (
        <p role="status" className="text-ink-soft">
          Checking sign-in…
        </p>
      ) : session.status === "unavailable" ? (
        <p role="alert" className="rounded-lg bg-brick-500/10 p-3 text-brick-800">
          {session.message} Please try again in a moment.
        </p>
      ) : session.status === "signed-in" ? (
        <p role="status">You&apos;re signed in. Taking you on…</p>
      ) : (
        <AuthForm next={next} onSignedIn={() => router.replace(next)} />
      )}
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<p className="px-4 py-10 text-ink-soft">Loading…</p>}>
      <SignIn />
    </Suspense>
  );
}
