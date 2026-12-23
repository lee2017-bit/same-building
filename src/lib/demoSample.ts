// The demo building's fictional sample data and an in-browser copy of demo_preview().
//
// Used only when the backend can't be reached, so the demo still shows a result. It must give
// exactly what the SQL gives (migrations/*_create_functions.sql: private.demo_preview,
// private.compute_summary, private.validate_rents), from the same rows as
// migrations/*_guideline_2027.sql. tests/unit/demoSample.test.mjs reads the migrations
// and checks this module against them. Nothing here is sent anywhere.
import { GUIDELINE_PCT_2027, aboveGuideline, increaseBand, rentBand } from "./format.ts";
import type { DemoPreview, Snapshot } from "./types.ts";

/** public.buildings row for the demo (seed migration). */
export const DEMO_BUILDING = { name: "88 Cedar Row", city: "Toronto", declared_units: 24, k: 5 } as const;

/** public.settings 'guideline_pct' (guideline_2027 migration). */
export const DEMO_GUIDELINE_PCT = GUIDELINE_PCT_2027;

export type BandedRow = { rent_band: number; increase_band: number; above_guideline: boolean; bedrooms: number };

/** The four simulated neighbours, banded exactly as the guideline_2027 migration inserts them. */
export const DEMO_ROWS: readonly BandedRow[] = [
  { rent_band: 1900, increase_band: 4, above_guideline: true, bedrooms: 1 },
  { rent_band: 2200, increase_band: 1, above_guideline: false, bedrooms: 2 },
  { rent_band: 2400, increase_band: 5, above_guideline: true, bedrooms: 2 },
  { rent_band: 1700, increase_band: 1, above_guideline: false, bedrooms: 0 },
];

/**
 * Postgres percentile_disc(p) within group (order by v): the first value, in order, whose
 * position reaches p of the rows, i.e. the ceil(p * n)-th value (1-based); the first for p = 0.
 * Always an actual value, never interpolated.
 */
export function percentileDisc(values: readonly number[], p: number): number {
  if (values.length === 0) throw new Error("percentileDisc of no values");
  const sorted = [...values].sort((a, b) => a - b);
  const row = Math.max(1, Math.ceil(p * sorted.length));
  return sorted[row - 1];
}

export type SummaryStats = Omit<Snapshot, "published_at" | "exceeds_declared_units">;

/** private.compute_summary over banded rows: count, median rent band, increase quartiles, count above. */
export function computeSummary(rows: readonly BandedRow[]): SummaryStats {
  const rents = rows.map((r) => r.rent_band);
  const incs = rows.map((r) => r.increase_band);
  return {
    n: rows.length,
    median_rent_band: percentileDisc(rents, 0.5),
    q1_increase_band: percentileDisc(incs, 0.25),
    median_increase_band: percentileDisc(incs, 0.5),
    q3_increase_band: percentileDisc(incs, 0.75),
    above_guideline: rows.filter((r) => r.above_guideline).length,
  };
}

/** private.validate_rents, with the same messages (so friendlyDataError reads them the same way). */
export function validateRents(current: number, next: number, bedrooms: number): void {
  const fail = (message: string) => {
    throw Object.assign(new Error(message), { code: "22023" });
  };
  if (![current, next, bedrooms].every(Number.isFinite)) fail("current_rent, new_rent and bedrooms are required");
  if (current < 100 || current > 50000 || next < 100 || next > 50000) fail("rent must be between 100 and 50000");
  if (bedrooms < 0 || bedrooms > 5) fail("bedrooms must be 0 (studio) to 5 (5+)");
  // increase_pct < -50 or >= 100, without floating point: next < current / 2 or next >= 2 * current
  const c = Math.round(current * 100);
  const n = Math.round(next * 100);
  if (2 * n < c || n >= 2 * c) fail("increase must be between -50% and 100%");
}

/** The same JSON private.demo_preview(current, next, bedrooms) returns. Stores nothing. */
export function demoPreviewLocal(current: number, next: number, bedrooms: number, guidelinePct: number = DEMO_GUIDELINE_PCT): DemoPreview {
  validateRents(current, next, bedrooms);
  const yours: BandedRow = {
    rent_band: rentBand(current),
    increase_band: increaseBand(current, next),
    above_guideline: aboveGuideline(current, next, guidelinePct),
    bedrooms,
  };
  const c = computeSummary([...DEMO_ROWS, yours]);
  const unlocked = c.n >= DEMO_BUILDING.k;
  return {
    sample_data: true,
    building: { name: DEMO_BUILDING.name, city: DEMO_BUILDING.city, is_demo: true },
    status: unlocked ? "unlocked" : "locked",
    n_submitted: c.n,
    k: DEMO_BUILDING.k,
    declared_units: DEMO_BUILDING.declared_units,
    exceeds_declared_units: c.n > DEMO_BUILDING.declared_units,
    guideline_pct: guidelinePct,
    your_bands: { rent_band: yours.rent_band, increase_band: yours.increase_band, above_guideline: yours.above_guideline },
    snapshot: unlocked ? c : null,
  };
}
