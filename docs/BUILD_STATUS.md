# Build status

_Last updated: 2026-12-01 (build session 1). Environment: Linux, Node 26.13.1, pnpm 12.25.1._

**Summary:** M0–M4 are implemented end-to-end in a closed local sandbox, M6 largely, M5 partly. Everything runs against local substitutes (embedded PostgreSQL, dev mail, local storage, mock verification, dev SSE). **No external service has been provisioned or exercised.** The real adapters (Neon driver, Resend, R2, AWS Rekognition/STS, Ably, Web Push) are implemented but **untested against real services**. Nothing is deployed. This is **not production-ready**: see blockers.

## Verification results (actual, this session)

| Check | Command | Result |
|---|---|---|
| Lint | `pnpm lint` | ✅ 0 errors, 0 warnings |
| Types | `pnpm typecheck` | ✅ clean (strict, `noUncheckedIndexedAccess`) |
| Unit | `pnpm test` | ✅ 37 passed (4 files) |
| Integration | `pnpm test:integration` | ✅ 49 passed (7 files), real PostgreSQL 18, migrations applied from an empty DB |
| All Vitest | `pnpm test:all` | ✅ **86 passed / 86** (11 files) |
| E2E | `pnpm test:e2e` | ✅ **10 passed / 10** (Chromium; mobile 375px + desktop) |
| Production build | `pnpm build` | ✅ compiled + type-checked (no production secrets needed at build) |
| Dependency audit | `pnpm audit --prod` | ✅ no known vulnerabilities |
| CI workflow | `.github/workflows/ci.yml` | ⚠️ written, **never run** (no remote/push) |

Not run / skipped (not counted as passed): WebKit/iOS Safari Playwright project, real-device PWA install, real AWS liveness, Ably, R2, Resend, Web Push delivery, Neon connection, screen-reader manual audit.

### What the tests prove
- **Crush:** identical non-mutual response with no recipient notification, outbox or API trace. Concurrent 10 adds give exactly 5 active. Simultaneous mutual adds (×5 rounds) give exactly 1 match + 1 conversation. Idempotent re-adds. Blocks invalidate and prevent reveal. A like never reveals a crush. Only visible dating users can be added. Only the owner can remove.
- **Discovery:** excludes unverified, failed, age-pending, paused, suspended, draft, under-18, mode-disabled and blocked users. Dating-off users never appear in Spark but can in Circle. Mutual gender/age prefs hold. Incognito is visible only after the person likes you. Payloads contain no PRIVATE/MATCH_ONLY lifestyle, DOB, email, gender or eligibility. Private values are never inferred by dealbreakers. Stable cursor pagination has no duplicates. Ineligible viewers are refused.
- **Likes/matches:** single match under concurrent accept + reverse-like. Cross-owner targets rejected. Only the recipient can respond. Dismiss is private. Unmatch revokes chat.
- **Chat:** non-members can't read/write. Duplicate client IDs (incl. concurrent) are idempotent. Reconnect catch-up works. Blocked users lose DM access. Realtime/outbox/notifications contain no message text. Reaction allowlist holds. Mute suppresses notifications. Blocked users' messages are hidden in shared groups.
- **Hangouts:** 10 concurrent joins never exceed capacity (host counted). Only the host approves/cancels. Approvals respect capacity. Friends-only is invisible to strangers. Removed participants lose chat and can't rejoin. Time validation holds. Block hides events. Mode required.
- **Onboarding/verification:** under-18 denied and DOB locked. Manual review leaves access closed. Can't publish or discover unverified. EXIF stripped (marker absent after re-encode). Photos withheld until verified. Consent required before verification. Another user's session denied. One-time completion. No biometric data in the stored outcome. Liveness fail → FAILED. Mismatch → photo rejected. Group photo → review. Non-images rejected.
- **Safety/account/admin:** report evidence limited to the reporter's own conversations. Suspension revokes sessions and access and is audited. Roles can't be self-assigned. Export excludes incoming crushes. Deletion cascades and erases authored text. Withdrawing lifestyle consent disables matching use.
- **Config:** production refuses demo mode and every local substitute, missing credentials and weak secrets.
- **E2E:** full new-user onboarding through the real UI (OTP via dev mailbox → details → modes → 3 uploads through the real pipeline → mock verification → prompts → interests → lifestyle skip → preferences → privacy → publish → Discover). A demo member likes a prompt with a comment, uses the crush list, sees the hangouts map, and the one-time celebration is dismissible. No horizontal overflow at 375px. CSP nonce and `geolocation=()` headers present, no CSP violations on landing. Skip-link is first in keyboard order. 401/403 for unauthenticated and cross-site API calls.

## Milestones

### M0 Foundation: ✅ done
Next.js/TS strict/Tailwind 4/pnpm, pinned versions + lockfile, env schema with production fail-closed (`src/lib/env.ts`, boot check in `src/instrumentation.ts`), Prisma 7 schema (47 tables) + migration with hand-written CHECKs and partial unique indexes, embedded Postgres runner, CI workflow, design tokens (light/dark, AA text variants), responsive shell, placeholder six-slot mark + icons, loading/empty/error/offline states, `.env.example`, README, synthetic seed (24 fictional adults, generated "DEMO" images, 8 fictional hotspots, demo admin).

### M1 Accounts, onboarding, verification: ✅ done (AWS untested)
Better Auth email OTP (hashed, rate-limited), sessions, 9-step onboarding with server drafts and per-step validation, consents (versioned), DOB lock, under-18 denial, eligibility providers + launch gate, mode selection, photo upload (intent → presigned PUT → decode-validate → EXIF strip → re-key → quarantine delete), verification consent notice, mock simulator with camera-permission/denial handling, AWS Face Liveness client component + STS-scoped credentials + CompareFaces/DetectFaces adapter, server-only verdicts, profile publication guard.
_Gaps:_ AWS flow never run against AWS. Camera denial/retry is not covered by automated tests. Expired-session behaviour relies on Better Auth (not separately tested).

### M2 Discovery, likes, Crush, lifestyle: ✅ done
Single visibility engine, explainable ranking (weights per spec, renormalised, stable jitter, exposure dampening), keyset cursors, Hinge-style per-photo/per-prompt likes with comments and basic text screening, private pass (90-day), incoming likes, match + conversation creation, Crush list/search/add/remove/mutual reveal, lifestyle visibility + matching consent + bidirectional dealbreakers, Daily Spark (idempotent per IST day), date ideas, one-time celebration ("Some connections just click." / "So, it wasn't just you.") after server commit, skippable and reduced-motion aware.

### M3 Messaging & notifications: ✅ done (except attachments/GIFs)
Membership-gated conversations (dating/friend/hangout/circle), durable messages, cursor pagination, replies, reactions, read receipts (reciprocal), typing (server-relayed, ephemeral), optimistic send with retry via idempotent client IDs, transactional outbox + cron drain, dev SSE / Ably per-user subscribe-only tokens, reconnect refetch, generic notifications with per-category prefs + quiet hours, Web Push opt-in (generic payload), mute/unmatch/leave/remove friend/block.
_Not done:_ image attachments (schema only, deliberately not exposed until scanning is chosen), GIFs.

### M4 Circle & Hangouts: ✅ done
Friend requests (send/accept/decline/cancel, mutual auto-accept), friends list, friend chats, interest circles (open/invite-only, join/leave, group chat), owner invitations (API only, no UI yet), hotspot directory + illustrative SVG map, hangout feed/filters/map/mine, create/approve/decline/join/leave/remove/cancel, derived FULL/COMPLETED, archive via cron, group chat for accepted members only.

### M5 Extended scope: 🟡 partial
Done: FLAMES game (client-only, entertainment disclaimer), interest circles/private groups, date ideas.
Not done (flags default off): **Double Dates**, **Missed Connections**, GIF adapter.

### M6 Safety, admin, PWA hardening: 🟡 mostly done
Done: staff roles in a separate non-writable table, admin console (report queue with selected evidence, actions, suspension with session revocation, photo review, manual eligibility (ADMIN), user lookup with minimal summary, appeals, hotspot management, audit log viewer), every admin view audited, block/report UI, delete/export/pause/consent withdrawal, manifest + icons + static-only SW + install guidance, CSP + security headers, DB-backed rate limits, `no-store` on all API responses, logout clears the in-memory query cache.
Not done: Sentry/analytics (deliberately not added without a privacy review), retention configuration (policy undefined), moderation SOP docs, real-device PWA tests.

### M7 Release readiness: 🟡 partial
Done: lint/typecheck/unit/integration/build/E2E with real results above, migrations from an empty DB, README setup.
Not done: WebKit/iOS runs, rollback/recovery plan, deployment config, accessibility audit with assistive tech.

## Blockers (need owner input or credentials)
1. **Reliable age + campus eligibility process.** Production gate is closed by design (`LAUNCH_ELIGIBILITY_APPROVED`).
2. **Accounts/credentials:** Neon project, AWS (region with Face Liveness, IAM roles), Cloudflare R2 bucket, Ably app, email provider + sending domain, VAPID keys. Not provisioned. The owner must confirm which accounts before anything is created.
3. Biometric consent wording, processor/region, retention and deletion policy; legal/privacy review (privacy page is marked DRAFT).
4. Verification threshold calibration and real-device liveness tests (iOS Safari, Android Chrome, installed PWA).
5. Real hotspot inventory + photo rights; final logo/typography approval.
6. Cannabis field legal review (flag off).
7. Moderation staffing, incident SOP, campus safety contacts (placeholder text on guidelines page), retention schedule for reports/messages/hangouts.

## Next steps
1. Owner: confirm accounts to use. Then configure a Neon dev branch (`DATABASE_URL` pooled + `DIRECT_URL`) and run `pnpm db:deploy` against it.
2. Exercise the real adapters one by one in a non-production environment (R2 → Resend → Ably → AWS liveness on real devices).
3. Build chat image attachments with a scanning step; add a circle-invite UI.
4. Double Dates and Missed Connections behind flags, with moderation design first.
5. Add a WebKit Playwright project and real-device test log; a11y audit with VoiceOver/TalkBack.
6. Write the rollback plan, retention jobs and moderation SOP once policies exist.

## Local commands
```bash
pnpm install && cp .env.example .env   # then set the two secrets
pnpm db:start                          # keep running
pnpm db:deploy && pnpm db:seed
pnpm dev                               # http://localhost:3000, OTP codes at /dev/mailbox
pnpm lint && pnpm typecheck && pnpm test:all && pnpm build
pnpm test:e2e                          # needs db:start + seed
```
