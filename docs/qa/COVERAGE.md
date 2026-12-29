# Test coverage

QA session, 2026-12-29. What each test proves, read from the tests themselves, not from their names. The journeys in a
browser are in section 4.

- **Routes**: read from `app/api/**/route.ts`: 45 methods in 30 files. `docs/CONTRACT.md` section 7 lists the same 45.
- **`+`** in front of an entry: it was `MISSING` before this session and is proved now. 94 cells were missing: 45 in the
  routes, 29 in the pages, 8 in the auth flows, 12 in the logic.
- Nothing in sections 1 to 3 is without a test any more. What the tests cannot show is in section 5.
- File names are short: `auth` is `tests/http/auth.test.ts`, `logic-time` is `tests/unit/logic-time.test.ts`, `first-day`
  is `tests/browser/first-day.test.ts`. `course` is the browser one, `courses` the one over HTTP.

## 1. Routes

`tests/http/routes.test.ts` holds one table of all 45 methods and runs the same checks on every one. Its test
`has a row in this file` reads the route files, so a new route without a row fails. Each check also compares every row
the student owns, in all tables, before and after. The codes:

| Code | Test in `routes`, once for every route |
|---|---|
| S | `%s needs a live session`: no cookie, and an invented one: 401 |
| V | `%s needs a confirmed email`: 403 `email_unverified` |
| O | `%s answers the same for another student's record and for one that does not exist`: 404, the same text, nothing changed for either student |
| U | `%s refuses what it does not know, by name`: an unknown query parameter, and for writes an unknown body field: 400 |
| C | `%s needs this browser's CSRF token, from our own pages`: no token, another student's token, another website: 403 |
| L | `%s answers 429, says when to come back, and does nothing`: with the counter of that limit full |
| E | `POST /api/account/password sends at most 10 emails an hour, and then leaves the password as it was` |
| M | in `pages`: `%s holds all of mine and nothing of theirs`: two students with one of everything, each marked |

A session that is good, on a page made for another student, is refused on all signed-in routes too: `%s refuses a page
that was made for another student`. The table does not repeat it.

S, V, O and C were proved before, by the tests of each area, and still are. That every limit has the size the contract
gives it is proved in `limits` for all 17 rules, and `lets 120 requests a minute through, and counts every student apart`
in `routes` does it once over HTTP.

| Route | No session: 401 | Unconfirmed: 403 | Another student's record | Unknown fields: 400 | CSRF: 403 | Rate limit | The feature |
|---|---|---|---|---|---|---|---|
| PATCH `/api/account` | S | V | account: `%s: student A cannot name student B's account, and B is untouched by A's own call` | U | C | +L (api + timezone) | account: `saves only what is sent, and answers with the user but never the password hash`, `keeps all-day events on their dates, and moves their reminders with them` |
| DELETE `/api/account` | S | open to unconfirmed, by contract | account: `%s: student A cannot name student B's account, and B is untouched by A's own call` | U | C | L (password_check) | account: `removes every row in every table, clears the cookie, and leaves other students alone` |
| POST `/api/account/password` | S | open to unconfirmed, by contract | account: `%s: student A cannot name student B's account, and B is untouched by A's own call` | U | C | L (password_check + email_send), +E | account: `ends every session, gives this device a new one, cancels reset links and tells the owner` |
| GET `/api/activities` | S | V | activities: `keeps one student out of another's activities`; pages: M | U | reads only | +L (api) | activities: `lists newest first: still going on, latest end, latest start, no dates` |
| POST `/api/activities` | S | V | names no record | U | C | +L (api) | activities: `saves everything as typed, trimmed, without empty points` |
| POST `/api/activities/export` | S | V | activities: `does not export a mix of own and foreign activities` | U | C | L (export_file) | activities: `gives the CV text of the chosen ones, each once`, `gives a Word file with the same text` |
| GET `/api/activities/:activityId` | S | V | O | U | reads only | +L (api) | activities: `keeps one student out of another's activities` (last part) |
| PATCH `/api/activities/:activityId` | S | V | O | U | C | +L (api) | activities: `checks the new date against the saved one` |
| DELETE `/api/activities/:activityId` | S | V | O | U | C | +L (api) | activities: `lets the owner delete it, once` |
| PATCH `/api/attendance/:recordId` | S | V | O | U | C | +L (api) | attendance: `changes the status, day and note, and undoes them` |
| DELETE `/api/attendance/:recordId` | S | V | O | U | C | +L (api) | attendance: `changes the status, day and note, and undoes them` |
| GET `/api/auth/csrf` | open | - | names no record | +U | reads only | none, by contract | platform: `issues a CSRF token bound to a strict cookie`; auth: `the CSRF token has no limit, so nobody can stop the saves of a shared network` |
| POST `/api/auth/forgot-password` | open | - | table 2 | U | C | L (email_request) | table 2 |
| POST `/api/auth/login` | open | - | table 2 | U | C | L (login) | table 2 |
| POST `/api/auth/logout` | S | open to unconfirmed, by contract | +sessions: `signing out ends this browser's session, and no other of the same or another student` | U | C | +L (api) | auth: `deletes the session on the server at logout` |
| POST `/api/auth/resend-verification` | open | - | table 2 | U | C | L (email_request) | table 2 |
| POST `/api/auth/reset-password` | open | - | +sessions: `resetting: changes only the account of the link, and does not touch who is signed in here` | U | C | L (token_submit) | table 2 |
| POST `/api/auth/signup` | open | - | table 2 | U | C | L (signup) | table 2 |
| POST `/api/auth/verify-email` | open | - | +sessions: `confirming: confirms only the account of the link, never the one that is signed in here` | U | C | L (token_submit) | table 2 |
| GET `/api/calendar/export` | S | V | events: `hides one student's events from another, and leaves them as they are` (events only); +pages: M (classes and courses too) | U | reads only | L (export_file) | events: `downloads every event, and the weekly classes of terms with an end` |
| PATCH `/api/components/:componentId` | S | V | O; +grades: `does not let anyone change the order of another student's parts, or of another course`; +database check in `does not let a part or score move to another parent` | U | C | +L (api) | grades: `keep one order without gaps, whatever is moved, deleted or added` |
| DELETE `/api/components/:componentId` | S | V | O | U | C | +L (api) | grades: `take their scores with them when deleted` |
| POST `/api/components/:componentId/scores` | S | V | O | U | C | +L (api) | grades: `change the grade by the numbers` |
| GET `/api/courses` | S | V | courses: `$method $path belongs to its student`; +pages: M, also with `?archived=1` | U | reads only | +L (api) | courses: `match the worked example, on the course and in the list` |
| POST `/api/courses` | S | V | names no record | U | C | +L (api) | courses: `uses the student's minimum attendance and the first free pattern` |
| GET `/api/courses/:courseId` | S | V | O; courses: `are null for another student's course` | U | reads only | +L (api) | courses: `match the worked example, on the course and in the list` |
| PATCH `/api/courses/:courseId` | S | V | O | U | C | +L (api) | courses: `changes only what was sent, and null clears the target`, `archives and restores` |
| DELETE `/api/courses/:courseId` | S | V | O; course-warnings: `deletes a course's attendance warnings with it, and nobody else's` | U | C | +L (api) | courses: `deletes a course with its parts, and keeps its events without a course` |
| GET `/api/courses/:courseId/attendance` | S | V | O | U | reads only | +L (api) | attendance: `updates the same class on the same day, and returns the new count` |
| POST `/api/courses/:courseId/attendance` | S | V | O; attendance: `refuses a class time of another student or another course` | U | C | +L (api) | attendance: `updates the same class on the same day, and returns the new count` |
| POST `/api/courses/:courseId/components` | S | V | O | U | C | +L (api) | grades: `keep one order without gaps, whatever is moved, deleted or added` |
| POST `/api/courses/:courseId/meetings` | S | V | O | U | C | +L (api) | meetings: `adds class times and lists them through the week` |
| GET `/api/cron/reminders` | reminders: `does nothing without the right secret` | - | table 3 | - | reads only | none, by contract | table 3 |
| GET `/api/events` | S | V | events: `hides one student's events from another, and leaves them as they are` (events only); +pages: M and `the calendar's classes, marks and events are my own` | U | reads only | +L (api) | events: `returns what touches the range, by time`, `adds weekly classes with their mark, without archived courses` |
| POST `/api/events` | S | V | events: `refuses a course of another student, on a new event and on an edit` | U | C | +L (api) | events: `uses the student's own reminder defaults, and marks the ones that are too late` |
| GET `/api/events/:eventId` | S | V | O | +U | reads only | +L (api) | events: `lets the owner read, change and delete it` |
| PATCH `/api/events/:eventId` | S | V | O; events: `refuses a course of another student, on a new event and on an edit` | U | C | +L (api) | events: `writes only the reminders that change`, `marks an assignment as done once, and undoes it` |
| DELETE `/api/events/:eventId` | S | V | O | U | C | +L (api) | events: `lets the owner read, change and delete it` |
| PATCH `/api/meetings/:meetingId` | S | V | O; +database check in meetings: `does not let a class time move to another course` | U | C | +L (api) | meetings: `checks times and dates, and on a change the old and new values together` |
| DELETE `/api/meetings/:meetingId` | S | V | O | U | C | +L (api) | meetings: `keeps the attendance of a deleted class time` |
| GET `/api/notifications` | S | V | notifications: `neither shows nor marks another student's notifications`; pages: M | U | reads only | +L (api) | notifications: `returns the latest 30, newest first, and counts every unread one` |
| POST `/api/notifications/read` | S | V | notifications: `neither shows nor marks another student's notifications`; +`marks only my own in a list that also names another student's` | U | C | +L (api) | notifications: `returns the latest 30, newest first, and counts every unread one` |
| PATCH `/api/scores/:scoreId` | S | V | O; +database check in grades: `does not let a part or score move to another parent` | U | C | +L (api) | grades: `clear the date with null, keep what was not sent, and explain what is wrong` |
| DELETE `/api/scores/:scoreId` | S | V | O | U | C | +L (api) | grades: `change the grade by the numbers` |
| GET `/api/search` | S | V | search: `never finds another student's records`; pages: M | U | reads only | L (search) | search: `looks in titles, course names, course codes and organisations, whatever the case` |

### Pages that read data

All in `tests/http/pages.test.ts`; `every page has a line in this file` reads the page files. P1, P2, P3, P4 and P6
run twice: with the address in the address bar, and from a link in the app, where Next.js does not run the layout and
its check again.

| Page | Visitor: `/login` | Unconfirmed: `/check-email` | Setup not finished: `/welcome` | Another student's records |
|---|---|---|---|---|
| `/dashboard` | +P1 | +P2 | +P3 | +M; with `?event=`: +P5 |
| `/calendar` | +P1 | +P2 | +P3 | +M; with `?event=`: +P5 |
| `/courses`, also `?archived=1` | +P1 | +P2 | +P3 | +M |
| `/courses/:courseId` | +P1 | +P2 | +P3 | +P4 |
| `/activities` | +P1 | +P2 | +P3 | +M |
| `/settings` | +P1 | +P2 | +P3 | +`/settings shows my own account` |
| `/welcome` | +P1 | +P2 | +P6: and a finished student goes on to `/dashboard` | +P6 |
| `/login`, `/signup`, `/check-email` | open | open | open | +`the pages before sign in send a signed-in student on` |

| Code | Test |
|---|---|
| P1 | `%s sends a visitor to sign in`: without a cookie, and with a session that ended |
| P2 | `%s sends a student with an unconfirmed email to confirm it, and shows no record` |
| P3 | `%s sends a student without a finished setup to it, and shows no record` |
| P4 | `their course page, opened %s, says the same as a course that does not exist`, and `every tab and panel of their course page stays shut` |
| P5 | `?event= with their event tells nothing: not the text, and not the month it is in` |
| P6 | `/welcome shows only the student's own courses, and is over once the setup is finished` |

`/forgot-password`, `/reset-password` and `/verify-email` read nothing about a student. `/` and `/privacy` ask only
whether someone is signed in.

## 2. Auth flows

| Rule of the contract (sections 5 and 6) | Test |
|---|---|
| argon2id with 19456 KiB, 2, 1 | auth: `creates an unconfirmed account, and the emailed link confirms it` |
| Password policy; it looks only at what was typed | `platform-password`; auth: `judges a password by what was typed, not by who has an account` |
| The session is stored as a hash, in a hardened cookie | auth: `starts a new session at every login and ends the one it replaces`, `accepts the username or the email in any spelling, and sets a hardened cookie` |
| 7 days idle and 30 days absolute | +sessions: `7 days without use, 30 days in any case, from the moment of the sign in` |
| Every use gives 7 days again, written at most every 5 minutes | +sessions: `every use gives it 7 days again`; platform: `moves the idle expiry at most every 5 minutes, never past the absolute one` |
| The idle expiry ends it | auth: `ends a session at its %s expiry` |
| The absolute expiry ends it, however much it is used | +sessions: `use does not keep it past the 30 days`. The `absolute` row of the auth test above lets the idle one end too, so it did not prove this |
| Sign out ends it on the server, with an unconfirmed email too | auth: `deletes the session on the server at logout`; +sessions: `a student with an unconfirmed email can sign out too` |
| Sign in on a used browser ends the session there, also somebody else's | platform: `replaces the session sent with a login`; +sessions: `signing in on a browser that somebody else used ends that session, and leaves their phone alone` |
| Password change: every session ends, this device gets a new one | account: `ends every session, gives this device a new one, cancels reset links and tells the owner` |
| Reset: every session ends, none starts, every link is cancelled | auth: `resets the password: all sessions end, none starts, every link is cancelled, the address is confirmed` |
| A sign in at the same moment as a reset | auth: `does not let a login with the old password outlive a reset at the same moment` |
| Known devices | auth: `login: a browser that signed in before gets in while strangers keep the name locked`, `remembers no browser before that, or a stranger could collect tries for a student's address`; platform: `takes the device cookie of another account, a changed one or a malformed one for no cookie` |
| Links: once, 60 minutes, only the newest, only its purpose | auth: `%s: once, for 60 minutes, only the newest, only its purpose`; platform: `can be used once, however many requests arrive together` |
| The token is in the fragment of the link | auth: `puts the token in the fragment, links only to this site and loads nothing` |
| The page sends the token only after a button press | first-day: `a new student signs up, confirms the email with a press, sets up in 3 steps and sees Today`; signing-in: `sign out, a wrong password, a forgotten password, the link in the email, and in again with the new one`. Both read every request that leaves the browser, up to the press |
| Confirming needs the link and the password | auth: `does not let a stranger take over a student's address by signing up first`, `does not use the link up on a wrong password, and says nothing about the password of a dead link` |
| Unconfirmed accounts go after 7 days | account: `go after 7 days, with their sessions and links; every other account stays` |
| CSRF: the token belongs to the session, and `Origin` must be ours | routes: C; support: `gives a visitor and a signed-in student their own CSRF token` |
| One student per tab, `x-account` | routes: `%s refuses a page that was made for another student`, over HTTP, for every signed-in route: 401, nothing changed for either student; platform: the test of the same name; client-api: `says for whom the page was made, also in the second try, and only while such a page is open` |
| The other tabs open `/login` after a sign out | client-api: `tells the other tabs when someone signed in or out, and not when it failed`. That they listen, and that nothing of the first student is left: two-tabs: `signing out in one tab empties the other, and the next student sees nothing of the one before` |
| Sign up: the same answer for new, confirmed and unconfirmed addresses | auth: `answers byte for byte the same for a new, a confirmed and an unconfirmed address` |
| Sign in: the same answer for a wrong password and an unknown name | auth: `answers the same for a wrong password and an unknown username or email` |
| Resend and forgot: the same answer | auth: `%s answers byte for byte the same whoever has an account` |
| At least 300 ms, and as long for an unknown address: sign in, sign up | auth: `answers %s in the same time for known and unknown accounts` |
| The same for resend and forgot | +sessions: `%s takes as long for an address nobody has` |
| A taken username gets four numbers | auth: `gives a taken username four numbers, also when six students choose it at once` |
| A time zone the server does not know becomes `Asia/Dubai` | +sessions: `a sign up with a time zone we do not know gets Asia/Dubai, and is not refused` |
| Every rate limit: size, window, whom it counts, the wait | limits: all 17 rules; auth: the eight tests under `limits` |
| Redis holds no address, name or id, and nothing for over a day (privacy page) | +sessions: `the counts of the rate limits hold no address, name or id, and are gone within a day` |
| Redis is down: auth refuses, signed-in routes go on | platform: `refuses auth routes and keeps signed-in routes working when Redis is down` |
| Email cap and share, before any lookup | auth: `answers 503 email_paused to every address when the cap is reached, and starts nothing`, `stops sign-up and resend at the share for unconfirmed addresses, and never forgot password` |
| Deleting the account removes every row | account: `removes every row in every table, clears the cookie, and leaves other students alone` |

## 3. Logic

| Rule of the contract (sections 4 and 8) | Test |
|---|---|
| **Grades.** Mean, graded share, earned, current, remaining | logic-grades: `counts the graded share when only some expected scores exist`, `caps the share at 1 when there are more scores than expected` |
| Nothing entered: no parts, no scores | logic-grades: `says there are no components`, `has no current grade without scores` |
| A score that is no percentage, alone and beside a good one | logic-grades: `ignores scores that cannot be turned into a percentage`; +`uses the good ones beside it, and counts only those as entered` |
| Weights that do not add up to 100, decimals, extra credit | logic-grades: `works with weights adding to %i`, `returns clean totals for decimal weights`, `allows extra credit above 100` |
| **Needed score.** The five states and their edges | logic-grades: `reports no components`, `compares the current grade with the target once complete`, `is secured when exactly 0 is needed`, `is still possible when exactly 100 is needed`, `is out of reach just above 100 and gives the best grade` |
| Needed is rounded up, so the promise holds | logic-grades: `rounds needed up, but not because of floating noise`, `keeps its promise over many random courses` |
| What is guaranteed, or the best possible, is rounded down | +screen-rules: `the grade a student is promised, or cannot pass, is never rounded up` |
| The sentences of the calculator for each state (COPY 7.1) | course: `a course from its first part to its last score: what the calculator says, archive, restore and delete`: all states of the grade and of the target, word for word |
| "How we work it out", and weights under and over 100 | course: `how the grade is worked out, with the numbers of the example, and weights that are not 100 together` |
| The same numbers on the course and in the list | courses: `match the worked example, on the course and in the list` |
| **Attendance.** Every value, in whole numbers | logic-attendance: `returns every value in the formula`, `requires the exact number of %i classes at %f percent`, `keeps its promise for every small course` |
| No plan, more classes than planned, minimum 0 and 100 | logic-attendance: `handles zero planned classes`, `does not call a course without a plan finished`, `stretches the plan when more classes were held`, `handles minimum 0 and 100` |
| Every status | logic-attendance: `names each status` |
| Close: within a quarter of what may be missed, and always within 1 | +logic-attendance: `is close within a quarter of what may be missed, and always within 1`. The earlier test never got above 1 |
| Few classes left | +logic-attendance: `counts what is left, not what may be missed, near the end of the term` |
| A warning once for each limit | attendance: `arrive once for each limit that is reached`, `come from a changed mark too, and once when requests race` |
| **Reminders.** Start minus offset; all day from 09:00 local | logic-reminders: `subtracts the offset`, `counts an all-day event from 09:00 local on that day` |
| Already past: skipped, never sent; due this very moment: sent | logic-reminders: `skips what an edit moves into the past`, +`is still on time in the very moment it is due`; reminders: `never sends a reminder whose time had passed when it was saved` |
| An edit that keeps the time does not send again | logic-reminders: `leaves unchanged rows alone, including skipped ones`; reminders: `does not send again when the time stays, and sends once for a new time` |
| Real hours across a clock change | +logic-reminders: `counts real hours back across a clock change, from 09:00 local for a whole day` |
| Never twice: runs at once, a crash, a late run | reminders: `sends each reminder once when five runs start together`; reminders-faults: `after sending and before recording it does not send a second email`, `claims every email for one run only`, `an old run that wakes up cannot touch a claim that another run took over` |
| Emails off, done, deleted, unconfirmed, over 24 hours late | reminders: `only notifies in the app when emails are off, also after they are turned on again`, `leaves out done, deleted and unverified, and picks up what is not done after all`, `closes a reminder that is more than 24 hours late instead of sending it` |
| 10 in an hour, 30 in a day, 80% of the cap | reminders-faults: `emails one student at most 10 times in an hour, and shows every reminder in the app`, `emails one student at most 30 times in a day`, `stops at 80% of the monthly cap, keeps the emails waiting, and sends them when there is room` |
| No notes in an email | reminders: `has the title, date, course and place, never the notes` |
| The job: secret first; reminders, then the clean-up; a failed clean-up is logged and stops nothing | reminders: `does nothing without the right secret`; +cron-route: `a clean-up that fails is logged, and the reminders count as done` |
| What the clean-up removes | cleanup: `removes old sessions, links, notifications and unconfirmed accounts, and nothing that is still needed` |
| The reminders in a sentence | +screen-rules: `%j` under `the reminders in a sentence` |
| **Time zones.** Local time to UTC, skipped and repeated hours | logic-time: `%s minute %i in %s`, `moves a time that does not exist forward by the gap`, `takes the first of a time that happens twice` |
| Days of 23 and 25 hours | logic-time: `gives day bounds with 23, 24 and 25 hours` |
| Weekly classes keep their clock time | logic-time: `keeps the wall time across a clock change`; logic-ics: `expands weekly classes within the range, across a clock change` |
| A class that ends at 24:00, and one on the day of 25 hours | +logic-time: `ends a class at midnight, and shows it on the day it began only`, +`holds a class once on the day with 25 hours, at the first of two equal times` |
| A new time zone keeps all-day events on their dates | account: `keeps all-day events on their dates, and moves their reminders with them` |
| The same into a zone that changes its clocks | +account: `finds the local midnight on both sides of a clock change` |
| What is late, in the student's zone | +screen-rules: `without a time, from the next day on in the student's zone`; events: `sorts deadlines and classes around now, in the student's timezone` |
| The date and time typed in a form | +screen-rules: `mean the clock of the account's zone, and come back as they were typed`, `a time that the clocks skip moves forward, and the form then shows the real one` |
| "Today", "Tomorrow", "in 3 days" | logic-time: `labels days relative to now` |

## 4. In a browser

`npm run test:browser`, in the installed Google Chrome. Every test also fails on an error in the page or its console, on
anything the CSP stops, on a request to another website, and on every refused or failed request that it does not expect
by name (`tests/support/browser.ts`).

| Journey | Test |
|---|---|
| Sign up, the email, the press that confirms, the setup in 3 steps, Today | first-day |
| Sign out, a wrong password, forgot, the link, the press, in with the new password, the old one refused | signing-in |
| Two tabs, two students, nothing of the first one left in either | two-tabs |
| A course: parts, scores, every state of the calculator, archive, restore, delete; the sum; a target moved during a save | course |
| Attendance on Today and on the course: mark, change, delete, undo, how many can still be missed | attendance |
| The calendar: three views, an exam with a reminder, done, filters, delete | calendar |
| Activities: add, change, text, the Word file that arrives and what is in it, delete | activities |
| Theme, first day of the week, time zone, password, the end of the account, the dead session | settings |
| Tab and Shift+Tab at 360 x 640, 1440 x 900 and 720 x 450 (200% zoom): no bar covers what has the focus | keyboard |
| After a delete, a restore, a close and other controls that go away, the focus is not lost | focus |
| Every screen and panel at 320 px, light and dark, also on a phone with touch: no text cut off or outside the window | narrow |
| Dark and light contrast theme: on looks different from off, for 11 kinds of control; a field has an edge | contrast-theme |

## 5. Still not proved

| What | Why, and what would prove it |
|---|---|
| Vercel, Upstash and Resend themselves | The tests use local servers that speak the same protocol. That Vercel overwrites `x-forwarded-for`, runs the schedule and stops at 300 seconds can only be seen after the deployment |
| Safari and Firefox | Every browser test runs in Chrome |
| Screen readers | By a person who listens: `docs/qa/ACCESSIBILITY.md`, "To check in a browser", point 2 |
