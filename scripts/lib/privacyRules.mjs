// The publishing rules of migrations/*.sql in plain JavaScript, for scripts/privacy-eval.mjs.
// Bands and quartiles are not copied again: they come from src/lib, which the demo already uses.
// tests/unit/privacyRules.test.mjs checks this file against the SQL text, the seed rows and the
// tests/privacy.test.mjs fixtures.
import { DEMO_GUIDELINE_PCT, computeSummary, validateRents } from "../../src/lib/demoSample.ts";
import { aboveGuideline, increaseBand, rentBand } from "../../src/lib/format.ts";

export { computeSummary };
export const K = 5;
export const GUIDELINE_PCT = DEMO_GUIDELINE_PCT;

/** What private.submit_rent stores for one submission. */
export function bandRow(current, next, bedrooms = 1) {
  validateRents(current, next, bedrooms);
  return {
    rent_band: rentBand(current),
    increase_band: increaseBand(current, next),
    above_guideline: aboveGuideline(current, next, GUIDELINE_PCT),
    bedrooms,
  };
}

/** private.is_threshold */
export const isThreshold = (n, k = K) => n >= k && ([5, 8, 12, 16, 20].includes(n) || (n > 20 && n % 5 === 0));

/** private.next_threshold */
export function nextThreshold(n, k = K) {
  let t = n + 1;
  while (!isThreshold(t, k)) t++;
  return t;
}

/** When each rule recomputes, given the new count (already >= k) and the largest n published so far. */
export const RULES = {
  /** Our bands, recomputed after every change (once k have shared). */
  live: () => true,
  /** refresh_summary in 20261212120100: whenever the count lands on a threshold. */
  before: (n, mark, k) => isThreshold(n, k),
  /** refresh_summary in 20261222120000: only at a threshold above the high-water mark. */
  after: (n, mark, k) => isThreshold(n, k) && n > mark,
};

/** private.refresh_summary for one building, under one of the RULES. */
export class Building {
  constructor(rule, k = K) {
    this.publishes = RULES[rule];
    if (!this.publishes) throw new Error(`unknown rule ${rule}`);
    this.k = k;
    this.rows = new Map(); // person id -> banded row
    this.publishedN = 0;
    this.snapshot = null; // what members can see now (null = locked)
    this.published = []; // everything ever published: { snapshot, members }
  }
  submit(id, row) {
    if (this.rows.has(id)) throw new Error(`${id} already submitted`);
    this.rows.set(id, row);
    this.#refresh();
  }
  withdraw(id) {
    if (!this.rows.delete(id)) throw new Error(`${id} has no submission`);
    this.#refresh();
  }
  #refresh() {
    const n = this.rows.size;
    if (n < this.k) {
      this.snapshot = null;
    } else if (this.publishes(n, this.publishedN, this.k)) {
      this.snapshot = computeSummary([...this.rows.values()]);
      this.publishedN = Math.max(this.publishedN, n);
      this.published.push({ snapshot: this.snapshot, members: new Set(this.rows.keys()) });
    }
  }
}
