"use client";

import { useEffect, useRef, useState } from "react";
import BandChart from "./BandChart";
import Padlock from "./Padlock";
import { GUIDELINE_YEAR, compareSentence, increaseBandLabel, middleHalfLabel, rentBandLabel } from "@/lib/format";
import type { Snapshot, YourBands } from "@/lib/types";

type Props = {
  unlocked: boolean;
  nSubmitted: number;
  k: number;
  guideline: number;
  snapshot?: Snapshot | null;
  yours?: YourBands | null;
  /** Shown under the results: when the numbers will next change. */
  footnote?: React.ReactNode;
};

export default function ResultsPanel({ unlocked, nSubmitted, k, guideline, snapshot, yours, footnote }: Props) {
  // Play the opening animation only when the panel goes from locked to unlocked while on screen.
  const wasUnlocked = useRef(unlocked);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    if (unlocked && !wasUnlocked.current) {
      setOpening(true);
      const t = setTimeout(() => setOpening(false), 1200);
      wasUnlocked.current = true;
      return () => clearTimeout(t);
    }
    wasUnlocked.current = unlocked;
  }, [unlocked]);

  const remaining = Math.max(0, k - nSubmitted);

  return (
    <section
      aria-labelledby="results-heading"
      aria-live="polite"
      className="relative overflow-hidden rounded-2xl border border-paper-2 bg-white/80 p-5 shadow-sm sm:p-6"
      data-testid="results-panel"
      data-state={unlocked && snapshot ? "unlocked" : "locked"}
    >
      <h2 id="results-heading" className="font-display text-xl font-semibold text-ink">
        The building&apos;s picture
      </h2>

      {unlocked && snapshot ? (
        <div className="rise-in mt-4 space-y-5">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-paper p-4">
              <dt className="text-sm text-ink-soft">Middle rent (before the increase)</dt>
              <dd className="mt-1 font-display text-2xl font-semibold" data-testid="median-rent">
                {rentBandLabel(snapshot.median_rent_band)}
                <span className="text-base font-normal text-ink-soft"> /month</span>
              </dd>
            </div>
            <div className="rounded-xl bg-paper p-4">
              <dt className="text-sm text-ink-soft">Above Ontario&apos;s {GUIDELINE_YEAR} guideline ({guideline}%)</dt>
              <dd className="mt-1 font-display text-2xl font-semibold" data-testid="above-guideline">
                {snapshot.above_guideline} of {snapshot.n}
              </dd>
              <dd className="mt-2 flex gap-1" aria-hidden>
                {Array.from({ length: snapshot.n }, (_, i) => (
                  <span
                    key={i}
                    className={`inline-block h-3 w-3 rounded-full ${i < snapshot.above_guideline ? "bg-brick-500" : "border border-ink-soft/40 bg-paper-2"}`}
                  />
                ))}
              </dd>
            </div>
          </dl>

          <div>
            <h3 className="font-semibold text-ink">Increases in this building</h3>
            <p className="mt-1 text-ink-soft">
              Half of the increases are between <strong className="text-ink">{middleHalfLabel(snapshot.q1_increase_band, snapshot.q3_increase_band)}</strong>.
              The middle one is in the <strong className="text-ink">{increaseBandLabel(snapshot.median_increase_band)}</strong> band.
            </p>
            <div className="mt-3">
              <BandChart
                q1={snapshot.q1_increase_band}
                median={snapshot.median_increase_band}
                q3={snapshot.q3_increase_band}
                guideline={guideline}
                yours={yours?.increase_band ?? null}
              />
            </div>
          </div>

          {yours && (
            <p className="rounded-xl border-l-4 border-glow-500 bg-glow-200/40 p-4 text-ink" data-testid="compare-sentence">
              {compareSentence(yours.increase_band, snapshot.median_increase_band)}{" "}
              {`It is ${yours.above_guideline ? "above" : "not above"} the ${GUIDELINE_YEAR} guideline (${guideline}%).`}
            </p>
          )}

          <p className="text-sm text-ink-soft" data-testid="guideline-year">
            The {GUIDELINE_YEAR} guideline is for increases that take effect in {GUIDELINE_YEAR}. An increase that took effect in 2026 has a 2.1%
            guideline instead.
          </p>
          <p className="text-sm text-ink-soft">
            Shown in bands only ($100 rent bands, 1-point increase bands). No lowest or highest value is ever shown, so nobody&apos;s
            number stands out.
          </p>
          {footnote}
        </div>
      ) : (
        <div className="relative mt-4">
          {/* A blurred placeholder so the shape of the results is visible but nothing is in it. */}
          <div aria-hidden className="pointer-events-none select-none space-y-3 opacity-60 blur-[3px]">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="h-20 rounded-xl bg-paper-2" />
              <div className="h-20 rounded-xl bg-paper-2" />
            </div>
            <div className="h-24 rounded-xl bg-paper-2" />
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center" data-testid="lock">
            <Padlock className="h-16 w-16" />
            <p className="font-semibold text-ink">Locked until {k} neighbours have shared</p>
            <p className="text-sm text-ink-soft">
              {nSubmitted} of {k} so far{remaining > 0 ? ` — ${remaining} more to unlock` : ""}.
            </p>
          </div>
        </div>
      )}

      {opening && (
        <div aria-hidden className="lock-overlay-leaving pointer-events-none absolute inset-0 flex items-center justify-center bg-white/70">
          <Padlock open className="h-20 w-20" />
        </div>
      )}
    </section>
  );
}
