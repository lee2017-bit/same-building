import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Same Building stores, what it doesn't, who can see what, and the honest limits.",
};

const threats = [
  {
    who: "Another tenant in your building",
    protectedFrom: [
      "Seeing your rent or your increase.",
      "Reading one newcomer's numbers off a change: results only update at 5, 8, 12, 16… submissions, values are rounded into bands, and there is never a lowest or highest value.",
      "Swapping one person for another: each update point is used only once. If someone withdraws and a new neighbour shares, the results don't change until the next, higher update point.",
      "Seeing who else joined or who has shared.",
    ],
    notProtectedFrom: [
      "Guessing, when everyone in a band is already known some other way.",
      "Learning that a whole group is alike: if everyone who shared between two updates is above the guideline (or nobody is), the count shows it.",
      "Someone who fills a group with fake accounts, so that only one real newcomer is left in it.",
      "Knowing that someone shared (the lit-window count is live), though never what they shared.",
      "After someone withdraws, their numbers stay in the published results until the next, higher update point, or until the building drops below 5 and locks. A building that locks again reopens at the next update point it hasn't used yet (for example 8, not 5).",
    ],
  },
  {
    who: "A landlord pretending to be a tenant",
    protectedFrom: ["Seeing anyone's individual numbers."],
    notProtectedFrom: [
      "Joining through a leaked invite link and seeing the same summary tenants see.",
      "Adding fake submissions. Each account can share once, and everyone sees a warning if submissions outnumber the building's units — but several email addresses still mean several submissions.",
    ],
  },
  {
    who: "The people who run the app and its database",
    protectedFrom: ["Linking a submission to a person through the database design: submissions have no user id, no email and no time, and their ids are random."],
    notProtectedFrom: [
      "Matching rows to people by the order they were saved, using database logs or internals, or the time an account was marked as having shared.",
      "Reading the banded values in bulk.",
      "Your exact numbers pass through the server when you submit (they're never stored), so request logging or a debugging session could capture them.",
      "This is not end-to-end encryption.",
    ],
  },
  {
    who: "Someone who steals a copy of the database",
    protectedFrom: ["Exact rents (only bands are stored).", "Invite and withdraw codes (only scrambled fingerprints of them are stored)."],
    notProtectedFrom: ["Each building's banded values: rent band, increase band, whether it was above the guideline, and bedrooms."],
  },
  {
    who: "A visitor who isn't signed in",
    protectedFrom: ["Reading anything except the demo and the public guideline figure."],
    notProtectedFrom: ["Probing the demo building's four made-up neighbours by trying many numbers. They're fictional and labelled as sample data."],
  },
];

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((t) => (
        <li key={t} className="flex gap-2">
          <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-4xl font-semibold">Privacy, in plain words</h1>
      <p className="mt-3 max-w-prose text-lg text-ink-soft">
        Same Building exists so neighbours can compare rent increases without showing each other their numbers. Here is exactly what we keep, what
        we don&apos;t, and where the protection stops.
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <section aria-labelledby="stored" className="rounded-2xl border border-paper-2 bg-white/80 p-5">
          <h2 id="stored" className="font-display text-xl font-semibold">
            What is stored
          </h2>
          <ul className="mt-3 space-y-2 text-ink-soft">
            <li>
              <strong className="text-ink">Your account:</strong> email and a password hash, to sign in and allow one submission per account.
            </li>
            <li>
              <strong className="text-ink">Buildings:</strong> name, city, number of units, and a scrambled fingerprint of the invite code.
            </li>
            <li>
              <strong className="text-ink">Memberships:</strong> which buildings you joined, and a yes/no for whether you&apos;ve shared. Only you can see
              your own.
            </li>
            <li>
              <strong className="text-ink">Submissions:</strong> rent rounded down to $100, increase rounded down to a whole percent, whether it was
              above the guideline, bedrooms, and a fingerprint of your withdraw code. No user id, no email, no time.
            </li>
            <li>
              <strong className="text-ink">Summaries:</strong> the published building picture (middle rent band, increase bands, count above the
              guideline).
            </li>
          </ul>
        </section>
        <section aria-labelledby="not-stored" className="rounded-2xl border border-paper-2 bg-white/80 p-5">
          <h2 id="not-stored" className="font-display text-xl font-semibold">
            What is not stored
          </h2>
          <ul className="mt-3 space-y-2 text-ink-soft">
            <li>Your exact rent or exact increase.</li>
            <li>Any link between your account and your submission.</li>
            <li>When you submitted.</li>
            <li>Photos of notices. They are read in memory to pull out the numbers, which you check, then thrown away.</li>
            <li>Anything you type in the demo.</li>
            <li>The invite link and your withdraw code — which is why we can only show them once.</li>
          </ul>
        </section>
      </div>

      <section aria-labelledby="who-sees" className="mt-8 rounded-2xl border border-paper-2 bg-white/80 p-5">
        <h2 id="who-sees" className="font-display text-xl font-semibold">
          Who can see what
        </h2>
        <ul className="mt-3 space-y-2 text-ink-soft">
          <li>
            <strong className="text-ink">Members of a building</strong> see its name, how many have shared, and — once 5 have shared — the
            summary. Never anyone&apos;s individual numbers.
          </li>
          <li>
            <strong className="text-ink">Nobody</strong>, signed in or not, can read the submissions table through the app. Submissions are saved and
            summarised only by database functions that check membership first.
          </li>
          <li>
            <strong className="text-ink">The photo reader</strong> sends your notice photo to Amazon Bedrock (an AWS AI service) to read the numbers.
            It isn&apos;t saved by this app.
          </li>
        </ul>
      </section>

      <section aria-labelledby="threats" className="mt-10">
        <h2 id="threats" className="font-display text-2xl font-semibold">
          Who we protect you from — and the honest limits
        </h2>

        {/* Table on wider screens */}
        <table className="mt-4 hidden w-full border-separate border-spacing-0 overflow-hidden rounded-2xl border border-paper-2 bg-white/80 text-left md:table">
          <caption className="sr-only">Threat model: who, what you are protected against, and what you are not protected against</caption>
          <thead className="bg-paper-2 text-ink">
            <tr>
              <th scope="col" className="w-1/5 p-4">
                Who
              </th>
              <th scope="col" className="p-4">
                You&apos;re protected against
              </th>
              <th scope="col" className="p-4">
                You&apos;re not protected against
              </th>
            </tr>
          </thead>
          <tbody>
            {threats.map((t) => (
              <tr key={t.who} className="align-top">
                <th scope="row" className="border-t border-paper-2 p-4 font-semibold">
                  {t.who}
                </th>
                <td className="border-t border-paper-2 p-4 text-moss-600">
                  <div className="text-ink-soft">
                    <List items={t.protectedFrom} />
                  </div>
                </td>
                <td className="border-t border-paper-2 p-4 text-ink-soft">
                  <List items={t.notProtectedFrom} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Cards on phones */}
        <div className="mt-4 space-y-4 md:hidden">
          {threats.map((t) => (
            <section key={t.who} className="rounded-2xl border border-paper-2 bg-white/80 p-4">
              <h3 className="font-semibold">{t.who}</h3>
              <p className="mt-3 text-sm font-semibold text-moss-600">You&apos;re protected against</p>
              <div className="mt-1 text-ink-soft">
                <List items={t.protectedFrom} />
              </div>
              <p className="mt-3 text-sm font-semibold text-brick-700">You&apos;re not protected against</p>
              <div className="mt-1 text-ink-soft">
                <List items={t.notProtectedFrom} />
              </div>
            </section>
          ))}
        </div>
      </section>

      <section aria-labelledby="choices" className="mt-10 rounded-2xl bg-dusk-900 p-6 text-paper">
        <h2 id="choices" className="font-display text-xl font-semibold">
          Your choices
        </h2>
        <ul className="mt-3 space-y-2 text-dusk-200">
          <li>• Try the demo first. Nothing you type there is kept.</li>
          <li>• Type your numbers instead of uploading a photo, if you prefer.</li>
          <li>• Withdraw your submission any time with the one-time code you get after sharing.</li>
        </ul>
        <Link href="/demo" className="mt-4 inline-block rounded-full bg-glow-400 px-5 py-2.5 font-semibold text-dusk-950 hover:bg-glow-300">
          Try the demo building
        </Link>
      </section>
    </div>
  );
}
