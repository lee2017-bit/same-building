// Pure formatting helpers (no imports, so the unit tests can run them with plain Node).

export const GUIDELINE_PCT_2026 = 2.1;

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

export function formatMoney(n: number): string {
  return money.format(n).replace("CA", "");
}

/** $100 rent band, e.g. 2100 -> "$2,100–$2,199". */
export function rentBandLabel(band: number): string {
  return `${formatMoney(band)}–${formatMoney(band + 99)}`;
}

/** Whole-point increase band, e.g. 4 -> "4–5%" (4% up to, not including, 5%). */
export function increaseBandLabel(band: number): string {
  return `${band}–${band + 1}%`;
}

/** The span covered by the q1..q3 bands, e.g. (2, 4) -> "2% to 5%". */
export function middleHalfLabel(q1: number, q3: number): string {
  return `${q1}% to ${q3 + 1}%`;
}

export function bedroomsLabel(b: number): string {
  if (b === 0) return "Studio";
  if (b >= 5) return "5+ bedrooms";
  return b === 1 ? "1 bedroom" : `${b} bedrooms`;
}

/** Bands computed the same way as the backend (for the visitor's own view only, never sent anywhere else). */
export function rentBand(current: number): number {
  return Math.floor(current / 100) * 100;
}
export function increasePct(current: number, next: number): number {
  return ((next - current) / current) * 100;
}
export function increaseBand(current: number, next: number): number {
  return Math.floor(increasePct(current, next) + 1e-9);
}

/** Parse "$2,150.00" / "2150" into a number, or null. */
export function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export type RentInputCheck = { ok: true; current: number; next: number } | { ok: false; message: string; field: "current" | "next" };

/** Mirrors the backend's validate_rents, so most mistakes are caught before a request. */
export function checkRentInput(currentRaw: string, nextRaw: string): RentInputCheck {
  const current = parseMoney(currentRaw);
  if (current === null) return { ok: false, field: "current", message: "Enter your current monthly rent as a number, like 2150." };
  if (current < 100 || current > 50000) return { ok: false, field: "current", message: "Rent must be between $100 and $50,000 a month." };
  const next = parseMoney(nextRaw);
  if (next === null) return { ok: false, field: "next", message: "Enter the new monthly rent from your notice, like 2195." };
  if (next < 100 || next > 50000) return { ok: false, field: "next", message: "Rent must be between $100 and $50,000 a month." };
  const pct = increasePct(current, next);
  if (pct < -50 || pct >= 100) return { ok: false, field: "next", message: "The new rent should be between half and double your current rent." };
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
