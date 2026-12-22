// What an attacker can be CERTAIN of from two consecutive published snapshots.
//
// The attacker knows who is in each snapshot (the worst case: the app shows only a count) and
// the banded rows of the submissions they control. Everyone else is unknown. For one newcomer
// (the target) we test every possible band: is there ANY assignment of bands to the other
// unknown people that reproduces both snapshots exactly? Bands with no such assignment are
// ruled out. The result is the exact set of possibilities for this pair of snapshots, not a
// guess: "revealed" means every other possibility is impossible.
//
// Unknown people are of two kinds: P (in both snapshots) and J (joined in between, with the
// target). A snapshot only limits how many values are <= some cut points, so it is enough to
// find two non-decreasing counting functions F_P and F_J that respect those limits.
import { GUIDELINE_PCT } from "./privacyRules.mjs";

// What the app accepts (private.validate_rents): -50% to under 100%, $100 to $50,000.
export const INCREASE_DOMAIN = [-50, 99];
export const RENT_DOMAIN = [1, 500]; // in $100 bands
const G = Math.floor(GUIDELINE_PCT); // band G holds both sides of the guideline; > G is above, < G is not

const rank = (p, n) => Math.max(1, Math.ceil(p * n)); // percentile_disc
const countAtMost = (values, cut) => values.filter((v) => v <= cut).length;

/** Limits a snapshot puts on F(cut) = number of its members with value <= cut. */
function snapshotLimits(quantiles, n, cut) {
  let lo = 0;
  let hi = n;
  for (const [p, value] of quantiles) {
    const r = rank(p, n);
    if (cut >= value) lo = Math.max(lo, r);
    else hi = Math.min(hi, r - 1);
  }
  return [lo, hi];
}

/** Is there a pair (F_P, F_J)? `limits` per cut: [loP, hiP, loJ, hiJ, loSum, hiSum]. */
function feasible(limits, p, j) {
  // min[fj] = the smallest reachable F_P for that F_J (smaller is never worse later on)
  let min = new Array(j + 1).fill(Infinity);
  min[0] = 0;
  for (const [loP, hiP, loJ, hiJ, loS, hiS] of limits) {
    const now = new Array(j + 1).fill(Infinity);
    let best = Infinity;
    for (let fj = 0; fj <= j; fj++) {
      best = Math.min(best, min[fj]);
      if (fj < loJ || fj > hiJ) continue;
      const lo = Math.max(best, loP, loS - fj);
      if (lo <= Math.min(p, hiP, hiS - fj)) now[fj] = lo;
    }
    min = now;
  }
  return min[j] <= p; // the last cut is the top of the domain, where F_P = p and F_J = j
}

/**
 * All possible values of the target, as [from, to] ranges, and (withAbove) the possible
 * above-guideline statuses.
 * prev/next: { n, quantiles: [[p, value]...], known: value[], above?, knownAbove? }; prev may be
 * null (first publication; then p = 0). p and j are the sizes of P and J, target included in j.
 */
export function possibleValues({ prev, next, p, j, domain, withAbove = false }) {
  const [min, max] = domain;
  const others = j - 1;
  const cuts = new Set([max]);
  const addCut = (c) => {
    if (c >= min && c < max) cuts.add(c);
  };
  for (const s of [prev, next]) {
    for (const [, v] of s?.quantiles ?? []) {
      addCut(v);
      addCut(v - 1);
    }
  }
  if (withAbove) {
    addCut(G);
    addCut(G - 1);
  }
  const sorted = [...cuts].sort((a, b) => a - b);

  // How many of P, and of J (target included), are above the guideline: known exactly.
  const aboveP = withAbove && prev ? prev.above - prev.knownAbove : 0;
  const aboveJ = withAbove ? next.above - next.knownAbove - aboveP : 0;

  const base = sorted.map((cut) => {
    let [loP, hiP] = [0, p];
    if (prev) {
      const known = countAtMost(prev.known, cut);
      const [lo, hi] = snapshotLimits(prev.quantiles, prev.n, cut);
      [loP, hiP] = [lo - known, hi - known];
    }
    if (cut === max) loP = p;
    if (withAbove && cut >= G) loP = Math.max(loP, p - aboveP); // not above the guideline: band <= G
    if (withAbove && cut < G) hiP = Math.min(hiP, p - aboveP); // above the guideline: band >= G
    const [lo, hi] = snapshotLimits(next.quantiles, next.n, cut);
    const known = countAtMost(next.known, cut);
    return { cut, loP, hiP, loS: lo - known, hiS: hi - known };
  });

  const test = (value, isAbove) => {
    const a = aboveJ - (isAbove ? 1 : 0); // of the other people in J
    if (withAbove && (a < 0 || a > others)) return false;
    const limits = base.map(({ cut, loP, hiP, loS, hiS }) => {
      const t = value <= cut ? 1 : 0;
      const loJ = cut === max ? others : withAbove && cut >= G ? others - a : 0;
      const hiJ = withAbove && cut < G ? others - a : others;
      return [loP, hiP, loJ, hiJ, loS - t, hiS - t];
    });
    return feasible(limits, p, others);
  };

  // Every value between two cuts behaves the same, so one test per range is enough.
  const ranges = [];
  const statuses = new Set();
  let from = min;
  for (const to of sorted) {
    let ok = false;
    for (const s of withAbove ? [true, false] : [false]) {
      if (withAbove && ((from > G && !s) || (to < G && s))) continue;
      if (test(to, s)) {
        ok = true;
        statuses.add(s);
      }
    }
    if (ok) ranges.push([from, to]);
    from = to + 1;
  }
  return { ranges, statuses };
}

/**
 * Attack one target. `published` is a Building's history; `rows` holds everyone's true banded
 * row by id, of which only the attackers' own are used (and the target's, to check the result).
 * Returns null when no published snapshot ever included the target.
 */
export function attack(published, rows, attackerIds, target) {
  const i = published.findIndex((x) => x.members.has(target));
  if (i < 0) return null;
  const nextPub = published[i];
  const prevPub = published[i - 1] ?? null;
  for (const id of prevPub?.members ?? []) {
    if (!nextPub.members.has(id) && !attackerIds.has(id)) throw new Error("only attackers withdraw in this model");
  }
  const unknown = [...nextPub.members].filter((id) => !attackerIds.has(id));
  const p = prevPub ? unknown.filter((id) => prevPub.members.has(id)).length : 0;
  const j = unknown.length - p;

  const view = (pub, kind) => {
    if (!pub) return null;
    const s = pub.snapshot;
    const own = [...pub.members].filter((id) => attackerIds.has(id)).map((id) => rows[id]);
    if (kind === "rent") {
      return { n: s.n, known: own.map((r) => r.rent_band / 100), quantiles: [[0.5, s.median_rent_band / 100]] };
    }
    return {
      n: s.n,
      above: s.above_guideline,
      knownAbove: own.filter((r) => r.above_guideline).length,
      known: own.map((r) => r.increase_band),
      quantiles: [[0.25, s.q1_increase_band], [0.5, s.median_increase_band], [0.75, s.q3_increase_band]],
    };
  };
  const solve = (kind, domain, withAbove) =>
    possibleValues({ prev: view(prevPub, kind), next: view(nextPub, kind), p, j, domain, withAbove });
  const inc = solve("increase", INCREASE_DOMAIN, true);
  const rent = solve("rent", RENT_DOMAIN, false);

  // The truth must always be among the possibilities; anything else is a bug in this file.
  const truth = rows[target];
  const has = (ranges, v) => ranges.some(([a, b]) => v >= a && v <= b);
  if (!has(inc.ranges, truth.increase_band) || !inc.statuses.has(truth.above_guideline) || !has(rent.ranges, truth.rent_band / 100)) {
    throw new Error(`the attacker ruled out the truth for ${target}`);
  }
  return {
    exactRent: false, // nothing narrower than a $100 band is ever published
    aboveRevealed: inc.statuses.size === 1,
    bandPinned: inc.ranges.length === 1 && inc.ranges[0][0] === inc.ranges[0][1],
    rentWidth: (rent.ranges.at(-1)[1] - rent.ranges[0][0] + 1) * 100,
  };
}
