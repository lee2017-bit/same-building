// Unit tests for the pure helpers (no backend). Node strips the TypeScript types itself.
//   npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GUIDELINE_PCT_2027,
  RENT_DECREASE_MESSAGE,
  aboveGuideline,
  checkRentInput,
  compareSentence,
  increaseBand,
  increaseBandLabel,
  middleHalfLabel,
  parseMoney,
  rentBand,
  rentBandLabel,
  safeNext,
  windowOrder,
} from "../../src/lib/format.ts";

test("bands match the backend's rules", () => {
  assert.equal(rentBand(2349.99), 2300);
  assert.equal(rentBand(2400), 2400);
  assert.equal(increaseBand(2000, 2038), 1); // exactly 1.9%
  assert.equal(increaseBand(2300, 2415), 5); // exactly 5%
  assert.equal(increaseBand(2000, 1990), -1);
  assert.equal(increaseBand(2150, 2150), 0);
  assert.equal(increaseBand(2150, 2700), 25); // +25.58%
  // Values where floating point lands just under an integer: 0.07 * 100 = 7.000000000000001, 1.1 * 100 = 110.00000000000001
  assert.equal(increaseBand(100, 107), 7);
  assert.equal(increaseBand(1000, 1110), 11);
  assert.equal(increaseBand(1000.1, 1010.1), 0); // 0.9999%
});

test("aboveGuideline is exact at the boundary (increase_pct > guideline)", () => {
  const g = GUIDELINE_PCT_2027;
  assert.equal(g, 1.9);
  assert.equal(aboveGuideline(2000, 2038, g), false); // exactly 1.9%
  assert.equal(aboveGuideline(2000, 2038.01, g), true);
  assert.equal(aboveGuideline(1000, 1019, g), false); // exactly 1.9%
  assert.equal(aboveGuideline(2200, 2241.8, g), false); // exactly 1.9%, with cents
  assert.equal(aboveGuideline(2600, 2650, g), true); // 1.92%: band 1, but above
  assert.equal(aboveGuideline(1950, 2041, g), true);
  assert.equal(aboveGuideline(2000, 1990, g), false);
});

test("labels", () => {
  assert.equal(rentBandLabel(2100), "$2,100–$2,199");
  assert.equal(increaseBandLabel(4), "4–5%");
  assert.equal(increaseBandLabel(0), "0–1%");
  assert.equal(increaseBandLabel(-12), "−12 to −11%");
  assert.equal(increaseBandLabel(-1), "−1 to 0%");
  assert.equal(middleHalfLabel(2, 4), "2% and 5%");
  assert.equal(middleHalfLabel(-3, 4), "−3% and 5%");
  assert.match(compareSentence(5, 4), /higher band/);
  assert.match(compareSentence(3, 4), /lower band/);
  assert.match(compareSentence(4, 4), /same band/);
});

test("input checks mirror validate_rents", () => {
  assert.equal(parseMoney("$2,150.00"), 2150);
  assert.equal(parseMoney("abc"), null);
  assert.deepEqual(checkRentInput("2150", "2245"), { ok: true, current: 2150, next: 2245 });
  assert.equal(checkRentInput("50", "2245").ok, false);
  assert.equal(checkRentInput("2000", "4000").ok, false); // +100% is refused
  assert.equal(checkRentInput("2000", "3999.99").ok, true);
  assert.equal(checkRentInput("2000", "999").ok, false); // below -50%
});

test("a lower new rent is not an increase; the same rent is allowed", () => {
  const r = checkRentInput("2150", "1900");
  assert.equal(r.ok, false);
  assert.equal(r.field, "next");
  assert.equal(r.errors.next, RENT_DECREASE_MESSAGE);
  assert.equal(r.errors.current, undefined);
  assert.deepEqual(checkRentInput("2150", "2150"), { ok: true, current: 2150, next: 2150 });
  assert.equal(checkRentInput("2150", "2149.99").ok, false);
});

test("every invalid field gets its own message", () => {
  const r = checkRentInput("abc", "");
  assert.equal(r.ok, false);
  assert.equal(r.field, "current");
  assert.match(r.errors.current, /current monthly rent/);
  assert.match(r.errors.next, /new monthly rent/);
  const r2 = checkRentInput("20", "90000");
  assert.match(r2.errors.current, /between \$100 and \$50,000/);
  assert.match(r2.errors.next, /between \$100 and \$50,000/);
  const r3 = checkRentInput("", "2200");
  assert.deepEqual(Object.keys(r3.errors), ["current"]);
});

test("safeNext only allows same-site paths", () => {
  assert.equal(safeNext("/join/sb-1"), "/join/sb-1");
  assert.equal(safeNext("//evil.example"), "/buildings");
  assert.equal(safeNext("https://evil.example"), "/buildings");
  assert.equal(safeNext(null), "/buildings");
});

test("windowOrder is a stable permutation", () => {
  const a = windowOrder(24, 88);
  assert.deepEqual(a, windowOrder(24, 88));
  assert.deepEqual([...a].sort((x, y) => x - y), Array.from({ length: 24 }, (_, i) => i));
});
