import Link from "next/link";

/**
 * Shown for /b/<id> when the id isn't a building address, or the building can't be shown to this
 * account. The backend answers "not a member" for both a building that doesn't exist and one the
 * visitor hasn't joined (so ids can't be probed), so the text covers both. Same look as not-found.tsx.
 */
export default function BuildingNotFound({ detail }: { detail?: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center" data-testid="building-not-found">
      <h1 className="font-display text-3xl font-semibold">Building not found</h1>
      <p className="mt-3 text-ink-soft">
        {detail ??
          "This link doesn't match a building you're a member of. It may be mistyped, or you may not have joined yet. If a neighbour invited you, open the invite link they shared to join."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="inline-block rounded-full bg-brick-600 px-6 py-3 font-semibold text-white hover:bg-brick-700">
          Go to the start
        </Link>
        <Link href="/buildings" className="inline-block rounded-full border border-ink-soft/40 px-6 py-3 font-semibold text-ink hover:bg-paper-2">
          My buildings
        </Link>
      </div>
    </div>
  );
}
