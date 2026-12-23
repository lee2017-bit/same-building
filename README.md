# Same Building

> Compare your rent increase with your building — without anyone seeing yours.

Same Building is a small web app for **Toronto tenants who got a rent increase notice (Ontario form N1)** and want to know: *is everyone here getting this, or just me?*

Neighbours join their building with a private invite link and each enter their current rent and new rent once. Nobody — not neighbours, not other users — can see anyone's numbers. When **5** neighbours have shared, everyone in the building sees the same picture: the middle rent band, the spread of increases (as bands), and how many units are above Ontario's guideline.

**Live:** https://same-building.amplify.app — try the demo building, no sign-in.

There is a **demo building** (fictional "88 Cedar Row, Toronto", labelled *Sample data*) that anyone can try without signing in. Nothing typed there is stored.

## Measured: existing way vs Same Building

An attacker sees every published result, knows who joined since the last one, withdraws their own numbers and waits for the next neighbour to share. What can they be certain of about that newcomer? (**Simulated data**: 1,000 fictional buildings, 5,323 targeted newcomers.)

| | Exact rent recovered | Above-guideline status revealed | Increase pinned to one band |
|---|---|---|---|
| Shared sheet with a live average (existing way) | 100.0% | 100.0% | 100.0% |
| Our bands, updated after every submission | 0.0% | 100.0% | 4.9% |
| Same Building before the fix | 0.0% | 100.0% | 6.3% |
| **Same Building now** | **0.0%** | **34.9%** | **1.2%** |

It is not zero: the count above the guideline is exact, so a group of newcomers who are all alike gives itself away. Without any withdrawal, that reveals the status of 41.7% of neighbours. An attacker who fills a batch with fake accounts still learns the one real newcomer's status every time. Method, assumptions and limits: [`docs/PRIVACY_EVAL.md`](docs/PRIVACY_EVAL.md). Rerun: `npm run eval:privacy`.

## Why

- Neighbours won't post their rent in a group chat. Rent is private.
- Rent sites show city-wide *asking* rents for new listings, not what sitting tenants in *this* building are being charged.
- Ontario's 2027 rent increase guideline is **1.9%**, for increases that take effect in 2027 ([Ontario government](https://www.ontario.ca/page/residential-rent-increases)). Units first occupied after November 15, 2018 are exempt from the guideline, and landlords can apply to the Landlord and Tenant Board for an above-guideline increase that affects tenants in a building together. Knowing that "3 of 5 units here got more than 1.9%" is a reason to compare notices, check exemptions, or talk to a tenant clinic.

Same Building is not legal advice.

## Screenshots

| Landing | Demo, after your window lights up |
|---|---|
| ![Landing](docs/screenshots/landing-1280x800.jpg) | ![Demo after](docs/screenshots/demo-after-1280x800.jpg) |

| Demo on a phone | A real building after 5 neighbours shared |
|---|---|
| ![Demo on a phone](docs/screenshots/demo-before-390x844.jpg) | ![Building unlocked](docs/screenshots/building-unlocked-390x844.jpg) |

Screenshots are taken by the end-to-end tests in CI (fictional data, test accounts).

## Architecture

![A number goes in, only a group answer comes out](docs/article/architecture.png)

| Part | What it is |
|---|---|
| Frontend | Next.js 15 App Router (`src/app`), Tailwind CSS 4, fonts via `next/font`. All data access is client-side through `@aws-amplifygen3/backend-client-js`, with the backend URL and publishable key inlined at build time (`next.config.ts`). |
| Hosting | AWS Amplify Gen 3 (`amplify.jsonc`, built with `@aws-amplifygen3/adapter-nextjs`), deployed from GitHub: `main` → production (https://same-building.amplify.app), other branches → preview. Region ap-southeast-2, Amplify Basic plan ($0). |
| Backend | Amplify Gen 3 backend: managed Postgres, sign-in (email + password, Better Auth), and the Data API (PostgREST-compatible) with row level security. Schema, policies and functions are in `migrations/`; see [`docs/BACKEND.md`](docs/BACKEND.md). |
| Notice reader | `src/app/api/read-notice/route.ts`: reads a photo of an N1 notice with Amazon Bedrock (Nova Lite, multimodal) through the Amplify Gen 3 `bedrock` integration, using the AI SDK's Bedrock provider (Converse API). The image stays in memory and is never stored; requests are rate-limited per IP; without Bedrock configured it answers `503` and the UI falls back to typing the numbers. |

Pages: `/` (landing), `/demo`, `/signin`, `/buildings` (my buildings), `/buildings/new`, `/join/[code]`, `/b/[id]` (building), `/privacy`.

### Turning on the notice reader (when deployed)

The route reads `BEDROCK_REGION` and `BEDROCK_MODEL_ID` (set by an integration created with `--arn`) or `AI_MODEL_ID` (set by you), as described in the `aws-amplify` skill's `integration-aws.md`. For example:

```bash
# The deployed app runs in ap-southeast-2 (Sydney), so Nova Lite is pinned through its APAC inference profile:
aws amplifygen3 integration connect bedrock --name notice_ai --app same-building --env preview --env production \
  --arn arn:aws:bedrock:ap-southeast-2:<account>:inference-profile/apac.amazon.nova-lite-v1:0
```

Every deployment URL is public unless access control gates it, and the route can be called by anyone with the URL (billed to the account). It is rate-limited per IP in memory, per server instance, which is a speed bump rather than a hard limit.

## Privacy design (summary)

Full details and the honest threat model: the in-app [`/privacy`](src/app/privacy/page.tsx) page and [`docs/BACKEND.md`](docs/BACKEND.md).

- **Bands, not values.** Only a $100 rent band, a whole-point increase band, an "above the guideline" flag and bedrooms are stored. Exact numbers are never stored (they do pass through the request that submits them).
- **No link to people.** Submissions have no user id, no timestamp column and random ids. Nobody can read the submissions table through the Data API; writes and summaries go through database functions that check membership.
- **k = 5, batched updates.** The summary is hidden until 5 submissions, then only recomputed at 5, 8, 12, 16, 20, 25…, and each of those points publishes once per building, so withdrawing and waiting for one newcomer doesn't trigger a new result. No minimum or maximum is ever shown.
- **One-time codes.** Invite and withdraw codes are shown once; only their SHA-256 hashes are stored.
- **Photos are not kept.** The notice photo is processed in memory by the server route and discarded.
- **Limits, stated plainly.** This is not end-to-end encryption: the operator could read banded values in bulk and might correlate rows by insert order with database logs. Several email addresses still mean several submissions (the app flags when submissions exceed the declared unit count). Email verification is **on** (`"requireEmailVerification": true` in `amplify.jsonc`), so each account needs a real inbox.

## Run it locally

Needs Node 22.12+, Docker, and the AWS CLI v2 with `amplifygen3` (no AWS credentials needed for the local stack).

```bash
npm ci
aws amplifygen3 local run      # starts the local backend, applies migrations/, starts `next dev` on :3000
```

Open the URL it prints (http://localhost:3000). Sign-up emails, if verification is turned on, go to the local Mailpit inbox (`aws amplifygen3 local status` shows its URL).

### Tests

```bash
npm run lint
npm run test:unit                  # pure helpers and the evaluation's rules, no backend
npm run eval:privacy               # simulated attacks, no backend; rewrites docs/PRIVACY_EVAL.md
npm run test:privacy               # RLS / batching / privacy rules, against the local stack
npx playwright install chromium
npm run test:e2e                   # against the dev server `local run` started (E2E_BASE_URL, default http://localhost:3000)
npm run build
```

The privacy and end-to-end tests create throwaway verified users with `aws amplifygen3 local backend user create --email-verified` and delete them (and their test building) afterwards. The end-to-end tests cover the demo unlocking, and five users creating/joining a building through the invite link, submitting through the UI, and the building unlocking at 5. Screenshots go to `e2e-screenshots/`.

CI (`.github/workflows/test.yml`) runs all of the above on GitHub Actions with the local stack.

`npm run sample-notice` regenerates `public/sample-n1.png`, a fictional notice (made-up names and address, marked SAMPLE) used by the demo.

## How it was built

Built with [Claude Code](https://claude.com/claude-code) and the Agent Toolkit for AWS (`aws-core` plugin, `aws-amplify` skill), which supplied the Amplify Gen 3 patterns used here: the local stack, migrations with grants and RLS, the "public counts over private rows" definer-function pattern, the client SDK and sign-in flow, and the Bedrock integration. Readable excerpts of the agent sessions are in [`docs/agent-logs/`](docs/agent-logs/).

- The plugin is enabled for this repository in [`.claude/settings.json`](.claude/settings.json) (`aws-core@agent-toolkit-for-aws`), installed from the toolkit's own marketplace (`aws/agent-toolkit-for-aws`).
- Each build step was a Claude Code run in this repository that invoked the `aws-core:aws-amplify` skill: 01 scaffold, 02 backend and privacy tests, 03 frontend and notice reader, 04 fixes after a review of the live site, 05 privacy evaluation and the swap-attack fix.
- The product spec and threat model ([`docs/SPEC.md`](docs/SPEC.md)) were written first, also with Claude Code. The author chose the problem and approved the design; Claude Code wrote the code, tests and docs; AI reviewers tested the live site in a headless browser.

## Operations and cost

- [`ops/`](ops/README.md): a GitHub Actions workflow with a short-lived OIDC role (no stored AWS keys) checks the app daily and resumes the backend if the free plan pauses it after a quiet week.
- Measured in December 2026: Amplify Basic plan $0 (backend used 1.79 of 100 free capacity hours this month); Amazon Bedrock Nova Lite is billed per notice read, a fraction of a cent each.

## License

[MIT](LICENSE)
