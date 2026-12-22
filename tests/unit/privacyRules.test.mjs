// The rules the privacy evaluation simulates must be the SQL's rules, and its attacker must be exact.
//   npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_ROWS, computeSummary } from "../../src/lib/demoSample.ts";
import { Building, GUIDELINE_PCT, K, bandRow, isThreshold, nextThreshold } from "../../scripts/lib/privacyRules.mjs";
import { possibleValues } from "../../scripts/lib/attacker.mjs";
import { simulate } from "../../scripts/privacy-eval.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...p) => readFileSync(path.join(ROOT, ...p), "utf8");
const allSql = readdirSync(path.join(ROOT, "migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => read("migrations", f)).join("\n");
/** The body of the LAST definition of a function: the one in force after all migrations. */
const sqlFunction = (name) => {
  const defs = [...allSql.matchAll(new RegExp(`create (?:or replace )?function ${name.replace(".", "\\.")}\\([\\s\\S]*?as \\$\\$([\\s\\S]*?)\\$\\$`, "g"))];
  assert.ok(defs.length > 0, `${name} not found in migrations/`);
  return defs.at(-1)[1].replace(/\s+/g, " ").trim();
};

// ---------------------------------------------------------------- rules = SQL
test("thresholds are private.is_threshold's", () => {
  const m = sqlFunction("private.is_threshold").match(
    /^select p_n >= p_k and \(p_n = any \(array\[([\d, ]+)\]\) or \(p_n > (\d+) and p_n % (\d+) = 0\)\)$/,
  );
  assert.ok(m, "is_threshold changed: update scripts/lib/privacyRules.mjs");
  const listed = m[1].split(",").map(Number);
  for (const k of [5, 6, 9]) {
    for (let n = 0; n <= 120; n++) {
      assert.equal(isThreshold(n, k), n >= k && (listed.includes(n) || (n > Number(m[2]) && n % Number(m[3]) === 0)), `n=${n} k=${k}`);
    }
  }
  assert.deepEqual([0, 5, 6, 8, 12, 16, 20, 25].map((n) => nextThreshold(n)), [5, 8, 8, 12, 16, 20, 25, 30]);
});

test("bands and the guideline test are the SQL's expressions", () => {
  assert.equal(sqlFunction("private.rent_band"), "select (pg_catalog.floor(p_rent / 100) * 100)::int");
  assert.equal(sqlFunction("private.increase_pct"), "select (p_new - p_current) / p_current * 100");
  assert.equal(sqlFunction("private.increase_band"), "select pg_catalog.floor(private.increase_pct(p_current, p_new))::int");
  assert.match(sqlFunction("private.submit_rent"), /private\.increase_pct\(p_current, p_new\) > private\.guideline_pct\(\)/);
  assert.equal(GUIDELINE_PCT, Number(allSql.match(/'guideline_pct', '([\d.]+)'/)[1]));
  assert.equal(K, Number(allSql.match(/k\s+int\s+not null default (\d+)/)[1]));
});

test("refresh_summary publishes only above the high-water mark and keeps the mark below k", () => {
  const body = sqlFunction("private.refresh_summary");
  assert.match(body, /if v_n < v_k then delete from public\.summaries where building_id = p_building_id; elsif private\.is_threshold\(v_n, v_k\) and v_n > v_published_n then insert/);
  // the mark is written in one place only: right after publishing
  assert.equal(body.match(/set published_n/g).length, 1);
  assert.match(body, /update public\.buildings set published_n = v_n where id = p_building_id; else update public\.summaries/);
});

test("published_n is not granted to any API role", () => {
  const grants = [...allSql.matchAll(/^grant [^;]*? on (?:public\.)?buildings[^;]*;/gm)].map((m) => m[0]);
  assert.deepEqual(grants, ["grant select (id, name, city, declared_units, k, is_demo) on public.buildings to authenticated;"]);
});

// ---------------------------------------------------------------- seed data and privacy-test fixtures
test("seed rows: example rents band to the seed's rows, and the 5th unlocks the demo result", () => {
  const re = /\(\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(true|false)\s*,\s*(\d+)\s*\)\s*,?\s*--\s*e\.g\.\s*([\d.]+)\s*->\s*([\d.]+)/g;
  const seed = [...allSql.matchAll(re)];
  assert.equal(seed.length, 4);
  const b = new Building("after");
  seed.forEach((m, i) => {
    const row = bandRow(Number(m[5]), Number(m[6]), Number(m[4]));
    assert.deepEqual(row, { rent_band: Number(m[1]), increase_band: Number(m[2]), above_guideline: m[3] === "true", bedrooms: Number(m[4]) });
    assert.deepEqual(row, DEMO_ROWS[i]);
    b.submit(i, row);
  });
  assert.equal(b.snapshot, null);
  b.submit("visitor", bandRow(2100, 2200));
  // asserted against the real SQL by "anon can call demo_preview" in tests/privacy.test.mjs
  assert.deepEqual(b.snapshot, { n: 5, median_rent_band: 2100, q1_increase_band: 2, median_increase_band: 4, q3_increase_band: 4, above_guideline: 3 });
});

// [current, next, bedrooms] of the 8 members, read from the privacy tests
const RENTS = [...read("tests", "privacy.test.mjs").match(/const RENTS = \[([\s\S]*?)\n\]/)[1].matchAll(/\[(\d+), (\d+), (\d)\]/g)].map((m) => m.slice(1).map(Number));
const fixture = RENTS.map((x) => bandRow(...x));
// worked out by hand. Bands: rent 2000 2100 1800 2500 2300 1900 2600 2000; increase 2 4 2 2 5 5 1 7
const AT_5 = { n: 5, median_rent_band: 2100, q1_increase_band: 2, median_increase_band: 2, q3_increase_band: 4, above_guideline: 3 };
const AT_8 = { n: 8, median_rent_band: 2000, q1_increase_band: 2, median_increase_band: 2, q3_increase_band: 5, above_guideline: 5 };
const fill = (rule, n) => {
  const b = new Building(rule);
  for (let i = 0; i < n; i++) b.submit(i, fixture[i % fixture.length]);
  return b;
};

test("privacy-test fixtures: locked at 4, 5 publishes, 6 and 7 don't, 8 does", () => {
  assert.equal(RENTS.length, 8);
  const b = new Building("after");
  const seen = fixture.map((row, i) => {
    b.submit(i, row);
    return b.snapshot;
  });
  assert.deepEqual(seen, [null, null, null, null, AT_5, AT_5, AT_5, AT_8]);
});

test("swap attack at 8: the old rule republishes, the new one waits for 12", () => {
  const swap = (rule) => {
    const b = fill(rule, 8);
    b.withdraw(7);
    b.submit("new", bandRow(3000, 3300));
    return b;
  };
  assert.equal(swap("before").published.length, 3); // 5, 8, 8 again
  const b = swap("after");
  assert.deepEqual(b.published.map((p) => p.snapshot.n), [5, 8]);
  assert.deepEqual(b.snapshot, AT_8);
  for (let i = 0; i < 4; i++) b.submit(`more${i}`, fixture[i]);
  assert.deepEqual(b.published.map((p) => p.snapshot.n), [5, 8, 12]);
});

test("swap attack at k: below 5 hides the summary, and it stays locked until 8", () => {
  const b = fill("after", 5);
  b.withdraw(4);
  assert.equal(b.snapshot, null);
  for (const [i, locked] of [true, true, true, false].entries()) {
    b.submit(`new${i}`, fixture[i]); // 5, 6, 7, 8
    assert.equal(b.snapshot === null, locked, `at ${b.rows.size}`);
  }
  assert.equal(b.snapshot.n, 8);
});

// ---------------------------------------------------------------- the attacker
/** All multisets of `size` values from `items`. */
function* multisets(items, size, from = 0) {
  if (size === 0) yield [];
  else for (let i = from; i < items.length; i++) for (const rest of multisets(items, size - 1, i)) yield [items[i], ...rest];
}

test("possibleValues finds exactly what brute force finds", () => {
  const domain = [0, 4];
  const people = [];
  for (let band = domain[0]; band <= domain[1]; band++) {
    for (const above of [false, true]) {
      if ((band < 2 && above) || (band > 2 && !above)) continue; // the guideline (2.1) is inside band 2
      people.push({ rent_band: 0, increase_band: band, above_guideline: above, bedrooms: 1 });
    }
  }
  const stats = (rows) => {
    const { n, q1_increase_band: a, median_increase_band: b, q3_increase_band: c, above_guideline: above } = computeSummary(rows);
    return { n, quantiles: [[0.25, a], [0.5, b], [0.75, c]], above };
  };
  let state = 7;
  const pickOne = () => people[(state = (state * 1103515245 + 12345) % 2147483648) % people.length];
  const picks = (n) => Array.from({ length: n }, pickOne);

  // p people in both snapshots, j joining; the attacker's own row only in the first (a swap) or in both
  for (const [p, j, swapped, times] of [[4, 1, true, 25], [4, 1, false, 25], [4, 2, true, 15], [3, 3, false, 15], [0, 4, false, 15]]) {
    for (let t = 0; t < times; t++) {
      const own = pickOne();
      const P = picks(p);
      const J = picks(j);
      const prev = p === 0 ? null : stats([...P, own]);
      const nextOwn = swapped ? [] : [own];
      const next = stats([...P, ...J, ...nextOwn]);

      const bands = new Set();
      const statuses = new Set();
      const joiners = [...multisets(people, j)];
      for (const p2 of multisets(people, p)) {
        if (prev && JSON.stringify(stats([...p2, own])) !== JSON.stringify(prev)) continue;
        for (const j2 of joiners) {
          if (JSON.stringify(stats([...p2, ...j2, ...nextOwn])) !== JSON.stringify(next)) continue;
          for (const x of j2) {
            bands.add(x.increase_band);
            statuses.add(x.above_guideline);
          }
        }
      }
      const known = (s, rows) => s && { ...s, known: rows.map((r) => r.increase_band), knownAbove: rows.filter((r) => r.above_guideline).length };
      const got = possibleValues({ prev: known(prev, [own]), next: known(next, nextOwn), p, j, domain, withAbove: true });
      const gotBands = got.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
      assert.deepEqual(gotBands, [...bands].sort((a, b) => a - b), `p=${p} j=${j}`);
      assert.deepEqual([...got.statuses].sort(), [...statuses].sort());
    }
  }
});

test("the evaluation is deterministic, and the ordering of the methods holds", () => {
  const s = simulate({ seed: 5, buildings: 20 });
  assert.deepEqual(simulate({ seed: 5, buildings: 20 }), s);
  assert.notDeepEqual(simulate({ seed: 6, buildings: 20 }).swap, s.swap);
  assert.equal(s.swap.A.exactPct, 100);
  assert.equal(s.swap.C.abovePct, 100);
  assert.ok(s.swap.D.abovePct < s.swap.C.abovePct);
  assert.deepEqual(s.watch.C, s.watch.D); // no withdrawal: the fix changes nothing
});
