# CONTRACT

The agreed design of the product: data, routes, sign-in, limits, tokens and env vars. A change to one of these starts here.

Name: **Duestamp**, at `duestamp.app`. One constant, `lib/brand.ts`.

## 1. Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript 6 strict | `proxy.ts` is Next 16's name for middleware |
| Database | Postgres 17, Drizzle ORM, `pg` pool | Supabase, Mumbai. Any hosted Postgres works; use its pooled URL |
| Validation | Zod 4, `z.strictObject` | |
| Passwords | `@node-rs/argon2`, argon2id | |
| Leaked passwords | `@zxcvbn-ts` dictionaries, bundled, then the Pwned Passwords list | Free, no key. See section 5 |
| Rate limits | Upstash Redis over REST | |
| Email | Resend REST API through `fetch` | No SDK |
| Styling | Tailwind 4 plus CSS tokens | |
| Motion | CSS transitions, Web Animations API, IntersectionObserver | No Framer Motion or GSAP: they write inline styles, which the strict CSP blocks in server HTML |
| Icons | `lucide-react` | |
| Word export | `docx` | |
| Tests | Vitest (unit, http), `playwright-core` with the installed Chrome, Lighthouse | |

No AI service, SDK, key or env var. Everything runs on free plans: Vercel, Supabase, Upstash and Resend.

## 2. Folders

| Path | Holds |
|---|---|
| `db/schema.ts`, `db/migrations/`, `drizzle.config.ts` | Schema |
| `lib/env.ts`, `lib/db.ts`, `lib/log.ts`, `lib/brand.ts` | Core |
| `lib/http/` | Route wrapper, errors, CSRF, rate limits, cookies |
| `lib/auth/` | Passwords, sessions, tokens, `requireUser` |
| `lib/email/` | Transport, cap, templates |
| `lib/logic/` | Pure functions, no I/O |
| `lib/schemas/` | Zod input schemas, shared with the browser |
| `lib/data/` | All queries, each taking `userId` first |
| `lib/client/` | Browser fetch helper `api()`, hooks |
| `app/api/` | Route handlers only |
| `proxy.ts`, `next.config.ts`, `vercel.json` | Headers, CSP, cron |
| `scripts/` | Dev services, migrate, contrast |
| `app/fonts.ts`, `app/fonts/` | The two font files, their licences and their fallbacks |
| `styles/` | `tokens.css`, `materials.css`, `motion.css`, `base.css` |
| `components/ui/`, `components/motion/` | Shared primitives |
| `components/shell/` | Navigation, quick-add, search |
| `components/<area>/`, `app/(public)`, `app/(auth)`, `app/(app)` | Screens |
| `tests/unit/` | Pure logic tests |
| `tests/http/`, `tests/browser/` | The real app over HTTP, and the main journeys in a browser |
| `docs/ux/` | Flows, copy, states |

## 3. Data model

Conventions: every `id` is `uuid` default `gen_random_uuid()` (v4). Every timestamp is `timestamptz`.
Every table below `users` has `user_id uuid not null references users(id) on delete cascade` and an
index that starts with `user_id`. `created_at` defaults to `now()`; `updated_at` is set by the query.
Every parent a child points to has `unique (id, user_id)`, and children use a **composite foreign key**
`(parent_id, user_id)`, so the database itself refuses a cross-user link.

**users**: `username` text, `username_key` text unique (lower case), `email` text, `email_key` text
unique (trimmed, lower case), `password_hash` text, `email_verified_at` null, `timezone` text default
`Asia/Dubai`, `week_start` smallint default 1 (0 Sunday to 6), `default_min_attendance` numeric(5,2)
default 75, `default_reminder_offsets` int[] default `{10080,1440,120}`,
`onboarded_at` null, `created_at`, `updated_at`

**sessions**: `token_hash` text unique, `created_at`, `last_seen_at`, `idle_expires_at`, `absolute_expires_at`

**auth_tokens**: `purpose` enum `verify_email | reset_password`, `token_hash` text unique,
`expires_at`, `used_at` null, `created_at`

**courses**: `name` text, `code` text default `''`, `pattern` smallint 0 to 7, `target_grade`
numeric(5,2) null, `planned_classes` int default 0, `min_attendance` numeric(5,2) default 75,
`attended_before` int default 0, `missed_before` int default 0, `archived_at` null, `created_at`, `updated_at`

**class_meetings** (weekly timetable): `course_id`, `weekday` smallint 0 to 6 (0 Sunday), `start_minute`
int 0 to 1439, `end_minute` int, `location` text default `''`, `starts_on` date null, `ends_on` date null

**grade_components**: `course_id`, `name` text, `kind` enum `assignment | quiz | midterm | final |
project | other`, `weight` numeric(5,2), `expected_count` int default 1, `position` int default 0

**grade_scores**: `component_id`, `title` text, `score` numeric(7,2), `max_score` numeric(7,2),
`scored_on` date null, `created_at`

**attendance_records**: `course_id`, `meeting_id` null, `held_on` date, `status` enum `attended |
missed`, `note` text default `''`. Unique `(meeting_id, held_on)` where `meeting_id` is not null

**events**: `course_id` null, `type` enum `assignment | exam | class | custom`, `title` text, `notes`
text default `''`, `location` text default `''`, `starts_at` (the due time for an assignment),
`ends_at` null, `all_day` boolean default false, `completed_at` null, `created_at`, `updated_at`

**event_reminders**: `event_id`, `offset_minutes` int 0 to 43200, `remind_at`, `skipped_at` null, `notified_for` timestamptz null
(the `remind_at` its notification was made for).
Unique `(event_id, offset_minutes)`. Index on `remind_at`

**notifications**: `kind` enum `reminder | attendance`, `title` text, `body` text, `href` text null,
`dedupe_key` text, `read_at` null, `created_at`. Unique `(user_id, dedupe_key)`

**activities**: `category` enum `club | research | competition | volunteering | role | certification |
other`, `title` text, `organisation` text default `''`, `start_date` date null, `end_date` date null
(null with a start date means ongoing), `description` text default `''`, `impact` text[] default `{}`,
`created_at`, `updated_at`

**email_usage** (no user): `month` char(7) primary key (`YYYY-MM`, UTC), `sent` int, `day` date (UTC, the last day an email was sent),
`day_sent` int (how many on that day)

**Row level security** is on for every table, with no policies. The app connects as the owner of the tables, which it does not
apply to. Other roles, such as `anon` and `authenticated` behind Supabase's own web API, read and write nothing. Supabase's
`service_role` may pass row level security, so its key is never used, stored or shared.

Deleting a course deletes its components, scores, meetings and attendance; its events stay with
`course_id` set to null in the same transaction. Deleting a user cascades everything.

### Input limits (used by every schema)

| Field | Limit |
|---|---|
| username | 3 to 24, `^[a-zA-Z][a-zA-Z0-9_-]*$` (so it can never look like an email) |
| email | 254 |
| password | 12 to 128 |
| title | 1 to 120 |
| course name / code | 1 to 80 / 0 to 20 |
| organisation, location | 0 to 120 |
| notes, description | 0 to 2000 |
| impact bullets | up to 8, each 1 to 240 |
| weight | over 0, up to 100 |
| score / max_score | 0 to 1.5 x max / over 0, up to 10000 |
| expected_count | 1 to 50 |
| planned_classes, attended_before, missed_before | 0 to 500 |
| percentages | 0 to 100 |
| reminders per event | up to 5 |
| request body | 64 KB |
| rows per user | 60 courses, 20 components a course, 50 scores a component, 20 meetings a course and 100 over all courses, 5000 events, 1000 activities. Over the limit: 409 `limit_reached` |

## 4. Pure logic (`lib/logic/`, no I/O, all unit tested)

### 4.1 Grades (`grades.ts`)

For component *i*: weight `w`, expected scores `e`, entered scores `n`.
`mean` = average of `100 * score / max_score` over its scores. `f = min(n / e, 1)`, the graded share.

```
W          = sum(w)
earned     = sum(w * f * mean)            over components with n > 0
graded     = sum(w * f)
current    = earned / graded              null when graded = 0
remaining  = W - graded
needed(X)  = (X * W - earned) / remaining when remaining > 0
```

Result states of `needed(X)`: `no_components` (W = 0), `complete` (remaining = 0, compare `current`
with X), `secured` (needed <= 0), `possible` (0 < needed <= 100), `out_of_reach` (needed > 100; also
return the best possible grade, `(earned + 100 * remaining) / W`). `weightsTotal` is returned so the
UI can say "Your weights add up to 85%". Treat values within 1e-9 as equal. Display with 1 decimal;
`needed` rounds **up** to 1 decimal so the promise holds.

### 4.2 Attendance (`attendance.ts`)

`P` planned, `A = attended_before + attended records`, `M = missed_before + missed records`, `r` minimum percent.

```
P'        = max(P, A + M)                      flag planExceeded when A + M > P
required  = ceil(P' * r / 100)                 computed in integers: r in basis points
maxMisses = P' - required
canMiss   = max(0, min(maxMisses - M, P' - A - M))
rateNow   = 100 * A / (A + M)                  null when A + M = 0
bestCase  = 100 * (P' - M) / P'
```

Status: `no_plan` (P = 0, so the student has not said how many classes there are), `below` (M > maxMisses, the minimum can no longer be reached), `at_limit`
(canMiss = 0 and classes remain), `close` (canMiss <= max(1, floor(maxMisses / 4))), else `safe`.
`done` when no classes remain and M <= maxMisses.
The UI shows the formula with the student's own numbers.

### 4.3 Reminders (`reminders.ts`)

`remindAt(startsAt, offset) = startsAt - offset minutes`. All-day events count from 09:00 local time
on that day. On create or edit, a reminder whose `remind_at` is already past gets `skipped_at` and
never fires. An edit that does not change `remind_at` does not touch the row, so it cannot send again.

### 4.4 Time (`time.ts`)

All zone maths uses `Intl` with the user's IANA timezone. Functions: local day bounds in UTC, local
date of an instant, local wall time to UTC, expand weekly meetings into occurrences for a range,
relative labels ("Today", "Tomorrow", "in 3 days").

### 4.5 Activity text (`activityText.ts`)

Deterministic CV text: grouped by category, newest first, `Title, Organisation (Mon YYYY to Present)`,
then the impact bullets, or the description when there are none.

## 5. Auth design

- **Passwords**: argon2id, memory 19456 KiB, time 2, parallelism 1. Policy: 12 to 128 characters, not
  in the bundled list of common passwords, not built from the username or email, and not mostly a UAE place, a university, a common
  first name or the app's name: at least 8 characters must be left without them, trailing digits and symbols not counted. The policy
  error is about the password only, so it reveals nothing about accounts.
- **Leaked passwords**: a new password that passes the policy is looked up in Pwned Passwords (`lib/auth/leaked.ts`). The server sends the first 5
  characters of its SHA-1 to `GET <PWNED_PASSWORDS_URL>/range/<5 characters>` with `Add-Padding: true`, and compares the rest itself. A count above 0
  is refused under the password field. It waits at most 3 seconds. When the service does not answer, the password is accepted and
  `leak_check_unavailable` is logged: signing up must not depend on it. It runs before any account lookup, so the time says nothing about accounts.
- **Session token**: 32 random bytes, base64url, in the cookie only. The database holds its SHA-256.
  Idle expiry 7 days, absolute 30 days. `last_seen_at` moves at most every 5 minutes.
- **Rotation**: login creates a new session and deletes the one sent with the request. Password change
  deletes every session and creates a new one. Password reset deletes every session and creates none.
- **Known devices**: a right password (login, confirm, password change) and a finished reset set `__Host-device`: HttpOnly, Secure,
  SameSite=Lax, 180 days. It holds a random id and two HMACs with `CSRF_SECRET`, over that id with the username key and with the email key,
  compared in constant time. It is set only once the email is confirmed, or a stranger could open an account with a
  student's address and collect devices for it. It opens nothing. It only gives this browser its own sign-in limit for that account (section 6), so a
  stranger who keeps guessing cannot lock the student out. Logout keeps it; deleting the account clears it.
- **Email tokens**: 32 random bytes, SHA-256 stored, 60 minutes, single use through one atomic
  `UPDATE ... WHERE used_at IS NULL AND expires_at > now() RETURNING`. A new token cancels older ones
  with the same purpose. Links carry the token in the URL **fragment** (`/verify-email#token=...`), so
  it never reaches a server log. The page posts it on a button press, so mail scanners cannot use it up.
- **Confirming an email needs the link and the account's password.** Otherwise a stranger could sign up first with a
  student's address, and the student would confirm an account that opens with the stranger's password. A wrong
  password keeps the link usable and offers a reset, which also confirms the address and ends every session. A right
  one confirms the address, ends every other session and signs the student in.
- **Unconfirmed accounts** are deleted 7 days after signup, by the scheduled job.
- **Cookies**: `__Host-session` HttpOnly, Secure, SameSite=Lax, Path=/. `__Host-pre` the same but
  SameSite=Strict, for the CSRF token before sign-in. `__Host-device`: see above. `theme` (`light | dark`) is readable and not sensitive.
- **CSRF**, all state-changing requests: `Origin` must equal `APP_ORIGIN`, and header `x-csrf-token` must
  equal `HMAC-SHA256(CSRF_SECRET, session token hash or pre cookie)`, compared in constant time.
- **One student per tab**: on a shared computer an old tab must not act for whoever signs in next. Requests from a
  signed-in page carry `x-account: <username the page was made for>`; `route()` answers 401 `unauthenticated` when the
  session is another student's. A missing header is allowed: it protects the student from a mistake, not from an attack.
  After sign-in, sign-out, a confirmed email, a reset or a deleted account, `lib/client/api.ts` posts to the
  `BroadcastChannel` `session`, and every other tab with a student on it loads `/login` again.
- **No enumeration**: signup, resend and forgot always answer `202` with the same body. Work that
  differs runs after the response. Login checks a dummy hash when the user is unknown. These routes
  also take at least 300 ms.
  - Signup with an email that already has an account: that address gets "You already have an account".
  - Signup with a taken username: the account is created as `name-NNNN`, and the email says so.
- **Sign in** accepts username or email. Failure is always `Invalid username or password`.
- **Unverified users** can sign in, but every feature route answers 403 `email_unverified` and every
  app page redirects to `/check-email`.
- **Pages** call `requireUser()` in server components. It redirects to `/login`, `/check-email` or
  `/welcome`. `proxy.ts` never decides access.

## 6. HTTP conventions

- Handlers are built with `route({ auth, limit, params, query, body }, handler)` from `lib/http/route.ts`.
  Order for signed-in routes: body size, session, rate limit, CSRF, confirmed email, Zod, handler, so refused requests count too.
  For the others CSRF comes before the rate limit, so another website cannot use up a visitor's tries. `auth` is `none | session | verified`.
- Success: `{ "data": ... }`. Failure: `{ "error": { "code", "message", "fields"? } }`.
- Codes: 400 `invalid_input`, 401 `unauthenticated`, 401 `invalid_credentials`, 403 `csrf_invalid`,
  403 `email_unverified`, 404 `not_found` (also for another user's record), 409 `conflict`,
  409 `limit_reached`, 413 `too_large`, 429 `rate_limited` with `Retry-After`, 503 `email_paused`, 500 `internal`.
- Dates are ISO 8601. Numeric columns leave the API as numbers. `Cache-Control: no-store` on every API answer.
- Server components read through `lib/data/` directly. The browser changes data through `/api` and then
  calls `router.refresh()`.
- `userId` is only ever the first argument of a `lib/data` function, taken from the session.

### Rate limits (sliding window log, Redis sorted sets; a refused try does not extend the wait)

| Name | Limit | Key |
|---|---|---|
| login, on a known device | 5 per 15 min | device id |
| login, any other | 5 per 15 min; 20 per hour; 30 per hour | IP + identifier; IP; identifier |
| password_check (change password, delete account) | 5 per 15 min | user |
| signup | 30 per hour, 40 per day; 3 per hour | IP; email |
| email_request (forgot, resend) | 3 per hour; 10 per hour, 30 per day | email; IP |
| token_submit (verify, reset) | 10 per hour | IP |
| email_send | 10 per hour | user |
| search | 30 per min | user |
| export_file (calendar file, activity export) | 5 per min | user |
| timezone (only when the time zone really changes) | 5 per hour | user |
| api | 120 per min | user |

A sign-in or password check with the right password gives its slots back, and so does a link that works, so only wrong tries count. A name that does not exist counts
like one that does. `GET /api/auth/csrf` has no limit: it reads nothing, costs one HMAC, and a limit by address would let one person
stop every save on a shared network. The cron route has none either: the secret comes first.

Client IP is the first `x-forwarded-for` entry, which Vercel overwrites. Another host must do the same.
If Redis fails, auth routes refuse (503 `internal`) and signed-in routes carry on with a logged error.

## 7. API surface

| Method and path | auth | Body or query | Answer |
|---|---|---|---|
| GET `/api/auth/csrf` | none | | `{ token }` |
| POST `/api/auth/signup` | none | `username, email, password, timezone?` | 202 `{ ok }` |
| POST `/api/auth/login` | none | `identifier, password` | `{ next }` |
| POST `/api/auth/logout` | session | | `{ ok }` |
| POST `/api/auth/verify-email` | none | `token, password` | `{ next }` and a session cookie; 401 `invalid_credentials` for a wrong password |
| POST `/api/auth/resend-verification` | none | `email` | 202 `{ ok }` |
| POST `/api/auth/forgot-password` | none | `email` | 202 `{ ok }` |
| POST `/api/auth/reset-password` | none | `token, password` | `{ ok }` |
| PATCH `/api/account` | verified | `timezone?, weekStart?, defaultMinAttendance?, defaultReminderOffsets?, onboarded?: true` | `{ user }` |
| POST `/api/account/password` | session | `currentPassword, newPassword` | `{ ok }` and a new cookie |
| DELETE `/api/account` | session | `password` | `{ ok }` |
| GET, POST `/api/courses` | verified | `?archived=1`; `name, code?, pattern?, targetGrade?, plannedClasses?, minAttendance?, attendedBefore?, missedBefore?` | list; course |
| GET, PATCH, DELETE `/api/courses/[courseId]` | verified | PATCH: the same fields, all optional, plus `archived` | full course with summaries |
| POST `/api/courses/[courseId]/components` | verified | `name, kind, weight, expectedCount?` | component |
| PATCH, DELETE `/api/components/[componentId]` | verified | the same, optional, plus `position` | component |
| POST `/api/components/[componentId]/scores` | verified | `title, score, maxScore, scoredOn?` | score |
| PATCH, DELETE `/api/scores/[scoreId]` | verified | the same, optional | score |
| POST `/api/courses/[courseId]/meetings` | verified | `weekday, startMinute, endMinute, location?, startsOn?, endsOn?` | meeting |
| PATCH, DELETE `/api/meetings/[meetingId]` | verified | the same, optional | meeting |
| GET, POST `/api/courses/[courseId]/attendance` | verified | `heldOn, status, meetingId?, note?` (same meeting and day: updates) | list; record and summary |
| PATCH, DELETE `/api/attendance/[recordId]` | verified | `heldOn?, status?, note?` | record and summary |
| GET, POST `/api/events` | verified | `?from&to` (up to 62 days); `type, title, startsAt, endsAt?, allDay?, courseId?, notes?, location?, reminderOffsets?` | events and class occurrences; event |
| GET, PATCH, DELETE `/api/events/[eventId]` | verified | the same, optional, plus `completed` | event with reminders |
| GET `/api/notifications` | verified | | latest 30 and `unread` |
| POST `/api/notifications/read` | verified | `ids` or `all: true` | `{ unread }` |
| GET, POST `/api/activities` | verified | `category, title, organisation?, startDate?, endDate?, description?, impact?` | list; activity |
| GET, PATCH, DELETE `/api/activities/[activityId]` | verified | the same, optional | activity |
| POST `/api/activities/export` | verified | `ids, format: text or docx` | `{ text }` or the .docx file |
| GET `/api/calendar/export` | verified | | `.ics` file of deadlines and events, with their reminders as alarms |
| GET `/api/search` | verified | `?q` 1 to 80 | courses, events, activities, up to 6 each |
| GET `/api/cron/reminders` | `Authorization: Bearer CRON_SECRET` | | counts |

`GET /api/courses/[courseId]` returns `{ course, components: [{..., scores}], meetings, grade, attendance }`.

## 8. Reminders job (never twice)

Runs every 15 minutes through Vercel Schedules (`schedules` in `vercel.json`, GET, `Authorization: Bearer CRON_SECRET`).
That is the most often the free plan allows, and a run there may start up to 15 minutes late, so a reminder can come up
to half an hour after its time. On a paid plan the schedule can run every 5 minutes. Each run, for reminders with `remind_at <= now()`, `remind_at > now() - 24 h`,
`skipped_at is null`, on events not completed and owned by verified users:

1. Lock the reminder and its event, unless `notified_for = remind_at`.
2. In the same transaction insert the notification and set `notified_for = remind_at`. Both or neither, and once for each time.

Moving the event gives the reminder a new `remind_at`, so it can come again. The unique `dedupe_key` of the notification is the second lock.
There are no reminder emails: the free plan sends 100 emails a day, and those are for confirming accounts and resetting passwords.
A reminder that no run picked up within 24 hours gets `skipped_at` and is logged.

**Clean-up**, at the end of each run (`lib/data/cleanup.ts`): accounts not confirmed within 7 days, expired
sessions, links that expired over a day ago, and notifications older than 90 days. A failure here is logged
and never stops the reminders.

**Email caps**: one atomic upsert on `email_usage` that only succeeds under both `EMAIL_DAILY_CAP` and `EMAIL_MONTHLY_CAP`. Days and months are UTC,
as at Resend. Emails to addresses that nobody has confirmed (sign-up, resend, a reset for an unconfirmed account, "you already have an account") stop at 90%
of each cap. The last 10% is for confirmed students who need to reset a password. Sign-up and resend answer 503 `email_paused` when their part of
the day or the month is used up; forgot looks at the full caps. All three check before any lookup, so the answer is the same for every address.
Passing 50% and 100% of a cap is logged once each as `mail_cap_warning`, with `limit` `day` or `month`.

## 9. Env vars (all server-only)

| Name | Purpose |
|---|---|
| `APP_ORIGIN` | `https://...`, exact origin for links and the Origin check |
| `DATABASE_URL` | Postgres, pooled |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email |
| `RESEND_API_URL` | Optional, default `https://api.resend.com` |
| `EMAIL_MONTHLY_CAP` | Hard cap for a month, integer |
| `EMAIL_DAILY_CAP` | Optional, hard cap for a day (UTC), default 100: what Resend's free plan sends |
| `DATABASE_CA` | Optional. The certificate (PEM) that signs the database's own, when that is not a public one, as at Supabase |
| `PWNED_PASSWORDS_URL` | Optional, default `https://api.pwnedpasswords.com` |
| `CSRF_SECRET`, `CRON_SECRET` | At least 32 random characters each |

`lib/env.ts` validates them with Zod on first use and fails loudly. There is **no** in-memory or mock
fallback in the app. For local work, `npm run services` starts a real embedded Postgres, a small
Upstash-compatible REST server, a Resend-compatible mail server with an inbox and a small leaked-password list, all from `scripts/`,
bound to 127.0.0.1, and writes `.env.local` if it is missing.

| Local service | Dev port | Test port |
|---|---|---|
| App | 3000 | 3100 |
| Postgres | 54329 | 54339 |
| Redis REST | 8079 | 8089 |
| Mail and inbox | 8025 | 8035 |
| Leaked passwords | 8026 | 8036 |

## 10. Headers

Per-request nonce CSP from `proxy.ts`: `default-src 'self'; script-src 'self' 'nonce-X' 'strict-dynamic';
style-src 'self' 'nonce-X'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none';
base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`. Development
only adds `'unsafe-eval'`, websocket access and inline styles for hot reload.
Also HSTS `max-age=63072000; includeSubDomains; preload`, nosniff, Referrer-Policy
`strict-origin-when-cross-origin`, a closed Permissions-Policy, COOP `same-origin`. No CORS headers at all.

**UI rule that follows:** no `style=` in JSX, no `next/image`, no `data:` images, no library that injects
`<style>`. Use classes, data attributes, SVG attributes, or `ref.current.style.setProperty()`.

## 11. Pages and navigation

Public: `/`, `/privacy`, `/terms`. Auth: `/signup`, `/login`, `/forgot-password`, `/reset-password`,
`/verify-email`, `/check-email`. App: `/welcome`, `/dashboard` ("Today"), `/calendar`, `/courses`,
`/courses/[courseId]?tab=grades|attendance|timetable`, `/activities`, `/settings`. Plus 404 and error pages.

Main navigation: Today, Calendar, Courses, Activities. Sidebar from 1024 px, bottom tab bar below it,
with Add in the centre. Settings, theme and sign out sit under the account button. Grades and attendance
live inside a course because students think per course; Today surfaces both.
Filters, tabs, dates and open panels live in the URL.

Extra features: weekly timetable, marking deadlines done, search and command palette,
archiving old courses, calendar file export.

## 12. Design direction

- **World and format:** the library card. Card stock, ruled rows, edge notches, a date column, stamped dates.
- **The one subject:** a giant library **date stamp**, the kind with turning number bands. Its bands roll
  (real use of rolling numbers), it leans to the cursor, can be dragged and flung, pulls back and then
  strikes. A small strike is the app's success moment. It carries the accent.
- **Materials:** light theme, card stock on a pale stone desk. Dark theme, dark book cloth. Top bar,
  sidebar and tab bar are frosted glass. Textures are local SVG files in `public/textures/`.
- **Three colours only:** a cool, near-white neutral; a deep plum as the coloured dark base; a
  highlighter yellow-green accent at least 120 degrees from the plum. No red, amber or green status
  hues: status is always an icon plus words plus tone. Courses differ by a hatch pattern and their code.
- **Fonts:** Besley (display, a Clarendon) and Libre Franklin (text), both OFL-1.1, Latin files in `app/fonts/`.
- **No WebGL.** See DECISIONS.
- **Token names:** `--bg`, `--bg-elevated`, `--bg-sunken`, `--ink`, `--ink-soft`, `--ink-muted`, `--line`,
  `--line-strong`, `--accent`, `--accent-ink`, `--focus`, `--glass-bg`, `--shade`, `--sheen`, `--shadow-s|m|l`,
  `--space-1..12`, `--radius-s|m|l|pill`, and the easings and durations.
  Also `--bg-hover`, `--solid`, `--solid-ink`, `--line-control`, `--space-section`, `--space-gutter`, `--tap`,
  `--header-h`, `--measure`, `--z-bar`, `--z-toast`.
- **No root `loading.tsx`.** Each signed-in route has its own. A root one leaves public pages as a skeleton when
  scripts are off, and makes a crashed page answer 200.
- Values and measured contrast: `docs/DESIGN_TOKENS.md`, checked by `npm run contrast`.

## 13. Dependencies added

| Package | Licence | Unpacked | Ships to the browser |
|---|---|---|---|
| `@node-rs/argon2` | MIT | 45 KB plus a native binary | no |
| `@upstash/redis` | MIT | 2.2 MB | no |
| `@zxcvbn-ts/core`, `language-common` | MIT | 3.1 MB | no |
| `docx` | MIT | 21 MB | no |
| `drizzle-orm`, `pg` | Apache-2.0, MIT | 10.6 MB | no |
| `lucide-react` | ISC | 38 MB, tree-shaken | only the icons used |
| `zod` | MIT | 6.1 MB, tree-shaken | only if a form needs it |

Fonts are self-hosted files under the SIL Open Font Licence.

## 14. Details behind the screens

The final copy, flows and states are in `docs/ux/`, which refers to these numbers.

| No. | Rule |
|---|---|
| Q1 | A used, expired or unknown token: 400 `invalid_input` with `fields.token`. A refused password: `fields.password`, and the token stays usable |
| Q2 | `error.fields` holds the first message for each field: `{ "title": "message", "impact.2": "message" }` |
| Q3 | A wrong current password: 401 `invalid_credentials`. The browser goes to `/login` only for `unauthenticated` |
| Q4 | 503 `email_paused` is decided before any account lookup, the same for every address |
| Q5 | No route to change email or username at launch. Still open |
| Q6 | `GET /api/events` returns `{ events, classes }`. A class: `{ meetingId, courseId, heldOn, startsAt, endsAt, location, attendance: { id, status } or null }` |
| Q7 | `GET /api/courses` includes the grade and attendance summary of each course |
| Q9 | In PATCH, `null` clears an optional value: `courseId, endsAt, targetGrade, startDate, endDate, scoredOn, startsOn, endsOn` |
| Q11 | Saving attendance that moves a course into `close`, `at_limit` or `below` creates one `attendance` notification, `dedupe_key` `attendance:<courseId>:<status>` |
| Q12 | `/login`, `/signup`, `/verify-email` and `/check-email` check the session with `currentUser()`, which does not redirect |
| Q13 | No return path after sign-in. It avoids an open redirect |
| Q14 | An all-day `startsAt` is local midnight in the account's timezone |
| Q15 | Archived courses are hidden from Today, lists and weekly classes; their events stay. They count towards the 60 |
| Q16 | The switch for single-key shortcuts lives in `localStorage` |

Promises made on `/privacy`, so code must keep them: rate-limit keys hold only a keyed hash, never a raw IP,
email or username, and expire within one day; no email contains a student's records; a password never leaves the server,
only the first 5 characters of its SHA-1 do; logs never contain an email or a password.

Dates use one unambiguous English pattern (`Tue 10 Feb`, 24-hour clock) in the account's timezone. The Add button
in the navigation is not the accent colour, so each page keeps one accent action.

## 15. Platform details

- Limits added: component name 1 to 120, attendance note 0 to 2000, timezone 64, class end after its start and by
  minute 1440, end dates not before start dates.
- Deleting a class time keeps its attendance records; the database clears `meeting_id`. Deleting a course clears
  `events.course_id` the same way.
- Any route that asks a signed-in student for their password uses `limit: "password_check"`, not `api`.
- IPv6 clients are limited per /64.
- The password policy also refuses anything the bundled estimator scores under 3 of 4, because the bundled
  breached list holds only 308 passwords of 12 or more characters.
- Every route is built with `route()` from `lib/http/route.ts`, which documents its options.
- Every DELETE answers `{ "ok": true }`.
- Activity dates run from 1900 to 2100. An end date needs a start date.
- Search also finds archived courses, after current ones, marked `archived: true`.
- One export holds at most 100 activities, so the export panel starts with the newest 100 selected and says so.
- At most 500 marked classes per course (409 `limit_reached`). Course dates run from 1900 to 2199.
- Attendance changes answer `{ record, summary }`; DELETE of a mark returns the removed record too, for Undo.
- A `meetingId` that is not in that course is 404 with `fields.meetingId`. A day without that class is 400 with `fields.heldOn`.
- Deleting a course also deletes its attendance notifications.
- An unknown `timezone` at signup falls back to the default; PATCH refuses it. Fixed offsets such as `+04:00` are refused.
- `/api/account/password` uses `password_check` and `email_send`. A full email cap never blocks a password change or reset.
- A password reset also cancels outstanding confirmation links.
- Only assignments can be marked done: `completed: true` on anything else is 400 `fields.completed`, and changing the type
  away from assignment clears it.
- An event answer includes its `course` (id, name, code, pattern), because archived courses are not in the course list.
  A course that is missing or not the student's is 404 with `fields.courseId`.
- `GET /api/events` needs both `from` and `to`, as ISO moments. Its events have no `notes`, `createdAt` or `updatedAt`: no list
  shows them. They come with `GET /api/events/[eventId]`.
- Today lists the first 50 events of the day and says how many more there are.
- `lib/schemas/*` take `z` from `lib/schemas/zod.ts`, which turns off Zod's use of `new Function`, because the CSP forbids it.
- `images.unoptimized` closes `/_next/image`. No page uses it.
- The calendar file uses `export_file`. It has every event, done ones too, and the class times whose last date is set and
  not over, up to 366 days away. Above 4 MB it is made again without notes, because Vercel refuses larger answers, and
  its name then ends in `-without-notes`. Reminders that are still to come are `VALARM`s, except on finished events. Their triggers are
  hours and minutes from the start, because Outlook skips fixed times, and the one nearest to a day before comes first, because Outlook keeps only the first.
- A new `timezone` keeps every all-day event on its date: the event and its reminders that are not due yet move to the new
  zone in the same transaction.
- **Who may sign up:** students of 13 and over. The sign-up page says so above its button, together with the terms (`/terms`). Nothing about age is stored.
- Functions run in Mumbai (`bom1` in `vercel.json`), next to the database.
