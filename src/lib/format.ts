// Pure formatting helpers (no imports, so the unit tests can run them with plain Node).

/** Ontario's rent increase guideline, for increases that take effect in GUIDELINE_YEAR. */
export const GUIDELINE_YEAR = 2027;
export const GUIDELINE_PCT_2027 = 1.9;

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

export function formatMoney(n: number): string {
  return money.format(n).replace("CA", "");
}

/** $100 rent band, e.g. 2100 -> "$2,100–$2,199". */
export function rentBandLabel(band: number): string {
  return `${formatMoney(band)}–${formatMoney(band + 99)}`;
}

/** A percent figure with a real minus sign for negatives, e.g. -3 -> "−3". */
function pctNum(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : String(n);
}

/**
 * Whole-point increase band, e.g. 4 -> "4–5%" (4% up to, not including, 5%).
 * Negative bands (a decrease another member may have shared) read "−3 to −2%", not "-3–-2%".
 */
export function increaseBandLabel(band: number): string {
  if (band < 0) return `${pctNum(band)} to ${pctNum(band + 1)}%`;
  return `${band}–${band + 1}%`;
}

/** The span covered by the q1..q3 bands, read after "between", e.g. (2, 4) -> "2% and 5%". */
export function middleHalfLabel(q1: number, q3: number): string {
  return `${pctNum(q1)}% and ${pctNum(q3 + 1)}%`;
}

export function bedroomsLabel(b: number): string {
  if (b === 0) return "Studio";
  if (b >= 5) return "5+ bedrooms";
  return b === 1 ? "1 bedroom" : `${b} bedrooms`;
}

// Bands computed exactly like the backend (Postgres numeric, no float rounding), for the
// visitor's own view and the demo's in-browser fallback. Rents have at most 2 decimals, so
// working in whole cents keeps every comparison in exact integer arithmetic.
const cents = (amount: number) => Math.round(amount * 100);

/** private.rent_band: $100 bands, floor (2349.99 -> 2300). */
export function rentBand(current: number): number {
  return Math.floor(cents(current) / 10000) * 100;
}
/** private.increase_pct, for display only (floating point). */
export function increasePct(current: number, next: number): number {
  return ((next - current) / current) * 100;
}
/** private.increase_band: whole-point bands, floor (1.9% -> 1, 4.99% -> 4, -0.5% -> -1). */
export function increaseBand(current: number, next: number): number {
  const c = cents(current);
  // An integer divided by an integer: the float quotient can't round across an integer.
  return Math.floor(((cents(next) - c) * 100) / c);
}
/** increase_pct(current, next) > guideline, exactly (2000 -> 2038 is 1.9%: not above 1.9). */
export function aboveGuideline(current: number, next: number, guidelinePct: number): boolean {
  const c = cents(current);
  const g = Math.round(guidelinePct * 10000); // the guideline in 1/10000ths of a percent
  return (cents(next) - c) * 100 * 10000 > g * c;
}

/** Parse "$2,150.00" / "2150" into a number, or null. */
export function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export type RentField = "current" | "next";
export type RentInputCheck =
  | { ok: true; current: number; next: number }
  | { ok: false; errors: Partial<Record<RentField, string>>; field: RentField };

export const RENT_DECREASE_MESSAGE =
  "Your new rent is lower than your current rent, so this isn't an increase. This tool compares increases from an N1 rent increase notice. Check that the two numbers aren't swapped.";

/**
 * Mirrors the backend's validate_rents, so most mistakes are caught before a request, plus one
 * rule of its own: a lower new rent is not an increase (an N1 is an increase notice). The same
 * rent (0%) is fine. Every field's problem is reported at once; `field` is the first, for focus.
 */
export function checkRentInput(currentRaw: string, nextRaw: string): RentInputCheck {
  const errors: Partial<Record<RentField, string>> = {};
  const current = parseMoney(currentRaw);
  const next = parseMoney(nextRaw);
  if (current === null) errors.current = "Enter your current monthly rent as a number, like 2150.";
  else if (current < 100 || current > 50000) errors.current = "Rent must be between $100 and $50,000 a month.";
  if (next === null) errors.next = "Enter the new monthly rent from your notice, like 2195.";
  else if (next < 100 || next > 50000) errors.next = "Rent must be between $100 and $50,000 a month.";
  if (current !== null && next !== null && !errors.current && !errors.next) {
    if (next < current) errors.next = RENT_DECREASE_MESSAGE;
    else if (cents(next) >= 2 * cents(current)) errors.next = "The new rent should be less than double your current rent.";
  }
  if (current === null || next === null || errors.current || errors.next) {
    return { ok: false, errors, field: errors.current ? "current" : "next" };
  }
  return { ok: true, current, next };
}

/** One sentence comparing the visitor's increase band with the building's median band. */
export function compareSentence(yourBand: number, medianBand: number): string {
  if (yourBand > medianBand) {
    return `Your increase (${increaseBandLabel(yourBand)}) is in a higher band than the building's middle increase (${increaseBandLabel(medianBand)}).`;
  }
  if (yourBand < medianBand) {
    return `Your increase (${increaseBandLabel(yourBand)}) is in a lower band than the building's middle increase (${increaseBandLabel(medianBand)}).`;
  }
  return `Your increase is in the same band as the building's middle increase (${increaseBandLabel(medianBand)}).`;
}

/** Deterministic shuffled window order, so lit windows are scattered but stable (and say nothing about who). */
export function windowOrder(count: number, seed: number): number[] {
  let s = (seed * 2654435761) >>> 0 || 1;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** Only allow same-site relative redirects after sign-in. */
export function safeNext(next: string | null | undefined, fallback = "/buildings"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
