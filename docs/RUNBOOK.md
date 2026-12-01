# Operations runbook: rollback, recovery and incidents

> Draft for the pilot. The procedures that depend on providers (Neon restore, Vercel rollback) follow those providers' documented features and **have not been rehearsed**. Rehearse each one on staging before launch and record the date here.

## Quick reference

| Situation | First action |
|---|---|
| Bad app release, data fine | Roll back the deployment (§1) |
| Bad migration | Stop rollout; forward-fix or restore a Neon branch (§2) |
| A feature is misbehaving or being abused | Turn its flag off and redeploy (§3) |
| Need to stop all community access now | `LAUNCH_ELIGIBILITY_APPROVED=false` and redeploy (§3) |
| One account is causing harm | Suspend it from `/admin` (revokes sessions immediately) |
| Secret leaked | Rotate it (§4) |
| Possible data breach | §5, and contact the owner/legal immediately |

## 1. Application rollback

- **Vercel:** promote the previous production deployment (Instant Rollback). It's safe whenever every migration since then was additive (see §2).
- **Self-hosted:** redeploy the previous git tag. Tag every production release (`git tag release-YYYYMMDD-N`).
- After rolling back, check that `/api/cron/maintenance` still returns 200 with the bearer secret and that sign-in works.

## 2. Database changes and recovery

**Expand/contract rule.** Each release may only *add* things: tables, nullable columns, enum values and indexes. Removing or renaming takes two releases. First, stop using the old thing and deploy. Then drop it in a later release. That keeps "roll back the app" always safe.

- Enum values added with `ALTER TYPE … ADD VALUE` can't be removed in a transaction. Treat them as permanent.
- **Migrations are forward-only.** To undo a migration, write a new migration that reverses it. Never edit an applied migration file, and never run `prisma migrate reset` or `db push` against Neon.
- **Restore:** Neon keeps history for its restore window (it depends on the plan, so check the current value). For a bad data change:
  1. Create a branch from a point in time before the incident.
  2. Verify the data on the branch.
  3. Either copy back the affected rows, or point `DATABASE_URL`/`DIRECT_URL` at the restored branch during a maintenance window.
  4. Write down what happened.
- **Before any risky migration**, create a Neon branch named `pre-<migration>` as an instant snapshot.

## 3. Kill switches (environment variables, then redeploy)

| Variable | Effect |
|---|---|
| `LAUNCH_ELIGIBILITY_APPROVED=false` | Closes community access for everyone (sign-in still works; discovery, chat and hangouts refuse with a clear message) |
| `FEATURE_CHAT_IMAGES=false` | New photo uploads and photo messages are refused; existing photos remain visible to members |
| `FEATURE_GIFS=false` | GIF search, sending and the media proxy stop |
| `FEATURE_DOUBLE_DATES=false` / `FEATURE_MISSED_CONNECTIONS=false` | Those features' APIs refuse; existing data is kept |
| `ENABLE_CANNABIS_PREFERENCES=false` | The field is hidden and ignored |

## 4. Secret rotation

| Secret | Rotate by | Side effect |
|---|---|---|
| `BETTER_AUTH_SECRET` | Set a new value and redeploy | Everyone is signed out |
| `STORAGE_SIGNING_SECRET` | Same | Only affects local storage; outstanding signed URLs fail |
| `CRON_SECRET` | Same; Vercel picks it up automatically | None |
| `R2_*`, `ABLY_API_KEY`, `EMAIL_PROVIDER_API_KEY`, `GIPHY_API_KEY` | Create a new key at the provider, deploy it, then revoke the old one | None if done in that order |
| AWS roles | Rotate through IAM; there are no long-lived keys in the browser | None |
| `VAPID_*` | Avoid; every push subscription has to be recreated | Push stops until people opt in again |
| Database password | Reset in Neon, update both URLs, redeploy | Brief connection errors |

## 5. Security or privacy incident (outline, owner and legal to complete)

1. **Contain:** use a kill switch, suspend the account(s) involved, or rotate the secret.
2. **Preserve:** export the relevant `audit_log` rows and provider logs. Don't delete evidence.
3. **Assess:** what data, how many people, since when. The audit log records every staff view and action.
4. **Notify:** `[OWNER: legal notification duties, timelines and contacts]`.
5. **Review:** write it up in this folder and fix the root cause.

## 6. Routine checks

- Daily: report queue (urgent first), missed-connection review queue, photo review queue.
- Weekly: `pnpm audit --prod`; read the CI results on `main`; spot-check the audit log for unusual staff access.
- Before each release: CI green, migrations reviewed against the expand/contract rule.
