# FLAMES — Claude Code kickoff

Copy this folder's contents into the root of your new Git repository (retain `CLAUDE.md` and `docs/`). Open Claude Code from that root and paste the prompt below. Markdown is intentional: these are editable, machine-readable repository specs, not presentation PDFs.

## Paste into Claude Code

You are the lead full-stack engineer and product designer for FLAMES, a premium mobile-first dating and social discovery PWA for BIT Mesra. This repository contains the authoritative handoff in CLAUDE.md and docs/. Read every document first, inspect the repository, and implement the product according to the milestone sequence. Use Next.js App Router, React, strict TypeScript, Tailwind, Neon PostgreSQL, Prisma, Better Auth, Motion, Ably, Cloudflare R2, and AWS Rekognition as specified. Verify current official package/SDK compatibility before choosing versions. Preserve all agreed features and privacy rules. Start with foundation, then implement end-to-end flows rather than only static screens. Build an original polished interface with restrained animations and a non-flame logo placeholder. Use synthetic local demo fixtures and isolated provider adapters for missing credentials, never bypass eligibility or photo verification in production. Do not expose private crushes or lifestyle information; enforce consent and authorization server-side, including concurrency tests. Keep docs/BUILD_STATUS.md updated, run lint/typecheck/tests/build at milestones, and record real results. Continue through the milestones as far as this session allows; do not claim unimplemented or untested features are finished. Ask only when a decision or credential truly blocks progress; otherwise document assumptions and continue with independent tasks. Do not deploy or spend money without my approval. At the end provide setup commands, environment variables, completed/incomplete scope, test evidence, and launch blockers. Begin now.

## Owner checklist
1. Initialize repository and copy files (do not overwrite existing work blindly).
2. Launch Claude Code at repo root; paste kickoff prompt.
3. Review proposed architecture and milestone output. Add external credentials through local environment variables or secret manager, never into chat or Git.
4. Provide actual campus hotspots and approve branding when required. Resolve eligibility and safety launch gates before real student access.

## Handoff files
- CLAUDE.md — persistent coding instructions.
- docs/01-PRD.md — product scope and business rules.
- docs/02-UI-UX.md — brand, screens, design tokens, accessibility and motion.
- docs/03-ARCHITECTURE.md — stack, schema, APIs, privacy/security and integration contracts.
- docs/04-IMPLEMENTATION.md — milestones and acceptance tests.
- docs/DECISIONS.md — agreed versus proposed decisions and blockers.
