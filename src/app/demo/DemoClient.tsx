"use client";

import { useState } from "react";
import Link from "next/link";
import Facade from "@/components/Facade";
import RentForm from "@/components/RentForm";
import ResultsPanel from "@/components/ResultsPanel";
import { backend, backendConfigured, friendlyDataError } from "@/lib/backend";
import { GUIDELINE_PCT_2026 } from "@/lib/format";
import type { DemoPreview } from "@/lib/types";

const DEMO_UNITS = 24;
const DEMO_EXISTING = 4;
const DEMO_K = 5;

export default function DemoClient() {
  const [preview, setPreview] = useState<DemoPreview | null>(null);

  async function run({ current, next, bedrooms }: { current: number; next: number; bedrooms: number }) {
    if (!backendConfigured()) throw new Error("The demo isn't connected to its backend right now.");
    const { data, error } = await backend().rpc("demo_preview", { current_rent: current, new_rent: next, bedrooms });
    if (error) throw new Error(friendlyDataError(error));
    setPreview(data as DemoPreview);
  }

  const lit = preview?.n_submitted ?? DEMO_EXISTING;
  const guideline = Number(preview?.guideline_pct ?? GUIDELINE_PCT_2026);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-glow-300 px-3 py-1 text-xs font-bold uppercase tracking-wider text-dusk-950" data-testid="sample-badge">
          Sample data
        </span>
        <span className="text-sm text-ink-soft">A fictional building with 4 simulated neighbours</span>
      </div>
      <h1 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">88 Cedar Row, Toronto</h1>
      <p className="mt-2 max-w-prose text-lg text-ink-soft">
        Four neighbours have already shared. You&apos;d be the fifth — enough to unlock the building&apos;s picture. Try it with your own numbers or a
        sample notice.
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,15rem)_1fr] lg:grid-cols-[minmax(0,17rem)_1fr]">
        <div className="mx-auto w-full max-w-[13rem] md:max-w-none">
          <div className="rounded-2xl bg-dusk-900 p-2">
            <Facade
              windows={DEMO_UNITS}
              lit={lit}
              seed={88}
              visitorSlot={DEMO_EXISTING}
              label={`Illustration of 88 Cedar Row with ${DEMO_UNITS} windows. ${lit} are lit for neighbours who have shared.${preview ? "" : " The dashed window is yours."}`}
              className="h-auto w-full"
            />
          </div>
          <p className="mt-3 text-center text-sm text-ink-soft" data-testid="lit-count">
            <strong className="text-ink">{lit}</strong> of {DEMO_UNITS} units have shared
          </p>
        </div>

        <div className="space-y-6">
          {!preview ? (
            <section aria-labelledby="your-numbers" className="rounded-2xl border border-paper-2 bg-white/80 p-5 sm:p-6">
              <h2 id="your-numbers" className="font-display text-xl font-semibold">
                Your numbers
              </h2>
              <p className="mt-1 mb-4 text-sm text-ink-soft">
                Nothing you type here is stored. The demo only works out what the building would look like with you in it.
              </p>
              <RentForm submitLabel="Light my window" busyLabel="Comparing…" onSubmit={run} offerSample offerPhoto />
            </section>
          ) : (
            <section className="rise-in rounded-2xl border border-moss-600/30 bg-moss-50 p-5" role="status" data-testid="demo-not-stored">
              <p className="font-semibold text-ink">Your window is lit — and nothing you typed was stored.</p>
              <p className="mt-1 text-sm text-ink-soft">
                The demo calculated this picture on the fly and kept nothing. In a real building, only rounded bands are saved, with no name on them.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded-full border border-ink-soft/40 px-4 py-2 text-sm font-semibold hover:bg-white"
                >
                  Try different numbers
                </button>
                <Link href="/buildings/new" className="rounded-full bg-brick-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brick-700">
                  Start your building
                </Link>
              </div>
            </section>
          )}

          <ResultsPanel
            unlocked={preview?.status === "unlocked"}
            nSubmitted={lit}
            k={preview?.k ?? DEMO_K}
            guideline={guideline}
            snapshot={preview?.snapshot}
            yours={preview?.your_bands}
            footnote={
              <p className="text-sm text-ink-soft">
                Sample data: the four other neighbours are made up. In a real building, results update at 8 submissions, then 12, 16 and so on, so
                nobody&apos;s number can be worked out from a change.
              </p>
            }
          />
        </div>
      </div>
    </div>
  );
}
