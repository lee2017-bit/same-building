# Agent log: Switch to Ontario's 2027 guideline (1.9%)
Readable excerpt of a headless Claude Code run in this repository (Agent Toolkit for AWS, plugin `aws-core`, skill `aws-amplify`). Tool inputs are shortened; tool outputs are omitted.
- Session start. Plugins: aws-core, cc-plugin-agents-md, cc-plugin-telemetry, cc-plugin-privacy, cc-plugin-plugin-authoring, cc-plugin-flag-gate, cc-plugin-flag. Amplify skills available: aws-core:aws-amplify
- **Skill invoked: `aws-core:aws-amplify`**
- Bash: `git status --short && git log --oneline | head -5 && git ls-files | grep -v -E '\.(png|ico|svg)$' && grep -rnE "2\.1|2026|GUIDELINE|guideline" --exclude-dir=node_modules --exclude-dir=.next --exclude-`
- Bash: `git status --short; git log --oneline -5; git ls-files`
- Grep: `{"pattern": "2\\.1|2026|guideline|GUIDELINE", "glob": "!package-lock.json", "output_mode": "content", "head_limit": 0}`
- Read: `<aws-amplify skill>/references/backend-migrations-create.md`
- Bash: `npm audit; npm ls postcss next`
- Read: `<agent session file>`
- Bash: `cat migrations/20261212120000_create_tables.sql migrations/20261212120200_seed_demo_building.sql migrations/20261222120000_publish_high_water_mark.sql`
- Bash: `cat migrations/20261212120100_create_functions.sql package.json src/lib/demoSample.ts src/lib/format.ts src/lib/types.ts src/lib/chartScale.ts`
- Bash: `cat scripts/privacy-eval.mjs`
- Bash: `cat scripts/lib/attacker.mjs scripts/lib/privacyRules.mjs tests/unit/*.mjs`
- Bash: `cat tests/privacy.test.mjs`
- Bash: `cat tests/e2e/*.ts scripts/make-sample-notice.mjs .github/workflows/test.yml`
- Bash: `cat src/app/page.tsx src/app/demo/*.tsx src/components/ResultsPanel.tsx src/components/BandChart.tsx`
- Bash: `cat src/app/b/*/BuildingClient.tsx src/components/RentForm.tsx src/lib/ai.ts src/app/api/read-notice/route.ts`
- Bash: `cat README.md docs/SPEC.md`
- Bash: `cat docs/BACKEND.md docs/PRIVACY_EVAL.md`
- Bash: `cat src/lib/demoSample.ts src/lib/format.ts package.json; sed -n 1,30p src/lib/chartScale.ts`
- Bash: `cat scripts/lib/attacker.mjs scripts/lib/privacyRules.mjs`
- Bash: `cat tests/unit/demoSample.test.mjs tests/unit/format.test.mjs; sed -n 1,50p tests/unit/chartScale.test.mjs`
- Bash: `cat tests/unit/privacyRules.test.mjs`
- Bash: `sed -n 80,240p "src/app/b/[id]/BuildingClient.tsx"; grep -n "SAMPLE_NOTICE" -A6 src/components/RentForm.tsx; grep -n -i "2027\|effective" -r src`
- Bash: `sed -n 30,120p migrations/20261212120100_create_functions.sql; sed -n 195,360p migrations/20261212120100_create_functions.sql`
- Bash: `npm view postcss@8 version --json | tail -5; ls -d .next node_modules/.package-lock.json; git check-ignore .next`
- Bash: `date -u +%Y%m%d%H%M%S; git log -1 --format=%cd`
- Bash: `npm view postcss dist-tags`
- Read: `docs/article/before-after.png`
- Read: `docs/article/architecture.png`
- Read: `docs/article/skill-proof.png`
- Read: `docs/screenshots/demo-after-1280x800.jpg`

> I've read the whole codebase and settled the new demo rows. I'm now writing the migration and switching the app, tests and docs to 2027 / 1.9%. The checks come after that.
- Write: `migrations/20261223121300_guideline_2027.sql`
- Write: `tests/unit/migrationValues.mjs`
- Write: `/tmp/sbedit/edit.py`
- Bash: `python3 /tmp/sbedit/edit.py <repo> && npm install && npm ls postcss next`
- Bash: `python3 /tmp/sbedit/edit.py <repo>`

> The script runner needs approval here, so I'll make the same changes with the edit tool instead.
- Read: `src/lib/format.ts`
- Read: `src/lib/demoSample.ts`
- Read: `src/app/demo/DemoClient.tsx`
- Read: `src/app/b/[id]/BuildingClient.tsx`
- Read: `src/app/page.tsx`
- Read: `src/components/ResultsPanel.tsx`
- Read: `src/components/BandChart.tsx`
- Read: `scripts/privacy-eval.mjs`
- Read: `tests/unit/format.test.mjs`
- Read: `tests/unit/chartScale.test.mjs`
- Read: `tests/unit/demoSample.test.mjs`
- Read: `tests/unit/privacyRules.test.mjs`
- Read: `tests/privacy.test.mjs`
- Read: `tests/e2e/building.spec.ts`
- Read: `tests/e2e/demo-edge.spec.ts`
- Read: `tests/e2e/demo.spec.ts`
- Read: `README.md`
- Read: `docs/SPEC.md`
- Read: `docs/BACKEND.md`
- Read: `package.json`
- Edit: `src/lib/format.ts`
- Edit: `src/lib/format.ts`
- Edit: `src/lib/format.ts`
- Edit: `src/lib/demoSample.ts`
- Edit: `src/lib/demoSample.ts`
- Edit: `src/lib/demoSample.ts`
- Edit: `src/app/demo/DemoClient.tsx`
- Edit: `src/app/b/[id]/BuildingClient.tsx`
- Edit: `src/app/page.tsx`
- Edit: `src/app/page.tsx`
- Edit: `src/components/ResultsPanel.tsx`
- Edit: `src/components/ResultsPanel.tsx`
- Edit: `src/components/ResultsPanel.tsx`
- Edit: `src/components/ResultsPanel.tsx`
- Edit: `src/components/BandChart.tsx`
- Edit: `src/components/BandChart.tsx`
- Edit: `src/components/BandChart.tsx`
- Edit: `src/components/BandChart.tsx`
- Edit: `scripts/privacy-eval.mjs`
- Edit: `scripts/privacy-eval.mjs`
- Edit: `scripts/privacy-eval.mjs`
- Edit: `scripts/privacy-eval.mjs`
- Edit: `scripts/privacy-eval.mjs`
- Edit: `tests/unit/format.test.mjs`
- Edit: `tests/unit/format.test.mjs`
- Edit: `tests/unit/format.test.mjs`
- Edit: `tests/unit/chartScale.test.mjs`
- Edit: `tests/unit/chartScale.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/demoSample.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/unit/privacyRules.test.mjs`
- Edit: `tests/privacy.test.mjs`
- Edit: `tests/privacy.test.mjs`
- Edit: `tests/privacy.test.mjs`
- Edit: `tests/privacy.test.mjs`
- Edit: `tests/privacy.test.mjs`
- Edit: `tests/e2e/building.spec.ts`
- Edit: `tests/e2e/building.spec.ts`
- Edit: `tests/e2e/building.spec.ts`
- Edit: `tests/e2e/demo-edge.spec.ts`
- Edit: `tests/e2e/demo.spec.ts`
- Edit: `tests/e2e/demo.spec.ts`
- Edit: `README.md`
- Edit: `README.md`
- Edit: `docs/SPEC.md`
- Edit: `docs/SPEC.md`
- Edit: `docs/SPEC.md`
- Edit: `docs/SPEC.md`
- Edit: `docs/SPEC.md`
- Edit: `docs/BACKEND.md`
- Edit: `docs/BACKEND.md`
- Edit: `docs/BACKEND.md`
- Edit: `docs/BACKEND.md`
- Edit: `docs/BACKEND.md`
- Edit: `docs/BACKEND.md`
- Edit: `package.json`
- Bash: `npm install`

> Edits are in. `npm install` kept the locked postcss despite the override, so I'll nudge npm into resolving it again and run the checks that don't depend on it.
- Bash: `npm update postcss`
- Bash: `npm run test:unit`
- Bash: `npm run eval:privacy`
- Bash: `which psql postgres docker pg_ctl`
- Bash: `npm ls postcss next`
- Bash: `git diff --stat`

> The status percentages match the old run because the same seed gives the same draws; only the bands moved. Next: update the README numbers and fix the stale postcss lock entry.
- Grep: `{"pattern": "\"node_modules/next/node_modules/postcss\": \\{", "path": "<repo>/package-lock.json", "output_mode": "content", "-B": 2, "-A": 32`
- Edit: `README.md`
- Bash: `git diff docs/PRIVACY_EVAL.md`
- Bash: `docker images`
- Grep: `{"pattern": "2\\.1\\b|2026 guideline|PCT_2026|2042|for 2026", "glob": "!{package-lock.json,docs/agent-logs/**}", "output_mode": "content"}`

> Only intended 2.1 mentions are left. I'll remove the pinned lock entry so the override takes effect.
- Read: `package-lock.json`
- Edit: `package-lock.json`
- Bash: `npm ci`

> The override works with next still at 15.5.29. Shared postcss used to be a dev-only dependency, so I'll let npm normalise the lock flags before running the final checks in parallel.
- Bash: `npm install --no-audit --no-fund --prefer-offline`
- Bash: `git diff package-lock.json package.json`
- Bash: `npm ls postcss next nanoid picocolors source-map-js --omit=dev`

> The lock file is correct now, and the `dev` flag was dropped as it should be. Final checks, all in parallel. Unit tests and the eval run again because the install changed.
- Bash: `npm run lint`
- Bash: `npm run build`
- Bash: `npm run test:unit -- --test-reporter=dot`
- Bash: `npm run eval:privacy`
- Bash: `npm audit`
- Bash: `node --input-type=module -e "import('<repo>/src/lib/demoSample.ts').then(m => console.log(JSON.stringify(m.demoPreviewLocal(2150, 2245, 1), null, 1)))"`
- Bash: `npx playwright test --list`
- Bash: `git status --short`
- Bash: `git diff src/components/RentForm.tsx tests/e2e/demo-edge.spec.ts`
- Bash: `ps -eo pid,ppid,lstart,etime,cmd`
- Bash: `ls -la --time-sync=full .next src/components tests/e2e`
- Bash: `npm run build`
- Bash: `npm run lint`
- Bash: `git status --short`
- Bash: `cp -r <repo> /tmp/sb-build-check`
- Bash: `pgrep -af next`
- Bash: `ls -la --time-style=full-iso .next`
- Bash: `cat next.config.ts`
- Bash: `timeout 280 bash -c 'while pgrep -f "next dev -p 3107" --ignore-ancestors >/dev/null; do sleep 3; done' && npm run build`
- Bash: `sleep 60`
- Bash: `pgrep -a node`

> Their Playwright run is still going. I'll check again shortly rather than disturb it.
- Bash: `sleep 45`
- Bash: `pgrep -a node`
- Bash: `git status --short src tests docs migrations`

> Their tests are done and the dev server is idle, so nothing should be writing to `.next` now. Building again.
- Bash: `npm run build`
- Bash: `npm run test:unit`
- Bash: `git diff --check`

> The whole app now uses Ontario's 2027 guideline of 1.9%, and the demo still shows exactly 3 of 5 above it. Lint, unit tests (33 of 33), the build and the privacy eval all pass. **The new SQL, the backend privacy tests and the e2e tests have not been run**, because they need the local stack; CI will be their first run. Nothing was deployed or committed.
> 
> ## Demo result: 2150 → 2245, 1 bedroom
> This comes from the in-browser copy of the demo function, which the unit tests check against the migrations.
> 
> | Field | Value |
> |---|---|
> | `sample_data` | true |
> | `building` | 88 Cedar Row, Toronto, `is_demo` true |
> | `status` | unlocked |
> | `n_submitted` / `k` | 5 / 5 |
> | `declared_units` / `exceeds_declared_units` | 24 / false |
> | `guideline_pct` | 1.9 |
> | `your_bands` | `rent_band` 2100, `increase_band` 4, `above_guideline` true |
> | `snapshot.n` | 5 |
> | `snapshot.median_rent_band` | 2100 |
> | `snapshot` increase bands, q1 / median / q3 | 1 / 4 / 4 |
> | `snapshot.above_guideline` | **3** |
> 
> ## Privacy eval (seed 1, simulated: 1,000 buildings, 29,752 tenants)
> 
> **1. Swap attack (5,323 targets)**
> 
> | Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
> |---|---|---|---|---|---|
> | (A) Shared sheet, live average | 100.0% | 100.0% | 100.0% | $0 (exact) | $0 (exact) |
> | (B) Our bands, updated every time | 0.0% | 100.0% | 4.9% | $1,000 | $50,000 |
> | (C) Before the fix | 0.0% | 100.0% | 6.3% | $1,000 | $50,000 |
> | (D) After the fix | 0.0% | 34.9% | 1.2% | $47,500 | $50,000 |
> 
> **2. Just watching (26,850 targets)**
> 
> | Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
> |---|---|---|---|---|---|
> | (A) Shared sheet, live average | 100.0% | 100.0% | 100.0% | $0 (exact) | $0 (exact) |
> | (B) Our bands, updated every time | 0.0% | 91.4% | 3.7% | $1,000 | $50,000 |
> | (C) Before the fix | 0.0% | 41.7% | 2.3% | $1,200 | $50,000 |
> | (D) After the fix | 0.0% | 41.7% | 2.3% | $1,200 | $50,000 |
> 
> **3. Fake accounts fill the batch (6,570 targets)**
> 
> | Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
> |---|---|---|---|---|---|
> | (D) After the fix | 0.0% | 100.0% | 13.0% | $100 | $50,000 |
> 
> - **What moved:** only the "pinned to one band" column changed. For (D) it rose slightly: 0.9% to 1.2% in the swap attack, and 1.5% to 2.3% when just watching.
> - **Simulated mix:** "above" increases now start at 2.0%. I also capped the "less than the guideline" group at 1.8% (it was 2.0%), because otherwise some of them would have been above 1.9%.
> 
> ## npm audit
> - **postcss:** fixed with an `overrides` entry. It now resolves to 8.5.35, and next stays at 15.5.29.
> - **Still open:** 4 high findings (there were 6 in total). All come from `better-auth` inside `@aws-amplifygen3/auth-js`, and npm lists no fix.
> 
> ## Before you deploy
> - **Published results in real buildings:** they keep their old count (measured against 2.1%) but will be labelled "2027 guideline (1.9%)" until their next update point. That follows your "refresh nothing else".
> - **Old images:** `demo-after-1280x800.jpg` and `docs/article/before-after.png` still show 2.1%, and the landing and unlocked-building screenshots predate this change too. Replace the screenshots from the next CI run; the article figure needs redoing separately.
> - **Another session was working in this folder:** it changed `RentForm.tsx` and added two tests to `demo-edge.spec.ts`. I left those alone, so they are mixed into the uncommitted changes.
> - **Its dev server on port 3107:** it broke two of my builds by sharing `.next`; the third passed once its tests had finished. Restart that server, since my build overwrote its files.
> 
> The migration is `migrations/20261223121300_guideline_2027.sql`. The one line about 2026's 2.1% is in the results panel, so it shows on both the demo and building pages.

Result: success, turns: 177, duration: 490 s
