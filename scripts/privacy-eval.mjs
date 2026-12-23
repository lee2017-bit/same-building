// Measures what an attacker learns about a neighbour from published results: an existing way
// (a shared sheet with a live average) against Same Building. Pure Node, no backend.
//
//   node scripts/privacy-eval.mjs --seed 1        (= npm run eval:privacy)
//
// Options: --seed N, --buildings N (default 1000), --out FILE (default docs/PRIVACY_EVAL.md).
// ALL DATA IS SIMULATED. The same options always give the same output.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { attack } from "./lib/attacker.mjs";
import { Building, GUIDELINE_PCT, K, bandRow, isThreshold, nextThreshold } from "./lib/privacyRules.mjs";

// ---------------------------------------------------------------- simulated data
function rng(seed) {
  let s = seed >>> 0; // mulberry32
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return { next, normal, int: (a, b) => a + Math.floor(next() * (b - a + 1)) };
}

const BASE_RENT = [1400, 1700, 1950, 2200]; // studio, 1, 2, 3 bedrooms
const BEDROOM_SHARE = [0.12, 0.43, 0.35, 0.1];

function pickBedrooms(r) {
  let x = r.next();
  for (let b = 0; b < BEDROOM_SHARE.length; b++) if ((x -= BEDROOM_SHARE[b]) < 0) return b;
  return BEDROOM_SHARE.length - 1;
}

/** One fictional tenant: exact values and the banded row the app would store. */
function makeTenant(r, level, aboveShare) {
  const bedrooms = pickBedrooms(r);
  const rent = Math.max(600, Math.round(BASE_RENT[bedrooms] * level * Math.exp(0.12 * r.normal())));
  let pct;
  if (r.next() < aboveShare) pct = r.next() < 0.85 ? 2 + r.next() * 4 : 6 + r.next() * 6; // 2-6%, sometimes 6-12%
  else {
    const x = r.next();
    pct = x < 0.1 ? 0 : x < 0.35 ? r.next() * 1.8 : GUIDELINE_PCT; // none, less than the guideline, or the full guideline
  }
  const next = Math.floor(rent * (100 + pct) + 1e-6) / 100; // rounded down to the cent
  return { rent, next, pct: ((next - rent) / rent) * 100, row: bandRow(rent, next, bedrooms) };
}

function makeBuilding(r) {
  const units = r.int(20, 40);
  const level = Math.exp(0.15 * r.normal());
  const aboveShare = r.next() < 0.3 ? 0.65 : 0.15; // 3 in 10 buildings have many above-guideline increases
  return { units, people: Array.from({ length: units }, () => makeTenant(r, level, aboveShare)) };
}

// ---------------------------------------------------------------- the attacks
/** (A) The sheet shows the exact average rent and increase after every change; subtract two in a row. */
function attackAverage(present, target) {
  const mean = (list, f) => list.reduce((sum, t) => sum + f(t), 0) / list.length;
  const before = present.filter((t) => t !== target);
  const newcomer = (f) => present.length * mean(present, f) - (before.length ? before.length * mean(before, f) : 0);
  const rent = Math.round(newcomer((t) => t.rent) * 100) / 100;
  const pct = Math.round(newcomer((t) => t.pct) * 1e6) / 1e6;
  const exactRent = rent === target.rent;
  return {
    exactRent,
    aboveRevealed: pct > GUIDELINE_PCT === target.row.above_guideline,
    bandPinned: Math.floor(pct) === target.row.increase_band,
    rentWidth: exactRent ? 0 : Infinity,
  };
}

const NOTHING = { exactRent: false, aboveRevealed: false, bandPinned: false, rentWidth: 50000 };

class Tally {
  n = 0;
  exact = 0;
  above = 0;
  band = 0;
  widths = [];
  add(r) {
    this.n++;
    this.exact += r.exactRent;
    this.above += r.aboveRevealed;
    this.band += r.bandPinned;
    this.widths.push(r.rentWidth);
  }
  result() {
    const w = this.widths.sort((a, b) => a - b);
    const pct = (x) => (100 * x) / this.n;
    return { n: this.n, exactPct: pct(this.exact), abovePct: pct(this.above), bandPct: pct(this.band), narrowest: w[0], median: w[Math.floor(w.length / 2)] };
  }
}

const historyOf = (rule, events, rows) => {
  const b = new Building(rule);
  for (const [what, id] of events) {
    if (what === "submit") b.submit(id, rows[id]);
    else b.withdraw(id);
  }
  return b.published;
};
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

export function simulate({ seed, buildings }) {
  const r = rng(seed);
  const names = ["A", "B", "C", "D"];
  const RULE_OF = { B: "live", C: "before", D: "after" };
  const tallies = (keys) => Object.fromEntries(keys.map((k) => [k, new Tally()]));
  const swap = tallies(names);
  const watch = tallies(names);
  const fakes = tallies(["D"]);
  const batches = { all: 0, same: 0 };
  let people = 0;
  let aboveCount = 0;

  for (let i = 0; i < buildings; i++) {
    const { units, people: tenants } = makeBuilding(r);
    const rows = tenants.map((t) => t.row);
    people += units;
    aboveCount += rows.filter((x) => x.above_guideline).length;
    const attacker = new Set([0]); // person 0: a real member with one account, who shared first

    // 1. Swap attack, once per threshold T: T people share, the attacker withdraws, the target is the
    // next to share, and people keep sharing until the count reaches the threshold after T. Only runs
    // the building is big enough for, so that under (D) too the target ends up in a published result.
    for (let T = K; nextThreshold(T) + 1 <= units; T = nextThreshold(T)) {
      const last = nextThreshold(T) + 1; // people needed: the attacker no longer counts
      const events = [...range(0, T).map((id) => ["submit", id]), ["withdraw", 0], ...range(T, last).map((id) => ["submit", id])];
      swap.A.add(attackAverage(tenants.slice(1, T + 1), tenants[T]));
      for (const k of ["B", "C", "D"]) swap[k].add(attack(historyOf(RULE_OF[k], events, rows), rows, attacker, T) ?? NOTHING);
    }

    // 2. Nobody withdraws, the attacker only watches; every other neighbour is a target. Stops at the
    // last threshold the building reaches, so everyone counted is in some published result.
    let last = K;
    while (nextThreshold(last) <= units) last = nextThreshold(last);
    const events = range(0, last).map((id) => ["submit", id]);
    const history = Object.fromEntries(["B", "C", "D"].map((k) => [k, historyOf(RULE_OF[k], events, rows)]));
    for (const target of range(1, last)) {
      watch.A.add(attackAverage(tenants.slice(0, target + 1), tenants[target]));
      for (const k of ["B", "C", "D"]) watch[k].add(attack(history[k], rows, attacker, target) ?? NOTHING);
    }

    // How often a whole batch has one status (which the count above the guideline then gives away)
    for (let from = 0; from < last; from = nextThreshold(from)) {
      const batch = rows.slice(Math.max(from, 1), nextThreshold(from));
      batches.all++;
      batches.same += new Set(batch.map((x) => x.above_guideline)).size === 1;
    }

    // 3. Colluding fake accounts against (D): for each batch, the attacker controls everyone who joins
    // in it except one real newcomer. (Fakes' values are drawn like everyone else's.)
    for (let from = 0; from < last; from = nextThreshold(from)) {
      const to = nextThreshold(from);
      const target = to - 1;
      fakes.D.add(attack(history.D, rows, new Set([0, ...range(from, target)]), target) ?? NOTHING);
    }
  }
  const results = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.result()]));
  return {
    seed, buildings, people,
    abovePct: (100 * aboveCount) / people,
    sameBatchPct: (100 * batches.same) / batches.all,
    swap: results(swap), watch: results(watch), fakes: results(fakes),
  };
}

// ---------------------------------------------------------------- report
const LABELS = {
  A: "(A) Shared sheet, live average (existing way)",
  B: "(B) Our bands, updated after every submission",
  C: "(C) Same Building before the fix",
  D: "(D) Same Building after the fix",
};
// Never round a leak away: 0.0% means exactly zero, 100.0% exactly all.
function pct(x) {
  if (x > 0 && x < 0.05) return "<0.1%";
  if (x < 100 && x >= 99.95) return ">99.9%";
  return `${x.toFixed(1)}%`;
}
const dollars = (x) => (x === 0 ? "$0 (exact)" : `$${x.toLocaleString("en-CA")}`);

export function table(results, labels = LABELS) {
  const head = "| Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |";
  const lines = Object.entries(results).map(
    ([k, x]) => `| ${labels[k]} | ${pct(x.exactPct)} | ${pct(x.abovePct)} | ${pct(x.bandPct)} | ${dollars(x.narrowest)} | ${dollars(x.median)} |`,
  );
  return [head, "|---|---|---|---|---|---|", ...lines].join("\n");
}

function report(s) {
  const n = (x) => x.toLocaleString("en-CA");
  const fakeLabels = { D: "(D) with every other newcomer in the batch a fake account" };
  return `# Privacy evaluation: existing way vs Same Building

> **All data here is simulated.** ${n(s.buildings)} fictional buildings, ${n(s.people)} fictional tenants, seed ${s.seed}.
> No real tenant, building or rent was used. This file is written by the script; don't edit it by hand.

Rerun: \`node scripts/privacy-eval.mjs --seed ${s.seed}\` (or \`npm run eval:privacy\` for seed 1). The same seed gives the same file.

## Question

Neighbours share one by one. An attacker sees every published result and knows exactly who joined
since the last one. How much can they be **certain** of about a newcomer?

## Results

### 1. Swap attack (${n(s.swap.D.n)} targeted newcomers)

The attacker shares, waits for a threshold (5, 8, 12, ...), withdraws, and targets the next person to
share. People keep sharing until the threshold after that, so the target is in a published result
under every method.

${table(s.swap)}

### 2. Just watching, no withdrawal (${n(s.watch.D.n)} newcomers)

Everyone except the attacker is a target. Without withdrawals (C) and (D) publish the same results.

${table(s.watch)}

**What still leaks under (D):** the count above the guideline is exact, so when everyone in a batch has the
same status, that status is revealed for all of them. ${pct(s.sameBatchPct)} of the simulated batches were like that
(the attacker's own row left out). The high-water mark doesn't change this; bigger batches would.

### 3. Colluding fake accounts against (D) (${n(s.fakes.D.n)} targeted newcomers)

The attacker controls every account that joins in a batch except one real newcomer (2 to 4 fakes,
plus their own account).

${table(s.fakes, fakeLabels)}

**The fix does not stop this.** Batching hides a newcomer among other *real* newcomers. The defences are
outside the arithmetic: a private invite link, one submission per account with a verified email, and a
warning when submissions outnumber the declared units.

## Method

- **(A)** shows the exact, unrounded average rent and average increase after every submission. The attacker
  computes n x average(n) - (n-1) x average(n-1).
- **(B)** stores our bands ($100 rent, 1-point increase) and shows our medians, quartiles and count, but
  recomputes after every change once 5 have shared.
- **(C)** recomputes whenever the count lands on 5, 8, 12, 16, 20, 25, ... (migration \`20261212120100\`).
- **(D)** recomputes only at a threshold above the largest count ever published (migration \`20261222120000\`).
- For (B), (C) and (D) the attacker takes the first published result that includes the target and the one
  published just before it, plus their own numbers. For each possible band of the target, the script checks
  whether *any* set of values for the other people reproduces both results. A status is "revealed", or a band
  "pinned", only when it is the single possibility left. The script stops with an error if the true value is
  ever ruled out.
- The rent interval runs from the lowest to the highest rent still possible, within the $100 to $50,000 the app
  accepts, so $50,000 means "learned nothing". "Exact rent" is 0% for (B) to (D) by design: only $100 bands are used.
- The rules are \`scripts/lib/privacyRules.mjs\` (reusing \`src/lib/demoSample.ts\`), the attacker is
  \`scripts/lib/attacker.mjs\`. \`tests/unit/privacyRules.test.mjs\` checks the rules against the SQL text, the seed
  data and the privacy-test fixtures, and the attacker against brute force on small cases. The real SQL is
  tested against the local stack by \`tests/privacy.test.mjs\`.

## Assumptions (simulated data)

- 20 to 40 units per building, all taking part. Rents are drawn around $1,400 (studio), $1,700 (1 bed), $1,950
  (2 bed) and $2,200 (3 bed), with random spread per building and per unit. These are round numbers chosen to
  look like sitting tenants' rents in Toronto, **not fitted to a dataset**.
- Increases: 3 in 10 buildings have many above-guideline increases (65% of units), the others few (15%). Most of
  those are 2-6%, some 6-12%. The rest get the full ${GUIDELINE_PCT}% (Ontario's 2027 guideline), less, or none. Overall ${pct(s.abovePct)} of
  the tenants are above ${GUIDELINE_PCT}%.
- The above-guideline figures depend on this mix: the more alike a batch is, the more often its status is revealed.

## Limits

- **Certainty only.** An attacker can also make a good guess without being certain; that is not counted.
- **Two results at a time.** Combining the whole history, or later results, could rule out a little more, so
  the figures for (B), (C) and (D) are lower bounds for a stronger attacker.
- **The attacker knows who joined.** The app shows only a count, so this is stricter than what a member sees. An attacker
  who also knows some neighbours' numbers from elsewhere learns more; section 3 is the extreme case.
- **One attacker account and one withdrawal** in section 1. Withdrawing doesn't allow sharing again, so each swap costs an account.
- Not covered: the operator, database logs, or a stolen database (see the threat model in \`docs/BACKEND.md\`).
`;
}

// ---------------------------------------------------------------- main
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const { values } = parseArgs({
    options: {
      seed: { type: "string", default: "1" },
      buildings: { type: "string", default: "1000" },
      out: { type: "string", default: path.join(root, "docs", "PRIVACY_EVAL.md") },
    },
  });
  const seed = Number(values.seed);
  const buildings = Number(values.buildings);
  if (!Number.isInteger(seed) || seed < 0 || !Number.isInteger(buildings) || buildings < 1) {
    console.error("--seed must be a whole number >= 0 and --buildings a whole number >= 1");
    process.exit(1);
  }
  if (!isThreshold(K)) throw new Error("k must be a threshold");
  const s = simulate({ seed, buildings });
  writeFileSync(values.out, report(s));
  console.log(`SIMULATED DATA: ${buildings} fictional buildings, ${s.people} fictional tenants, seed ${seed}\n`);
  console.log(`1. Swap attack: withdraw at a threshold, target the next newcomer (${s.swap.D.n} targets)\n${table(s.swap)}\n`);
  console.log(`2. Just watching, no withdrawal (${s.watch.D.n} targets)\n${table(s.watch)}\n`);
  console.log(`3. Fake accounts fill the rest of the batch (${s.fakes.D.n} targets)\n${table(s.fakes, { D: "(D) Same Building after the fix" })}\n`);
  console.log(`wrote ${path.relative(process.cwd(), values.out)}`);
}
