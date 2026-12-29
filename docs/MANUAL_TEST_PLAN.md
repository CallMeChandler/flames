# Manual test plan (local, no accounts needed)

Work through this in order. Each section builds on the one before: the matches, friendships and hangouts you make early are used later by Double Dates, Missed Connections and the admin checks. Tick boxes as you go. If something doesn't match the **Expect** line, note it using §18.

Everything here runs on the local substitutes: no email is sent, verification is simulated, and photos stay on your disk. What can only be tested with real accounts is listed at the end.

---

## 0. Setup (once, ~5 min)

**Start fresh.** This is recommended, because earlier automated runs left extra test users and messages behind.

```bash
# stop any running `pnpm db:start` and `pnpm dev` first (Ctrl+C)
rm -rf .local/pg/dev .local/storage
pnpm db:start                 # terminal 1, leave running
pnpm db:deploy && pnpm db:seed   # terminal 2
pnpm dev                      # terminal 2 → http://localhost:3000
```

**Four people at once.** Each person needs their own cookie jar, so use four separate browser profiles. Private windows of the *same* browser share one session, so they won't work. For example:

| Window | Browser | Signs in as |
|---|---|---|
| A | Chrome (normal) | `ira.demo@example.test` |
| B | Chrome (Incognito) | `kabir.demo@example.test` |
| C | Firefox (normal) | `meher.demo@example.test` |
| D | Firefox (Private) | `vihaan.demo@example.test` |
| (admin) | any spare profile, or reuse one later | `admin.demo@example.test` |

Ira and Meher are women seeking men; Kabir and Vihaan are men seeking women. All four have Spark and Circle on, so they can see each other in discovery.

**Sign-in codes:** open **http://localhost:3000/dev/mailbox** in any window. Every code "sent" appears there.

**Test images** are in `.local/test-photos/`:

| File | Use | What the simulator does |
|---|---|---|
| `profile-1..4.jpg` | normal profile photos | match the face → approved |
| `verify-no-face-801.jpg` | profile photo | "no face" → goes to admin photo review |
| `verify-group-802.jpg` | profile photo | "group photo" → goes to admin photo review |
| `verify-mismatch-803.jpg` | profile photo | "different person" → rejected |
| `too-small-150.jpg` | profile photo | refused: too small |
| `not-really-an-image.jpg` | profile photo | refused: can't be read |
| `chat-ok.jpg` | chat photo | passes the image scan |
| `chat-flagged-647.jpg` | chat photo | fails the image scan |

Use **Chrome DevTools → device toolbar** (Ctrl+Shift+M) at 375px wide for most checks. The app is mobile-first.

---

## 1. Landing and sign-in

- [ ] Open `/` signed out. **Expect:** the 18+ notice, a privacy explanation and install guidance. Nothing overflows sideways at 320px.
- [ ] Visit `/discover` signed out. **Expect:** redirected to sign-in.
- [ ] Sign in with a made-up email, e.g. `you1@example.test`. Get the code from the mailbox. **Expect:** you land on onboarding.
- [ ] Sign out, request a code, type a wrong code 5 times. **Expect:** after 5 tries you have to request a new code.
- [ ] Press "Send code" repeatedly. **Expect:** it gets rate-limited with a clear message, not a crash.

## 2. Onboarding, as a new user (`you1@example.test`)

- [ ] **Details:** enter a date of birth under 18 on a *different* new email (`you2@…`). **Expect:** blocked with an explanation. Signing back in still shows the block, because the DOB can't be changed.
- [ ] **Details:** back on `you1`, enter an adult DOB and continue. Go back a step. **Expect:** the DOB field is locked.
- [ ] **Modes:** try turning everything off. **Expect:** you must keep at least one mode.
- [ ] **Photos:** upload `too-small-150.jpg` and `not-really-an-image.jpg`. **Expect:** a friendly error for each and no broken tile.
- [ ] **Photos:** upload `profile-1.jpg`, `profile-2.jpg`, `profile-3.jpg`, `verify-mismatch-803.jpg` and `verify-group-802.jpg` (5 photos). **Expect:** Continue unlocks once there are at least 3. Publishing later needs 3 *approved* photos, which is why there are three normal ones.
- [ ] **Verify:** read the consent notice. It must not claim to check your age or enrollment. Try **Preview camera**, then deny the camera permission. **Expect:** a clear message and a way to retry.
- [ ] **Verify:** click **Simulate fail**. **Expect:** a "didn't work" state with retry.
- [ ] **Verify:** click **Simulate pass**. **Expect:** the three profile photos are approved, the 803 photo is rejected as not matching, and the 802 group photo is held for review. It isn't shown on your profile; you'll decide it in §13.
- [ ] **Leave and resume:** close the tab, sign in again. **Expect:** you resume at the step you were on.
- [ ] **Prompts / interests:** answer prompts and pick interests, then **skip Lifestyle**. **Expect:** the skip is allowed.
- [ ] **Preferences / privacy:** set them, then finish. **Expect:** the publish screen, then Discover.

**Optional: the stricter campus check.** Set `ELIGIBILITY_PROVIDER=manual_review` in `.env` and restart `pnpm dev`. Sign up `you3@…`. **Expect:** after onboarding, a "you're in the queue" screen and no Discover access. Approve them in Admin → Eligibility (§13). Set it back to `dev_self_declaration` when you're done.

## 3. Spark discovery (A = Ira)

- [ ] Discover shows full profiles with a **Photo Verified** badge. Scroll to the end. **Expect:** no duplicate profiles and a proper end state.
- [ ] Open the **Daily Spark** card. **Expect:** the same person all day, even after a refresh.
- [ ] Pull the **Next page** corner to the left, then let go early. **Expect:** the page falls back. Pull it further, or tap it. **Expect:** the page turns, and they don't come back after a refresh.
- [ ] Tap the **back arrow** after turning a page. **Expect:** the same person comes back.
- [ ] **Like Kabir:** drag a sticker onto one of his **photos**, write a note and press **Send to Kabir**. **Expect:** "Sent to Kabir". Also try dropping a sticker off the page. **Expect:** it flies back.
- [ ] Check profiles for leaks. **Expect:** no DOB, email or gender, and lifestyle info only where it's shared publicly.

## 4. Likes and matching (B = Kabir)

- [ ] Kabir → **Likes**. **Expect:** a folded note. Unfold it to see Ira's sticker where she put it on the photo, and her note.
- [ ] Kabir accepts. **Expect:** a celebration ("Some connections just click.") in **both** A and B. It shows once only and can be dismissed. With DevTools → Rendering → *prefers-reduced-motion*, it should still appear, just without heavy animation.
- [ ] Both open **Chats**. **Expect:** a new Spark chat.

## 5. Crush (C = Meher, D = Vihaan)

- [ ] Meher → Discover → **Crush list** → add Vihaan. **Expect:** a neutral confirmation. Vihaan sees nothing anywhere: no notification, no badge, nothing in Likes.
- [ ] Try adding more than 5 crushes as Meher. **Expect:** the limit message at 5.
- [ ] Vihaan adds Meher. **Expect:** both get the mutual reveal ("So, it wasn't just you."), and a chat opens.
- [ ] Remove one of Meher's other crushes. **Expect:** it's gone; nobody is told.

## 6. Chat (A ↔ B, two windows side by side)

- [ ] Send messages both ways. **Expect:** they appear live without refreshing.
- [ ] Type in A. **Expect:** "Ira is typing…" in B.
- [ ] Read in B. **Expect:** "Seen" under A's last message.
- [ ] Tap a message to react; use ↩ to reply. **Expect:** the reaction and the quoted reply show in both windows.
- [ ] DevTools → Network → **Offline** in A, then send. **Expect:** the offline banner and "Not sent — tap to retry". Go back online and retry. **Expect:** it sends once (no duplicate).
- [ ] **Photo button** → `chat-ok.jpg`. **Expect:** the image appears in both windows, with no coloured frame around it.
- [ ] **Photo button** → `chat-flagged-647.jpg`. **Expect:** "This photo can't be sent…" and nothing appears in B.
- [ ] **GIF button** → search "hi" → pick one. **Expect:** an animated DEMO GIF in both windows.
- [ ] In B, ⋯ → **Mute for a week**, then send from A. **Expect:** no new notification for B (the message itself still arrives).
- [ ] ⋯ → **Date ideas**. **Expect:** a list of demo campus spots.

## 7. Circle: friends and interest circles

- [ ] Ira → Discover → switch to **Circle** → find Meher → **Add friend** → **Send request**.
- [ ] Meher → **Likes** → **Requests** → accept. **Expect:** both see each other under Friends, and a friend chat opens.
- [ ] Ira → `/circles` → **Join** "Board Game Table". **Expect:** its group chat appears in Chats.
- [ ] Ira → **New** → create an **Invite only** circle → **Invite friends** → invite Meher. **Expect:** Meher is shown as "Invited".
- [ ] Meher → `/circles`. **Expect:** **Accept invite** and **Decline** buttons. Accept it. **Expect:** Meher is in the group chat.
- [ ] Kabir (not a friend of Ira) opens `/circles`. **Expect:** he can't see the invite-only circle.
- [ ] Kabir → **Report** on "Board Game Table", with reason **Spam**. You'll see it in admin later.

## 8. Double Dates (all four windows)

The setup now exists: Ira↔Kabir and Meher↔Vihaan are matches, and Ira↔Meher are friends.

- [ ] Ira → chat with Kabir → ⋯ → **Plan a double date** → pick Meher, optionally a spot and a note → **Send invite**.
- [ ] Kabir → Chats → **Double dates**. **Expect:** nothing yet. He's only asked once Meher says yes.
- [ ] Meher → Chats → **Double dates**. **Expect:** Ira's name, but **not Kabir's** (shown as "Ira's date"). Click **Choose your date** → Vihaan → **Ask them**.
- [ ] Kabir's view **Expect:** Ira's name, but Meher and Vihaan appear only as placeholders. Vihaan's view: Meher's name; Ira and Kabir as placeholders.
- [ ] Kabir → **I'm in**, then Vihaan → **I'm in**. **Expect:** all four names visible to everyone, and a 4-person **Double date** chat with a safety message at the top.
- [ ] In that chat, ⋯ → **Report a member**. **Expect:** a list of the other three people.
- [ ] Start a **second** double date and have Vihaan **Decline**. **Expect:** everyone sees "Not happening this time", and nobody is told who declined.
- [ ] In the confirmed double date, ⋯ → **Call off double date**. **Expect:** the chat closes for all four.

## 9. Hangouts

- [ ] Ira → Hangouts → browse **Feed**, **Map** and **Mine**. The map should show spots on the illustrated map and never ask for your location.
- [ ] Ira → **Free right now?** → pick a spot and 10 minutes → **Put it up**. **Expect:** a countdown note at the top for everyone. Kabir can **Join** from it, and Ira can't put up a second one until it ends or is cancelled.
- [ ] Ira → **Host a hangout**: approval-based, capacity 3, starting tomorrow. **Expect:** it appears in the feed.
- [ ] Kabir → open it → pull off the **Ask to join** tab. Letting go early must not send a request. Ira approves. **Expect:** Kabir is in the hangout chat.
- [ ] Vihaan → request to join. Ira approves. **Expect:** the hangout shows **Full**, and Meher can't join.
- [ ] Ira removes Vihaan. **Expect:** Vihaan loses chat access and can't rejoin.
- [ ] Create a **Friends only** hangout as Ira. **Expect:** Meher (a friend) sees it; Kabir (not a friend) doesn't.
- [ ] Ira cancels a hangout. **Expect:** everyone sees "Cancelled" and the chat closes.

## 10. Missed Connections

- [ ] Ira → **Free right now?** → pick a spot and 10 minutes → **Put it up**. **Expect:** a countdown note at the top for everyone. Kabir can **Join** from it, and Ira can't put up a second one until it ends or is cancelled.
- [ ] Ira → **Host a hangout**: open joining, **starting about 2 minutes from now**, lasting 1 hour. Kabir joins.
- [ ] Wait until the start time, then Ira opens the hangout page. **Expect:** a "Missed connections" section with a post box.
- [ ] Post `my insta is xyz, we talked chess`. **Expect:** refused (contact details).
- [ ] Post `You were wearing a blue hoodie and we talked about chess`. **Expect:** accepted, marked as waiting for review. Admin will see it flagged.
- [ ] Kabir opens the hangout. **Expect:** no post visible yet.
- [ ] Admin approves it (§13). Kabir refreshes. **Expect:** the post, with **no author shown**. Tap **That might be me**.
- [ ] Ira refreshes. **Expect:** "Kabir thinks it might be them" → **Connect**. **Expect:** a friend chat opens for both.
- [ ] Meher (who didn't attend) opens the same hangout page. **Expect:** no Missed connections section.

## 11. Notifications

- [ ] The bell shows an unread count after likes, matches, requests and double-date updates. **Expect:** text is generic ("Someone liked your profile"), never names or message text.
- [ ] Settings → Notifications: turn a category off, trigger it again. **Expect:** no new notification for that category.
- [ ] Optional push: add `NEXT_PUBLIC_ENABLE_SW=true` to `.env`, restart, turn on push in Chrome. Unregister the service worker in DevTools → Application when you're done.

## 12. Settings, privacy and your data (use a spare account like `you1`)

- [ ] **Theme:** Light / Dark / System all work, and text stays readable in dark mode.
- [ ] **Incognito (Spark):** as Kabir, turn it on. **Expect:** Meher no longer sees Kabir in Discover. Kabir likes Meher. **Expect:** Meher can now see him.
- [ ] **Pause Spark** as Vihaan. **Expect:** he vanishes from Spark discovery but still shows in Circle.
- [ ] **Turn Spark off** as Meher (Settings → modes). **Expect:** her other active crushes and pending likes are cleared. Turn Spark back on afterwards.
- [ ] **Pause account** (Settings). **Expect:** hidden everywhere until resumed.
- [ ] **Lifestyle:** set a field to Private / Match only / Public, and check what others see.
- [ ] **Consents:** withdraw lifestyle matching. **Expect:** lifestyle no longer affects matching.
- [ ] **Blocked people:** block someone from their profile (⋯), check they disappear everywhere, then unblock from Settings.
- [ ] **Download my data.** Open the JSON. **Expect:** your own data, and **no incoming crushes** (nobody else's secrets).
- [ ] **Delete account** with a throwaway (`you1`): type DELETE. **Expect:** signed out. Signing in again with the same email starts from scratch. Any 1:1 chat partner sees the chat gone.

## 13. Safety and admin (admin window: `admin.demo@example.test` → `/admin`)

Before starting, as Ira, report Kabir: ⋯ → Report → **Harassment**, with recent messages included.

- [ ] **Overview:** only numbers, with small counts shown as "<5".
- [ ] **Report queue:** Ira's report (High) appears above Kabir's circle report (Normal). Open it. **Expect:** only the messages Ira chose.
- [ ] **Claim** the report. **Expect:** it moves to IN_REVIEW, and "Assigned to me" shows it. **Release** it, then claim again.
- [ ] **Action: suspend** Kabir with a reason code. **Expect:** Kabir's window is signed out immediately, and he sees a suspension notice with an appeal option on next sign-in.
- [ ] Kabir submits an **appeal**. Admin → Appeals → **Overturn**. **Expect:** Kabir can use the app again.
- [ ] **Photo review:** `you1`'s group photo (802) is there. Approve or reject it. **Expect:** the owner gets a notification.
- [ ] **Missed connections:** Ira's post shows "Flagged: may describe appearance". Approve it to continue §10.
- [ ] **Report queue:** action Kabir's circle report with **remove_circle**. **Expect:** the circle disappears for everyone and its chat closes.
- [ ] **Eligibility:** approve `you3` if you did the optional step in §2.
- [ ] **User lookup:** search "Ira". **Expect:** a minimal summary (status, eligibility states, report count), with no messages, crushes, lifestyle or DOB.
- [ ] **Hotspots:** pick a yellow spot and click the map where it is, then **Save spot**. **Expect:** its pin shows on the Hangouts map. Add a new spot. **Expect:** it appears in the hangout spot picker.
- [ ] **Bans:** ban `vihaan.demo@example.test` by email. **Expect:** Vihaan is signed out, disappears from Discover, and gets an email saying the address can't be used instead of a code. **Lift ban**. **Expect:** Vihaan can sign in and is visible again.
- [ ] **Bans:** try to ban the admin's own address. **Expect:** refused.
- [ ] **Audit log:** every admin view and action above is listed.
- [ ] **Staff roles from the terminal:** run `pnpm staff grant vihaan.demo@example.test MODERATOR`. Vihaan can open `/admin`, but **Eligibility decisions are refused**. Run `pnpm staff revoke vihaan.demo@example.test`. **Expect:** Vihaan is signed out, and `/admin` is refused after signing back in.
- [ ] As a normal member, open `/admin`. **Expect:** refused.

## 14. Maintenance job

```bash
curl -H "Authorization: Bearer $(grep ^CRON_SECRET= .env | cut -d= -f2)" localhost:3000/api/cron/maintenance
curl -o /dev/null -w "%{http_code}\n" localhost:3000/api/cron/maintenance   # expect 404 without the secret
```
- [ ] The first command returns counts: delivered, archived, expired and so on.

## 15. Feature switches

- [ ] In `.env`, set `FEATURE_CHAT_IMAGES`, `FEATURE_GIFS`, `FEATURE_DOUBLE_DATES` and `FEATURE_MISSED_CONNECTIONS` to `false`, and restart. **Expect:** the photo and GIF buttons, "Plan a double date", the Double dates link and the Missed connections section are all gone. Set them back to `true`.
- [ ] Set `ENABLE_CANNABIS_PREFERENCES=false`. **Expect:** the cannabis field disappears from lifestyle.

## 16. Install, layout and accessibility

- [ ] **Install:** Chrome on desktop shows an install icon in the address bar (localhost counts as secure). Installed, it opens standalone with the FLAMES icon.
- [ ] **Widths:** check 320, 375, 390 and 430px plus desktop. Nothing should scroll sideways (except admin tables), and nothing should be cut off.
- [ ] **Keyboard only:** Tab from page load. The first stop should be "Skip to content". You should be able to finish sign-in and send a chat message without the mouse. Dialogs should trap focus and return it when closed.
- [ ] **Reduced motion** (DevTools → Rendering): animations are toned down, and nothing important is lost.
- [ ] **Screen reader** (optional on Linux: Orca): new chat messages and errors are announced.

## 17. Automated checks (run any time)

```bash
pnpm lint && pnpm typecheck
pnpm test:all                                         # unit + integration, own throwaway DB
E2E_BASE_URL=http://localhost:3000 pnpm test:e2e      # browser tests incl. accessibility; reuses your pnpm dev
pnpm build
```
The E2E tests sign in as the demo users and create extra data. Run them **after** manual testing, or reset afterwards with §0.

## 18. Reporting a problem

For each issue, note:
- section and step number;
- who you were signed in as;
- what you expected and what happened;
- a screenshot;
- the browser and width.

For server errors, the API response includes a `requestId`. Search for it in the `pnpm dev` terminal output.

---

## Can't be tested yet (needs accounts or real devices)

| What | Why | Unlocked by |
|---|---|---|
| Real email codes | dev mailbox only | email provider + domain |
| Real face liveness and photo matching | simulator only | AWS + real phones over HTTPS |
| Real image scanning for chat photos | the stand-in rejects by width only | AWS Rekognition (plus a CSAM hash-matching service before launch) |
| Live chat across many servers | dev realtime is single-process | Ably |
| Photo storage in the cloud | local disk | Cloudflare R2 |
| Real GIF search | generated DEMO GIFs | GIPHY (after privacy review) |
| Push to phones | needs HTTPS and a deployed site | hosting + VAPID |
| iPhone/Android camera, install, Safari | `http://` over Wi-Fi isn't a secure origin | a staging deployment |
| Production mode | refuses demo settings by design | all of the above |
