// The demo's in-browser fallback must give exactly what private.demo_preview gives.
// These tests read the migrations (the source of truth) and check src/lib/demoSample.ts against
// them, and against the demo_preview results asserted in tests/privacy.test.mjs.
//   npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEMO_BUILDING,
  DEMO_GUIDELINE_PCT,
  DEMO_ROWS,
  computeSummary,
  demoPreviewLocal,
  percentileDisc,
  validateRents,
} from "../../src/lib/demoSample.ts";
import { aboveGuideline, increaseBand, rentBand } from "../../src/lib/format.ts";
import { demoSeedRows, guidelinePct } from "./migrationValues.mjs";

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "migrations");
const migration = (pattern) => {
  const files = readdirSync(MIGRATIONS).filter((f) => pattern.test(f));
  assert.equal(files.length, 1, `expected one migration matching ${pattern}, found ${files.join(", ")}`);
  return readFileSync(path.join(MIGRATIONS, files[0]), "utf8");
};
const seedSql = migration(/seed/);
const functionsSql = migration(/create_functions/);
const guidelineSql = migration(/guideline_2027/);
const seedRows = demoSeedRows();

test("sample rows are the latest migration's rows", () => {
  assert.deepEqual(DEMO_ROWS, seedRows.map((s) => s.row));
});

test("demo building and guideline are the migrations' values", () => {
  const b = seedSql.match(/values\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,/i);
  assert.ok(b, "could not read the demo building insert");
  assert.deepEqual({ ...DEMO_BUILDING }, { name: b[1], city: b[2], declared_units: Number(b[3]), k: Number(b[4]) });
  assert.equal(guidelinePct(), 1.9); // Ontario 2027
  assert.equal(DEMO_GUIDELINE_PCT, guidelinePct());
});

test("the 2027 migration re-flags only what a band can prove, and leaves summaries alone", () => {
  assert.match(guidelineSql, /update public\.submissions set above_guideline = true\s+where increase_band >= 2 and not above_guideline;/);
  assert.doesNotMatch(guidelineSql, /public\.summaries|refresh_summary/);
});

test("the seed's example rents band to the seed's rows (same rules as submit_rent)", () => {
  for (const { row, example } of seedRows) {
    assert.equal(rentBand(example.current), row.rent_band, `rent band of ${example.current}`);
    assert.equal(increaseBand(example.current, example.next), row.increase_band, `${example.current} -> ${example.next}`);
    assert.equal(aboveGuideline(example.current, example.next, DEMO_GUIDELINE_PCT), row.above_guideline, `${example.current} -> ${example.next}`);
  }
});

test("the SQL still uses percentile_disc at 0.25 / 0.5 / 0.75 (what percentileDisc copies)", () => {
  for (const p of ["0.25", "0.5", "0.75"]) assert.match(functionsSql, new RegExp(`percentile_disc\\(${p.replace(".", "\\.")}\\)`));
  assert.doesNotMatch(functionsSql, /percentile_cont/);
});

test("percentileDisc follows Postgres: the ceil(p*n)-th value, never interpolated", () => {
  assert.equal(percentileDisc([4, 1, 3, 2], 0.5), 2);
  assert.equal(percentileDisc([1, 2, 3, 4], 0.25), 1);
  assert.equal(percentileDisc([1, 2, 3, 4], 0.75), 3);
  assert.equal(percentileDisc([2, 2, 4, 4, 5], 0.25), 2);
  assert.equal(percentileDisc([2, 2, 4, 4, 5], 0.5), 4);
  assert.equal(percentileDisc([2, 2, 4, 4, 5], 0.75), 4);
  assert.equal(percentileDisc([7], 0.25), 7);
  assert.equal(percentileDisc([1, 2, 3], 0), 1);
  assert.equal(percentileDisc([-3, 10, 0], 0.5), 0);
});

test("matches demo_preview(2100, 2200, 1) from tests/privacy.test.mjs", () => {
  const p = demoPreviewLocal(2100, 2200, 1);
  assert.equal(p.sample_data, true);
  assert.deepEqual(p.building, { name: "88 Cedar Row", city: "Toronto", is_demo: true });
  assert.equal(p.status, "unlocked");
  assert.equal(p.n_submitted, 5);
  assert.equal(p.k, 5);
  assert.equal(p.declared_units, 24);
  assert.equal(p.exceeds_declared_units, false);
  assert.equal(Number(p.guideline_pct), 1.9);
  assert.deepEqual(p.your_bands, { rent_band: 2100, increase_band: 4, above_guideline: true });
  assert.deepEqual(p.snapshot, {
    n: 5, median_rent_band: 2100, q1_increase_band: 1, median_increase_band: 4, q3_increase_band: 4, above_guideline: 3,
  });
  for (const k of Object.keys(p.snapshot)) assert.doesNotMatch(k, /min|max/i);
});

test("the sample notice (2150 -> 2245, 1 bedroom) shows 3 of 5 above the guideline", () => {
  const p = demoPreviewLocal(2150, 2245, 1);
  assert.deepEqual(p.your_bands, { rent_band: 2100, increase_band: 4, above_guideline: true }); // +4.42%
  assert.deepEqual(p.snapshot, {
    n: 5, median_rent_band: 2100, q1_increase_band: 1, median_increase_band: 4, q3_increase_band: 4, above_guideline: 3,
  });
});

test("every call is the 5th (nothing kept between calls), as in tests/privacy.test.mjs", () => {
  for (let i = 0; i < 3; i++) assert.equal(demoPreviewLocal(1500 + i * 100, 1600 + i * 100, 0).n_submitted, 5);
  assert.equal(DEMO_ROWS.length, 4);
});

test("matches the e2e demo expectations and other cases worked out by hand from the SQL", () => {
  // tests/e2e/demo.spec.ts: median rent $2,100, 3 of 5 above, middle half 1%..5%
  // 2150 -> 2700 (+25.6%): bands 1,1,4,5,25 -> q1 1, median 4, q3 5; 3 above
  assert.deepEqual(demoPreviewLocal(2150, 2700, 1).snapshot, {
    n: 5, median_rent_band: 2100, q1_increase_band: 1, median_increase_band: 4, q3_increase_band: 5, above_guideline: 3,
  });
  // 2000 -> 2038 is exactly the guideline: not above. Bands 1,1,1,4,5 -> q1 1, median 1, q3 4
  const g = demoPreviewLocal(2000, 2038, 2);
  assert.deepEqual(g.your_bands, { rent_band: 2000, increase_band: 1, above_guideline: false });
  assert.deepEqual(g.snapshot, {
    n: 5, median_rent_band: 2000, q1_increase_band: 1, median_increase_band: 1, q3_increase_band: 4, above_guideline: 2,
  });
  // same rent: 0%
  const z = demoPreviewLocal(2150, 2150, 1);
  assert.equal(z.your_bands.increase_band, 0);
  assert.equal(z.snapshot.q1_increase_band, 1);
  // a decrease (the backend accepts down to -50%): -12%
  const d = demoPreviewLocal(2150, 1900, 1);
  assert.equal(d.your_bands.increase_band, -12);
  assert.equal(d.snapshot.q1_increase_band, 1);
  assert.equal(computeSummary(DEMO_ROWS).median_increase_band, 1); // the four rows alone: 1,1,4,5 -> 2nd value
});

test("validateRents refuses what private.validate_rents refuses, with its messages", () => {
  assert.throws(() => validateRents(0, 2000, 1), /rent must be between 100 and 50000/);
  assert.throws(() => validateRents(2000, 60000, 1), /rent must be between 100 and 50000/);
  assert.throws(() => validateRents(2000, 2100, 9), /bedrooms must be 0/);
  assert.throws(() => validateRents(2000, 4000, 1), /increase must be between/); // +100%
  assert.throws(() => validateRents(2000, 999.99, 1), /increase must be between/); // below -50%
  assert.doesNotThrow(() => validateRents(2000, 1000, 1)); // exactly -50%
  assert.doesNotThrow(() => validateRents(2000, 3999.99, 5));
  assert.throws(() => demoPreviewLocal(0, 2000, 1));
});
