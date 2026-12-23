# Privacy evaluation: existing way vs Same Building

> **All data here is simulated.** 1,000 fictional buildings, 29,752 fictional tenants, seed 1.
> No real tenant, building or rent was used. This file is written by the script; don't edit it by hand.

Rerun: `node scripts/privacy-eval.mjs --seed 1` (or `npm run eval:privacy` for seed 1). The same seed gives the same file.

## Question

Neighbours share one by one. An attacker sees every published result and knows exactly who joined
since the last one. How much can they be **certain** of about a newcomer?

## Results

### 1. Swap attack (5,323 targeted newcomers)

The attacker shares, waits for a threshold (5, 8, 12, ...), withdraws, and targets the next person to
share. People keep sharing until the threshold after that, so the target is in a published result
under every method.

| Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
|---|---|---|---|---|---|
| (A) Shared sheet, live average (existing way) | 100.0% | 100.0% | 100.0% | $0 (exact) | $0 (exact) |
| (B) Our bands, updated after every submission | 0.0% | 100.0% | 4.9% | $1,000 | $50,000 |
| (C) Same Building before the fix | 0.0% | 100.0% | 6.3% | $1,000 | $50,000 |
| (D) Same Building after the fix | 0.0% | 34.9% | 1.2% | $47,500 | $50,000 |

### 2. Just watching, no withdrawal (26,850 newcomers)

Everyone except the attacker is a target. Without withdrawals (C) and (D) publish the same results.

| Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
|---|---|---|---|---|---|
| (A) Shared sheet, live average (existing way) | 100.0% | 100.0% | 100.0% | $0 (exact) | $0 (exact) |
| (B) Our bands, updated after every submission | 0.0% | 91.4% | 3.7% | $1,000 | $50,000 |
| (C) Same Building before the fix | 0.0% | 41.7% | 2.3% | $1,200 | $50,000 |
| (D) Same Building after the fix | 0.0% | 41.7% | 2.3% | $1,200 | $50,000 |

**What still leaks under (D):** the count above the guideline is exact, so when everyone in a batch has the
same status, that status is revealed for all of them. 42.5% of the simulated batches were like that
(the attacker's own row left out). The high-water mark doesn't change this; bigger batches would.

### 3. Colluding fake accounts against (D) (6,570 targeted newcomers)

The attacker controls every account that joins in a batch except one real newcomer (2 to 4 fakes,
plus their own account).

| Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
|---|---|---|---|---|---|
| (D) with every other newcomer in the batch a fake account | 0.0% | 100.0% | 13.0% | $100 | $50,000 |

**The fix does not stop this.** Batching hides a newcomer among other *real* newcomers. The defences are
outside the arithmetic: a private invite link, one submission per account with a verified email, and a
warning when submissions outnumber the declared units.

## Method

- **(A)** shows the exact, unrounded average rent and average increase after every submission. The attacker
  computes n x average(n) - (n-1) x average(n-1).
- **(B)** stores our bands ($100 rent, 1-point increase) and shows our medians, quartiles and count, but
  recomputes after every change once 5 have shared.
- **(C)** recomputes whenever the count lands on 5, 8, 12, 16, 20, 25, ... (migration `20261212120100`).
- **(D)** recomputes only at a threshold above the largest count ever published (migration `20261222120000`).
- For (B), (C) and (D) the attacker takes the first published result that includes the target and the one
  published just before it, plus their own numbers. For each possible band of the target, the script checks
  whether *any* set of values for the other people reproduces both results. A status is "revealed", or a band
  "pinned", only when it is the single possibility left. The script stops with an error if the true value is
  ever ruled out.
- The rent interval runs from the lowest to the highest rent still possible, within the $100 to $50,000 the app
  accepts, so $50,000 means "learned nothing". "Exact rent" is 0% for (B) to (D) by design: only $100 bands are used.
- The rules are `scripts/lib/privacyRules.mjs` (reusing `src/lib/demoSample.ts`), the attacker is
  `scripts/lib/attacker.mjs`. `tests/unit/privacyRules.test.mjs` checks the rules against the SQL text, the seed
  data and the privacy-test fixtures, and the attacker against brute force on small cases. The real SQL is
  tested against the local stack by `tests/privacy.test.mjs`.

## Assumptions (simulated data)

- 20 to 40 units per building, all taking part. Rents are drawn around $1,400 (studio), $1,700 (1 bed), $1,950
  (2 bed) and $2,200 (3 bed), with random spread per building and per unit. These are round numbers chosen to
  look like sitting tenants' rents in Toronto, **not fitted to a dataset**.
- Increases: 3 in 10 buildings have many above-guideline increases (65% of units), the others few (15%). Most of
  those are 2-6%, some 6-12%. The rest get the full 1.9% (Ontario's 2027 guideline), less, or none. Overall 28.7% of
  the tenants are above 1.9%.
- The above-guideline figures depend on this mix: the more alike a batch is, the more often its status is revealed.

## Limits

- **Certainty only.** An attacker can also make a good guess without being certain; that is not counted.
- **Two results at a time.** Combining the whole history, or later results, could rule out a little more, so
  the figures for (B), (C) and (D) are lower bounds for a stronger attacker.
- **The attacker knows who joined.** The app shows only a count, so this is stricter than what a member sees. An attacker
  who also knows some neighbours' numbers from elsewhere learns more; section 3 is the extreme case.
- **One attacker account and one withdrawal** in section 1. Withdrawing doesn't allow sharing again, so each swap costs an account.
- Not covered: the operator, database logs, or a stolen database (see the threat model in `docs/BACKEND.md`).
