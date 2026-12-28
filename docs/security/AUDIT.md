# Security audit: server side

> **Status, 2026-12-28: every finding is fixed, except L6, which is accepted (`docs/DECISIONS.md`, decision 11).** What was
> done for each one, and the test that proves it, is in `docs/handoffs/2026-12-28-backend-audit-fixes.md`. The report below
> is as it was written before the fixes, so its line numbers are those of commit `acfb260`.

2026-12-28, commit `acfb260`. Scope: `app/api`, `lib`, `proxy.ts`, `next.config.ts`, `db`, `scripts`, CI, hooks, config,
dependencies, git history. The screens are not part of it; they get their own audit.

**Result: 0 critical, 3 high, 5 medium, 6 low.** No way was found for one student to read or change another student's data.
Every high and medium issue is about availability or guessing passwords. Nothing is fixed yet: these are proposals.

How it was checked: every file in scope was read. The findings marked "ran it" were reproduced on a production server
(`next start`) with its own empty database and mail catcher, so nobody else's data was used. That build is from 17:56.
Six files in scope were saved after it (attendance, clean-up, the cron route and three helpers); no finding rests on them.

## 1. Routes

45 methods in 30 files, listed from disk. All of them are in the contract, and the contract names none that is missing. There
are no server actions and no other route files. "Yes" means that the query itself filters by the session's user.

| Route | What it accesses | Ownership check | Fix |
|---|---|---|---|
| GET `/api/auth/csrf` | Nothing stored; sets the pre cookie | Not needed | M2 |
| POST `/api/auth/signup` | `users`, `auth_tokens`, sends email | Not needed: public | H2, M2, M5, L1 |
| POST `/api/auth/login` | `users`, `sessions` | Password, `lib/auth/flows.ts:152`, `:161` | M1, M2 |
| POST `/api/auth/logout` | Own session | Yes, `lib/auth/session.ts:101`, hash from the cookie | none |
| POST `/api/auth/verify-email` | Token owner's `users`, `sessions` | Token and password, `lib/auth/flows.ts:180`, `:204` | none |
| POST `/api/auth/resend-verification` | `users`, `auth_tokens`, sends email | Not needed: mail goes to the address only | H2 |
| POST `/api/auth/forgot-password` | `users`, `auth_tokens`, sends email | Not needed: mail goes to the address only | H2 |
| POST `/api/auth/reset-password` | Token owner's `users`, `sessions`, `auth_tokens` | Token, `lib/auth/flows.ts:180-182` | none |
| PATCH `/api/account` | Own `users` row, own events and reminders | Yes, `lib/data/account.ts:20`, `:30` | M3 |
| DELETE `/api/account` | Own account and everything in it | Yes, with the password, `lib/data/account.ts:55-57`, `:84` | M1 |
| POST `/api/account/password` | Own `users` row, sessions, reset links | Yes, with the password, `lib/data/account.ts:55-57`, `:72` | M1 |
| GET `/api/courses` | Courses, parts, scores, class times, marks | Yes, `lib/data/courses.ts:100`, `:107`, `:112`, `:118`, `:151` | M4 |
| POST `/api/courses` | `courses` | Yes, `lib/data/courses.ts:173`, `:181` | none |
| GET `/api/courses/[courseId]` | One course with its parts | Yes, `lib/data/courses.ts:96`, `:100` | none |
| PATCH `/api/courses/[courseId]` | `courses` | Yes, `lib/data/courses.ts:198` | none |
| DELETE `/api/courses/[courseId]` | `courses`, its parts, its notifications | Yes, `lib/data/courses.ts:215`, `:220` | none |
| POST `/api/courses/[courseId]/components` | `grade_components` | Yes, parent too, `lib/data/grades.ts:35`, `:41` | none |
| PATCH `/api/components/[componentId]` | `grade_components` | Yes, `lib/data/grades.ts:28`, `:52-53` | none |
| DELETE `/api/components/[componentId]` | `grade_components`, its scores | Yes, `lib/data/grades.ts:68` | none |
| POST `/api/components/[componentId]/scores` | `grade_scores` | Yes, parent too, `lib/data/grades.ts:77`, `:83` | none |
| PATCH `/api/scores/[scoreId]` | `grade_scores` | Yes, `lib/data/grades.ts:30`, `:89`, `:92` | none |
| DELETE `/api/scores/[scoreId]` | `grade_scores` | Yes, `lib/data/grades.ts:97` | none |
| POST `/api/courses/[courseId]/meetings` | `class_meetings` | Yes, parent too, `lib/data/meetings.ts:15`, `:23` | M4 |
| PATCH `/api/meetings/[meetingId]` | `class_meetings` | Yes, `lib/data/meetings.ts:11`, `:29`, `:32` | none |
| DELETE `/api/meetings/[meetingId]` | `class_meetings` | Yes, `lib/data/meetings.ts:38` | none |
| GET `/api/courses/[courseId]/attendance` | `attendance_records` | Yes, `lib/data/attendance.ts:54`, `:56` | none |
| POST `/api/courses/[courseId]/attendance` | `attendance_records`, `notifications` | Yes, course `lib/data/attendance.ts:64`, class time in that course `:136-142` | none |
| PATCH `/api/attendance/[recordId]` | `attendance_records`, `notifications` | Yes, `lib/data/attendance.ts:46`, `:84`, `:95` | none |
| DELETE `/api/attendance/[recordId]` | `attendance_records` | Yes, `lib/data/attendance.ts:104` | none |
| GET `/api/events` | Events, class times, marks | Yes, `lib/data/events.ts:119`, `:220`, `:232` | M4 |
| POST `/api/events` | `events`, `event_reminders` | Yes, linked course too, `lib/data/events.ts:317`, `:516-520` | H1 |
| GET `/api/events/[eventId]` | One event, its reminders | Yes, `lib/data/events.ts:119`, `:303` | none |
| PATCH `/api/events/[eventId]` | `events`, `event_reminders` | Yes, linked course too, `lib/data/events.ts:335`, `:341` | H1 |
| DELETE `/api/events/[eventId]` | `events`, its reminders | Yes, `lib/data/events.ts:378` | none |
| GET `/api/notifications` | `notifications` | Yes, `lib/data/notifications.ts:41`, `:75` | none |
| POST `/api/notifications/read` | `notifications` | Yes, `lib/data/notifications.ts:63`; foreign ids change nothing | none |
| GET `/api/activities` | `activities` | Yes, `lib/data/activities.ts:65` | none |
| POST `/api/activities` | `activities` | Yes, `lib/data/activities.ts:92`, `:98` | none |
| GET `/api/activities/[activityId]` | `activities` | Yes, `lib/data/activities.ts:50`, `:83` | none |
| PATCH `/api/activities/[activityId]` | `activities` | Yes, `lib/data/activities.ts:114`, `:122` | none |
| DELETE `/api/activities/[activityId]` | `activities` | Yes, `lib/data/activities.ts:129` | none |
| POST `/api/activities/export` | Chosen `activities` | Yes, `lib/data/activities.ts:139-141`; one foreign id refuses the whole list | M4 |
| GET `/api/calendar/export` | All own events and class times | Yes, `lib/data/calendar-export.ts:40`, `:55` | M4 |
| GET `/api/search` | Own courses, events, activities | Yes, `lib/data/search.ts:69`, `:89`, `:107` | none |
| GET `/api/cron/reminders` | Reminders and clean-up of every student | Not per user: secret, `lib/http/cron.ts:8` | H1 |

The database repeats the check: every child points at its parent with `(parent_id, user_id)` (`db/schema.ts:181`, `:209`,
`:236`, `:260`, `:266`, `:298`, `:324`, `:352`).

## 2. Issues

### High

**H1. One student can use up everyone's reminder emails for the month.**
`lib/reminders/emails.ts:77-113`, `lib/data/events.ts:19`, `lib/http/rate-limit.ts:42`

- *How:* add events that start in a few minutes, with 5 reminders each. 480 events make 2,400 emails, which is 80% of a cap of 3,000.
  That takes 4 minutes at 120 requests a minute, and the job sends them in about 10 runs. After that no student gets a
  reminder email until the next month. One account may hold 25,000 reminders. Part 1 asks for 10 emails per hour per user; the job has no such limit.
- *Confirmed:* ran it. With a cap of 20, one student's 4 events got 13 of the 16 emails, and another student lost 2 of 5.
- *Smallest fix:* when queueing (`lib/reminders/queue.ts:98-109`), write the email row as `skipped` once that student has 10 email
  deliveries in the last hour or 30 in the last day. The notification in the app still arrives, so nothing is lost silently.

**H2. A visitor without an account can stop sign-up and password reset for everyone.**
`lib/http/rate-limit.ts:33-40`, `lib/email/cap.ts:14-28`, `lib/auth/flows.ts:54-65`

- *How:* from one address, sign up 5 times an hour with new addresses, then ask for 10 reset links. That is 15 emails an hour, so
  a cap of 3,000 is gone in little over 8 days. With 20 addresses it takes 10 hours. From then on sign-up, resend and reset
  answer 503 until the next month or until someone raises the cap. Reminders stop earlier, at 80%.
- *Confirmed:* ran it. One address got exactly 15 emails out; with the cap used up all three routes answered 503.
- *Smallest fix:* give unconfirmed accounts their own share. Add a purpose `signup` in `lib/email/cap.ts` for every email to an unconfirmed
  account, which stops at 60% of the cap. Resets for confirmed students can then always use the rest. The routes must still check only the full
  cap before they answer, or the answer would show who has an account. Also add 20 a day per address to `signup` and
  `email_request`, and log an error at 50% of the cap so the owner hears of it in time.

**H3. Tiny requests can freeze a server, and no limit counts them.**
`lib/log.ts:8`, `:14-20`; `lib/http/route.ts:68-72`, `:215`, `:222`

- *How:* sign up and sign in, no confirmation needed. Send `PATCH /api/courses/` plus 14,000 letters, without a CSRF token. The
  refusal is logged with its path, and the pattern that hides email addresses takes time that grows with the square of the length.
  The CSRF check comes before the rate limit, so these requests are never counted. Two a second keep a server fully busy.
- *Confirmed:* ran it. One request took 505 to 608 ms, against 13 ms for a short path. During ten of them another student waited 6.6 s
  for the course list. 200 refused requests in a row gave no 429. The pattern alone takes 970 ms on that text.
- *Smallest fix:* cut the text before masking, in `mask()`: `value.slice(0, 2 * MAX_VALUE)` first, then the three patterns, then the
  final cut. Measured: 10 to 12 ms. Also move `enforceLimits` for signed-in routes ahead of `assertCsrf`, which closes L2 for them.

### Medium

**M1. Someone with many addresses can keep guessing one student's password.**
`lib/http/rate-limit.ts:26-32`, `:86-89`

- *How:* both rules contain the address, so 1,000 addresses get 5,000 guesses per 15 minutes on one account. Nobody is told. The same holds
  for the password check in Settings with a stolen session.
- *Confirmed:* ran it. 60 wrong passwords for one account from 60 addresses: 60 times 401, never 429. 12 of 12 on `DELETE /api/account`.
- *Smallest fix that locks nobody out:* a device cookie. After a right password, set an HttpOnly cookie signed for that account. A try that carries
  it counts only per device, 5 per 15 minutes. All other tries also count against a new rule per account, 30 per hour over all
  addresses, counted the same for names that do not exist. A stranger can then use up only the strangers' share: the student's own
  devices keep working, and on a new device a reset link sets the cookie. A plain limit per account would let a stranger lock the student out.

**M2. One person on a shared network can block everyone behind it, and a normal class can too.**
`lib/http/rate-limit.ts:30`, `:33`, `:45`; `app/api/auth/csrf/route.ts:4`

- *How:* a campus or a mobile operator often shows many students as one address. (a) 60 calls a minute to `/api/auth/csrf` take away
  the token that every save needs, also for signed-in students. (b) 20 wrong sign-ins an hour block all sign-ins. (c) Without any attacker, the 21st
  sign-in and the 6th sign-up in an hour are refused. (d) If Redis is down, the token route refuses, so signed-in students cannot save, although
  the contract says they carry on.
- *Confirmed:* ran (a), (b) and (c). (d) by reading: `whenDown: "refuse"` on `anon`.
- *Smallest fix:* no limit on the token route. It reads nothing and costs one HMAC, less than the limit itself. For sign-in, give the slot of the
  address rule back after a right password, and let the device cookie of M1 skip that rule. The numbers for sign-up and
  sign-in come from Part 1, so the owner decides; 30 sign-ups an hour per address would suit a campus, once H2 is fixed.

**M3. One student can make other students' requests fail.**
`lib/data/account.ts:43-45`, `lib/data/events.ts:388-439`, `lib/db.ts:19-24`

- *How:* fill the calendar with 5,000 all-day events (42 minutes), then change the time zone many times at once. Each change
  takes over 4 s. The others wait for the same row, and each one holds a database connection. A server has 5.
- *Confirmed:* ran it. During 24 such requests another student's course list answered 500 after 5.1 s, then took 3.4 s and 2.2 s.
- *Smallest fix:* a limit of 5 time zone changes an hour per user. In the database, set `lock_timeout = '3s'`,
  `statement_timeout = '15s'` and `idle_in_transaction_session_timeout = '15s'` on the app's role, and add that to `docs/DEPLOYMENT.md`.

**M4. Some allowed files take seconds of processor time, 30 times a minute.**
`lib/data/meetings.ts:8`, `lib/data/calendar-export.ts:22-72`, `lib/logic/ics.ts:90-130`, `lib/export/docx.ts:33-82`

| Request, at the largest size allowed | Time | Size |
|---|---|---|
| Calendar file, 1,200 class times (60 courses with 20 each, about 11 minutes to add) | 9 to 10.6 s | 39 MB |
| Calendar file, 5,000 events with long notes | 2.1 to 2.5 s | 11 MB |
| Word file, 100 activities that mix Arabic and Latin letters | 4.8 s | 0.05 MB |
| Word file, 100 activities of 1,000 lines | 2.3 s | 0.03 MB |
| `GET /api/courses`, 60,000 scores (over 8 hours to add) | 0.9 to 1.2 s | 0.09 MB |

- *How:* fill one account, then ask for the file 30 times a minute. While one file is made, everyone on that server waits.
- *Confirmed:* ran it. Another student's course list took 4.9 s during one calendar file, against 44 ms alone.
- *Smallest fix:* at most 100 class times per student over all courses, checked in `createMeeting`. A separate limit for the two files,
  5 a minute per user. Leave out notes in the calendar file once it passes 4 MB: Vercel's limit for one answer is, from memory, 4.5 MB (unconfirmed).

**M5. The password rule accepts obvious local passwords.**
`lib/auth/password.ts:34`, `:56-60`

- *How:* try `Dubai2024!!!` or `abudhabi2025` on many accounts, one try each. No limit notices, and M1 makes it cheap. The bundled breached list
  has only 308 entries of 12 or more letters (DECISIONS 9), so Part 1's breached-password check is only partly there.
- *Confirmed:* ran the rule. Accepted: `Dubai2024!!!`, `ZaidUniversity2024`, `abudhabi2025`, `Al Ain 2025!!`, `Mohammed2005!` and the
  well-known `correcthorsebatterystaple`. Whether each one is in a real breach list was not looked up.
- *Smallest fix:* pass a short list of UAE cities, universities, common first names and the app's name to the estimator with the student's own
  words, and refuse a password that has under 8 characters left without them, as line 54 does for the username. The complete fix is the
  Have I Been Pwned check, which is the owner's decision.

### Low

| # | File and line | Issue, and how it was confirmed | Smallest fix |
|---|---|---|---|
| L1 | `lib/http/rate-limit.ts:33` | Sign-up has no limit per email address, so many addresses can flood one inbox. Ran it: 12 sign-ups from 12 addresses, 12 emails | Add 3 per hour `by: "email"`. It counts known and unknown addresses alike, so it reveals nothing |
| L2 | `lib/http/route.ts:65-72` | Requests refused with 401 or 403 are never counted. Each costs a database read, and each 403 a log line. Ran it: 200 of each, no 429 | The reorder in H3, plus a rule in Vercel's firewall for each address. Add it to `docs/DEPLOYMENT.md` |
| L3 | `proxy.ts:44`, `next.config.ts:26-32` | Error pages under `/textures/` and `/fonts/` have no CSP, so another site may frame them. A broken address such as `/api/courses/%E0%A4%A` answers a bare 500 without any security header. No secret or stack trace in either. Ran it | In `next.config.ts`, send `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` for those two folders. The 500 comes from Next.js itself |
| L4 | `lib/env.ts:17` | A database address without `sslmode` is accepted, and the traffic would then not be encrypted. Only the checklist asks for it. Read | Refuse an address on another machine without `sslmode=require` or `verify-full` |
| L5 | `lib/http/ip.ts:21-32` | The address is the first `x-forwarded-for` entry. On a host that does not overwrite it, a client picks its own and no limit by address works. Ran it on `next start`. The contract says so; the deployment checklist does not | Say it in `docs/DEPLOYMENT.md`, and log an error at start in production when `VERCEL` is not set |
| L6 | `lib/auth/flows.ts:107-108` | The email after sign-up tells whether a username was taken, so anyone can test names, 5 an hour per address. Read. Known and accepted: DECISIONS 11 | None needed. A username alone opens nothing |

## 3. Requirements of Part 1

| Requirement | Status | Evidence |
|---|---|---|
| argon2id only | Met | `lib/auth/password.ts:7`, `:19`; test "uses argon2id with the contract's costs" |
| Random session tokens, stored hashed | Met | `lib/http/crypto.ts:5`, `lib/auth/session.ts:74`, `:83` |
| Idle and absolute expiry | Met | `lib/auth/session.ts:35-39`; test "ends at either expiry" |
| Logout deletes the session | Met | `lib/auth/session.ts:100`; test "deletes the session on the server at logout" |
| New session at login and password change, all ended at reset | Met | `lib/auth/session.ts:91`, `lib/data/account.ts:74-76`, `lib/auth/flows.ts:227`; ran a reset: 0 sessions left |
| Email tokens random, hashed, single use, 1 hour | Met | `lib/auth/tokens.ts:15-24`, `:41-52`; ran 10 resets at once with one link: 1 worked |
| Cookies HttpOnly, Secure, SameSite, `__Host-` | Met | `lib/http/cookies.ts:28-35` |
| Generic errors, nothing reveals an account | Met on screen; by email see L6 | `lib/auth/flows.ts:153`; test "answers byte for byte the same" |
| Equal response time | Met | `lib/auth/password.ts:26`, `minMs` in the four routes, `lib/http/background.ts:10`; two timing tests |
| Password policy, 12 characters, breached list | Partly | M5 |
| CSRF on every change | Met | `lib/http/route.ts:68`, `lib/http/csrf.ts:25-34`; ran wrong origin, `null` origin, another student's token: 403 |
| No secret in frontend code | Met for `lib` | No `NEXT_PUBLIC_`; `lib/env.ts:1` is server-only |
| Ownership checked on the server, queries scoped, UUIDv4 | Met | Section 1; `db/schema.ts:27`; the "belongs to its student" tests |
| User id only from the session | Met | `lib/http/route.ts:65-67`, `:80`; test "cannot name student B's account" |
| Admin role | Does not apply | There is none |
| Strict Zod for every input | Met | `lib/http/route.ts:53`, `:239-248`. Headers and cookies are checked by exact comparison and pattern, not by Zod |
| ORM or parameterised queries | Met | The two `sql.raw` in `db/schema.ts:43`, `:45` take constants |
| No unsafe HTML | Met | None in the code; emails escape in `lib/email/templates/layout.ts:35` |
| Uploads, webhooks | Do not apply | There are none |
| Rate limits with the defaults, 429, Retry-After, logged | Partly | `lib/http/rate-limit.ts:25-46`, `:148`, `lib/http/route.ts:223`. H1: 10 emails an hour per user is missing in the job. L2 |
| Hard monthly email cap, backend only | Met, but easy to use up | `lib/email/cap.ts:14-28`; H1, H2 |
| Secrets in server-only variables, `.env*` ignored, empty example | Met | `lib/env.ts`, `.gitignore:9-10`, `.env.example` |
| gitleaks before a commit and in CI | Met | `.githooks/pre-commit` (on in this clone), `.github/workflows/ci.yml:37-43` |
| HTTPS forced, HSTS preload | Met in code | `proxy.ts:27-30`, `next.config.ts:27` |
| CSP with nonces and the other headers | Partly | `proxy.ts:6-22`, `next.config.ts:26-32`; L3 |
| CORS restricted | Met | No CORS header anywhere; ran a foreign OPTIONS |
| No stack traces or verbose errors | Met | `lib/http/route.ts:214-226`; ran it on the production build |
| No test or seed routes, API docs, source maps | Met | Section 1; no `.map` file in the build |
| Structured logs for failed logins, 403, 429, 500 | Met | `lib/log.ts`, `lib/http/route.ts:218-224`; no email address or token in the logs of two runs |
| `npm audit` in CI | Met | `ci.yml:45`; ran it: 0 vulnerabilities |
| Migrations in version control | Met | `db/migrations/0000_init.sql` |
| Database backups | Not yet | An unticked step in `docs/DEPLOYMENT.md` |
| No AI service, key or package (Part 2 E) | Met | Search of code, `package.json` and `.env.example` |
| Fluid layer (Part 2 A) | Does not apply | Left out, DECISIONS 4 |

**Looked at closely and fine:** races on tokens, sessions, row limits, reminders and the email cap; the nested ids of assessments, class times, linked courses and
export lists; file names (reduced to safe characters, `lib/http/route.ts:109`); text escaping in the calendar file (`lib/logic/ics.ts:37-45`); the cron
secret (constant time, GET only, 401 without detail, counts only); Word export (plain text, no links or macros). The calendar file
is a signed-in download with `no-store`: there is no public calendar link, so there is no link token to steal. There is no CSV export.

**Checks that ran:** 148 unit tests and all 253 HTTP tests passed. In the first HTTP run 4 tests failed because the busy
PC could not open database connections in time; the same files passed again with fewer workers. gitleaks over all 14 commits: nothing found.

## 4. Not checked

- **Screens** and the uncommitted files in `lib/client`. Pages read `lib/data` directly and have no rate limit at all: look at that in the screen audit.
- **Vercel:** that `x-forwarded-for` is overwritten, the longest address it lets through (H3 still takes 55 to 70 ms at 4,000 letters), how many requests share one server, and
  whether `schedules` in `vercel.json` works and sends `CRON_SECRET`.
- **Real Upstash, Resend and database accounts:** TLS, how long idempotency keys live, backups, the rights of the database role.
- **CI on GitHub**, and whether the pinned action commits and the gitleaks checksum are the official ones. Nothing was looked up online.
- **`.env.local`:** its values were used but neither shown nor judged.
- **The CSP in a browser** on finished pages.

## 5. For the next session

- Suggested order: H3 (one line), H1, H2, then M2 with M1, because they share the device cookie, then M3, M4, M5 and the low ones.
- Contract changes needed first: section 6 (new limits), section 8 (emails per student), section 3 (100 class times), section 5 (device cookie).
- To check a fix, run `npm run build` and then `node one.mjs`, `two.mjs`, `three.mjs` or `four.mjs` in `.dev/tools/audit/` (only on this PC, not in git).
  They start their own server on port 3190 with their own database, and remove both at the end.
