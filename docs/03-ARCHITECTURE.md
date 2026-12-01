# Technical architecture and data contracts

## Stack
Next.js App Router + React + strict TypeScript, Tailwind CSS + Radix primitives, Motion (GSAP/Canvas optional), Better Auth with Prisma adapter, Neon PostgreSQL + Prisma, Ably realtime, Cloudflare R2 private media, AWS Rekognition Face Liveness + CompareFaces (React Amplify UI integration if supported), Zod, TanStack Query for interactive remote state, Zustand only for ephemeral UI, Serwist or compatible service worker, Web Push/VAPID, Sentry with PII scrubbing, optional privacy-reviewed PostHog, Vitest and Playwright, GitHub Actions, Vercel deployment. Verify package versions, browser support, regional availability, provider terms and pricing via official docs during implementation. Do not assume free tiers or install incompatible packages. No separate ML server initially.

## Layout
`src/app/(auth)`, `(onboarding)`, `(main)`, `admin`, `api`; `src/components/{ui,brand,motion,dating,social,hangouts,chat,verification}`; `src/lib/{auth,db,authorization,matching,storage,realtime,verification,notifications,moderation,validation}`; `prisma/`, `public/`, `tests/`, `docs/`. Keep server-only adapters separate from browser code. Domain services own invariants; route handlers/actions call shared service functions. Do not duplicate authorization logic. Use server-side session for actor identity; route groups are not security boundaries.

## Data model (logical, derive actual Prisma schema)
Use UUID or cuid IDs, UTC timestamps, DB constraints and indexes. Better Auth owns its user/session/account/verification models according to current adapter requirements. Separate Profile from auth identity. Use enums and foreign keys; avoid storing private traits in public projection.

| Entity | Core fields / constraints |
|---|---|
| Profile | userId unique, displayName, dob private, pronouns/gender optional, academic details, status, onboardingCompletedAt |
| Eligibility | userId unique, ageStatus, campusStatus, photoStatus, verifiedAt, policyVersion; separate evidence references with restricted access |
| Consent | userId, purpose, version, grantedAt, revokedAt |
| ModePreference | userId+mode unique, enabled, visibility, preference fields, dealbreakers |
| Photo | ownerId, private objectKey, sortOrder, status, verificationState, content hash; no raw biometric embeddings |
| PromptDefinition / PromptAnswer | curated prompt, userId+promptId unique, answer, sortOrder |
| Interest / UserInterest | unique normalized slug; unique userId+interestId |
| LifestylePreference | userId+category unique, optional value, visibility, explicit matching consent |
| Like | senderId, recipientId, target photo or prompt (exactly one), comment, status; prevent duplicate active pair requests |
| Pass | actorId+targetId+mode unique, createdAt, optional expiration |
| Crush | actorId+targetId unique, status ACTIVE/REMOVED/CONSUMED, createdAt; max active enforced transactionally |
| Match | canonical user pair (lowId/highId)+mode unique, status, source, createdAt; no self match |
| FriendRequest / Friendship | directed request, canonical accepted pair unique, status |
| Conversation / ConversationMember | kind DATING/FRIEND/HANGOUT/GROUP, linked match/friendship/event unique where applicable; member status, read cursor, mute |
| Message / Reaction | conversationId, senderId, body/type, replyToId, clientMessageId; unique sender+conversation+clientMessageId; reaction uniqueness |
| Attachment | messageId, private objectKey, type, size, scan status |
| Hotspot | slug unique, name, aliases, category, mapX/Y, approved media, active |
| Hangout / HangoutMember | host, hotspot, start/end, capacity, join policy, visibility, status; unique event+user; accepted capacity invariant |
| Circle / CircleMember | interest group, visibility, membership and roles |
| Block | actorId+targetId unique; check both directions |
| Report | reporter, target type and validated target reference, selected evidence, status, reason |
| ModerationAction / AuditLog | actor, action, target, reason, timestamps; no secret payloads |
| VerificationSession | userId, providerSessionId unique, state, expiry, outcome, minimal audit; no raw frames |
| Notification / PushSubscription | owner, generic type, read status, endpoint/key material private; subscription ownership |
| OutboxEvent | type, aggregateId, minimal payload, dedupe key, retry state; transactionally recorded |

Index discovery status/mode and keyset pagination; messages by conversation+createdAt+id; hangouts by status/start/hotspot; directed pair requests and blocks in both directions. Use SQL checks or migration constraints for canonical pair, no self-links, valid dates and exactly one like target. Enforce maximum crush count and hangout capacity with serializable transactions or per-owner/row locks and retry; do not rely on client counts. Transactionally create match, conversation and outbox once. Keep matching and privacy queries server-side and return explicit DTO allowlists.

## API surface (suggested contracts)
Auth handled by Better Auth. All mutations validate input via Zod, session, eligibility, authorization, rate limit and appropriate origin/CSRF protections. Standard error shape `{code,message,requestId}`; no raw provider errors. Stable cursors and bounded limits. HTTP methods as appropriate; use idempotency keys where retries matter.

- `/api/me`, `/api/profile`, `/api/preferences`, `/api/consents`, `/api/account/delete`
- `/api/media/upload-intent`, `/api/media/finalize` (owner scoped, size/MIME validation, quarantine and scan)
- `/api/verification/session`, `/api/verification/result` (session owner binding, expiry, one-time completion; server retrieves provider outcome)
- `/api/discover?mode=`, `/api/likes`, `/api/likes/{id}/accept`, `/api/passes`, `/api/matches/{id}/unmatch`
- `/api/crushes` GET returns only own outbound entries; POST creates; DELETE removes; never return incoming pending state
- `/api/friends/requests`, `/api/friends`, `/api/circles`
- `/api/hotspots`, `/api/hangouts`, `/api/hangouts/{id}/join`, `/approve`, `/leave`, `/cancel`
- `/api/conversations`, `/api/conversations/{id}/messages`, `/read`, `/reactions`, `/api/realtime/token`
- `/api/blocks`, `/api/reports`, `/api/notifications`, `/api/push/subscriptions`, `/api/admin/*`
Server actions may replace equivalent HTTP mutations; keep domain behavior identical and documented.

## Providers and security
Neon pooled runtime connection and migration-compatible direct connection per current Prisma/Neon docs. Database credentials only server-side; separate dev/test/prod branches. Prisma migrations committed. Never query database from client. Better Auth secure cookies, session invalidation, rate limits on OTP and sensitive actions. Avoid public user enumeration. Use privacy-scoped signed R2 URLs with short TTL; verify access on issue, strip EXIF, quarantine until validated, random object keys, no public bucket. Signed URL revocation limitations documented; avoid persistent caching. Uploads must be scanned/validated before publish. AWS liveness uses narrowly scoped ephemeral client permissions if needed, no long-lived AWS credentials browser-side. Backend creates session, reads provider result, compares photos, controls pass, deletes captures/artifacts after approved processing. Verify region and SDK/browser behavior, calibrate thresholds and handle false negatives. Local mock provider only in explicit demo/test mode; production startup rejects mock config. No face matching against arbitrary people.

Ably channel permissions minted by backend after current membership/eligibility checks; use short-lived scoped tokens, revoke or expire on membership changes, broadcast minimal event IDs rather than private content, fetch authorized messages from API. Persist message before publish via outbox with deduplication and retries. No assumption of E2EE; state transport/storage protection accurately. Notification payloads generic. PWA service worker cache allowlist for static assets only; sensitive routes network-only/no-store; clear local app state on logout; no offline private message queue by default. Rate limiting must work across serverless instances (DB-backed or approved managed store), not just in-memory production counters. CSP, secure headers, input escaping, dependency scanning, secrets redaction, least privilege admin, audit logs, retention and backup/restore plan. No production session replay by default.

## Matching
Hard filters before ranking: active, age/campus approved, photo verified, same appropriate campus, enabled mode, mutual preferences, block exclusion, visibility/incognito, dealbreakers. Separate mode rankings. Proposed normalized weights: interests 25%, lifestyle 25%, prompts/personality 20%, intentions 15%, campus activities 10%, recency 5%. Missing/PRIVATE fields excluded and remaining weights renormalized; never infer sensitive habits. Use simple shared tags/text similarity; no LLM necessary. No accuracy or compatibility guarantees. Dealbreaker unknown handling explicitly disclosed and configurable. Stable tie breaker, diversity and exposure checks. Daily Spark idempotent by user+local day.

## Environment template (names illustrative; adapt to verified SDKs)
DATABASE_URL, DIRECT_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, APP_URL, EMAIL_PROVIDER_API_KEY, EMAIL_FROM, GOOGLE_CLIENT_ID/SECRET (optional), ABLY_API_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, AWS_REGION, AWS_ROLE_ARN (prefer workload identity where supported), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, SENTRY_DSN, DEMO_MODE, ENABLE_CANNABIS_PREFERENCES. `.env.example` placeholders only. Validate config per environment; no real keys in prompts or commits.
