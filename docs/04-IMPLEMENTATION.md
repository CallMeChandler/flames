# Implementation roadmap and acceptance criteria

Work in small verified milestones. Read the repository before changes. Maintain BUILD_STATUS.md with actual results. Do not stop after scaffolding or visual mockups; implement end-to-end vertical slices. External credentials are not necessary for local synthetic testing. Never claim production-ready solely because demo works.

## M0 — Foundation
Initialize Next.js App Router, TypeScript strict, Tailwind, pnpm, lint/format/typecheck/test scripts, env schema, Prisma, local test Postgres (Docker optional), Neon configuration, CI, accessible theme tokens, responsive shell, branded SVG placeholder, error/loading states. Add `.env.example`, `.gitignore`, README. Verify lint, typecheck, unit test and production build. Synthetic seeds: adult fictional profiles, fake hotspots, no real student names/photos or real sensitive preferences. Production must reject demo mode.

## M1 — Accounts, onboarding and verification
Implement Better Auth, personal email sign-in via configured delivery adapter, session management, secure profile draft, consent, age/campus gate, mode preferences, photo upload and verification adapters. Add local test mail/storage/verification adapters explicitly isolated. Integrate real AWS liveness and photo comparison; document IAM and region setup, required testing and data deletion. Profile publication guarded server-side. Eligibility gate cannot be bypassed with DOB self-report or demo flags in production.
Acceptance: expired sessions fail; client cannot set verified; another user's photo/session denied; raw artifacts cleaned; new photos withheld until approved; incomplete/unverified accounts cannot access discovery; deny underage or unapproved campus status; camera denial/retry works.

## M2 — Discovery, likes, Crush, lifestyle
Implement filtered profile DTOs, stable paging, prompts and photos, mode-specific preference editing, private pass, like/comment, incoming likes, mutual match, Crush list and mutual reveal, lifestyle visibility and optional dealbreakers, deterministic recommendation ranking. Add Daily Spark and date ideas.
Acceptance: hidden/blocked/ineligible profiles absent; incognito respects mode; no private lifestyle field in responses; missing data not inferred; crush recipient receives no event or API evidence; duplicate/concurrent crush requests create at most one match/chat; max count enforced with concurrent requests; block prevents reveal; normal like does not reveal crush; one-time celebratory motion only after commit. Verify tests for each mode.

## M3 — Realtime messaging and notification
Conversation membership authorization, durable messages, pagination, replies, reactions, optional read/typing, outbox and scoped Ably tokens, reconnect, generic notifications, web push opt-in. Attachments only with scanning and private access. Implement mute/unmatch/leave/block.
Acceptance: nonmembers cannot read, write, subscribe or access attachments; duplicate client message ID is idempotent; reconnect recovers missed messages; blocked users cannot DM; removed membership no longer receives message content; notification previews disclose no sensitive details; offline errors recover gracefully.

## M4 — Circle and Hangouts
Friend discovery/request/accept/remove, friend chats, circles and explicit invitations. Hotspot directory and custom SVG demo map, event feed, create/approve/join/leave/cancel, participant groups, group chat and archive. Use fictional placeholders pending real campus inventory.
Acceptance: no cross-mode romantic implication; concurrent join cannot oversubscribe; nonhost cannot approve/cancel; private event visibility enforced; removed participant denied chat; event start/end validated; no user GPS collected.

## M5 — Extended product scope
Double dates, original FLAMES game (entertainment disclaimer), moderated Missed Connections, interest circles and private groups, richer date ideas, optional GIF adapter. Do not release features with incomplete safety or consent checks. Use feature flags default off for incomplete capabilities. No substance-specific hangouts or search directory, except the "Sutta break" label on Free right now plans (owner decision, 2026-12-29). Cannabis preference feature requires owner/legal review before enabling in production.

## M6 — Safety, admin and PWA hardening
Admin roles, report queues, selected evidence, audit trails, appeal, suspension, delete/export workflow, retention configuration, moderation documentation. Add install manifest/icons, static-only service worker, standalone safe areas, install guide for iOS/Android. Privacy-respecting analytics and error monitoring, rate limits, CSP and security headers, dependency audit. Security is continuous across milestones, not deferred here.
Acceptance: user cannot escalate role; admin access audited and minimized; blocked users excluded across modules; deletion workflow removes or appropriately restricts data; no secret/PII logs; service worker never caches private routes; logout clears sensitive state. Test installed PWA on real iOS/Android before launch; record actual devices/results rather than fabricate.

## M7 — Release readiness
Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, integration tests with isolated test DB, Playwright end-to-end suite. Include desktop and mobile viewports, keyboard, reduced motion, negative authorization and race condition tests. Add README deployment and configuration steps. Test migrations from empty DB and rollback/recovery plan. Ensure no secrets or real data in repo. Launch is blocked until real age/enrollment assurance, consent/retention legal review, moderation staffing, AWS accuracy/liveness validation, genuine hotspot list, approved brand and provider configuration are complete. Do not deploy without explicit owner approval.

## Definition of done for each milestone
Working UI plus domain services, real schema/migrations, authorization, tests, error/loading/empty states, responsive accessibility, docs and actual command outcomes. Tests skipped due to missing external credentials must be listed as skipped, not passed. Keep unresolved scope feature-flagged. Commit only if requested; otherwise leave changes ready for review. Summarize final file changes, setup commands, completed vs incomplete requirements and remaining launch blockers.
