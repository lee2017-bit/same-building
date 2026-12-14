# ops

`.github/workflows/ops.yml` runs read-mostly operations on the deployed app with short-lived
credentials from GitHub's OIDC token. The IAM role (`same-building-github-ops`) trusts only
this repository's `main` branch and can only use Amplify Gen 3 (no deletes) and read its logs.

- Daily: checks the backend, resumes it if the free plan paused it, and makes one
  `demo_preview` call per environment so the backend counts as used.
- On demand: write one task (`status`, `deployments`, `resume`, `logs`, `deploy-production`)
  into `ops/request.txt` and push to `main`, or run the workflow by hand.
