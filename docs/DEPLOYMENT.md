# Deployment guide

> **Status: not deployed.** Nothing in this guide has been run against real services yet. Each provider step needs the owner to confirm which account to use before it is set up (see `docs/DECISIONS.md`). Production deliberately refuses to start until the configuration below is complete and real, and community access stays closed until `LAUNCH_ELIGIBILITY_APPROVED=true`.

## 1. Environments

| Environment | Database | Providers | Purpose |
|---|---|---|---|
| Local | embedded PostgreSQL (`pnpm db:start`) | dev/mock/local substitutes, `DEMO_MODE=true` | development, tests, demos with synthetic data |
| Preview / staging | Neon **branch** (never the production branch) | real providers on separate staging resources (separate R2 bucket, Ably app, email sender) | testing real adapters on real devices |
| Production | Neon production branch | real providers only | real students, after launch blockers are cleared |

Keep secrets separate per environment. Never point a preview deployment at the production database or bucket.

## 2. Provider setup order (each needs account confirmation first)

1. **Neon** ✅ *(staging done 2026-12-02: project `flames`, `aws-ap-southeast-1`, PostgreSQL 18, branches `staging` (migrated) and `production` (empty))*: create a project and a `staging` branch. Copy the **pooled** connection string into `DATABASE_URL` and the **direct** one into `DIRECT_URL`. Use `DB_DRIVER=neon` on serverless hosts.
2. **Migrations**: run `pnpm db:deploy` against `DIRECT_URL` from a trusted machine or a CI release step. Never run `prisma migrate dev` or `db push` against Neon.
3. **Photo storage** ✅ *(staging: Neon Object Storage, private bucket `flames-media` on branch `staging`, verified 2026-12-02)*: `STORAGE_PROVIDER=s3`. Create the bucket with `npx neon@latest bucket create flames-media --branch <branch>` (private by default), get the branch's storage credentials with `neon env pull --branch <branch> --file <tmp>`, and copy `AWS_ENDPOINT_URL_S3/AWS_REGION/AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY` into `S3_ENDPOINT/S3_REGION/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY`. Never use the `AWS_*` names: they would collide with the AWS account used for verification. Production needs its own bucket on the `production` branch. Neon buckets allow every origin by default; once the app URL is known, restrict CORS to it (`PutBucketCors`). **Egress note:** downloads count against Neon's free 5 GB/month transfer allowance, which is shared with the database. That's fine for staging, but a photo-heavy pilot will exceed it: either upgrade Neon or switch to R2 (no egress fees) by changing settings only. *Alternative: Cloudflare R2*: create a private bucket with no public access. Make an API token scoped to that bucket only. Set the `R2_*` variables, then add the bucket's endpoint to the CSP `img-src`/`connect-src` if it differs from the default in `src/proxy.ts`. Add a CORS rule allowing `PUT` from `APP_URL` only.
4. **Email** ✅ *(staging: Gmail SMTP via Nodemailer, verified 2026-12-02)*: `EMAIL_PROVIDER=smtp` with `SMTP_HOST/PORT/SECURE/USER/PASSWORD` and `EMAIL_FROM`. For Gmail, use an **app password** (requires 2-Step Verification); a free Gmail sends ~500 emails a day, and the sender must be that address. Before launch, move to a sender on your own domain (Google Workspace, Brevo, Zoho, Amazon SES): only the `SMTP_*` values change. Check any account with `ENV_FILE=.env.staging pnpm email:test <you>`.
5. **Ably** ✅ *(staging app verified 2026-12-02)*: create one app per environment. When creating the key, enable **only** Publish and Subscribe, restrict it to channels `user:*`, and turn on revocable tokens (the app's tokens last 30 minutes). Use the `@ably/pubsub-*` SDKs; MAU-priced accounts reject the old `ably` package. The server key goes in `ABLY_API_KEY`; clients only ever receive short-lived subscribe-only tokens.
6. **AWS** (verification, and image moderation if chat photos are enabled): follow the outline in `README.md` → "AWS setup outline". Add `rekognition:DetectModerationLabels` to the server role if `FEATURE_CHAT_IMAGES=true`.
7. **Web Push**: generate production VAPID keys once (`node -e "console.log(require('web-push').generateVAPIDKeys())"`). Changing them later invalidates every subscription.
8. **GIFs** (optional): needs a privacy-reviewed provider. The GIPHY adapter is built; set `GIF_PROVIDER=giphy` and `GIPHY_API_KEY`.

## 3. Hosting (Vercel, proposed default)

**Staging steps:**
1. Import the GitHub repo in Vercel. Framework: Next.js; leave the defaults.
2. Settings → Environment Variables → **Import .env**: paste the contents of the git-ignored `.env.vercel-staging`. It includes `ENABLE_EXPERIMENTAL_COREPACK=1`, so Vercel uses the pinned pnpm 12.
3. Deploy. Then set `APP_URL` and `BETTER_AUTH_URL` to the real `https://…vercel.app` URL and redeploy.
4. `vercel.json` pins functions to **Singapore (`sin1`)**, next to Neon, and schedules the maintenance cron **once a day**. The Hobby plan rejects anything more frequent: Vercel silently fails deployments with `*/15`. Use a 15-minute schedule only on Pro.
5. After the first deploy:
   - restrict the storage bucket's CORS to the Vercel URL;
   - test sign-in on a phone;
   - run the face check once AWS is unblocked.

**AWS account type.** Accounts created through AWS's "new AWS experience" are pinned by an AWS-managed policy to one home region (US East (Ohio), Stockholm or Sydney). None of these offers Face Liveness. Use a classic account, or activate advanced features, so that `ap-south-1` (Mumbai) can be used.


- Framework preset: Next.js. Install command: `pnpm install --frozen-lockfile`. Build: `pnpm build`.
- Set every variable from `.env.example` in the project settings, scoped per environment.
- `vercel.json` schedules `GET /api/cron/maintenance` every 15 minutes. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set. On a plan with daily-only crons, outbox delivery still happens inline after each request; the cron is the safety net for retries, expiry, archiving and retention.
- **Function region:** set it to **Singapore (`sin1`)** so functions run next to the Neon database in `aws-ap-southeast-1`. Every request makes several database round trips, so this matters a lot.
- The in-process dev realtime (`REALTIME_PROVIDER=dev`) does not work across serverless instances. Production must use Ably, and the config check enforces this.

## 4. First production boot checklist

- [ ] `NODE_ENV=production`, `DEMO_MODE=false`; the app refuses to boot otherwise.
- [ ] `BETTER_AUTH_SECRET`, `STORAGE_SIGNING_SECRET` and `CRON_SECRET` are fresh random values (32+ characters) unique to production.
- [ ] `APP_URL` and `BETTER_AUTH_URL` are the real HTTPS origin.
- [ ] `ELIGIBILITY_PROVIDER=manual_review` (or an approved process) and `LAUNCH_ELIGIBILITY_APPROVED=false` until the owner signs off.
- [ ] `pnpm db:deploy` has been run; do **not** run `pnpm db:seed` (it refuses outside demo mode).
- [ ] `pnpm db:catalog` has been run (onboarding prompts and interests; no people or demo places). Without it the prompts and interests steps are empty.
- [ ] Real hotspots added in `/admin` → Hotspots (hangouts and date ideas need at least one).
- [ ] The first admin has been created: they sign in once, then an operator runs `pnpm staff grant <email> ADMIN` with production `DIRECT_URL` (there is no web route for this by design). Staff can't approve their own eligibility in `/admin`, so after personally confirming the first admin is 18+ and a current student, the operator runs `pnpm staff approve <email>`.
- [ ] Feature flags are reviewed: `ENABLE_CANNABIS_PREFERENCES`, `FEATURE_CHAT_IMAGES`, `FEATURE_GIFS`, `FEATURE_DOUBLE_DATES` and `FEATURE_MISSED_CONNECTIONS` stay **off** until each has its review.
- [ ] Retention periods (`RETENTION_*`) are set to the agreed schedule.
- [ ] CSP checked in the browser console on real devices (AWS liveness, R2 and Ably endpoints).
- [ ] Real-device tests recorded in `docs/BUILD_STATUS.md` (iOS Safari, Android Chrome, installed PWA).

## Staff test personas (staging only)

For testing likes, matches and chat on a staging site with no other members. Order matters: the deployed code must already contain the staff-only rule before personas exist in the database.

1. Deploy a build that includes `src/lib/services/personas.ts`.
2. Set `STAFF_TEST_PERSONAS=true` for that environment and redeploy.
3. Put the face images in `.local/personas/<slug>.jpg` (one per persona in `prisma/fixtures/personas.ts`; not in git).
4. `ENV_FILE=.env.staging pnpm personas seed` (the local env file must also say `STAFF_TEST_PERSONAS=true`).
5. Staff then see personas in Discover, and admins drive them from `/admin` → Test personas.

Before real students join: `pnpm personas remove` and set `STAFF_TEST_PERSONAS=false`. Never enable it in production.

## 5. Releasing changes

1. Open a PR. CI runs lint, typecheck, unit and integration tests, build, then E2E (Chromium + WebKit).
2. If the PR has a migration, read the SQL. Migrations must be **additive / backward compatible** (see `docs/RUNBOOK.md` → expand/contract) because the previous app version keeps running during rollout.
3. Apply migrations (`pnpm db:deploy` against `DIRECT_URL`) **before** promoting the new app version. Vercel deploys `main` automatically, so that means **before merging**. For example, `20261229094943_bans_and_stickers` only adds a table and optional columns: the old version keeps working with it, but the new version fails without it.
4. Promote and watch the error rate and the report queue. Roll back using the runbook if needed.
