// Values in force after ALL migrations: the last migration that sets one wins.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "migrations");
/** Every migration's SQL, in the order they are applied. */
export const migrations = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(path.join(DIR, f), "utf8"));

/** public.settings guideline_pct: inserted by create_tables, updated later. */
export function guidelinePct() {
  const re = /'guideline_pct'\s*,\s*'([\d.]+)'|set value = '([\d.]+)' where key = 'guideline_pct'/g;
  const m = [...migrations.join("\n").matchAll(re)].at(-1);
  assert.ok(m, "could not read guideline_pct");
  return Number(m[1] ?? m[2]);
}

// "(1900, 4, true,  1),   -- e.g. 1950 -> 2041 (+4.7%)"
const ROW_RE = /\(\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(true|false)\s*,\s*(\d+)\s*\)\s*,?\s*--\s*e\.g\.\s*([\d.]+)\s*->\s*([\d.]+)/g;

/** The demo building's four rows, with the example rents in their comments. */
export function demoSeedRows() {
  const rows = migrations.map((sql) => [...sql.matchAll(ROW_RE)]).filter((r) => r.length > 0).at(-1) ?? [];
  assert.equal(rows.length, 4, "could not read the demo rows");
  return rows.map((m) => ({
    row: { rent_band: Number(m[1]), increase_band: Number(m[2]), above_guideline: m[3] === "true", bedrooms: Number(m[4]) },
    example: { current: Number(m[5]), next: Number(m[6]) },
  }));
}
