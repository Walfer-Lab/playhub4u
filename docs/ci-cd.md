# CI/CD and production safety

This repository deploys to Vercel at **https://playhub4u.win**. The pipeline is
designed so that a bad build or a bad runtime deploy cannot take the site down.

## How it works

```
Pull request
    │
    ▼
┌──────────────────────────────┐
│ CI                           │  lint → typecheck → production build
│ .github/workflows/ci.yml     │  must pass before merge
└──────────────────────────────┘
    │ merge to main
    ▼
┌──────────────────────────────┐
│ Production build             │  Vercel Git integration (preferred) or
│ deploy.yml / Vercel          │  .github/workflows/deploy.yml (fallback).
│                              │  The live domain only switches when the
└──────────────────────────────┘  build is Ready and promoted.
    │
    ▼
┌──────────────────────────────┐
│ Production verification      │  waits for the new commit to be live,
│ production-verify.yml        │  then smoke tests it. If unhealthy,
└──────────────────────────────┘  rolls back to a previous commit.
    │
    ▼
┌──────────────────────────────┐
│ Health monitor               │  every 30 minutes, independent of deploys.
│ production-health.yml        │  Fails loudly on outages or maintenance locks.
└──────────────────────────────┘
```

Additional workflows:

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `ci.yml` | PR, push to `main`, manual | Lint, typecheck, build |
| `deploy.yml` | CI success on `main`, manual | Vercel deploy fallback; skips when production already serves the commit |
| `production-verify.yml` | CI result on `main`, manual | Wait for deploy, smoke test, auto-rollback |
| `preview-smoke.yml` | Vercel preview deployment status | Smoke test PR previews |
| `production-health.yml` | Every 30 minutes, manual | Uptime / DB / support / admin checks |
| `recovery.yml` | Manual | Roll back or promote a deployment |
| `deploy-production.yml` | Manual | Force-deploy the current `main` tip |

The smoke test is `scripts/smoke-test.mjs`. It checks:

- `GET /api/health` → app up, database up, correct commit, maintenance off
- `GET /` → 200 and not redirected to `/maintenance`
- `GET /support` → 200
- `GET /api/support/chat` → 401 when unauthenticated
- `GET /api/admin/auth` → `configured: true`

After an automatic rollback, the workflow re-runs the smoke test in minimal mode
(`SMOKE_MINIMAL=1`). It only requires the home page to be reachable and the
health endpoint to be healthy if it exists, because the restored deployment may
predate newer routes such as `/support` or `/api/health`.

### Why this is safe

- **Vercel builds are atomic.** A failed build never replaces the live
  deployment. The old deployment keeps serving traffic.
- **Verification is commit-pinned.** The workflow only rolls back when the
  expected commit is actually live. If the site is served by another Vercel
  project or branch, it reports “deployment not detected” and **does not roll
  back** — so it cannot break an unrelated deployment.
- **A failed CI run is still checked.** Vercel deploys `main` independently of
  GitHub Actions. If CI fails but the commit still reaches production,
  production verification runs and can roll back. If the commit never reaches
  production, the verification workflow is a no-op instead of a false alarm.
- **Rollback is instant.** Vercel Instant Rollback points the domain back to the
  previous production deployment.
- **Rollback never targets the same commit.** The same SHA can exist as more
  than one Vercel deployment (for example if two deploy paths both publish it).
  `scripts/vercel-production.mjs` skips every deployment of the failing commit
  and only rolls back to a genuinely different, earlier commit.
- **Deploys pause after a rollback.** Vercel turns off automatic production
  assignment after Instant Rollback. This is intentional: a human must confirm
  the fix before new pushes go live again. Use the **Recovery** workflow with
  `promote` to resume.

## Choose one deploy path

Both paths are supported, but use only one of them in production so each commit
produces a single production deployment.

| Path | How | Use when |
| --- | --- | --- |
| **Vercel Git integration** (recommended) | Vercel builds `main` on push | Normal operation |
| **`deploy.yml`** | GitHub Actions builds with the Vercel CLI after CI passes | Vercel's Git integration is unavailable or misconfigured |

`deploy.yml` is safe to leave enabled: before deploying, it polls production for
the expected commit for 90 seconds. If the Vercel Git integration already
promoted the commit, the job reports “already live” and skips the deploy.

To use only the Actions path, disable automatic production deployments for the
production branch in **Vercel → Project → Settings → Git → Ignored Build Step**
(or set the production branch to a branch that is never pushed). Previews and
PR previews can stay enabled.

To use only the Vercel Git path, no action is needed — `deploy.yml` turns into a
no-op once Vercel has promoted the commit.

## One-time setup

### 1. Confirm the Vercel project mapping

In **Vercel → Project → Settings → Git**:

- Connected repository: `Walfer-Lab/playhub4u`
- Production branch: `main`
- Framework preset: Next.js
- Build command: `npm run build`
- Install command: `npm ci`
- Output directory: leave empty (Next.js default)

If the project points at a fork or another branch, pushes will create previews
(or nothing) instead of updating `playhub4u.win`. This is the most common cause
of a stale production site.

Also enable **Settings → Environment Variables → Automatically expose System
Environment Variables** (the “Enable access to System Environment Variables”
checkbox). The pipeline uses `VERCEL_GIT_COMMIT_SHA` to confirm that the exact
commit it verified is the one serving traffic. Without it, `/api/health` reports
`commit: null` and production verification stops with “deployment not detected”
instead of guessing.

### 2. Set production environment variables in Vercel

Add these for **Production** (and **Preview** if previews should work):

| Variable | Notes |
| --- | --- |
| `MONGODB_URI` | Atlas connection string |
| `MONGODB_DB` | `playhub4u` |
| `AUTH_SECRET` | At least 24 random characters |
| `DATA_ENCRYPTION_KEY` | At least 24 random characters |
| `ADMIN_SECRET` | At least 16 random characters; this is the real admin key |
| `MAINTENANCE_MODE` | Must be `false` for the public site |
| `SMTP_HOST` | `smtp.gmail.com` for Gmail |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | Sender mailbox |
| `SMTP_PASS` | App password |
| `SMTP_FROM` | Sender display address |

Never commit `.env.local`; Vercel environment variables are separate.

### 3. Allow Vercel to reach MongoDB Atlas

In **Atlas → Network Access**, allow Vercel. Vercel uses dynamic IPs, so the
usual setting is `0.0.0.0/0` (or a Private Endpoint on higher tiers). Without
this, the health check reports `db: down` and login/support fail in production.

### 4. Add GitHub secrets for automatic rollback

In **GitHub → Repository → Settings → Secrets and variables → Actions**, add:

| Secret | Where to find it |
| --- | --- |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens → Create |
| `VERCEL_ORG_ID` | Vercel → Project → Settings → General → Project ID / Team ID, or `.vercel/project.json` after `vercel link` |
| `VERCEL_PROJECT_ID` | Same place as the project ID |

Optional:

| Secret | Purpose |
| --- | --- |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Lets preview smoke tests reach deployments protected by Vercel Authentication |

The token must have access to the project’s team. Without these secrets, the
pipeline still runs CI and production smoke tests, but **automatic rollback is
skipped** (the workflow says so explicitly).

The workflows use a GitHub Environment named `production` to scope these
secrets. **Do not add required reviewers to that environment**, because
production verification must run automatically after a deploy. Human review
belongs on the pull request, enforced by branch protection.

### 5. Optional repository variables

In **Settings → Secrets and variables → Actions → Variables**:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PRODUCTION_URL` | `https://playhub4u.win` | Base URL used by smoke tests |
| `SMOKE_ALLOW_MAINTENANCE` | `0` | Set to `1` during planned maintenance so the monitor does not fail |

### 6. Protect `main`

In **GitHub → Settings → Branches → Add branch protection rule** for `main`:

- Require a pull request before merging
- Require approvals (1 is enough for a small team)
- Require status checks to pass before merging
- Select the **CI / Lint, typecheck, build** check
- Require branches to be up to date before merging
- Do not allow force pushes

This ensures no change reaches `main` without passing lint, typecheck, and a
production build.

Without branch protection, someone can still push directly to `main`, and
Vercel will deploy that commit even if CI fails. Production verification will
catch and roll back an unhealthy deploy, but it cannot replace the merge gate.

## Day-to-day flow

1. Open a PR. `ci.yml` runs lint, typecheck, and build.
2. Vercel creates a preview deployment and comments the URL on the PR.
3. `preview-smoke.yml` tests the preview (when Vercel creates a GitHub
   Deployment).
4. Reviewers click the preview URL, test the feature, and merge when happy.
5. The Vercel Git integration builds and promotes `main`. If it is not
   configured, `deploy.yml` builds and promotes `main` after CI passes instead.
6. `production-verify.yml` waits for the new commit, smoke tests production, and
   rolls back automatically if needed.

If the team does not want a change, close the PR and delete the branch. `main`
is untouched and production is unaffected.

## Manual production deploy (fallback)

Use **Actions → Manual production deploy** only when Vercel’s Git integration is
misconfigured, or when you intentionally need to force the current `main` tip
live. It:

1. Refuses to run unless the selected commit is the current tip of `main`.
2. Refuses to run without `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and
   `VERCEL_PROJECT_ID`.
3. Builds and deploys through the Vercel CLI (`vercel deploy --prod`).
4. Waits for the new commit, smoke tests it, and rolls back automatically if it
   is unhealthy.

This is a recovery path, not the normal release path. Normal releases should go
through a PR → Vercel preview → merge → Vercel Git integration, so CI and review
gates always apply.

## Rollback runbook

### Automatic

No action needed. If production smoke tests fail after a deploy,
`scripts/vercel-production.mjs` resolves the exact previous production
deployment through the Vercel REST API, rolls back to it, waits for the alias
job to finish, verifies the site is reachable, and fails the workflow with a
clear summary.

### Manual (dashboard)

1. Vercel → Project → Deployments.
2. Find the last known-good production deployment.
3. **Instant Rollback** (or **Promote to Production** for a specific one).
4. Confirm `https://playhub4u.win/api/health` reports the expected commit.

### Manual (GitHub Actions)

Run **Actions → Recovery → Run workflow**:

- `action: rollback` — roll back to the previous production deployment. Optionally
  set `deployment` to a specific deployment URL/ID.
- `action: promote` with a deployment URL/ID — promote a known-good deployment
  and re-enable automatic production deployments.
- `confirm: RECOVER` — required.

### Resume automatic deploys after a rollback

A rollback pauses automatic production assignment. When the fix is verified:

1. Run **Recovery** with `action: promote` and the deployment you want live, or
2. In Vercel, open the production tile → **Manage** → promote a deployment.

Then the next push to `main` will deploy normally again.

## Verify manually

```powershell
# Full production smoke test
$env:SMOKE_BASE_URL = "https://playhub4u.win"
node scripts/smoke-test.mjs

# Wait for a specific commit, then test it
$env:EXPECTED_SHA = "<full-git-sha>"
$env:WAIT_SECONDS = "900"
node scripts/smoke-test.mjs --wait
node scripts/smoke-test.mjs

# Local
$env:SMOKE_BASE_URL = "http://localhost:3000"
node scripts/smoke-test.mjs
```

`node scripts/smoke-test.mjs --wait` exits with code `2` when the deployment was
not detected. The production workflow treats that as “do not roll back”.

## Troubleshooting

### `production /support` returns 404

The live deployment predates the feature. Check that Vercel deployed the latest
`main` commit. If `production-verify.yml` reports “deployment not detected”,
fix the Vercel Git mapping (step 1) and re-run the workflow.

You can inspect the live deployment identity directly:

```powershell
Invoke-RestMethod https://playhub4u.win/api/health | ConvertTo-Json
```

It returns `commit`, `branch`, `repository`, `environment`, and
`deploymentId`. If `commit` is `null`, system environment variables are not
exposed in Vercel.

### Admin key is rejected in production

The production `ADMIN_SECRET` is the value in Vercel, not `.env.local`. Check
that it is set for the correct environment, then redeploy. Environment changes
do not apply to an existing deployment until it is rebuilt.

### Health check says `db: down`

- Confirm `MONGODB_URI` and `MONGODB_DB` in Vercel.
- Confirm Atlas Network Access allows Vercel.
- Confirm the Atlas cluster is running.

### Health check says `maintenance: true`

`MAINTENANCE_MODE` is not set to `false` in the deployed environment. Set it to
`false` and redeploy. The health endpoint stays reachable during maintenance on
purpose, so monitors can report the real state.

### Rollback failed

- Confirm `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
- On the Hobby plan, Vercel can only roll back to the immediately previous
  production deployment.
- If a rollback or promotion is already in progress, Vercel returns `409`.
  Wait a few minutes and retry.

### Preview smoke test fails with 401

Vercel Deployment Protection is blocking the runner. Create a protection bypass
secret and add it as `VERCEL_AUTOMATION_BYPASS_SECRET`.
