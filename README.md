# FLAMES

**More than a match.** A mobile-first, installable dating (Spark), friendship (Circle) and campus-plans (Hangouts) PWA for adult BIT Mesra students. Pre-release. **Not deployed and not open to real students.** See [docs/BUILD_STATUS.md](docs/BUILD_STATUS.md) for exactly what is built, what was tested and what blocks launch.

Product specs live in [`docs/`](docs/): PRD, UI/UX, architecture, implementation plan and [decisions](docs/DECISIONS.md). Operations: [deployment guide](docs/DEPLOYMENT.md), [runbook (rollback, recovery, incidents)](docs/RUNBOOK.md), [moderation SOP draft](docs/MODERATION_SOP.md).

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 6 (strict) · Tailwind CSS 4 · Motion · Radix primitives · TanStack Query · Zod 4 · Prisma 7 (driver adapters) · PostgreSQL (Neon in production, embedded PostgreSQL 18 locally) · Better Auth (email OTP) · Ably · Cloudflare R2 · AWS Rekognition Face Liveness + CompareFaces · Web Push · Vitest · Playwright. Package manager: **pnpm** (lockfile committed, versions pinned).

## Local setup (no cloud accounts needed)

Prerequisites: Node.js ≥ 22.12 (developed on Node 26) and pnpm 12 (`npm i -g pnpm@12 --prefix ~/.local`).

```bash
pnpm install                  # installs and runs approved build scripts (prisma, sharp, embedded-postgres)
cp .env.example .env          # then set BETTER_AUTH_SECRET and STORAGE_SIGNING_SECRET to random 32+ chars:
                              #   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
pnpm db:start                 # terminal 1: real PostgreSQL 18 on 127.0.0.1:54329 (data in .local/pg, git-ignored)
pnpm db:deploy                # terminal 2: apply committed migrations
pnpm db:seed                  # synthetic demo data (fictional people, generated "DEMO" images, fictional hotspots)
pnpm dev                      # http://localhost:3000
```

Sign in with any email. In demo mode no email is sent: the code is captured at **http://localhost:3000/dev/mailbox**. Seeded accounts: `ira.demo@example.test`, `kabir.demo@example.test`, … (24 synthetic members) and `admin.demo@example.test` (admin, opens `/admin`). Photo verification uses a **clearly labelled development simulator** ("Simulate pass / fail").

### Scripts

| Command | What it does |
|---|---|
| `pnpm lint` / `pnpm typecheck` | ESLint (flat config, Next core-web-vitals) / Prisma generate + `tsc --noEmit` |
| `pnpm test` | Unit tests |
| `pnpm test:integration` | Starts an isolated throwaway PostgreSQL on :54330, applies migrations from empty, runs service-level tests (authorization, concurrency, privacy) |
| `pnpm test:all` | Both |
| `pnpm test:e2e` | Playwright against `next dev` on :3100 (needs `pnpm db:start` + seeded dev DB). Includes the axe accessibility suite. Set `E2E_BASE_URL=http://localhost:3000` to reuse a running `pnpm dev`; WebKit runs in CI or with `E2E_WEBKIT=1` |
| `pnpm build` | Production build (does not need production secrets; config is validated at server boot) |
| `pnpm db:catalog` | Loads the onboarding prompts and interests into any environment (`ENV_FILE=.env.staging pnpm db:catalog`). Contains no people or demo places |
| `pnpm db:migrate` | Create a new migration in development (`prisma migrate dev`) |
| `pnpm staff list\|grant <email> ADMIN\|MODERATOR\|revoke <email>\|approve <email>` | The only way to create or remove staff (no web route). `approve` sets age + campus eligibility after the operator's own check (staff can't approve themselves in `/admin`). Uses `DIRECT_URL`/`DATABASE_URL`; audited |
| `pnpm personas seed\|remove` | Staff test personas: 14 synthetic DEMO profiles (AI-generated faces of people who don't exist, from git-ignored `.local/personas/`). Only staff can see them; admins act as them from `/admin` → Test personas. Refuses unless `STAFF_TEST_PERSONAS=true` (or `DEMO_MODE`). `ENV_FILE=` picks the environment |

## Configuration

All variables are documented in [`.env.example`](.env.example). Each external service has a real adapter and an explicitly labelled local substitute. **Production refuses to start** (`src/lib/env.ts`, checked at boot via `src/instrumentation.ts`) if `DEMO_MODE=true` or any local substitute is selected, or if a selected provider is missing credentials.

| Concern | Production adapter | Local substitute (demo/test only) |
|---|---|---|
| Database | Neon: `DATABASE_URL` (pooled) + `DIRECT_URL` (migrations), `DB_DRIVER=pg` or `neon` | embedded PostgreSQL (`pnpm db:start`) |
| Email OTP | `EMAIL_PROVIDER=smtp` (Nodemailer; `SMTP_*`, `EMAIL_FROM`; check with `ENV_FILE=… pnpm email:test <to>`) or `resend` | `dev` → `/dev/mailbox` |
| Media | `STORAGE_PROVIDER=s3` + `S3_*` (any S3-compatible private bucket; staging uses Neon Object Storage) or `r2` + `R2_*`. Presigned URLs, 5-min TTL | `local` → `.local/storage`, HMAC-signed routes |
| Photo verification | `VERIFICATION_PROVIDER=aws` + `AWS_REGION`, server IAM, `AWS_LIVENESS_CLIENT_ROLE_ARN` | `mock` simulator |
| Realtime | `REALTIME_PROVIDER=ably` + `ABLY_API_KEY` (`@ably/pubsub-server` / `@ably/pubsub-device`; key needs only Publish + Subscribe on `user:*`) | `dev` in-process SSE (single instance) |
| Age/campus eligibility | `manual_review` (staff) — **launch gate stays closed** until `LAUNCH_ELIGIBILITY_APPROVED=true` | `dev_self_declaration` |
| Push | `VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT` | push disabled |
| Chat images (`FEATURE_CHAT_IMAGES`) | `IMAGE_MODERATION_PROVIDER=aws` (Rekognition DetectModerationLabels) | `mock` (deterministic, labelled) |
| GIFs (`FEATURE_GIFS`) | `GIF_PROVIDER=giphy` + `GIPHY_API_KEY` (server-side search + media proxy) | `dev` (generated "DEMO GIF"s) |
| Cron | `CRON_SECRET` → `GET`/`POST /api/cron/maintenance` (outbox, archive, expiry, cleanup, retention); scheduled by `vercel.json` | — |
| Retention | `RETENTION_*` days (blank = keep; schedule is an owner decision) | — |

### AWS setup outline (when approved)
1. Choose a region where Rekognition Face Liveness is available (verify in AWS docs; `ap-south-1` availability must be confirmed).
2. Server role (workload identity preferred): `rekognition:CreateFaceLivenessSession`, `GetFaceLivenessSessionResults`, `CompareFaces`, `DetectFaces`, plus `sts:AssumeRole` on the client role.
3. Client role `AWS_LIVENESS_CLIENT_ROLE_ARN` trusted by the server role, permitting only `rekognition:StartFaceLivenessSession`. The server further narrows it with a session policy and 15-minute credentials.
4. No S3 output is configured, so AWS does not persist reference or audit images. FLAMES never stores frames or embeddings.
5. Calibrate `FACE_SIMILARITY_THRESHOLD` / `LIVENESS_CONFIDENCE_THRESHOLD` with consented testing on real devices before launch.

## Architecture in brief
- `src/lib/services/*`: domain services own every invariant and authorization check. Route handlers in `src/app/api/**` are thin.
- `src/lib/services/visibility.ts`: the single source of truth for who may see whom (eligibility, verification, mode, blocks, mutual preferences, dealbreakers, incognito).
- Concurrency: crush limits, mutual reveal, likes→match and hangout capacity use SERIALIZABLE transactions with advisory locks and retry. DB constraints back them up (canonical pairs, partial unique indexes, CHECKs in `prisma/migrations/*/migration.sql`).
- Realtime events carry IDs only on per-user channels. Clients refetch content through authorized APIs. Messages persist before publish via a transactional outbox.
- PWA: `public/sw.js` caches static assets only; pages, APIs and media are network-only. CSP with per-request nonce in `src/proxy.ts`; `Permissions-Policy: geolocation=()`.
