# FLAMES — repository instructions

Build FLAMES, a mobile-first, installable campus dating and social discovery PWA for adult BIT Mesra students. Read all files in `docs/` before implementation. `docs/01-PRD.md` defines product behavior, `02-UI-UX.md` design, `03-ARCHITECTURE.md` technical contracts, `04-IMPLEMENTATION.md` execution and acceptance. Where they conflict, privacy and safety requirements take precedence. Record unresolved decisions in `docs/DECISIONS.md` rather than inventing product facts.

## Non-negotiables
- Next.js App Router, React, TypeScript strict, Tailwind, Neon PostgreSQL, Prisma, Better Auth, Motion; single full-stack app. Use pnpm. Verify current official package compatibility before installing; pin resolved versions and commit lockfile.
- Dating (Spark), friendship (Circle), and Hangouts are independent opt-in modes. Crush is confidential until mutual. No generic flame logo, no live user location, no institution email requirement.
- Photo verification via AWS Rekognition Face Liveness and CompareFaces; never claim it verifies age or enrollment. Adults only; production access must fail closed until a reliable age and campus eligibility process is configured. Development fixtures are synthetic and clearly marked. No fake production verification success.
- Lifestyle preferences optional and private by default. No substance procurement, facilitation, or substance-specific meetups.
- Never trust client user IDs, roles, verification results, or matching decisions. Authorize every server read/write. Keep secrets server-side. Do not commit real secrets, biometric captures, personal data, or production credentials.
- Use accessible, polished original UI, not default dashboard styling. Prefer Motion and CSS; GSAP only if justified. Reduced-motion support. Do not use generated photographs of real students or scrape student data.
- Do not deploy, purchase services, send messages to real people, or migrate a production database without explicit authorization. Implement real adapters and documented local substitutes; fail closed in production if missing configuration.

## Workflow
Inspect existing repository first; preserve user changes. Work through milestones in `04-IMPLEMENTATION.md` sequentially. Keep `docs/BUILD_STATUS.md` current with completed items, commands, test results, blockers and next steps. Run lint, typecheck, tests and build before claiming success. If an external credential is missing, proceed with unrelated work and deterministic local fixtures. Do not label mock integrations production-ready. Use migrations, not destructive database resets. Finish with setup instructions and actual test evidence.
