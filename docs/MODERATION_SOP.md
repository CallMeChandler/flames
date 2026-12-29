# Moderation standard operating procedure (DRAFT)

> **Draft structure, not policy.** Everything marked `[OWNER: …]` needs a decision from the owner and, where noted, a legal or safety review. The tooling it describes exists in `/admin`. Staffing, response times and escalation contacts do not exist yet; they are launch blockers.

## 1. Roles and access

- **Moderator:** reviews reports, photo review and missed connections. Can warn, suspend, unsuspend and remove content.
- **Admin:** everything a moderator can do, plus eligibility decisions and hotspot management.
- Roles are granted only by an operator with database access (`pnpm staff grant|revoke`). Revoking access signs the person out everywhere.
- Every staff view and action is in the audit log. Staff can't review reports about themselves.
- Staff never read private chats in general. They see only the messages and images a reporter selected as evidence, and never biometric data.
- Staffing and rota: `[OWNER: who, how many, hours covered]`.

## 2. Triage

The queue sorts by severity, then oldest first. **Claim** a report before working on it so two moderators don't handle the same case.

| Priority | Reasons | Target first response |
|---|---|---|
| Urgent | Underage, exploitation, non-consensual imagery | `[OWNER: e.g. within 1 hour during covered hours]` |
| High | Unsafe meetup, harassment, substance procurement, hate | `[OWNER]` |
| Normal | Impersonation, spam, other | `[OWNER]` |

**Possible risk to someone's safety right now:** follow §5 immediately, then come back to the tooling.

## 3. Actions and reason codes

| Action | When | Effect |
|---|---|---|
| `dismiss` | No violation | Report closed; reporter isn't told the outcome details |
| `warn` | First, minor violation | Generic safety notice to the person |
| `suspend` | Serious or repeated violation | Immediate sign-out; access closed; person can appeal |
| **Ban** (`/admin` → Bans, ADMIN only) | Someone must not come back: confirmed danger, underage, repeat or evading a suspension | Signed out, hidden, hosted hangouts cancelled, no sign-in codes. Ban the email address too, or they can sign up again. Never by IP. Lifting restores the account |
| `remove_photo` / `remove_prompt` / `remove_message` | Content breaks the guidelines | Content removed (images deleted from storage) |
| `cancel_hangout` | Unsafe or policy-breaking event | Hangout cancelled for everyone; chat closed |
| `remove_circle` | Circle exists to break the guidelines | Circle hidden; chat closed for all members |
| `remove_missed_connection` | Identifies or targets someone | Post removed |

Reason codes are short, consistent labels, for example `HARASSMENT_CONFIRMED`, `SPAM`, `IDENTIFYING_DETAILS`. Agreed list: `[OWNER]`.

## 4. Specific queues

- **Photo review:** group or non-face photos the verifier couldn't decide on. Approve only if the member is clearly the subject. Never try to identify the other people in a photo.
- **Missed connections:**
  - Approve posts that describe a *moment*: what was said, what happened.
  - Reject posts that describe a *person* (looks, clothes, names), include contact details, or could feel like being watched.
  - "Flagged" posts contain appearance words; read them closely.
- **Eligibility (admins only):** `[OWNER: the approved age and campus verification process; what evidence is acceptable and how it is handled and deleted]`.

## 5. Escalation

- Imminent risk to someone's safety: `[OWNER: campus security contact, emergency numbers, who on the team is on call]`.
- Suspected child sexual abuse material: don't download, share or forward it. Suspend, preserve the report, and escalate to `[OWNER: legal contact and the mandated reporting route]`. Label-based image screening doesn't detect known material by hash; a hash-matching service is a launch blocker (see `docs/DECISIONS.md`).
- Law-enforcement requests: `[OWNER/LEGAL]`.

## 6. Appeals

Suspended people can submit an appeal; they can have at most two open at a time. A different moderator from the one who took the action should decide it `[OWNER: confirm]`. Overturning restores access.

## 7. Staff wellbeing

`[OWNER: rotation limits for distressing queues, debrief and support arrangements]`.
