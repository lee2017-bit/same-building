"use client";

import { useState } from "react";
import Link from "next/link";
import Facade from "@/components/Facade";
import RentForm from "@/components/RentForm";
import ResultsPanel from "@/components/ResultsPanel";
import { backend, backendConfigured, friendlyDataError } from "@/lib/backend";
import { DEMO_BUILDING, DEMO_ROWS, demoPreviewLocal } from "@/lib/demoSample";
import { GUIDELINE_PCT_2026 } from "@/lib/format";
import type { DemoPreview } from "@/lib/types";

const DEMO_UNITS = DEMO_BUILDING.declared_units;
const DEMO_EXISTING = DEMO_ROWS.length;
const DEMO_K = DEMO_BUILDING.k;
/** How long to wait for demo_preview before working the result out in the browser. */
const BACKEND_TIMEOUT_MS = 8000;

type Args = { current_rent: number; new_rent: number; bedrooms: number };
type Outcome = { kind: "ok"; data: DemoPreview } | { kind: "unreachable" } | { kind: "error"; error: { message?: string; code?: string } };

/**
 * Calls demo_preview. "unreachable" means the backend couldn't answer (not configured, network
 * error, timeout, or a 5xx); a 4xx (the backend refused the input) is a real error.
 */
async function callDemoPreview(args: Args): Promise<Outcome> {
  if (!backendConfigured()) return { kind: "unreachable" };
  const ctrl = new AbortController();
  const timeout = new Promise<never>((_, reject) => {
    ctrl.signal.addEventListener("abort", () => reject(new Error("timeout")));
  });
  const timer = setTimeout(() => ctrl.abort(), BACKEND_TIMEOUT_MS);
  try {
    const res = await Promise.race([backend().rpc("demo_preview", args).abortSignal(ctrl.signal), timeout]);
    if (!res.error) return { kind: "ok", data: res.data as DemoPreview };
    if (res.status === 0 || res.status >= 500) return { kind: "unreachable" };
    return { kind: "error", error: res.error };
  } catch {
    return { kind: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

export default function DemoClient() {
  const [preview, setPreview] = useState<DemoPreview | null>(null);
  // True when the server didn't answer and the result was worked out in this browser.
  const [computedLocally, setComputedLocally] = useState(false);

  async function run({ current, next, bedrooms }: { current: number; next: number; bedrooms: number }) {
    const outcome = await callDemoPreview({ current_rent: current, new_rent: next, bedrooms });
    if (outcome.kind === "error") throw new Error(friendlyDataError(outcome.error));
    if (outcome.kind === "ok") {
      setComputedLocally(false);
      setPreview(outcome.data);
      return;
    }
    let local: DemoPreview;
    try {
      local = demoPreviewLocal(current, next, bedrooms);
    } catch (err) {
      throw new Error(friendlyDataError({ message: err instanceof Error ? err.message : "" }));
    }
    setComputedLocally(true);
    setPreview(local);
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
              {computedLocally && (
                <p className="mt-2 text-sm font-semibold text-ink" data-testid="demo-fallback">
                  The server didn&apos;t answer, so this result was worked out in your browser from the same sample data.
                </p>
              )}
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
                Sample data: the four other neighbours are made up. In a real building, results update at 8 submissions, then 12, 16 and so on,
                so a change always mixes several new neighbours together.
              </p>
            }
          />
        </div>
      </div>
    </div>
  );
}
