# Handoff: ux, 2026-12-28

## What changed
| File | Change |
|---|---|
| `docs/ux/NAVIGATION.md` | New: words we use, sidebar, tab bar, account menu, Add, search, notifications, shortcuts, focus order, URL parameters, page titles |
| `docs/ux/SCREENS.md` | New: job, order at 360 and 1440, accent button, routes and all states for every page in contract section 11 |
| `docs/ux/FLOWS.md` | New: 13 flows with step counts and API calls, route coverage table, contract questions |
| `docs/ux/COPY.md` | New: fields, inline errors, API errors, limits, toasts, questions, status words, formulas, six emails |
| `docs/ux/LANDING.md` | New: landing page copy, `/privacy` text, note to the owner |

## Contract changes requested or made
None made. The full list is in `docs/ux/FLOWS.md`, "Contract questions": 4 were answered by code already written (Q2, Q8, Q10, Q12), 12 are open.
Each open one says what the screens are built as until it is answered.

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 6 | Q1: a used, old or unknown email token answers 400 `invalid_input` with `fields.token` | no |
| 6 | Q3: a wrong current password answers 401 `invalid_credentials`, and `api()` does not redirect on it | no |
| 5, 6 | Q4: 503 `email_paused` is decided before any account lookup, or it reveals who has an account | no |
| 7 | Q6: a class occurrence carries `meetingId, courseId, heldOn` and its attendance record or null | no |
| 7 | Q7: the course list carries grade and attendance summaries | no |
| 7 | Q9: `null` clears an optional value in PATCH | no |
| 3 | Q11: what creates `attendance` notifications | no |

## Verified
- Every `/api` path in `docs/ux/` was searched for and compared with contract section 7 by eye: all exist, and every route except cron is used by a flow.
- Result states, status names and helper names were compared with `lib/logic/`; password and API messages with `lib/auth/password.ts` and `lib/http/errors.ts`; limits with `db/schema.ts`.
- The worked examples (77.2%, 82.8%, 88.6% best possible; 3 more classes) were calculated by hand from the code. The functions were not run.
- The status icons were checked as files in `node_modules/lucide-react`.
- Searches for exclamation marks, "log in", the hard-coded name and leftover TODOs found nothing.
- Not run: any code, any test, any reading test with students.

## Unfinished
Nothing in the brief. The privacy page lacks facts only the owner has (see below).

## What the next session must know
**Main decisions**
1. Each text has one home. `SCREENS.md` has page states, `COPY.md` has the rest. Error texts live in `lib/schemas/`, and screens print what the server returns.
2. One accent button in view. Add in the navigation is ink, not accent, so it never competes with the page.
3. Add is one form with seven kinds. A deadline needs a title and a date; time, reminders and course are filled in.
4. Month is the default calendar view at every width, with the day's list beside it, so nothing jumps after loading.
5. Undo for what can be flipped back (done, attended, archived). A question before anything that is deleted.
6. Only assignments can be "done" or "past due".
7. One fixed English date pattern (`Tue 10 Feb`, 24-hour), not the reader's locale: a day and month are never confused, and server and browser agree. This differs from the design skill, section 6.
8. The username hint tells everyone that a used name gets four numbers. Shown to all, it reveals nothing.
9. Someone who typed a wrong email can delete the unconfirmed account and start again. There is no route to change an email or a username (Q5).

**Risks**
- `/check-email` after sign up reads the address from `sessionStorage`. It must never go in the URL.
- Single-letter shortcuts need the off switch (WCAG 2.1.4), kept in `localStorage` (Q16).
- Search and the export preview share 30 requests a minute, so both must wait before calling.

**For the owner**
- The privacy text is not legal advice. Missing: who is responsible and a contact, backups, database company and country, how long logs are kept, minimum age, terms.
- The landing page does not say "free" or give a price. Tell us if it should.
- "Reminders can arrive a few minutes after the time you chose" is true only if the job runs every 10 minutes.
