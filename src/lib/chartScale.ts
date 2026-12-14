// Pure layout helpers for BandChart (no imports, so unit tests run them with plain Node).
// Units are SVG viewBox units; the chart scales the whole viewBox, so text and widths scale together.

/** The axis always starts at 0% and shows at least up to 10%. */
export const AXIS_MIN = 0;
export const AXIS_DEFAULT_MAX = 10;
/** It never stretches past 15%: a band beyond that is drawn at the edge with an arrow. */
export const AXIS_CAP = 15;

/** Fixed axis: 0–10%, extended to the building's own q3 band (q3 + 1) or the guideline, capped at 15%. */
export function axisRange(q3: number, guideline: number): { lo: number; hi: number } {
  const hi = Math.min(AXIS_CAP, Math.max(AXIS_DEFAULT_MAX, q3 + 1, Math.ceil(guideline)));
  return { lo: AXIS_MIN, hi };
}

/** Rough advance widths (em) for the characters the chart prints. Errs wide, so text never overflows. */
function charEm(ch: string): number {
  if (/[0-9]/.test(ch)) return 0.58;
  if (ch === "%") return 0.9;
  if (ch === " ") return 0.3;
  if (ch === "." || ch === ":" || ch === ",") return 0.3;
  if (ch === "→" || ch === "←") return 1.0;
  if (ch === "–" || ch === "−" || ch === "-") return 0.6;
  if (/[mw]/.test(ch)) return 0.9;
  if (/[il]/.test(ch)) return 0.3;
  return 0.6;
}

/** Estimated rendered width of `text` at `fontSize` (bold adds ~8%), with a 10% safety margin. */
export function textWidth(text: string, fontSize: number, bold = false): number {
  let em = 0;
  for (const ch of text) em += charEm(ch);
  return em * fontSize * (bold ? 1.08 : 1) * 1.1;
}

/** Tick step (1, 2, 5, 10…) so at most `maxLabels` (6–7) labels fit in `plotWidth` without touching. */
export function tickStep(lo: number, hi: number, plotWidth: number, labelWidth: number, maxLabels = 7): number {
  const gap = 8;
  const fit = Math.max(2, Math.min(maxLabels, Math.floor(plotWidth / (labelWidth + gap)) + 1));
  for (const s of [1, 2, 5, 10, 20, 25, 50, 100]) {
    if (Math.floor((hi - lo) / s) + 1 <= fit) return s;
  }
  return Math.max(1, hi - lo);
}

/** Tick values: multiples of `step` from lo to hi. */
export function ticks(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(t);
  return out;
}

export type Anchor = "start" | "middle" | "end";

/**
 * Where to put a label centred on `x` so it stays inside [minX, maxX]: centred if it fits,
 * otherwise anchored at the nearer edge.
 */
export function centeredLabel(x: number, width: number, minX: number, maxX: number): { x: number; anchor: Anchor } {
  if (x - width / 2 < minX) return { x: Math.max(x - width / 2, minX), anchor: "start" };
  if (x + width / 2 > maxX) return { x: Math.min(x + width / 2, maxX), anchor: "end" };
  return { x, anchor: "middle" };
}

/**
 * A label beside a mark at `x`: to the right (start at x + gap) if it fits before maxX,
 * otherwise to the left (end at x - gap), and never past minX.
 */
export function besideLabel(x: number, gap: number, width: number, minX: number, maxX: number): { x: number; anchor: Anchor } {
  if (x + gap + width <= maxX) return { x: x + gap, anchor: "start" };
  if (x - gap - width >= minX) return { x: x - gap, anchor: "end" };
  return { x: maxX, anchor: "end" };
}
