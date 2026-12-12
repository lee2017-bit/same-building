// Unit tests for the pure helpers (no backend). Node strips the TypeScript types itself.
//   npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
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
  assert.equal(increaseBand(2000, 2042), 2); // exactly 2.1%
  assert.equal(increaseBand(2300, 2415), 5); // exactly 5%
  assert.equal(increaseBand(2000, 1990), -1);
});

test("labels", () => {
  assert.equal(rentBandLabel(2100), "$2,100–$2,199");
  assert.equal(increaseBandLabel(4), "4–5%");
  assert.equal(middleHalfLabel(2, 4), "2% to 5%");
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
  assert.equal(checkRentInput("2000", "999").ok, false); // below -50%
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
