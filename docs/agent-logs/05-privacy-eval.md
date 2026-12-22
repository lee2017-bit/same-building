# Agent log: 05 privacy evaluation and swap-attack fix
Readable excerpt of a headless Claude Code run in this repository (Agent Toolkit for AWS, plugin `aws-core`, skill `aws-amplify`). Tool inputs are shortened; tool outputs are omitted.
- Session start. Plugins: aws-core, cc-plugin-agents-md, cc-plugin-telemetry, cc-plugin-privacy, cc-plugin-plugin-authoring, cc-plugin-flag-gate, cc-plugin-flag. Amplify skills available: aws-core:aws-amplify
- **Skill invoked: `aws-core:aws-amplify`**
- Bash: `cd <repo>; git status --short; git log --oneline | head -5; git ls-files | grep -v -E 'png|svg|ico' | head -150; cat package.json; cat docs/SPEC.md docs/BACKEND.md`
- Bash: `cd <repo>; for f in migrations/*.sql; do echo "=== $f"; cat $f; done`
- Bash: `cd <repo>; cat src/lib/demoSample.ts; echo =======; cat tests/privacy.test.mjs`
- Bash: `cd <repo>; cat migrations/20261212120000_create_tables.sql migrations/20261212120200_seed_demo_building.sql`
- Bash: `cd <repo>; cat migrations/20261212120100_create_functions.sql`
- Bash: `cd <repo>; cat README.md src/app/privacy/page.tsx src/lib/format.ts tests/unit/demoSample.test.mjs`
- Bash: `cd <repo>; cat .github/workflows/test.yml scripts/make-sample-notice.mjs tsconfig.json eslint.config.mjs; ls node_modules | wc -l; node -v; grep -rniE "next_update_at|batch|threshold`
- Bash: `cd <aws-amplify skill>/references; cat backend-migrations-applied.md backend-migrations-create.md; grep -n -i -A25 "count" backend-auth-`
- Read: `<agent session file>`
- Read: `<aws-amplify skill>/references/backend-migrations-applied.md`
- Read: `<aws-amplify skill>/references/backend-auth-policies.md`
- Read: `src/app/b/[id]/BuildingClient.tsx`
- Bash: `cd <repo>; cat src/components/ResultsPanel.tsx src/lib/types.ts; ls docs/agent-logs; which psql postgres pg_ctl docker; ls /usr/lib/postgresql`

> The inputs are clear. Next I'll check the remaining UI, the skill's sign-in limits (the tests need more users), and whether a real Postgres is available to run the SQL.
- Bash: `cd <repo>; cat src/components/ResultsPanel.tsx src/lib/types.ts`
- Grep: `{"pattern": "429|rate.?limit", "path": "<aws-amplify skill>/references", "glob": "backend-*.md",`
- Read: `<aws-amplify skill>/references/backend-migrations-create.md`
- Bash: `mkdir -p <scratch>/pg && cd <scratch>/pg && npm init -y >/dev/null && npm i --ignore-scripts @electric-sql/pglite 2>&1 | tail -5`

> Installing a throwaway Postgres wasn't approved, so the SQL will only be executed by CI. I'll say so in the summary and won't work around it.
- Bash: `which psql postgres docker aws`
- Read: `<aws-amplify skill>/references/backend-troubleshooting-auth.md`
- Bash: `cat <repo>/tests/e2e/building.spec.ts`

> Only the `psql` client is here, with no Postgres server. Writing the migration now.
- Bash: `cd <repo>
cat > migrations/20261222120000_publish_high_water_mark.sql <<'EOF'
-- Fix the "swap attack" on published snapshots.
--
-- Before: refresh_summary republished every time th`

> The shell refused such a long heredoc, so I'll write the files with the Write tool.
- Write: `migrations/20261222120000_publish_high_water_mark.sql`
- Write: `scripts/lib/privacyRules.mjs`
- Write: `scripts/lib/attacker.mjs`
- Write: `scripts/privacy-eval.mjs`
- Bash: `cd <repo>; time node scripts/privacy-eval.mjs --seed 1; for s in 2 3; do node scripts/privacy-eval.mjs --seed $s --out <scratch>/e$s.md | grep '^|'; don`
- Bash: `time node scripts/privacy-eval.mjs --seed 1`
- Bash: `node scripts/privacy-eval.mjs --seed 2 --out <scratch>/e2.md`
- Write: `tests/unit/privacyRules.test.mjs`
- Write: `<scratch>/edit.mjs`
- Bash: `node <scratch>/edit.mjs && cd <repo> && node --check tests/privacy.test.mjs && npm run test:unit`
- Read: `docs/PRIVACY_EVAL.md`

> Unit tests pass, including the brute-force check of the attacker. Now the docs.
- Write: `<scratch>/docs.mjs`
- Bash: `node <scratch>/docs.mjs && cd <repo> && npm run lint && npm run build && npm run eval:privacy && git status --short && git diff --stat`
- Bash: `git diff docs/BACKEND.md src package.json`

> The swap attack is fixed in a new migration, and the evaluation shows what the fix buys and what still leaks. Lint, build, all 31 unit tests and `eval:privacy` pass here. **The migration's SQL and the new privacy tests haven't run yet**: they need the local stack, so CI will be their first real run. Nothing was committed or deployed.
> 
> ## Results
> All data is simulated: 1,000 fictional buildings, seed 1. "Revealed" means certain, not guessed.
> 
> **Swap attack** (5,323 targeted newcomers)
> 
> | Method | Exact rent recovered | Above-guideline status revealed | Increase band pinned to one | Narrowest rent interval | Median rent interval |
> |---|---|---|---|---|---|
> | (A) Shared sheet, live average (existing way) | 100.0% | 100.0% | 100.0% | $0 (exact) | $0 (exact) |
> | (B) Our bands, updated after every submission | 0.0% | 100.0% | 7.1% | $1,000 | $50,000 |
> | (C) Same Building before the fix | 0.0% | 100.0% | 8.9% | $1,000 | $50,000 |
> | (D) Same Building after the fix | 0.0% | 34.9% | 0.9% | $47,500 | $50,000 |
> 
> A $50,000 interval means the attacker learned nothing about the rent.
> 
> **What still leaks after the fix**
> - **Everyone in a batch is alike:** the count above the guideline is exact, so it gives away the whole batch. With nobody withdrawing, that reveals the status of 41.7% of neighbours, the same before and after the fix.
> - **Fake accounts:** if they fill the rest of a batch, the one real newcomer's status is revealed 100% of the time.
> - **Stronger attackers:** the attacker here compares two consecutive results, so one using the full history could learn a bit more.
> 
> These limits are in `docs/PRIVACY_EVAL.md`, and the README and `/privacy` page cover the first two.
> 
> ## What changed
> - **Migration** (`20261222120000_publish_high_water_mark.sql`): each threshold now publishes at most once per building. Members can't read the new `published_n` column.
> - **Existing buildings:** their mark is set from how many members ever submitted. If someone has withdrawn, the next update may come later than strictly needed, never earlier.
> - **Privacy tests:** they now cover the swap at 8, the swap at 5, and the normal 5 → 8 → 12 path.
> - **Evaluation:** the script reuses the `demoSample.ts` logic. Unit tests check its rules against the SQL text, seed data and privacy-test fixtures, and its attacker against brute force.
> - **Docs:** `docs/BACKEND.md`, the `/privacy` page and the README are updated.
> 
> **One addition you didn't ask for:** a building that locks again now reopens at 8, so "unlocks at 5" would have been wrong on screen. `get_summary` now returns `next_update_at` while locked, and the building page shows that number. I also softened the building page's claim that nobody's number can be worked out from a change.

Result: success, turns: 38, duration: 444 s
