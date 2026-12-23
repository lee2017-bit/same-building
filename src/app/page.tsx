import Link from "next/link";
import Facade from "@/components/Facade";

const steps = [
  {
    title: "Start or join your building",
    body: "One neighbour creates the building and shares a private invite link in the lobby or group chat.",
  },
  {
    title: "Add your rent and your N1 increase",
    body: "Type the numbers, or read them from a photo of your notice. Only rounded bands are saved. Nobody sees yours.",
  },
  {
    title: "See the building's picture at 5",
    body: "When 5 neighbours have shared, everyone sees the middle rent, the spread of increases, and how many are above the guideline.",
  },
];

export default function Home() {
  return (
    <>
      <section className="bg-dusk-900 text-paper">
        <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-10 sm:py-14 md:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-glow-300">For Toronto tenants with an N1 notice</p>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl">
              Compare your rent increase with your building — without anyone seeing yours.
            </h1>
            <p className="mt-4 max-w-prose text-lg text-dusk-200">
              Got a rent increase notice and wondering if everyone here got the same? Neighbours share their numbers privately. When five have
              shared, the building&apos;s picture unlocks for all of them.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/demo"
                className="rounded-full bg-glow-400 px-7 py-4 text-center text-lg font-semibold text-dusk-950 shadow-lg shadow-glow-500/20 hover:bg-glow-300"
              >
                Try the demo building
              </Link>
              <Link
                href="/buildings/new"
                className="rounded-full border border-dusk-200/50 px-6 py-4 text-center font-semibold text-paper hover:bg-dusk-800"
              >
                Start your building
              </Link>
            </div>
            <p className="mt-3 text-sm text-dusk-200">The demo needs no sign-in, and nothing you type there is saved.</p>
          </div>
          <div className="mx-auto w-full max-w-[19rem]">
            <Facade
              windows={12}
              lit={4}
              seed={7}
              visitorSlot={4}
              label="An illustrated apartment building at dusk. Four windows are lit for neighbours who have shared; one dark window is yours."
              className="h-auto w-full drop-shadow-2xl"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="how" className="mx-auto max-w-5xl px-4 py-12">
        <h2 id="how" className="font-display text-3xl font-semibold">
          How it works
        </h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-paper-2 bg-white/70 p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brick-600 font-display text-lg font-semibold text-white" aria-hidden>
                {i + 1}
              </span>
              <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1 text-ink-soft">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="why" className="bg-paper-2/60">
        <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 md:grid-cols-2">
          <div>
            <h2 id="why" className="font-display text-2xl font-semibold">
              Why it matters
            </h2>
            <p className="mt-3 text-ink-soft">
              Ontario&apos;s 2027 rent increase guideline is <strong className="text-ink">1.9%</strong>, for increases that take effect in 2027. Some units
              are exempt (for example, units first occupied after November 15, 2018), and landlords can apply for an above-guideline increase that
              affects many units at once.
            </p>
            <p className="mt-3 text-ink-soft">
              Knowing that &ldquo;3 of 5 units here got more than 1.9%&rdquo; is a good reason to compare notices, check exemptions, or talk to a tenant
              clinic. This app gives you that number. It does not give legal advice.
            </p>
          </div>
          <div className="rounded-2xl border border-paper-2 bg-white/80 p-6">
            <h2 className="font-display text-2xl font-semibold">Our privacy promise, honestly</h2>
            <ul className="mt-3 space-y-2 text-ink-soft">
              <li>• Your neighbours never see your rent or your increase — only building-wide bands, and only after 5 have shared.</li>
              <li>• We save rounded bands, not your exact numbers, and the saved rows have no name, email or time on them.</li>
              <li>• Photos of notices are read and thrown away. They are never saved.</li>
              <li>• This is not end-to-end encryption: the people who run the database could see the banded values. We explain the limits plainly.</li>
            </ul>
            <Link href="/privacy" className="mt-4 inline-block font-semibold text-brick-700 underline">
              Read exactly what is stored and who can see it
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
