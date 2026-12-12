# Agent log: 02 backend schema, privacy rules and tests
Readable excerpt of a headless Claude Code run in this repository (Agent Toolkit for AWS, plugin `aws-core`, skill `aws-amplify`). Tool inputs are shortened; tool outputs are omitted.
- Session start. Plugins: aws-core, cc-plugin-agents-md, cc-plugin-telemetry, cc-plugin-privacy, cc-plugin-plugin-authoring. Amplify skills available: aws-core:aws-amplify
- **Skill invoked: `aws-core:aws-amplify`**
- Read: `docs/SPEC.md`
- Bash: `ls -la && git log --oneline | head && cat amplify.jsonc 2>/dev/null; cat package.json 2>/dev/null; ls migrations 2>/dev/null; ls /root/.claude/plugins/cache/agent-toolkit-for-aws/aws-core/1.4.0/skills`
- Bash: `ls -la /home/user/same-building`
- Glob: `{"pattern": "references/backend*", "path": "/root/.claude/plugins/cache/agent-toolkit-for-aws/aws-core/1.4.0/skills/aws-amplify"}`
- Bash: `cd /home/user/same-building; cat amplify.jsonc amplify.local.json package.json .gitignore README.md; ls migrations .secrets docs src src/*; git log --oneline`
- Read: `<aws-amplify skill>/references/backend-auth-policies.md`
- Read: `<aws-amplify skill>/references/backend-local-setup.md`
- Read: `<aws-amplify skill>/references/backend-local-run.md`
- Read: `<aws-amplify skill>/references/backend-migrations-create.md`
- Read: `<aws-amplify skill>/references/backend-migrations-seed-types.md`

> Reading the skill's references (grants/RLS, SDK, test users, lint) before writing migrations.
- Read: `<aws-amplify skill>/references/backend-auth-grants-rls.md`
- Read: `<aws-amplify skill>/references/backend-sdk-client.md`
- Read: `<aws-amplify skill>/references/backend-sdk-auth.md`
- Read: `<aws-amplify skill>/references/backend-auth-users.md`
- Grep: `{"pattern": "(Mailpit|requireEmailVerification|db lint)", "path": "<aws-amplify skill>/reference`
- Read: `<aws-amplify skill>/references/backend-database-local.md`

> Starting the local stack in the background while I design the migrations.
- Bash: `docker info --format '{{.ServerVersion}}' && aws --version && node --version`
- Bash: `aws --version`
- Bash: `ls /home/user/same-building/.claude; cat /home/user/same-building/.claude/*`
- Bash: `aws amplifygen3 local status`
- Bash: `aws amplifygen3 local run`
- Bash: `tail -c 3000 /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/b8bd7tsc6.output`

> The image pull got HTTP 429 from ECR Public; checking the skill's troubleshooting for `pull_failed` and retrying with the CA bundle you mentioned.
- Grep: `{"pattern": "(429|pull_failed|ca-bundle)", "path": "<aws-amplify skill>/references", "output_mod`
- Read: `<aws-amplify skill>/references/backend-troubleshooting-stack.md`
- Bash: `aws amplifygen3 local run --ca-bundle /root/.ccr/ca-bundle.crt`

> Meanwhile, writing the migrations.
- Write: `migrations/20261212120000_create_tables.sql`
- Bash: `cat /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/boq97r7ln.output | tail -c 3000`
- Bash: `docker images; docker ps -a`
- Bash: `timeout 300 aws amplifygen3 local run --ca-bundle /root/.ccr/ca-bundle.crt --debug 2>&1 | grep -iE "429|ecr|retry|token|pull|error|warn" | head -40`
- Bash: `sleep 240 && aws amplifygen3 local run --ca-bundle /root/.ccr/ca-bundle.crt`
- Write: `migrations/20261212120100_create_functions.sql`
- Edit: `migrations/20261212120100_create_functions.sql`
- Edit: `migrations/20261212120100_create_functions.sql`
- Write: `migrations/20261212120200_seed_demo_building.sql`
- Bash: `cat /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bzrr2gh2v.output | tail -c 3000`

> Writing the test script while the retry waits.
- Bash: `node --version; ls /home/user/same-building/node_modules/@aws-amplifygen3/; cat /home/user/same-building/node_modules/@aws-amplifygen3/backend-client-js/package.json | head -40`
- Write: `tests/privacy.test.mjs`
- Edit: `tests/privacy.test.mjs`
- Bash: `cat /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bzrr2gh2v.output | tail -c 4000`
- ToolSearch: `{"query": "select:Monitor"}`
- Bash: `f=/tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bzrr2gh2v.output; until grep -qE '"ok": false|Ready|ready|migration_failed|localhost:3000' "$f"; do sleep 2; done; t`
- Bash: `until grep -qE '"ok": false|Ready|migration_failed|localhost:3000' /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bzrr2gh2v.output; do sleep 2; done; tail -c 3000 /t`

> Migrations and the test script are written. I'm waiting for the delayed stack start. Meanwhile I'm adding an npm script and starting docs/BACKEND.md.
- Edit: `package.json`
- Bash: `tail -c 2000 /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bzrr2gh2v.output; docker ps`
- Bash: `until [ -s /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bzrr2gh2v.output ]; do sleep 2; done; sleep 1; cat /tmp/claude-0/-home-user-same-building/7f52854e-8694-481`

> Still 429 after a 4-minute wait. Checking whether it comes from ECR or from the egress proxy.
- Read: `/root/.ccr/README.md`
- Bash: `curl -sS -o /dev/null -w '%{http_code}\n' -D - https://public.ecr.aws/token/?scope=repository:k2e6k2x7/local:pull 2>&1 | head -20`
- Bash: `T=$(curl -s 'https://public.ecr.aws/token/?scope=repository:k2e6k2x7/local:pull' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])'); curl -sS -o /dev/null -D - -H "Authorization: Bea`
- Bash: `sleep 540 && aws amplifygen3 local run --ca-bundle /root/.ccr/ca-bundle.crt`
- Write: `docs/BACKEND.md`
- Bash: `until grep -qE '"ok": false|ready|Ready|exited' /tmp/claude-0/-home-user-same-building/7f52854e-8694-4818-9c94-6bcd1c23ab43/tasks/bklb5vmwe.output 2>/dev/null; do sleep 3; done; cat /tmp/claude-0/-hom`

> The final attempt also failed with the same 429, so I'm stopping the retries as the skill directs. I'll syntax-check what I can without the stack.
- Bash: `node --check tests/privacy.test.mjs && echo "test file: syntax OK"; which psql postgres pg_ctl 2>/dev/null; git status --short`
- Edit: `docs/BACKEND.md`

> I've written the migrations, the test script and docs/BACKEND.md, but none of it has run yet. The local stack never started, so the migrations aren't applied, `db lint` hasn't run, and there is no test output to show you.
> 
> ## Why the stack didn't start
> `aws amplifygen3 local run` failed 5 times over about 20 minutes, the last 4 with `--ca-bundle /root/.ccr/ca-bundle.crt`. Each failure was `pull_failed` or `registry_unavailable`: ECR Public answered **HTTP 429** when the CLI read the image's manifest and signatures. It isn't a TLS problem, since an ECR Public token request through the proxy returned 200. It looks like anonymous rate limiting on this sandbox's shared egress IP. Only the test file's syntax was checked (`node --check` passes); the SQL has never been executed, so expect to fix a few things on the first run.
> 
> ## What was written
> - **`migrations/20261212120000_create_tables.sql`**: the five tables with RLS on every one.
>   - `submissions` has no user id or timestamp, a random uuid key, and no grant or policy at all.
>   - Memberships are readable only as your own row. Buildings and summaries are readable by members only, and column grants hide `invite_code_hash` and `created_by`.
>   - `settings` holds `guideline_pct = 2.1` and is readable by anyone.
> - **`migrations/20261212120100_create_functions.sql`**: the six functions follow the skill's pattern.
>   - The work happens in `private` schema definer functions with `search_path=''` and an `auth.uid()` check. Thin wrappers in `public` make them callable from the client.
>   - `execute` goes only to `authenticated`, except `demo_preview`, which `anon` can also call.
>   - Snapshots are recomputed only at 5, 8, 12, 16, 20, then every +5, and are deleted if the count drops below k. Medians and quartiles always return a real band; min and max are never exposed.
>   - `demo_preview` is read-only, so the database refuses any write inside it.
> - **`migrations/20261212120200_seed_demo_building.sql`**: "88 Cedar Row, Toronto" with 4 synthetic submissions. It's a migration rather than `seed.sql` because the deployed landing page needs it, and the skill says deploys never run `seed.sql`.
> - **`tests/privacy.test.mjs`** (`npm run test:privacy`): 20 tests covering everything you listed, plus the over-declared-units flag, an outsider, a misused withdraw code and re-locking below k. It creates 9 local test users with `local backend user create --email-verified`, signs them in with the client SDK, and at the end deletes its test building by key and deletes the users.
> - **`docs/BACKEND.md`**: schema, functions, the threat model with corrections, how to run the tests, and a note that none of this has run yet.
> 
> ## Where I went beyond the brief
> 1. **`submissions.above_guideline` (boolean):** I added this column. A whole-point band can't tell you whether an increase is above 2.1%, because band 2 covers 2.00–2.99%. So it's decided once from the exact value at submit time.
> 2. **`summaries.exceeds_declared_units`:** I added this as the flag you asked for.
> 3. **Withdrawing doesn't reset `has_submitted`:** the submission isn't linked to an account, so withdrawing doesn't let that member submit again.
> 4. **Threat model corrections:**
>    - Exact rents travel in the request body even though they're never stored.
>    - Email verification is off by default, so turn it on before launch.
>    - A withdrawn value stays in the published snapshot until the count next hits a threshold, or until it drops below k and the snapshot is deleted.
>    - Members can see the live submission count.
> 
> ## Next steps (once ECR stops returning 429)
> ```bash
> aws amplifygen3 local run --ca-bundle /root/.ccr/ca-bundle.crt   # applies the 3 migrations
> aws amplifygen3 local db lint --schema public,private --level warning
> npm run test:privacy
> ```
> I'd expect two lint warnings that are deliberate: `no_api_grant` on `submissions` and `permissive_rls_policy` on `settings`.
> 
> Nothing was deployed and no cloud commands were run. Nothing is committed yet; the changes are the three migrations, the test file, docs/BACKEND.md and the `test:privacy` script in `package.json`.

Result: success, turns: 56, duration: 984 s
