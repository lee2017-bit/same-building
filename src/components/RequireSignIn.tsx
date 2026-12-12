"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession, type SessionUser } from "@/lib/useSession";

/** Renders children for a signed-in user; otherwise sends them to /signin?next=<this page>. */
export default function RequireSignIn({ children }: { children: (user: SessionUser) => React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (session.status === "signed-out") router.replace(`/signin?next=${encodeURIComponent(pathname)}`);
  }, [session.status, pathname, router]);

  if (session.status === "signed-in") return <>{children(session.user)}</>;
  if (session.status === "unavailable")
    return (
      <p role="alert" className="mx-auto max-w-xl px-4 py-10 text-brick-800">
        {session.message} Please try again in a moment.
      </p>
    );
  return (
    <p role="status" className="mx-auto max-w-xl px-4 py-10 text-ink-soft">
      {session.status === "loading" ? "Checking sign-in…" : "Taking you to sign in…"}
    </p>
  );
}
