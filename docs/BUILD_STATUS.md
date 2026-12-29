# Build status

_Last updated: 2026-12-29 (redesign and bans). Environment: Linux (Arch), Node 26.13.1, pnpm 12.25.1._

**Summary:**

- **Milestones:** M0–M6 are implemented. M7 is done except work that needs real devices, real providers or owner input.
- **Runs on local substitutes only:** embedded PostgreSQL, dev mail, local storage, mock verification and image scanning, dev SSE, and generated demo GIFs.
- **No external service has been provisioned or exercised** except the GitHub repository.
- **Real adapters are untested:** Neon, Resend, R2, AWS Rekognition (liveness, CompareFaces, DetectModerationLabels), Ably, Web Push and GIPHY are implemented but have never been run against the real services.
- **Not deployed and not production-ready.** See the blockers below.

Repository: `github.com/CallMeChandler/flames`. Session 1 is on `main`; session 2 is on the `build/remaining-work` branch.

## 2026-12-29: the notebook redesign, and bans

Branch `feat/last-page`. Decisions and reasons are in `DECISIONS.md`.

- **New look and interactions, replacing the 2026-12-07 deck:** profiles are pages on coloured paper; likes are stickers dragged onto a photo or answer; the page corner turns to the next person and can be turned back; incoming likes are folded notes; hangouts are notices with tear-off tabs; a match plays the FLAMES game. Light and dark.
- **Bans:** `/admin` → Bans, by account ID or email address, never by IP. Tests: `tests/integration/bans.test.ts`, `tests/e2e/bans.spec.ts`.
- **Free right now:** short-notice plans at the top of Hangouts (see `DECISIONS.md`).
- **Campus map:** drawn from OpenStreetMap, with the owner's list of spots. Admins place pins by clicking the map in `/admin` → Hotspots.
- **Migrations:** `20261229094943_bans_and_stickers` and `20261229114500_quick_hangouts_and_map`. Apply both to a database **before** this version is deployed against it. Load the spots with `pnpm db:catalog` only **after** it's deployed, because the previous version can't read a spot without a pin.
- **Bugs found while testing in a browser, and fixed:**
  - the sticker tray wasn't pinned to the screen;
  - letting go of a hangout tab early still sent the join request;
  - a note was lost if sending the like failed;
  - today's pick loaded late and moved the page while someone was aiming a sticker;
  - the match screen waited for the server before closing.
- **Dependency:** `mysql2` (an unused optional part of Better Auth) is pinned to a version patched for GHSA-f763-mv98-7rv9.

## 2026-12-07: motion redesign and staff test personas

- **Discover is a deck:**
  - drag the card left to pass or right to like/add, with tilt, edge glow and the next person growing in behind;
  - photos page like stories (tap sides, arrow keys);
  - each profile has its own drifting colour aura;
  - prompts are editorial cards that rise in on scroll;
  - interests cascade in.
- **Hold-to-spark like:** tap opens the like composer; holding fills the six petals of the mark and sends instantly, with a petal burst. Keyboard and screen readers get the tap path.
- **Also animated:**
  - the profile page has a hero with a profile-strength ring and counters;
  - the nav icons pop on change, and pages enter with a short rise;
  - match reveal has a burst and the avatars fly together;
  - the likes grid deals cards in;
  - incoming chat messages spring in.
- All motion honours `prefers-reduced-motion`.
- **Staff test personas** (see DECISIONS.md and DEPLOYMENT.md): `STAFF_TEST_PERSONAS`, `demoScope` in discovery, `/admin` → Test personas (like, like back, friend request, chat as persona), and `pnpm personas seed|remove`. Integration tests: `tests/integration/personas.test.ts`.

## Verification results (actual, this session)

| Check | Command | Result |
|---|---|---|
| Lint | `pnpm lint` | ✅ 0 errors, 0 warnings |
| Types | `pnpm typecheck` | ✅ clean (strict, `noUncheckedIndexedAccess`) |
| Unit | `pnpm test` | ✅ 51 passed (7 files) |
| Integration | `pnpm test:integration` | ✅ 91 passed (14 files) on PostgreSQL 18, migrations applied from an empty DB |
| E2E (Chromium) | `pnpm test:e2e` | ✅ 19 passed: mobile 375px + desktop, including the axe accessibility suite and dark mode |
| Production build | `pnpm build` | ✅ |
| Dependency audit | `pnpm audit --prod` | ✅ no known vulnerabilities |
| CI on GitHub (session 1 commit) | `.github/workflows/ci.yml` | `verify` ✅ (lint, typecheck, all Vitest, build). `e2e` ❌ at `db:deploy`, probably because PostgreSQL wasn't ready after the fixed 15s sleep. The fix (wait on the port, logs and traces on failure) is committed but **not yet run in CI** |

The session-2 E2E run reused the developer's running `pnpm dev` (`E2E_BASE_URL=http://localhost:3000`), because Next allows one dev server per directory.

**CI on GitHub (2026-12-03, branch `fix/ci-e2e`):** ✅ `verify` (lint, typecheck, all Vitest, build) and ✅ `e2e` with **35 passed, 2 skipped** (the opt-in AWS liveness test), across Chromium mobile and desktop **and WebKit (iPhone 13)**.

The WebKit run found a real bug: an email typed before the sign-in page finished loading never reached React state, so "Send code" refused it. It is fixed, with a regression test that fails without the fix. Earlier CI failures were caused by the e2e job lacking `.env` (eligibility defaulted to manual review) and, before that, a fixed 15-second database wait.

**Not run (not counted as passed):**
- **WebKit locally:** it can't run on this Arch dev machine (it needs Ubuntu system libraries), so WebKit runs in CI only. CI is green.
- **Real devices:** real-device PWA install and real AWS liveness.
- **Real providers:** Rekognition image moderation, Ably, R2, Resend, Web Push delivery, GIPHY, and a Neon connection.
- **Assistive technology:** a manual screen-reader audit (VoiceOver/TalkBack).

### First real provider checks (2026-12-02)
| Provider | What was run | Result |
|---|---|---|
| **Neon** (project `flames`, `aws-ap-southeast-1`, PG 18) | `prisma migrate deploy` to branch `staging` | ✅ all 5 migrations applied; `migrate status` up to date |
| **Neon** + serverless driver (`DB_DRIVER=neon`) | full E2E suite against a temporary branch seeded with synthetic data, app running locally | ✅ 19/19, 0 server errors (temporary branch deleted afterwards) |
| **Neon Object Storage** (private bucket `flames-media`) | adapter check on `staging`: put, get, presigned GET, unsigned GET refused (403), presigned PUT, CORS preflight, delete; then E2E onboarding (3 real photo uploads through the browser) and chat photo on a temporary branch | ✅ all passed, 7/7 E2E, 0 server errors, no CSP violations |
| **Ably** (app `flames-staging`, key limited to Publish + Subscribe on `user:*`, revocable tokens) | direct check: server-minted device token connects, receives server events on its own channel, is refused another member's channel (40160) and refused publishing (40160); then a two-session E2E where a message appears for the other member without reload, plus the functional E2E set | ✅ all passed, 0 server errors, local SSE stream never used |
| **Gmail SMTP** via Nodemailer | `pnpm email:test`, then a real sign-in code requested through the app | ✅ TLS login, accepted by Gmail; code stored, dev mailbox disabled |

The first Neon run found a real bug: the dev-only "rebuild the DB client after `prisma generate`" change closed connection pools that other routes were still using. It was reverted, and transaction wait time was raised. The local driver had masked the bug.

| **AWS Rekognition** (classic account, `ap-south-1` Mumbai) | direct checks: server creates and reads a Face Liveness session (no S3 output, no images stored); browser credentials are the liveness-client role, expire in 15 minutes, and are refused CreateFaceLivenessSession/DetectFaces; DetectFaces/CompareFaces/DetectModerationLabels work for the server; calls outside Mumbai are refused by our IAM policy. Opt-in browser test (`E2E_AWS_LIVENESS=1`, Chromium fake camera): session created, detector loaded under the CSP, camera streamed to `streaming-rekognition.ap-south-1` | ✅ all passed. A real face has **not** been tested yet (needs a phone over HTTPS) |

The first AWS account was created through AWS's "new AWS experience". Those accounts are region-locked projects (Sydney here, where Face Liveness doesn't exist), so every call was blocked by an AWS-managed policy. It was replaced by a classic account. Delete the old account's access key.

**Production-mode rehearsal:** the production build ran locally (`NODE_ENV=production`) with the full staging config. Startup config checks passed. Pages returned 200, `/api/catalog` returned 401 signed out, and `/dev/mailbox` returned 404. The cron ran against Neon, and the CSP and HSTS headers were present.

All staging providers are now configured and verified. Remaining: deploy to Vercel, then real-device tests (face check with a real face, camera, install). Photo storage moved from R2 to Neon Object Storage. Ably required an SDK migration: new accounts on MAU pricing reject the legacy `ably` npm package (error 40168), so the app now uses `@ably/pubsub-server` and `@ably/pubsub-device` 3.3.0.

### What the tests prove (session 2 additions)
- **Admin:**
  - **Report claiming:** two concurrent moderators can't both claim a report. Only the claimant or an admin can release it, and staff can't claim reports about themselves.
  - **Queue:** sorted by severity.
  - **Overview:** returns aggregates only, masks small counts and is audited.
- **Circles:**
  - **Invites:** owners can only invite their own friends; non-owners are refused; strangers can't join invite-only circles.
  - **Reports:** a circle can only be reported by people who can see it.
  - **Removal:** staff removal closes the chat for every member.
- **Chat images:**
  - **Upload pipeline:** EXIF is stripped (marker bytes absent after re-encode), and nothing can be sent before the scan finishes.
  - **Who can use an upload:** only the uploader, only in its own conversation, and only once, including under concurrency.
  - **Rejected images:** deleted from storage and audited.
  - **Blocks and flag:** blocked users can't upload, and the flag fails closed.
  - **Deletion:** deleting a message deletes its stored image, and abandoned uploads are cleaned up.
  - **Moderator access:** moderators see an image only when the reporter selected it as evidence.
  - **Account deletion:** removes other people's images in the removed conversations.
- **GIFs:** known ids work; unknown ids and URLs are rejected; the stored reference is a proxied same-origin path; the flag fails closed.
- **Double Dates:**
  - **Consent:** all four must accept.
  - **Staged reveal:** checked against names in API payloads.
  - **Declines:** a decline closes it without attribution.
  - **Concurrency:** concurrent final acceptances create exactly one chat.
  - **Authorization:** outsiders are refused, and no one can answer for someone else's seat.
  - **Cancellation and refusal:** unmatch, unfriend or a block cancels it and closes the chat; a block among the people refuses it without naming anyone.
  - **Expiry and flag:** expiry works, and the flag is enforced.
- **Missed Connections:**
  - **Visibility:** only accepted attendees can post or read (requested members and outsiders get NOT_FOUND), and nothing is visible before staff approval.
  - **Anonymity:** posts are anonymous to readers.
  - **Screening:** contact details are refused, and appearance words are flagged.
  - **Responses:** a responder is revealed to the author only; accepting creates a friendship and chat; blocks hide posts and responses both ways.
  - **Time limits and removal:** the 72-hour posting window and expiry work; reports are limited to attendees; staff removal works.
- **Retention:** nothing is deleted unless configured. When configured, closed chats and old notifications are purged, live chats are untouched, and runs are audited.
- **Config:** production refuses chat images with the mock scanner, GIFs with the dev provider, and GIPHY without a key.
- **Accessibility (axe, WCAG 2.1 A/AA, serious and critical = fail):**
  - **Coverage:** landing, sign-in, privacy, guidelines, 11 member screens, every admin tab tested, and dark mode.
  - **Fixed along the way:** coral button and bubble contrast, dark-mode label contrast, and admin overflow on narrow screens.

Session 1 coverage (crush, discovery, likes and matches, chat, hangouts, onboarding and verification, safety, account, config, E2E onboarding and security headers) is unchanged and still passing.

## Milestones

| Milestone | Status | Notes |
|---|---|---|
| M0 Foundation | ✅ | |
| M1 Accounts, onboarding, verification | ✅ (AWS untested) | |
| M2 Discovery, likes, Crush, lifestyle | ✅ | |
| M3 Messaging & notifications | ✅ | Chat photos (scanned) and GIFs (proxied) added behind flags |
| M4 Circle & Hangouts | ✅ | Circle invite UI added |
| M5 Extended scope | ✅ (flagged) | Double Dates, Missed Connections, GIF adapter, FLAMES game, interest circles, date ideas |
| M6 Safety, admin, PWA | ✅ except monitoring | Added: staff CLI, report claiming and severity, overview metrics, circle and missed-connection moderation, retention configuration, moderation SOP draft. Not done: error monitoring (needs account and privacy review) |
| M7 Release readiness | 🟡 | Added: rollback/recovery runbook, deployment guide, `vercel.json`, WebKit project, axe suite. Not done: real-device runs, WebKit run (CI pending), screen-reader audit |

## Blockers (need owner input or credentials)

1. **Age and campus eligibility:** a reliable process is needed; the production gate stays closed until then.
2. **Accounts:** Neon, AWS, R2, Ably, email provider and sending domain, production VAPID keys, hosting, optional GIF provider and optional error monitoring. Each one is confirmed with the owner before it's created.
3. **Biometrics and privacy:** consent wording, processor and region, the retention schedule (to set `RETENTION_*`), and a legal/privacy review. The privacy page is still marked DRAFT.
4. **Chat images in production:** a CSAM hash-matching service and an agreed image moderation policy.
5. **Verification:** threshold calibration and real-device liveness tests.
6. **Content and brand:**
   - real hotspots and photo rights;
   - logo, palette and typefaces;
   - legal review of the cannabis field.
7. **Moderation:** staffing, response targets, escalation contacts. Fill in the `[OWNER]` items in `docs/MODERATION_SOP.md`.
8. **Feature reviews:** before enabling Double Dates, Missed Connections, chat images or GIFs in production, the owner should review each flagged feature's defaults in `DECISIONS.md`.

## Next steps
1. **Owner:** decide whether to force-push the rewritten history. Then push this branch, confirm CI (including WebKit E2E) is green, and merge.
2. **Owner:** confirm accounts. Then set up a Neon staging branch and run `pnpm db:deploy`, and exercise R2 → Resend → Ably → AWS on staging following `docs/DEPLOYMENT.md`.
3. **Testing:** real-device test log (iOS Safari, Android Chrome, installed PWA) and a screen-reader pass.
4. **Rehearsals:** rehearse the runbook's rollback and Neon restore on staging.

## Local commands
```bash
pnpm install && cp .env.example .env   # then set the two secrets
pnpm db:start                          # keep running
pnpm db:deploy && pnpm db:seed
pnpm dev                               # http://localhost:3000, OTP codes at /dev/mailbox
pnpm lint && pnpm typecheck && pnpm test:all && pnpm build
pnpm test:e2e                          # needs db:start + seed; E2E_BASE_URL=http://localhost:3000 to reuse a running dev server
pnpm staff list | grant <email> ADMIN|MODERATOR | revoke <email> | approve <email>
```
