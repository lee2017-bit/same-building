# Same Building — backend (data model, privacy rules, tests)

Amplify Gen 3 backend: managed Postgres + Better Auth + Data API (PostgREST-compatible) with
row level security. Everything here is defined in `migrations/` and was built for the
**local stack only**; nothing has been deployed. `docs/SPEC.md` is the source of truth;
deviations from it are listed at the end.

| Migration | What it does |
|---|---|
| `20261212120000_create_tables.sql` | 5 tables, RLS on each, policies, column-scoped read grants |
| `20261212120100_create_functions.sql` | schema `private` (definer functions), `public` RPC wrappers, execute grants |
| `20261212120200_seed_demo_building.sql` | the fictional demo building "88 Cedar Row, Toronto" with 4 synthetic submissions |
| `20261222120000_publish_high_water_mark.sql` | `buildings.published_n` and new versions of `private.refresh_summary` / `private.get_summary`: each batch threshold publishes at most once (fixes the swap attack) |
| `20261223121300_guideline_2027.sql` | `guideline_pct` from 2.1 (2026) to 1.9 (2027); existing submissions in band 2 and up flagged above; the demo's 4 rows re-seeded for 2027 |

The demo building is in a migration, not `seed.sql`, because the deployed landing page needs
it and `deploy` never runs `seed.sql` (the skill's rule: reference data a deployed app needs
belongs in a migration).

## Schema (`public`)

RLS is enabled on every table. There are **no insert/update/delete grants** to `anon` or
`authenticated` on any table: every write goes through a function.

| Table | Columns | Data API access |
|---|---|---|
| `buildings` | `id` identity, `name`, `city`, `declared_units` int, `k` int default 5 (≥ 5), `invite_code_hash` text unique (sha256 hex), `is_demo` bool, `created_by` text default `auth.uid()` → `auth.user` on delete set null, `published_n` int default 0 (high-water mark: the largest `n` ever published) | `authenticated`, members of that building only; **columns** `id, name, city, declared_units, k, is_demo` only (hash, creator and `published_n` never served) |
| `memberships` | `id`, `building_id` → buildings (cascade), `user_id` text default `auth.uid()` → `auth.user` (cascade), `has_submitted` bool default false, unique `(building_id, user_id)` | `authenticated`, own row only |
| `submissions` | `id` uuid (random, so the key does not encode insert order), `building_id`, `rent_band` int, `increase_band` int, `above_guideline` bool, `bedrooms` int 0–5, `withdraw_hash` text unique. **No user id, no timestamp column.** | **none**: no grant and no policy, for `anon` and `authenticated` (a select answers `42501`) |
| `summaries` | `building_id` pk, `n`, `published_at`, `median_rent_band`, `q1_increase_band`, `median_increase_band`, `q3_increase_band`, `above_guideline` int, `exceeds_declared_units` bool | `authenticated`, members of that building only |
| `settings` | `key` pk, `value` text; holds `guideline_pct = 1.9` (Ontario's 2027 guideline, for increases that take effect in 2027) | `anon` and `authenticated` read (public reference data, not user data) |

### Bands (exact values are never stored)

- `rent_band = floor(current_rent / 100) * 100`: $2,349.99 → 2300. The band is the
  **current** (pre-increase) rent.
- `increase_pct = (new_rent − current_rent) / current_rent × 100`, computed in `numeric`, never stored.
- `increase_band = floor(increase_pct)`: 1.9 % → 1, 4.99 % → 4, −0.5 % → −1.
- `above_guideline = increase_pct > guideline_pct`, decided at submit time from the exact
  value. Exactly 1.9 % is **not** above.
- Rows from before the 2027 migration were compared with the 2026 guideline (2.1 %). Band 2 and up became "above"; a
  band-1 row between 1.9 % and 2.0 % can't be recognised from its band and stays "not above". Summaries already
  published keep their count until their next threshold.
- Input checks: rents 100–50,000, increase −50 % to < 100 %, bedrooms 0 (studio) to 5 (5+).

## Functions

Pattern (aws-amplify skill, "public counts over private rows"): the work is done by
`SECURITY DEFINER` functions in schema **`private`**, which `/rest/rpc` does not serve. Each one has
`set search_path = ''`, fully qualified names, and checks `auth.uid()` in its body
(`private.require_uid()` raises `42501` when signed out). Thin `SECURITY INVOKER` wrappers
in `public` make them callable as `backend.rpc('<name>', {...})`. `execute` is revoked from
`public` and granted only to the role that needs it. Helpers (`hash_code`, `rent_band`,
`compute_summary`, `refresh_summary`, …) have no grant to any API role.

| RPC (`public`) | Who | Returns / does |
|---|---|---|
| `create_building(name, city, declared_units)` | authenticated | `{building_id, invite_code}`. The plaintext `sb-<32 hex>` code (122 random bits) is returned **once**; only its sha256 is stored. The creator becomes a member. |
| `join_building(invite_code)` | authenticated | `{building_id}`; idempotent. The demo building has no invite hash and can't be joined. |
| `submit_rent(building_id, current_rent numeric, new_rent numeric, bedrooms int)` | authenticated, member, once | Stores bands only, flips the caller's `has_submitted`, refreshes the snapshot, and returns `{withdraw_code}` (`wd-<32 hex>`, shown once, only its hash stored, not linked to the account). A second call raises `already submitted`. Locks the building row, so concurrent submits serialize. |
| `withdraw_submission(withdraw_code)` | authenticated, member of that submission's building | Deletes that submission and returns `{withdrawn, building_id}`. An unknown code and a non-member's call get the same `invalid withdraw code` error. `has_submitted` stays `true`: the submission isn't linked to an account, so withdrawing doesn't let anyone submit again. |
| `get_summary(building_id)` | authenticated, member | `{status: 'locked', n_submitted, k, declared_units, exceeds_declared_units, guideline_pct, next_update_at}` or `{status: 'unlocked', …, next_update_at, snapshot: {n, published_at, median_rent_band, q1/median/q3_increase_band, above_guideline, exceeds_declared_units}}` |
| `demo_preview(current_rent, new_rent, bedrooms)` | **anon** and authenticated | What the demo building's summary would be with the visitor added as one more submission (the 5th): `{sample_data: true, building, status, n_submitted, k, your_bands, snapshot}`. Declared `STABLE`, so Postgres itself refuses any write inside it, and nothing is stored. |

### Snapshot rules

- `private.refresh_summary` runs after every insert or delete on `submissions`, with the building row locked:
  - count < k: the snapshot is **deleted** (locked again), but the high-water mark `buildings.published_n` is **kept**;
  - count is a **batch threshold** (5, 8, 12, 16, 20, then 25, 30, …, and never below k) **strictly above `published_n`**: the snapshot is **recomputed** and `published_n` moves up to the count;
  - otherwise only `exceeds_declared_units` is refreshed. The statistics stay as they were.
- **Why the high-water mark:** without it, a member could withdraw (8 → 7) and wait for one newcomer (7 → 8). The
  snapshot was then recomputed with exactly one person swapped, and the change in `above_guideline` told whether the
  newcomer is above the guideline. The same worked at k (5 → 4 → 5). Now each threshold publishes at most once per
  building: after 8 the next publication is at 12, whatever happens in between, and a building that published at 5 and
  fell below k unlocks again at 8, not 5.
- `next_update_at` is the next threshold above `published_n`. It is returned while locked too, because a re-locked
  building doesn't unlock at k. It tells members nothing beyond the largest `n` that was already shown to the building's members.
- **Existing buildings** got their mark in the migration: the largest threshold not above the number of members who ever
  submitted (`has_submitted` never resets), or the current snapshot's `n` if larger. That is exact without withdrawals
  and can only delay the next update otherwise.
- The statistics are `percentile_disc` (an actual band, never interpolated) at 0.25/0.5/0.75 and the
  count above the guideline. **No min or max** anywhere, and with n ≥ 5 the 0.25 and 0.75 positions are never
  the first or last row.
- `exceeds_declared_units` (submissions > `declared_units`) is shown in `get_summary`, which
  computes it live (also while locked), and in the stored snapshot.

## Threat model

Copied from SPEC, with corrections in **bold**.

| Who | Protected against | Not protected against |
|---|---|---|
| Another tenant | Seeing anyone's rent or increase; inferring a single newcomer among real neighbours (batching, bands, no min/max), **including by withdrawing and waiting for one newcomer (each threshold publishes once). They also can't see who else is a member or who has submitted (memberships are own-row only), the invite hash, or the creator id.** | Inference when everyone in a band is known by other means. **The live count `n_submitted` is shown to members, so they learn *that* someone submitted (never the value). After a withdrawal, the withdrawn value stays in the published snapshot until the next threshold above the high-water mark, or until the count falls below k (the snapshot is deleted then). `above_guideline` is an exact count, so when everyone who joined between two snapshots has the same status, that status is revealed for all of them. An attacker whose own accounts fill the rest of a batch isolates the one real newcomer in it. Both are measured in [`PRIVACY_EVAL.md`](PRIVACY_EVAL.md).** |
| Landlord posing as a tenant | Seeing individual values | Joining via a leaked invite link and seeing the same summary tenants see; submitting fake rows (mitigation: one submission per verified email; flag if submissions exceed declared unit count, **implemented as `exceeds_declared_units`. Note: email verification is off by default in `backend.auth` (`requireEmailVerification`); turn it on before launch or "verified email" is not true. Several email addresses still mean several submissions.**) |
| App operator (DB admin) | Linking a value to a person through the schema (no user id on submissions, **random uuid keys**) | Correlating by insert order with database logs **or the physical row order / WAL, and the time `has_submitted` flipped**; reading banded values in bulk. **Exact rents travel in the `submit_rent` / `demo_preview` request body, so request-level logging or a debugging session could capture them; they are only never *stored*.** Stated plainly: this is not end-to-end encryption |
| Database leak | Exact rents (only bands stored); **invite and withdraw codes (only sha256 of 122-bit random codes stored)** | Banded values per building **(rent band, increase band, above-guideline flag, bedrooms)** |
| **Anonymous visitor** | **Reading any table except `settings`; calling anything except `demo_preview`** | **Probing the demo building's 4 synthetic rows through repeated `demo_preview` calls. They are fictional and labelled as sample data.** |

## Deviations from SPEC / the task brief

1. `submissions.above_guideline boolean` was added. "Above 1.9 %" can't be decided from a floor
   band: band 1 covers 1.00–1.99 %. So the comparison is made once, against the exact value, at
   submit time, and only the boolean is kept.
2. `summaries.exceeds_declared_units` was added (the "flag shown in the summary").
3. SPEC says members can read `buildings` with the invite code hash. Column grants now hide
   `invite_code_hash` and `created_by` from everyone on the Data API.
4. Withdrawing doesn't reset `has_submitted` (see above).
5. SPEC says summaries are recomputed at the batch thresholds. Each threshold now publishes at most once per building
   (the high-water mark, see Snapshot rules).

## Running it locally

> **Status (2026-12-12): not yet run.** `aws amplifygen3 local run` failed 5 times with
> `pull_failed` / `registry_unavailable`. ECR Public answered HTTP 429 to the local image's
> manifest and signature reads from this sandbox's egress IP. The migrations, the lint
> and the tests below have not been executed yet.

```bash
aws amplifygen3 local run              # boots the stack and applies migrations/ (add --ca-bundle <proxy-ca.pem> behind a TLS-re-signing proxy)
aws amplifygen3 local migration apply  # if the stack was already running
aws amplifygen3 local db lint --schema public,private --level warning
npm run test:privacy                   # = node --test --test-concurrency=1 tests/privacy.test.mjs
```

`tests/privacy.test.mjs` reads `local.endpoint` from `amplify.local.json` and uses the
publishable key `hpk_v1.local`, and it refuses to run against a non-local URL. It creates 13 throwaway
users (`sb-test-<run>-m1..m8` and `-x1..x4@example.com`, plus an outsider) with `aws amplifygen3 local backend
user create --email-verified`, using a random password piped on stdin. It signs each one in with
`@aws-amplifygen3/backend-client-js` (one client per user) and runs every access check through the
Data API as `anon` or as that user. At the end it deletes its test buildings by key (which cascades)
and deletes each test user. Only the two storage checks at the end use `local db query`, which runs
as the admin and bypasses RLS.

What it proves:

- anon can call `demo_preview` (visitor = 5th, unlocked, no min/max) and repeated calls store nothing (the demo still has 4 rows);
- anon gets `42501` on `submissions`, `memberships`, `buildings` and `summaries`, and can't call the member RPCs;
- user A sees only their own membership row, never B's; an outsider sees nothing of the building;
- nobody (anon, member, outsider) can select or insert `submissions` through the Data API, and members can't reset `has_submitted`;
- the summary is locked at 4, unlocks at 5, doesn't change at 6 and 7, and is recomputed at 8, with values matching a reference implementation of the band and percentile rules;
- `exceeds_declared_units` turns on at 7 submissions in a building that declared 6 units;
- a second submit by the same member fails;
- withdraw works once with the code; a wrong code fails, and a valid code used by a non-member fails;
- dropping below k locks the building again;
- the normal path publishes at 5, 8 and 12 and nowhere in between;
- swap attack at 8 (one withdraws, a new member submits): the stored snapshot row is unchanged, `published_at` included;
- swap attack at k (5 → 4 → 5): the building stays locked at 5, 6 and 7 and unlocks at 8;
- members can't read `published_n`;
- `submissions` has no user id or timestamp column, stores only bands and 64-hex hashes, and RLS is on for every `public` table.

`npm run eval:privacy` needs no backend: it simulates attacks on these rules and writes [`PRIVACY_EVAL.md`](PRIVACY_EVAL.md).
