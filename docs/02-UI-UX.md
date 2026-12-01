# UI/UX and visual system

## Brand
Premium, playful, warm, editorial, mature, gender-inclusive. Not a Tinder clone or generic dashboard. No literal flame logo or stock heart logo. Proposed custom six-point asterisk inspired by the six-letter childhood game, or a cross-out/connection motif; final mark requires owner review. Build a simple original SVG placeholder mark with monochrome and app-icon variants. Do not imply final logo approval. Lowercase `flames.` wordmark optional. Tagline “More than a match.”

## Tokens (proposed)
Cream #FFF4EB, midnight #151116, coral #FF416C, ember #FF7255, peach #FFB76B; violet #A78BFA for Circle, amber #FFAD66 for Hangouts. Use accessible foreground/surface pairs; coral on cream may fail normal-text contrast, so use darker semantic variants for text. Light/dark via CSS custom properties; respect system preference and allow toggle. Neutral backgrounds with accents, not gradients on every surface. Typography: Geist or similarly readable sans, optional distinctive display face via licensed/self-hosted font. 4/8 spacing scale; 12–24px radius; clear hierarchy; minimum 44px comfortable tap targets. Safe-area insets and dynamic viewport units. Desktop: centered app shell with wider layouts for map/admin; no stretched mobile cards.

## Navigation and screens
Bottom navigation: Discover (Spark/Circle segmented toggle), Hangouts, Likes/Requests, Chats, Profile. Crush accessible from Spark and Likes, private list only. Notification bell and preferences accessible. Hide tabs in full-screen verification/celebrations as appropriate; preserve scroll/back behavior. Onboarding uses progress indicator, save drafts, permission rationale, graceful retry. Public landing has clear privacy explanation, 18+ notice and install guidance.

Screen inventory and required states:
- Landing/login/signup/recovery; onboarding steps (details, modes, photos, consent, liveness, prompts, interests, lifestyle, preferences, privacy, completion); eligibility pending/denied, camera denied, retry/review.
- Discover dating and friends; full profile; like/comment composer; incoming likes; pass; filters; no results; match reveal; Daily Spark; Crush list/add/remove/mutual reveal; date ideas; double dates; FLAMES game; missed connections.
- Friend requests, friends list, circles, group invite; Hangout feed, map, hotspot, detail, create/edit, participant requests, my hangouts, cancel/completed; no events/full/waiting.
- Chat inbox, chat thread, group chat, attachment/reply/reaction, message failure/retry, offline, read/typing controls, unmatch/leave.
- My profile/edit/preview/photos, settings (appearance, privacy, eligibility, notification, blocked users, account deletion, consent), reporting/support/guidelines.
- Admin desktop: users, report queue, restricted verification review, hotspots/events, actions and audit logs. No private content browsing.
Every network screen includes loading skeleton, meaningful empty, error/retry and offline states; no dead-end buttons. Distinguish sample data visually in demo.

## Interaction and motion
Motion for layout transitions, gestures, dialogs, navigation, profile paging. CSS for simple hover/focus/press, GSAP optional for elaborate timeline, Canvas optional for particles. Durations: press 80–150ms, micro 150–250ms, card 200–350ms, page 250–400ms, celebration 800–1500ms. Celebration for dating “Some connections just click.” Crush “So, it wasn't just you.” Two abstract marks converge into signature six-point symbol, profile avatars reveal only after server confirmation. No fire animation. Skippable, replay only by choice, do not block chat. Avoid excessive parallax and endless animation; pause offscreen and respect prefers-reduced-motion. Haptics optional and feature-detected; iOS web limitations expected. No autoplay audio.

## UX quality gates
Keyboard navigation and focus trapping/return in dialogs, semantic forms, accessible labels, screen-reader status for matching and errors, text contrast WCAG AA target, no color-only status. Test at 320/375/390/430px and desktop; mobile Safari/Chrome, installed and browser modes. Avoid hydration flashes; optimize images and lazy-load noncritical animation. No caching sensitive profiles/chats/verification in service worker or persistent client storage. Motion should feel premium and restrained; prioritize fast interaction over decoration.
