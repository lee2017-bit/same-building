// BandChart layout helpers.   npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { axisRange, besideLabel, centeredLabel, textWidth, tickStep, ticks } from "../../src/lib/chartScale.ts";

const PLOT_W = 236; // BandChart: 260 wide, 12 padding each side

test("axis is 0–10%, grows to the building's q3 band, never past 15%", () => {
  assert.deepEqual(axisRange(4, 1.9), { lo: 0, hi: 10 });
  assert.deepEqual(axisRange(-12, 1.9), { lo: 0, hi: 10 });
  assert.deepEqual(axisRange(11, 1.9), { lo: 0, hi: 12 });
  assert.deepEqual(axisRange(25, 1.9), { lo: 0, hi: 15 });
});

test("at most 7 tick labels, and they don't touch", () => {
  for (let hi = 10; hi <= 15; hi++) {
    const labelW = textWidth(`${hi}%`, 10);
    const step = tickStep(0, hi, PLOT_W, labelW);
    const t = ticks(0, hi, step);
    assert.ok(t.length >= 3 && t.length <= 7, `hi ${hi}: ${t.length} labels`);
    assert.ok((step / hi) * PLOT_W >= labelW, `hi ${hi}: labels overlap`);
    assert.equal(t[0], 0);
  }
  assert.deepEqual(ticks(0, 10, tickStep(0, 10, PLOT_W, textWidth("10%", 10))), [0, 2, 4, 6, 8, 10]);
  // a narrower plot gets fewer labels
  assert.ok(ticks(0, 10, tickStep(0, 10, 100, textWidth("10%", 10))).length <= 4);
});

test("labels near the edges are anchored inside", () => {
  assert.deepEqual(centeredLabel(130, 20, 2, 258), { x: 130, anchor: "middle" });
  assert.deepEqual(centeredLabel(5, 20, 2, 258), { x: 2, anchor: "start" });
  assert.deepEqual(centeredLabel(255, 20, 2, 258), { x: 258, anchor: "end" });
  assert.deepEqual(besideLabel(50, 4, 80, 2, 258), { x: 54, anchor: "start" });
  assert.deepEqual(besideLabel(230, 4, 80, 2, 258), { x: 226, anchor: "end" });
});

test("text width estimate grows with the text and with bold", () => {
  assert.ok(textWidth("2027 guideline 1.9%", 10, true) > textWidth("2027 guideline 1.9%", 10));
  assert.ok(textWidth("you: 25–26% →", 10) > textWidth("you", 10));
});
