"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { backend } from "@/lib/backend";
import { notifySessionChanged, useSession } from "@/lib/useSession";

function Logo() {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7" aria-hidden>
      <rect x="4" y="4" width="20" height="22" rx="2" fill="#93402c" />
      <rect x="8" y="8" width="5" height="5" fill="#ffd38a" />
      <rect x="15" y="8" width="5" height="5" fill="#2b253d" />
      <rect x="8" y="15" width="5" height="5" fill="#2b253d" />
      <rect x="15" y="15" width="5" height="5" fill="#ffd38a" />
    </svg>
  );
}

export default function SiteHeader() {
  // Reading the session here also creates the backend client on every page, the root page
  // included, which a token-mode email-verification redirect needs to finish signing in.
  const session = useSession();
  const router = useRouter();

  async function signOut() {
    await backend().auth.signOut();
    notifySessionChanged();
    router.push("/");
  }

  return (
    <header className="border-b border-paper-2 bg-paper/90 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <Logo />
          Same Building
        </Link>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium">
          <li>
            <Link href="/demo" className="text-ink-soft hover:text-ink">
              Demo
            </Link>
          </li>
          <li>
            <Link href="/privacy" className="text-ink-soft hover:text-ink">
              Privacy
            </Link>
          </li>
          {session.status === "signed-in" ? (
            <>
              <li>
                <Link href="/buildings" className="text-ink-soft hover:text-ink">
                  My buildings
                </Link>
              </li>
              <li>
                <button onClick={signOut} className="rounded-full border border-ink-soft/30 px-3 py-1 text-ink hover:bg-paper-2">
                  Sign out
                </button>
              </li>
            </>
          ) : session.status !== "loading" ? (
            <li>
              <Link href="/signin" className="rounded-full border border-ink-soft/30 px-3 py-1 text-ink hover:bg-paper-2">
                Sign in
              </Link>
            </li>
          ) : null}
        </ul>
      </nav>
    </header>
  );
}
