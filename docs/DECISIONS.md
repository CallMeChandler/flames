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

## Implementation decisions (recorded 2026-12-01, build session 2)

- **Repository:** pushed to `github.com/CallMeChandler/flames` (public) at the owner's request. Work continues on `build/remaining-work`. No other external account was used.
- **Staff roles:** created and removed only with `pnpm staff grant|revoke|list` by someone with database access. There is deliberately no web route. The command refuses to remove the last ADMIN, signs out revoked staff, and audits each change with actor `cli`. Staff can't decide their own eligibility in `/admin`; `pnpm staff approve <email>` is the audited operator path for bootstrapping the first admin (2026-12-03).
- **Staff test personas (2026-12-07):** `STAFF_TEST_PERSONAS=true` lets staff test likes, matches and chat against synthetic DEMO profiles (`pnpm personas seed`). Rules, enforced server-side in `demoScope` and `services/personas.ts`:
  - outside `DEMO_MODE`, demo profiles are visible **only to staff**, and demo profiles see **only staff**. Real members never see them, and a persona can't like, request or message a real member;
  - only an **ADMIN** can act as a persona (`/admin` → Test personas), only toward a staff account, through the same services members use; every action is audit-logged (message text is not copied into the log);
  - the switch defaults to off. Turn it off (or run `pnpm personas remove`) before real students join.
  - Photos: the owner chose AI-generated faces of people who don't exist over illustrations. Photos of real people (models, students) were refused: no consent to appear on a dating profile. Faces were hand-checked to clearly read as adults; anything that could look under 18 was discarded. The generator's licence is unclear, so the images are kept out of git (`.local/personas/`), used for staff testing only, and must never be used for launch or marketing.
- **Report triage:** severity order is a proposed default. Urgent: underage, exploitation, non-consensual imagery. High: unsafe meetup, harassment, substance procurement, hate. Everything else is normal. Claiming uses a conditional update so only one moderator wins.
- **Admin overview:** aggregate counts only, and any value from 1 to 4 shows as "<5". There's no per-user analytics and no third-party analytics SDK.
- **Chat images (`FEATURE_CHAT_IMAGES`, off by default):** image content is screened with AWS Rekognition `DetectModerationLabels`, using the same account and region as verification. The proposed block list covers sexual, violent/graphic, hate and drug-related labels; swimwear, alcohol, tobacco and gambling are allowed. **Owner to confirm.** Scanner errors fail closed. Production refuses to start with the mock scanner.
- **Open launch blocker:** label-based screening does **not** detect known child-abuse material. A hash-matching service (PhotoDNA-style) must be chosen before chat images are enabled in production.
- **GIFs (`FEATURE_GIFS`, off by default):** GIPHY adapter, server-side search plus a media proxy, so the provider never sees members' IPs or cookies. Content rating `g` by default. A GIF is stored as a provider id; its URL is never stored. The provider choice still needs a privacy review.
- **Double Dates (`FEATURE_DOUBLE_DATES`):**
  - **Who:** an organizer with a Spark match, plus a Circle friend who brings one of their own matches. All four must accept.
  - **Staged reveal:** until everyone accepts, each person sees only who they already know.
  - **Declines:** closing doesn't say who declined.
  - **Cancellation:** unmatch, unfriend, a block among the four, or account deletion cancels it.
  - **Limits:** expires after 7 days; at most 3 in progress per person. These limits are proposed defaults.
  - **No separate setting:** the per-invite acceptance is the "opt-in". There is no profile-level Double Dates toggle.
- **Missed Connections (`FEATURE_MISSED_CONNECTIONS`):**
  - **Event-anchored:** a post is tied to a hangout the author attended, and only that hangout's accepted attendees can see it. There's no location- or time-based posting, so nobody can be tracked.
  - **Pre-moderated:** contact details are refused, appearance words are flagged, and every post waits for staff approval.
  - **Anonymous to readers:** responders are revealed to the author only. Accepting creates a friendship and a chat.
  - **Windows:** posting closes after 72 hours and posts expire after 7 days. Both are proposed defaults.
- **Retention:** `RETENTION_*` settings exist for notifications, closed chats, ended hangout chats, report evidence, verification sessions and audit logs. **All are off by default.** The schedule is still an owner/legal decision; suggested values are in `.env.example` comments.
- **Error monitoring:** still not added. Sentry or similar sends data to a third party and needs the owner's account choice and a privacy review. `SENTRY_DSN` stays reserved.
- **Accounts confirmed (2026-12-02):**
  - Neon: dedicated FLAMES account `admin.flamesapp@gmail.com`; project `flames` (`aws-ap-southeast-1`); `staging` for testing; `production` left empty until launch.
  - Vercel: the owner's personal account, which owns the GitHub repo.
  - Email: Nodemailer over SMTP instead of Resend. Staging sends from the FLAMES Gmail with an app password.
- **Photo storage:** the owner chose Neon Object Storage over R2 because R2 needs a card. A generic S3-compatible adapter (`STORAGE_PROVIDER=s3`, `S3_*` settings with explicit credentials and path-style addressing) serves Neon now and can serve R2 or AWS S3 later with settings only. Known trade-off: Neon's free plan counts downloads against a 5 GB/month transfer allowance shared with the database, so revisit before the pilot.
- **Ably SDK:** new Ably accounts are billed per monthly active user and reject the legacy `ably` package. Server code uses `@ably/pubsub-server`, which is exempt from MAU counting with the API key. Browsers use `@ably/pubsub-device`, with tokens carrying the member id as `clientId`. The free plan caps MAU at 500 (see Ably pricing); revisit before a larger pilot.
- **AWS:** a classic account (not the "new AWS experience", which region-locks to Sydney). Rekognition runs in **ap-south-1 (Mumbai)**, so face checks are processed in India. Staging uses IAM user `flames-staging-server` (Rekognition in Mumbai, plus assuming the browser role) and role `flames-staging-liveness-client` (StartFaceLivenessSession only, 15-minute credentials). Production should switch the server to Vercel OIDC instead of an access key.
- **Liveness pass mark (staging, 2026-12-03):** the first real attempts (the owner, ordinary indoor light, two tries) scored 78 against the placeholder 85 and failed. AWS's guidance is 50–60 to stop presentation attacks and 80–90 for deepfake resistance in good light. Staging uses **70**. Production needs a calibrated value from consented tests on real phones. After a failed attempt the app now shows AWS's retry hints (lighting, framing, obstruction), stored as codes only.
- **Database driver on Vercel:** `DB_DRIVER=neon` (Neon serverless driver over WebSockets) with the pooled `DATABASE_URL`. Migrations use the direct URL (`DIRECT_URL`). Connections use `sslmode=verify-full`. Interactive transactions wait up to 10s for a connection (Prisma's default 2s was too tight against a remote database).
- **Hosting config:** `vercel.json` schedules the maintenance cron every 15 minutes. The cron endpoint accepts GET (what Vercel sends) as well as POST. Nothing has been deployed.
- **Visual direction (2026-12-29):** "the last page of your notebook" replaces the proposed cream/coral tokens and the swipe deck. The owner asked for something that doesn't feel like Hinge, Bumble or Tinder. **Owner to confirm** the logo, palette and Shrikhand/Kalam/Geist typefaces.
  - **A like is a sticker** dragged (or tapped) onto a photo or an answer, with an optional handwritten note. The API stores the sticker's name and position in percent, checked by the server and by a database constraint.
  - **A pass is turning the page.** There's no swiping. Turning the most recent page back deletes only your own pass, and nobody is told.
  - **A match plays the FLAMES game** with both first names. The result is for fun, is computed on the device and is never stored or used in ranking.
- **Bans (2026-12-29):** an ADMIN can ban an account ID, an email address, or both. Moderators can suspend but not ban.
  - **No IP bans**, at the owner's request: hostels and campus Wi-Fi share addresses, so one ban would lock out hundreds of people. IP addresses aren't stored for this.
  - **Email matching** ignores case and `+tags`, and dots for Gmail, so simple variations don't get around a ban.
  - **Effect:** signed out everywhere, hidden from everyone, future hosted hangouts cancelled, and no sign-in codes. The sign-in screen says the same thing for a banned address as for any other; the explanation goes to the inbox, so the form can't be used to look up who is banned.
  - **Staff can't be banned** until their role is removed, and nobody can ban themselves.
  - **Survives deletion:** the ban list keeps the banned address after the account is deleted, or deleting would undo the ban. The privacy page says so. How long to keep it is an **owner/legal decision**; today it's kept until lifted.
  - Overturning an appeal or unsuspending is refused while a ban is active. Lift the ban first.
- **Free right now (2026-12-29):** the owner asked for a "smoke-up / sutta buddy" feature: say you'll be at a canteen in 10 minutes and let people join. It's built as a **general** short-notice plan (take a break, sutta break, chai, food, walk).
  - **Sutta break (owner decision, 2026-12-29):** the first version had no tobacco option, because `CLAUDE.md` ruled out substance-specific meetups. The owner removed that rule and asked for the option. It's only a label for meeting up: nothing about buying, selling or sharing cigarettes, and the notification to friends doesn't mention it. Drugs and alcohol are still ruled out by the community guidelines.
  - **Legal advice is still needed before launch:** Indian law restricts selling tobacco near colleges, promoting it and smoking in public places. To remove the option, delete `sutta` from `QUICK_PLANS`.
  - The rule removed from `CLAUDE.md` also said lifestyle preferences are optional and private by default. That behaviour hasn't changed; `docs/01-PRD.md` still requires it.
  - **Rules:** starts in 5 to 30 minutes, disappears 45 minutes after it starts, one at a time per person, 8 a day, up to 8 people. There's no free text, so it needs no moderation.
  - **Who sees it:** everyone in Hangouts, or friends only. The sheet says so before posting. It names a chosen public spot and never uses anyone's location.
  - **Friends who use Hangouts get a notification** ("A friend is free right now", no name). It follows the Hangouts notification switch.
- **Campus map and spots (2026-12-29):** the map is drawn from OpenStreetMap data (ODbL, credited on the map) by `pnpm map:build`, and ships with the app, so members' phones never contact a map provider.
  - The 19 places from the owner's list plus Turchi are in `prisma/fixtures/catalog.ts` and are loaded by `pnpm db:catalog`.
  - 12 were found on OpenStreetMap. "Sports Ground" is its "BIT Playground", and "H4 Food Trucks" is placed beside Hostel 4. **Owner to confirm.**
  - IC Arena, Techno, Chunnu Pan Shop, Nescafé, Domino's, Turchi, Riverside and Campus Walk aren't on OpenStreetMap. They can be chosen, and an admin adds their pins in `/admin` → Hotspots. We don't guess positions.
