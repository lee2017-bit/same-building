import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="font-display text-3xl font-semibold">This page isn&apos;t here</h1>
      <p className="mt-3 text-ink-soft">The link may be mistyped, or the page may have moved.</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-brick-600 px-6 py-3 font-semibold text-white hover:bg-brick-700">
        Go to the start
      </Link>
    </div>
  );
}
