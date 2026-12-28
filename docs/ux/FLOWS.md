# Flows

Each flow: what the student does, and what the app calls. A step is one thing the student does. All words are in `SCREENS.md`
and `COPY.md`. Every write sends the CSRF token (contract section 5); it is not repeated below.

**Assumptions marked Q1, Q2...** are listed under "Contract questions" at the end. Build them as written until the master says otherwise.

## 1. Sign up and confirm the email (8 steps, 3 fields, then the password once more)

| Step | Student | App |
|---|---|---|
| 1 | Presses `Create your account` on `/` | `/signup`. GET `/api/auth/csrf` in the background |
| 2 to 4 | Types username, email, password | Checks format while typing, after the first try. **Never** asks the server whether a name is free |
| 5 | Presses `Create your account` | POST `/api/auth/signup` with `username, email, password, timezone`. Saves the email in `sessionStorage`. On 202: `/check-email` |
| 6 | Opens the email, presses its button | `/verify-email#token=...`. Reads the token, clears the fragment |
| 7 | Types the password chosen in step 4 | The link alone is not enough: a stranger could have signed up first with this address |
| 8 | Presses `Confirm and sign in` | POST `/api/auth/verify-email` with `token, password`. Signed in here, signed out everywhere else. Go to `next`, which is `/welcome` |

**The three cases look the same on screen.** The answer is always 202 with the same body, and always the same `/check-email` page.

| Case | What the server does | What the student learns, and where |
|---|---|---|
| New username, new email | Creates the account | Email 8.1 |
| Username taken | Creates it as `name-NNNN` | Email 8.3, then `/welcome` step 1. Never on `/signup` or `/check-email` |
| Email already has an account | Changes nothing | Email 8.2, seen only by the owner of that address |

**When stuck**

| Problem | Way out |
|---|---|
| No email | Spam hint, then `Send a new link`: POST `/api/auth/resend-verification` with `email`. The same answer for every address |
| Link used or older than 60 minutes | The page says so, and offers `Sign in` and `Send a new link` (Q1) |
| Wrong address typed | Not signed in: create the account again. Signed in: delete the unconfirmed account (DELETE `/api/account` with `password`), then sign up again and keep the same username (Q5) |
| The password is refused on `/verify-email` | The link stays usable. `Set a new password` leads to `/forgot-password` (flow 3), which also confirms the email |
| Confirmed on the phone, waiting on the laptop | `I have confirmed it` on `/check-email`, then sign in: confirming signed the laptop out |
| Not confirmed for 7 days | The account is deleted. Sign up again; the username and the address are free |

## 2. Sign in (3 steps)

1. Type the username or email. 2. Type the password. 3. Press `Sign in`: POST `/api/auth/login` with `identifier, password`, then go to `next`.

- `next` is `/check-email` (not confirmed), `/welcome` (`onboarded_at` empty) or `/dashboard`.
- Any failure: `Invalid username or password`, the same words and the same time. An unconfirmed account is only mentioned after a correct password.
- 429: the wait, and the link to reset the password.
- **Sign out** (2 steps): account button, `Sign out`: POST `/api/auth/logout`, then `/login`.

## 3. Forgot and reset the password (6 steps)

| Step | Student | App |
|---|---|---|
| 1 | Presses `Forgot your password?` | `/forgot-password` |
| 2 | Types the email, presses `Send the link` | POST `/api/auth/forgot-password`. Always 202, always the same text beginning with "If" |
| 3 | Opens the email, presses its button | `/reset-password#token=...` |
| 4 | Types a new password | Hint shows the rule |
| 5 | Presses `Save new password` | POST `/api/auth/reset-password` with `token, password`. All sessions end. Email 8.5 |
| 6 | Presses `Sign in` | `/login` |

A password that breaks the rule keeps the link usable: the token must not be used up by a refused password (Q1).

## 4. First-run setup (under a minute, every step can be skipped)

Shown once, at `/welcome`, while `onboarded_at` is empty. Typical: three course names, one class time, one deadline.

| Step | Student | App |
|---|---|---|
| 1 | Types a course name, presses Enter. Repeats. `Next` | POST `/api/courses` with `name` for each. Pattern from `nextPattern()` |
| 2 | Chooses a course, taps days, sets start and end, `Add these times`. `Next` | POST `/api/courses/[courseId]/meetings` once for each day. Left out when there are no courses |
| 3 | Types a title, chooses a date. `Finish` | POST `/api/events` with the default `reminderOffsets` |
| End | | PATCH `/api/account` with `onboarded: true`, then `/dashboard` |

- `Skip setup` on any step does "End" at once. `Next` with nothing typed skips one step.
- Not asked, because a good default exists: time zone (from the browser at sign up), week start (Monday), minimum attendance (75%),
  reminders (1 week, 1 day, 2 hours). All are in Settings.
- Everything skipped can be added later from the empty states on Today.

## 5. Add a deadline with reminders (4 steps)

| Step | Student | App |
|---|---|---|
| 1 | Presses Add (or `N`) | `?add=assignment`. The cursor is in the title. Courses: GET `/api/courses` |
| 2 | Types the title | |
| 3 | Presses `Tomorrow`, `In 1 week`, or picks a date | Time is already 23:59. Reminders are already the student's defaults |
| 4 | Presses `Save` or Enter | POST `/api/events` with `type: assignment, title, startsAt, reminderOffsets` and, when set, `courseId, allDay, notes, location`. Toast with `View` |

- **Change the reminders** (optional): `Change`, tap offsets on or off, or `Other time`. Up to 5. An offset whose time has passed says so before saving.
- **Exam:** the same, with a start and an end time.
- **Edit:** press the item anywhere, change, `Save changes`: PATCH `/api/events/[eventId]`.
- **Done:** one press on Today or in the panel: PATCH with `completed: true`. `Undo` sends `completed: false`.
- **Delete:** open, `Delete`, answer the question: DELETE `/api/events/[eventId]`.
- **The reminder arrives** in the app (GET `/api/notifications`) and by email when `email_reminders` is on. Both open `/calendar?event=<id>`.

## 6. Add a course (3 steps)

1. Press Add on `/courses`, or choose Course in Add. 2. Type the name. 3. `Save`: POST `/api/courses` with `name` and, when set, `code, pattern,
targetGrade, plannedClasses, minAttendance, attendedBefore, missedBefore`. The toast has `Open`.

**Then, in the course, when the student is ready:**
- **Parts of the grade:** `Assignments`, `Quizzes`, `Midterm`, `Final` or `Project`, type the weight, `Save and add another`: POST `/api/courses/[courseId]/components`.
- **Class times:** Timetable tab, `Add class times`, days and hours, `Save`: POST `/api/courses/[courseId]/meetings` for each day.
- **Classes in the term:** Attendance tab, type the number or press `Use {n}`: PATCH `/api/courses/[courseId]` with `plannedClasses`.
- **End of term:** `Course options`, `Archive course`: PATCH with `archived: true`. `Undo` or `Restore` sends `false`.

## 7. Enter a score (3 steps from the course, 5 from anywhere)

| Step | Student | App |
|---|---|---|
| 1 | In the course, presses `Add score` on the part | Name (`Quizzes 3`) and maximum (last one used) are filled in. The cursor is in `Score` |
| 2 | Types the score, corrects `Out of` if needed | |
| 3 | Presses `Save` | POST `/api/components/[componentId]/scores` with `title, score, maxScore` and `scoredOn` when set. The grade rolls to its new value |

From anywhere: Add, `Score`, choose the course (GET `/api/courses/[courseId]` loads its parts), choose the part, then steps 2 and 3. A course without parts shows
`This course has no parts yet. Add one first.` with `Add a part`. Change or delete: press the score, PATCH or DELETE `/api/scores/[scoreId]`.

## 8. "What do I need?" (1 step)

1. In the Grades tab, type a target. The answer changes at once, in the browser, with `neededForTarget()`. Nothing is sent.

- Keep it: `Save as my target`: PATCH `/api/courses/[courseId]` with `targetGrade`.
- Out of reach: the best possible grade is shown, with a button that uses it as the target.
- No parts yet: the starters of flow 6. No scores yet: it still answers.
- `How we work it out` shows each number (COPY 7.1).

## 9. Mark attendance from Today (1 tap), and undo it (1 tap)

| Step | Student | App |
|---|---|---|
| 1 | Taps `Attended` or `Missed` on today's class | The button is stamped at once. POST `/api/courses/[courseId]/attendance` with `heldOn, status, meetingId`. The toast says how many classes can still be missed, from the returned summary |
| Undo | Taps `Undo`, or the same button again | DELETE `/api/attendance/[recordId]` with the id from the answer |
| Change | Taps the other button | The same POST. The contract updates the record of that class and day. `Undo` now sends PATCH `/api/attendance/[recordId]` with the old `status` |

- If saving fails, the button goes back and the row shows `Not saved. Try again.`
- **Forgot a day:** `Mark them` under the classes opens the agenda from 7 days ago, with the same buttons.
- **A class with no class time:** Attendance tab, `Mark a class`: the same POST without `meetingId`.
- **Course without a class total:** the mark is saved, and the toast adds `Add the number of classes in the term to see how many you can miss.`

## 10. Write and export activities

**Write (3 steps):** 1. Add on `/activities`. 2. Type the title. 3. `Save`: POST `/api/activities` with `category, title` and, when set, `organisation, startDate, endDate,
description, impact`. Category starts on `Club or society`. Editing is the same form: PATCH `/api/activities/[activityId]`. Delete asks first.

**Export (3 steps):**

| Step | Student | App |
|---|---|---|
| 1 | Presses `Export` | `panel=export`. Everything is selected |
| 2 | Chooses `Text` or `Word file`, removes what is not needed | Text preview: made in the browser at once, by the same function the server uses (`lib/logic/activityText`). Nothing is sent |
| 3 | Presses `Copy text` or `Download Word file` | Copies the preview, or POST `/api/activities/export` with `ids, format: docx` and saves the file (5 a minute) |

## 11. Change the password (4 steps)

1. `/settings#password`. 2. Current password. 3. New password. 4. `Save new password`: POST `/api/account/password` with `currentPassword, newPassword`. The student stays signed in here
with a new cookie; other devices are signed out. Get a new CSRF token before the next write. Email 8.5. A wrong current password shows under its field (Q3).

## 12. Delete the account (4 steps)

1. `/settings#delete`. 2. `Delete my account` opens the question. 3. Type the password. 4. `Delete my account`: DELETE `/api/account` with `password`. The dialog then shows that everything
is gone, with a link to `/`. Do not refresh first, or the page would jump to `/login`.

## 13. Short flows

| Task | Steps | Route |
|---|---|---|
| Find anything | `Ctrl K`, type, Enter | GET `/api/search?q=` |
| Read reminders | Bell, press one | GET `/api/notifications`, POST `/api/notifications/read` |
| Look at another month, week or day | Next, or press a day | GET `/api/events?from&to` (month 42 days, agenda 28, both under 62) |
| Take the calendar to another app | Calendar, `Download calendar file` | GET `/api/calendar/export` |
| Turn off reminder emails | Settings, `Email reminders` | PATCH `/api/account` with `emailReminders` |
| Change class times | Timetable, press the row, `Save changes` | PATCH, DELETE `/api/meetings/[meetingId]` |
| Change or remove a part | `Edit` on the part | PATCH, DELETE `/api/components/[componentId]` |
| Reorder parts | `Move up`, `Move down` in the part's form | PATCH `/api/components/[componentId]` with `position` |

---

## Checked against the contract

Every route in section 7 was matched to a flow by reading; nothing was run.

| Route group | Used in |
|---|---|
| `auth/csrf`, `signup`, `verify-email`, `resend-verification` | 1 |
| `auth/login`, `logout` | 2 |
| `auth/forgot-password`, `reset-password` | 3 |
| PATCH `account` | 4, 13 |
| POST `account/password`; DELETE `account` | 11; 1, 12 |
| `courses`, `courses/[courseId]` | 4, 5, 6, 7, 8 |
| `components`, `scores` | 6, 7, 13 |
| `meetings` | 4, 6, 13 |
| `attendance` | 9 |
| `events`, `events/[eventId]` | 4, 5, 13 |
| `notifications` | 5, 13 |
| `activities`, `activities/export` | 10 |
| `calendar/export`, `search` | 13 |
| `cron/reminders` | No screen. It creates what flow 5 shows |

## Contract questions

"Built as" is the smallest option that keeps the screens working. Who can answer is in brackets.

**Already answered by the code** (read on 2026-12-28, not in the contract yet):

| Was | Answer | Where |
|---|---|---|
| Q2: shape of `error.fields` | `{ "title": "message", "impact.2": "message" }`, the first message for each field | `lib/http/errors.ts`, `route.ts` |
| Q8: limits for a part's `name` and an attendance `note` | 1 to 120, and 0 to 2000 | `db/schema.ts` |
| Q10: attendance when its class time is deleted | The records stay, `meeting_id` becomes null | `db/schema.ts` |
| Q12: a session check that does not redirect, for `/login`, `/signup`, `/verify-email`, `/check-email` | `currentUser()` | `lib/auth/require-user.ts` |

**Still open:**

| # | Question | Built as |
|---|---|---|
| Q1 | Which code do `verify-email` and `reset-password` return for a used, old or unknown token? There is none in section 6 (auth) | 400 `invalid_input` with `fields.token`. A refused password returns `fields.password` and gives the token back, as `consumeToken()` allows inside a transaction |
| Q3 | Which code means "wrong current password" in `account/password` and DELETE `account`? (auth) | 401 `invalid_credentials`. `api()` goes to `/login` only for `unauthenticated` |
| Q4 | When does sign up, resend or forgot return 503 `email_paused`? (auth) | Before any account lookup, for every address alike. Otherwise it would reveal who has an account |
| Q5 | There is no route to change an email or a username. Acceptable for launch? (owner) | Settings says so. A wrong address before confirming: delete and start again |
| Q6 | What does a class occurrence look like in GET `/api/events`? (events) | `meetingId, courseId, heldOn, startsAt, endsAt, location, attendance: { id, status } or null` |
| Q7 | Does GET `/api/courses` include each course's grade and attendance summary? `/courses` and Today need them (courses) | Yes, from `lib/data`, also on the page itself |
| Q9 | Can optional values be cleared with `null` in PATCH (`courseId, endsAt, targetGrade, startDate, endDate, scoredOn, startsOn, endsOn`)? "No course" and "I still do this" need it (all) | Yes, `null` clears |
| Q11 | What creates `attendance` notifications? Section 8 covers reminders only (courses) | Saving a mark that moves a course into Close, At the limit or Past the limit. Once for each course and status, through `dedupe_key` |
| Q13 | After signing in from a reminder email, the student lands on Today, not on the deadline. Add a safe return path? (auth) | No return path. A deadline that is close is among the first on Today |
| Q14 | How is an all-day `startsAt` stored? (events) | Local midnight of that day in the account's time zone |
| Q15 | Are archived courses hidden from Today, course lists and weekly classes, and do they count towards the 60? (courses) | Hidden, except their events. They count |
| Q16 | The switch for single-key shortcuts is needed for WCAG 2.1.4 and has no field (ui-shell) | `localStorage`, on this device only |
