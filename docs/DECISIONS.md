# Decisions and launch blockers

## Agreed
BIT Mesra audience; equal dating/social discovery; campus hangouts; mandatory live face/photo matching; no official college email or ID upload in initial verification; Next.js React PWA, Neon Prisma; premium restrained motion; no literal flame logo; lifestyle compatibility and Crush.

## Proposed defaults (owner may revise)
Spark/Circle/Hangouts naming, five active crushes, 3–6 photos and three prompts, personal email auth with optional Google, Better Auth, Ably, R2, AWS Rekognition, Serwist, Vercel, colour tokens, six-point logo placeholder, scoring weights, free beta. These are architectural/product assumptions, not validated research or final brand approval.

## Open / public launch blockers
- Reliable age and campus eligibility assurance without mandatory campus email or student ID; photo verification alone is insufficient.
- Biometric consent, processor/region, retention and deletion policy; legal and privacy review; calibrated liveness/face thresholds and real device tests.
- Real hotspot inventory and rights to any photographs; final logo/typography approval.
- Authentication delivery provider, credentials, production hosting/provider terms and budget.
- Cannabis-related fields require local legal/privacy review; default disabled in production.
- Moderation staffing, incident response and abuse escalation, retention/export/deletion policies.
- No external services provisioned, no repository initialized by this handoff, no implementation or tests performed yet.

## Implementation decisions (recorded 2026-12-01, build session 1)
Engineering choices made within the spec. Product/owner decisions remain open above.

- **Accounts/services:** none used. No Neon, AWS, Cloudflare, Ably, Resend, Google or Vercel account was touched. Local development uses an embedded PostgreSQL 18 (`embedded-postgres` npm binaries) and labelled local adapters. The owner must confirm which accounts to use before any provisioning.
- **Versions (verified on npm 2026-12-01, pinned):** Next 16.4.6, React 19.3.1, Prisma 7.10.1 (stable; npm `latest` tag pointed at an 8.0 RC, which was avoided), Better Auth 1.7.29, TypeScript 6.0.3 (TS 7 is not supported by typescript-eslint, which requires <6.1), ESLint 9.39.5 (eslint-plugin-react/import/jsx-a11y don't support ESLint 10), Tailwind 4.3.5, Motion 14, Zod 4, Vitest 5, Playwright 1.65.
- **Sign-in method:** personal-email OTP (6 digits, 10 min, 5 attempts, hashed at rest, DB-backed rate limits). Chosen over magic links because links open in the browser rather than the installed PWA. Magic link can be added later. Google OAuth activates only when credentials are configured.
- **Email provider adapter:** Resend HTTP API (placeholder choice; swappable). Not provisioned.
- **Eligibility:** two providers. `dev_self_declaration` (demo only) and `manual_review` (staff approve age/campus, ADMIN-only, audited). Production additionally requires `LAUNCH_ELIGIBILITY_APPROVED=true`, otherwise community access stays closed (`LAUNCH_GATE_CLOSED`). Manual review is **not** asserted to be a reliable launch process; that remains an owner/legal decision. DOB is immutable after first entry; under-18 is denied immediately.
- **Verification flow:** liveness reference frame compared to each unverified photo. Exactly one face ≥ threshold → photo approved. One face below threshold → photo rejected. 0 or 2+ faces → human review (never identification). Photo Verified requires ≥1 approved solo match. New photos added later need a fresh liveness check (no reference frame is retained). AWS session created without S3 output so AWS doesn't persist images. Thresholds default 95/85 and **must be calibrated**.
- **Lifestyle in matching:** used only when visibility ≠ PRIVATE **and** per-field `matchingConsent` is on. PRIVATE and "prefer not to say" count as unknown. Dealbreakers apply in both directions. Unknown handling defaults to INCLUDE and is disclosed in the UI. MATCH_ONLY values are displayed only to active matches/friends. Cannabis is gated by `ENABLE_CANNABIS_PREFERENCES` (default false).
- **Discovery ranking:** computed per request over the eligible candidate set with keyset cursor (score, id). Adequate for pilot scale (hundreds to low thousands); revisit with precomputation if the candidate pool grows large.
- **Gender** is collected for matching but not shown on profiles (pronouns are shown if provided).
- **Crush:** separate per-actor and per-pair advisory locks inside SERIALIZABLE transactions. A mutual crush re-checks visibility in both directions before reveal. A regular like→match silently consumes any crushes (no crush reveal). The response for a non-mutual add is identical regardless of the target's state. Known residual: response latency differs slightly on the mutual path.
- **Realtime:** per-user channels (`user:{id}`), subscribe-only tokens, events carry IDs only. Typing is relayed server-side (no client publish rights). Membership changes therefore need no token revocation.
- **Chat attachments/GIFs:** schema prepared (Attachment with scan status). Upload + scanning **not exposed** until a scanning approach is chosen. GIFs not integrated (needs a privacy-reviewed provider).
- **Account deletion:** hard delete of identity + personal data. Authored message text is erased. 1:1 conversations, hosted hangouts and owned circles are removed. Report evidence snapshots are retained under the (still undefined) moderation retention policy, which is an **open launch blocker**.
- **Service worker:** hand-written static-only worker (`public/sw.js`) instead of Serwist, because Next 16 builds with Turbopack and the cache allowlist must stay minimal and auditable.
- **`<img>` instead of `next/image`** for member media: images are short-lived signed URLs to private objects, and the Next optimizer would proxy/cache private photos server-side.
- **CSP:** per-request nonce for scripts (`strict-dynamic`, plus `wasm-unsafe-eval` for the liveness detector). `style-src 'unsafe-inline'` is required by Motion/SSR style attributes. `Permissions-Policy: geolocation=()` enforces "no live location" at the browser level. The AWS liveness CDN/endpoint allowlist must be verified on real devices.
- **Hotspots/map:** 8 fictional demo hotspots on an illustrative SVG map (coordinates 0–1000). The real inventory and photo rights are still owner inputs.
- **Logo:** original six-slot asterisk (F·L·A·M·E·S) placeholder with mono/app-icon variants. **Not final brand approval.**
