# Security audit: screens, headers and browser code

> **Status, 2026-12-29: S1 to S5 are fixed. S6 is accepted: it is in Next.js itself and gives nothing away.** What was done
> is in the last column of the table. The rest of the report is as it was written before the fixes. The limit on pages in S2
> is a firewall rule, so it is a step in `docs/DEPLOYMENT.md` section 5 that the owner must do.

2026-12-29, commit `2736147`. Scope: every page, layout and error page, what reaches the browser, the browser code, `proxy.ts` and the
headers on the production build, secrets, and a recheck of `AUDIT.md` (the server side, commit `acfb260`).

**Result: 0 critical, 0 high, 2 medium, 4 low.** No page or answer showed one student's data to another student who asked for it. The one way
to mix two students up needs a shared browser (S1). All 3 high and 5 medium issues of `AUDIT.md` are fixed in today's code. Nothing
below is fixed yet: these are proposals.

| # | Severity | File and line | Issue | Fix (proposed) | Status |
|---|---|---|---|---|---|
| S1 | Medium | `components/shell/signOut.ts:5-11`, `lib/client/api.ts:87-92` | An open tab keeps showing the student before, and saves into the next student's account | Tell the other tabs about sign-out and sign-in; they load again | Fixed: `lib/client/session.ts`, `actFor()` in `lib/client/api.ts`, `x-account` in `lib/http/route.ts`. Tried with two tabs in Chrome; `tests/unit/client-api.test.ts`, `tests/http/platform.test.ts` |
| S2 | Medium | `components/calendar/items.ts:81` | One student's calendar page can keep a server busy; pages have no limit | Walk only the days on show; limit pages by address | Fixed: `arrange()` in `components/calendar/items.ts`; `tests/unit/calendar-items.test.ts`. Firewall rule widened in `docs/DEPLOYMENT.md` |
| S3 | Low | `lib/data/events.ts:100`, `app/(app)/calendar/page.tsx:40`, `components/today/Classes.tsx:38-48` | Pages read or send far more than they show | Leave notes out, ask for one row, cap the list | Fixed: `ListedEvent`, `hasEvents()`, 50 events a day in `lib/data/events.ts`; `tests/http/events.test.ts` |
| S4 | Low | `components/auth/useForm.ts`, `lib/schemas/*` (Zod) | Every page with a form breaks the page's own script policy once | `z.config({ jitless: true })` | Fixed: `lib/schemas/zod.ts` |
| S5 | Low | `next.config.ts` | The picture resizer of Next.js is open to anyone, and the app does not use it | `images: { unoptimized: true }` | Fixed: `next.config.ts`; `tests/http/platform.test.ts` |
| S6 | Low | Next.js itself | Two kinds of broken request get an answer without security headers | None in the app; accept | Known |

"Ran it" means: tried on the running production build with throwaway students, one request or one browser at a time. Those students are
deleted. "Read" means: found by reading the code.

## 1. Pages

All pages are drawn on the server. `requireUser()` (`lib/auth/require-user.ts:20`) sends a visitor to `/login`, an unconfirmed student to
`/check-email` and one without setup to `/welcome`. Each page calls it itself, before its first read, so a request that skips the layout
is still stopped. "Yes" means that every query filters by the user id from the session.

| Route | What it accesses | Ownership check | Fix |
|---|---|---|---|
| Frame of the app, `app/(app)/layout.tsx` | Own username, email and five settings | Yes, `:14` | S1 |
| `/dashboard` | Own day, courses, latest activities (`components/today/load.ts:26-29`) | Yes, `dashboard/page.tsx:15`, `dashboard/layout.tsx:14` | S1, S3 |
| `/calendar` | Own events, class times, courses; one own event for `?event=` | Yes, `calendar/page.tsx:15`, `:35`, `:40`, `:59` | S1, S2, S3 |
| `/courses` | Own courses, parts, scores, attendance | Yes, `courses/page.tsx:19`, `:22-23` | S1 |
| `/courses/[courseId]` | One own course, its marks | Yes, `[courseId]/page.tsx:28`, `:30`, `:37`; the title too, `:22` | S1 |
| `/activities` | Own activities | Yes, `activities/page.tsx:13-14` | S1 |
| `/settings` | Own username, email, timezone | Yes, `settings/page.tsx:24` | S1 |
| `/welcome` | Own courses | Yes, `welcome/page.tsx:12`, `:14` | S1 |
| `/login`, `/signup` | Whether there is a session | Not needed; a signed-in student goes on, `components/auth/goOn.ts:13` | S4 |
| `/check-email` | Own email | Yes, `check-email/page.tsx:9` | S4 |
| `/forgot-password`, `/reset-password`, `/verify-email` | Nothing; the token stays in the browser until the form is sent | Not needed | S4 |
| `/`, `/privacy` | One yes or no: is there a session (`components/landing/visitor.ts:10`) | Not needed | none |
| Not found, `error.tsx`, `global-error.tsx` | Nothing; they never show the error itself | Not needed | none |
| `robots.txt`, `sitemap.xml`, icons, link picture | Nothing | Not needed | none |

**What a page takes from its address.** `courseId`, `event` and `class` must be UUIDs, `date` and `on` real dates from 2001 to 2098, `view` and `type` words from a
list, `archived` exactly `1`. Anything else is ignored. Ran it with wrong dates, `%00`, `__proto__`, repeated keys and 1,500 keys: always 200, no 500.

**Another student's id.** Ran it for a course, an event, an activity and a filter: the same page and the same title as for an id
that never was. Both answer 200, which `docs/DECISIONS.md` 22 accepts.

## 2. API routes

45 methods in 30 files, listed from disk again. All are in the contract, none is missing there, and there are no server actions. The table of
`AUDIT.md` is still true; these are today's lines. All files are in `lib/data/` unless it says otherwise.

| Route | What it accesses | Ownership check | Fix |
|---|---|---|---|
| GET `/api/auth/csrf` | Nothing stored; sets the pre cookie | Not needed | none |
| POST `/api/auth/signup` | `users`, `auth_tokens`, sends email | Not needed: public | none |
| POST `/api/auth/login` | `users`, `sessions` | Password, `lib/auth/flows.ts:156-157`, `:166` | none |
| POST `/api/auth/logout` | Own session | Yes, `lib/auth/session.ts:101`, hash from the cookie | S1 |
| POST `/api/auth/verify-email` | Token owner's `users`, `sessions` | Token and password, `lib/auth/flows.ts:185`, `:215` | none |
| POST `/api/auth/resend-verification` | `users`, `auth_tokens`, sends email | Not needed: mail goes to the address only | none |
| POST `/api/auth/forgot-password` | `users`, `auth_tokens`, sends email | Not needed: mail goes to the address only | none |
| POST `/api/auth/reset-password` | Token owner's `users`, `sessions`, `auth_tokens` | Token, `lib/auth/flows.ts:185`, `:241-245` | none |
| PATCH `/api/account` | Own `users` row, own events and reminders | Yes, `account.ts:20`, `:30` | none |
| DELETE `/api/account` | Own account and everything in it | Yes, with the password, `account.ts:55-57`, `:84` | none |
| POST `/api/account/password` | Own `users` row, sessions, reset links | Yes, with the password, `account.ts:55-57`, `:72-75` | none |
| GET `/api/courses` | Courses, parts, scores, class times, marks | Yes, `courses.ts:100`, `:107`, `:112`, `:118`, `:151` | none |
| POST `/api/courses` | `courses` | Yes, `courses.ts:173`, `:181` | none |
| GET `/api/courses/[courseId]` | One course with its parts | Yes, `courses.ts:100` and the lines above | none |
| PATCH `/api/courses/[courseId]` | `courses` | Yes, `courses.ts:198` | none |
| DELETE `/api/courses/[courseId]` | `courses`, its parts, its notifications | Yes, `courses.ts:215`, `:220` | none |
| POST `/api/courses/[courseId]/components` | `grade_components` | Yes, parent too, `grades.ts:35`, `:41` | none |
| PATCH `/api/components/[componentId]` | `grade_components` | Yes, `grades.ts:28`, `:52-53` | none |
| DELETE `/api/components/[componentId]` | `grade_components`, its scores | Yes, `grades.ts:68` | none |
| POST `/api/components/[componentId]/scores` | `grade_scores` | Yes, parent too, `grades.ts:77`, `:83` | none |
| PATCH `/api/scores/[scoreId]` | `grade_scores` | Yes, `grades.ts:30`, `:89`, `:92` | none |
| DELETE `/api/scores/[scoreId]` | `grade_scores` | Yes, `grades.ts:97` | none |
| POST `/api/courses/[courseId]/meetings` | `class_meetings` | Yes, parent too, `meetings.ts:17`, `:21`, `:28` | none |
| PATCH `/api/meetings/[meetingId]` | `class_meetings` | Yes, `meetings.ts:13`, `:34`, `:37` | none |
| DELETE `/api/meetings/[meetingId]` | `class_meetings` | Yes, `meetings.ts:43` | none |
| GET `/api/courses/[courseId]/attendance` | `attendance_records` | Yes, `attendance.ts:54`, `:56` | none |
| POST `/api/courses/[courseId]/attendance` | `attendance_records`, `notifications` | Yes, course `attendance.ts:64`, class time in that course `:140` | none |
| PATCH `/api/attendance/[recordId]` | `attendance_records`, `notifications` | Yes, `attendance.ts:46`, `:84`, `:95` | none |
| DELETE `/api/attendance/[recordId]` | `attendance_records` | Yes, `attendance.ts:104` | none |
| GET `/api/events` | Events, class times, marks | Yes, `events.ts:120`, `:221`, `:233` | S3 |
| POST `/api/events` | `events`, `event_reminders` | Yes, linked course too, `events.ts:311`, `:318`, `:321`, `:514` | none |
| GET `/api/events/[eventId]` | One event, its reminders | Yes, `events.ts:120`, `:304` | none |
| PATCH `/api/events/[eventId]` | `events`, `event_reminders` | Yes, linked course too, `events.ts:336`, `:342` | none |
| DELETE `/api/events/[eventId]` | `events`, its reminders | Yes, `events.ts:379` | none |
| GET `/api/notifications` | `notifications` | Yes, `notifications.ts:41`, `:75` | none |
| POST `/api/notifications/read` | `notifications` | Yes, `notifications.ts:63`; foreign ids change nothing | none |
| GET `/api/activities` | `activities` | Yes, `activities.ts:65` | none |
| POST `/api/activities` | `activities` | Yes, `activities.ts:92`, `:98` | none |
| GET `/api/activities/[activityId]` | `activities` | Yes, `activities.ts:50`, `:83` | none |
| PATCH `/api/activities/[activityId]` | `activities` | Yes, `activities.ts:114`, `:122` | none |
| DELETE `/api/activities/[activityId]` | `activities` | Yes, `activities.ts:129` | none |
| POST `/api/activities/export` | Chosen `activities` | Yes, `activities.ts:139`; one foreign id refuses the whole list | none |
| GET `/api/calendar/export` | All own events and class times | Yes, `calendar-export.ts:26`, `:43`, `:58` | none |
| GET `/api/search` | Own courses, events, activities | Yes, `search.ts:69`, `:89`, `:107` | none |
| GET `/api/cron/reminders` | Reminders and clean-up of every student | Not per user: secret, `lib/http/cron.ts:8` | none |

## 3. Issues

### Medium

**S1. An open tab keeps showing the student before, and saves into the next student's account.**
`components/shell/signOut.ts:5-11`, `components/auth/visit.ts:49-53`, `components/shell/notifications.tsx:62-71`, `lib/client/api.ts:87-92`

- *How:* a library computer, with the app open in two tabs. The first student signs out in one tab and leaves. The next student signs in there. The other tab was
  never told. When it comes to the front it only asks for the notifications, and that answers 200, because the cookie now belongs to the
  next student. So it keeps showing the first student's name, courses and grades. A save from that tab is refused once, because the CSRF token is old. `api()`
  then quietly takes a new token and sends it again, now as the next student.
- *Confirmed:* ran it in Chrome. The first tab still showed the first student's name and courses, and a course typed there was saved in
  the second student's account. When nobody signs in after the sign-out, the tab goes to `/login` as soon as it comes to the front.
- *Smallest fix:* one `BroadcastChannel("session")`. Send a message in `signOut()` and in `leaveTo()`, just before the page changes. In the frame
  of the app, listen and call `location.replace("/login")`: a student who is still signed in goes straight on to Today from there.
  It uses no storage and no request. Test: two tabs, sign out in one, and the other must be on `/login` without being touched.

**S2. One student's calendar page can keep a server busy, and nothing limits pages.**
`components/calendar/items.ts:81`, `components/calendar/Calendar.tsx:100`, `lib/schemas/events.ts:37`, `docs/DEPLOYMENT.md` section 5

- *How:* an event may end in any year up to 2099. To draw one month, the page walks up to 400 days for each event, on the server. A student adds
  500 long events, about 4 minutes at 120 a minute, and then loads `/calendar` again and again. Pages do not go through `route()`, so no limit counts them.
- *Confirmed:* ran it, one request. With 500 such events the page took 1,340 ms, against 266 ms for a normal student, and another visitor waited 1,250 ms
  meanwhile. The time grows in a straight line, so the 5,000 events that are allowed would take 10 seconds or more. That last number is
  worked out from 2,000 events, not tried.
- *Smallest fix:* walk only the days that were loaded. Give `draftsOf()` the span and start at the later of the event's first day and
  the span's first day, and stop at the earlier of the two last days. No view has more than 42 days. This also repairs a small error: an event that started more than
  400 days ago is missing from today's calendar now.
- *Also:* the firewall rule in `docs/DEPLOYMENT.md` section 5 covers only `/api/`. Let it cover every path except `/_next/static/`.

### Low

**S3. Pages read or send far more than they show.** Ran it, each with one request.

- `lib/data/events.ts:100`: the list for the calendar carries each event's notes, up to 2,000 letters, and two dates. The calendar shows none
  of them, and the event panel loads its own copy. With 1,250 events today the calendar page was 4.2 MB. *Fix:* leave `notes`, `createdAt` and `updatedAt` out of the list.
- `app/(app)/calendar/page.tsx:40`: a student without class times who opens an empty month is asked about all other years. The comment calls
  that one short query, but it reads every event with its notes. With 5,000 events in another month the page took 630 to 980 ms, against
  about 100 ms, and another visitor waited up to 470 ms. *Fix:* a query that asks for one id with `limit 1`.
- `components/today/Classes.tsx:38-48`: Today lists every event of the day without an end. With 1,250 it was 3.1 MB and took 788 ms. *Fix:* show the first 50 and a
  link to the calendar.

**S4. Every page with a form breaks the page's own script policy once.** `components/auth/useForm.ts`, `lib/schemas/*`

- *What:* Zod tries `new Function("")` to see whether it may. The policy refuses, Zod goes on without it, and the browser reports a violation. Nothing
  runs that should not, but a real report would be hidden among these.
- *Confirmed:* ran it in Chrome on 24 pages. One violation, `script-src eval`, on every page with a form or a panel. None on `/`, `/privacy`
  and the 404 page, and no other violation anywhere.
- *Smallest fix:* `z.config({ jitless: true })` in one file that every schema imports, so that it runs before the first check. Zod has this
  switch for exactly this case.

**S5. The picture resizer of Next.js is open to anyone, and the app does not use it.** `next.config.ts`

- *What:* contract section 10 rules out `next/image`, but `/_next/image?url=...` still answers. A request for a page of this site through it takes
  2.7 s and ends in a 500. It only waits: others were not slowed down. Addresses on other sites are refused with 400. On Vercel this
  service has its own monthly allowance, which a stranger could use up. That part was not tried.
- *Smallest fix:* `images: { unoptimized: true }`. Next.js then answers 404 (`node_modules/next/dist/server/next-server.js:190`). Read.

**S6. Two kinds of broken request get an answer without security headers.** Next.js itself; this is what was left of L3.

- A broken address such as `/courses/%E0%A4%A`, or a broken `next-router-state-tree` header, answers a bare 500 of 21 letters. The redirect that
  takes a slash off the end of an address has no headers either. Ran it: no secret, no stack trace, and no redirect that leaves the site, with
  `//example.com/`, `/\example.com/` and their encoded forms.
- *Fix:* none in the app. After the first deployment, look whether Vercel adds HSTS to these.

## 4. Recheck of `AUDIT.md`

Every line was opened in today's code.

| # | Status | Where |
|---|---|---|
| H1 Reminder emails | Fixed | `lib/reminders/queue.ts:14-15`, `:113-143` |
| H2 Email stop for everyone | Fixed | `lib/email/cap.ts:17-22`, `:27`, `:43`, `:51`; `lib/auth/flows.ts:63`; `lib/http/rate-limit.ts:51-66` |
| H3 Long addresses freeze a server | Fixed | `lib/log.ts:9`, `:15-27`; the limit now comes before CSRF, `lib/http/route.ts:76-77`. Ran it: 31 ms with 14,000 letters, 24 ms with a short address |
| M1 Guessing one password | Fixed | `lib/http/rate-limit.ts:30-50`, `lib/auth/device.ts:26-40` |
| M2 Limits by address on sign-in | Fixed | `app/api/auth/csrf/route.ts:8`; a right password gives the try back |
| M3 Timezone change holds the database | Fixed in code | `app/api/account/route.ts:12`, 5 an hour. The time limits of the database itself exist only as a step in `docs/DEPLOYMENT.md` section 2 |
| M4 Very large answers | Fixed | `lib/data/meetings.ts:10`, `:25`; `lib/http/rate-limit.ts:70`; `lib/data/calendar-export.ts:12`; `lib/export/docx.ts:14` |
| M5 Local words in passwords | Fixed | `lib/auth/local-words.ts`, `lib/auth/password.ts:60-61` |
| L1, L4, L5 | Fixed | `lib/http/rate-limit.ts:56`, `lib/env.ts:15-21`, `instrumentation.ts` |
| L2 Refused requests are not counted | Fixed in part | 403 is counted now. 401 waits for the firewall rule, see S2 |
| L3 Error pages without headers | Fixed for the folders | `next.config.ts:35`, `:50-51`. The rest is S6 |
| L6 Usernames can be tested | Accepted | `docs/DECISIONS.md` 11 |

Changed after that audit and read again: `lib/db.ts` (waits 10 instead of 5 seconds for a connection), `components/ui/Dialog.tsx`,
`components/forms/form.tsx`, `lib/client/panel.ts` and the newest landing page work. No finding.

## 5. What was tried and held

| Check | Result |
|---|---|
| Pages without a cookie, with a wrong one, unconfirmed, without setup | Sent to `/login`, `/login`, `/check-email`, `/welcome`. No data in those answers |
| A page request that skips the frame, replayed without a cookie and as another student | Sent to `/login`; only the other student's own data |
| All fields that six pages send to the browser | Own data only. No hash, token, session value or user id |
| Names, notes, places and activities with `<script>`, `<img onerror>`, `<svg onload>`, `javascript:` | Shown as text. Nothing ran. A place is never a link |
| Raw HTML, `eval`, `window.open`, open redirects in the code | None. After sign-in only five fixed places are possible (`components/auth/visit.ts:42`) |
| Links that open a new tab | One, to `/login`, with `rel="noopener"` |
| Email link tokens | Behind `#`, so never sent to the server. Gone from the address at once, and not in the history after Back, in storage or in a Referer |
| A sign-in form sent before the scripts start | POST, page answers 200, nothing in the address, the password is not in the answer |
| Sign out, then Back, in Chrome with its page cache on | `/login` |
| Storage in the browser | Two harmless settings, and the sign-up email in this tab until the student moves on. Cookies cannot be read by scripts |
| Cookies | `__Host-`, HttpOnly, Secure, Path=/, SameSite Lax for session and device, Strict for the pre cookie |
| Headers on pages, 404, API errors, files, pictures | HSTS with preload, nosniff, Referrer-Policy, Permissions-Policy, COOP on all but S6. A new nonce each time. No `X-Powered-By` |
| Pages and API answers | Never cached (`no-store`) |
| Other hosts asked by the browser | None |
| Calendar file and Word file | Text is escaped, no formulas, fields or links, safe file names |
| Source maps, `.env.local`, `.git`, server files by address | 404. No `.map` file and no `sourceMappingURL` in `.next/static` |
| Server names in `.next/static` (database, Redis, Resend, CSRF and cron keys, argon2, Drizzle, hash columns) | None |
| `NEXT_PUBLIC_`, `.env.example` | None; all values empty |
| gitleaks over the whole history, 21 commits | No leaks |
| `npm audit --omit=dev` | 0 vulnerabilities |
| AI services, other outside services | None. The only outside address in the code is Resend, `lib/env.ts:35` |
| Test, seed or demo routes | None in `app/` |

## 6. UNVERIFIED

- **Vercel:** the firewall, `x-forwarded-for`, the limit on the size of an answer, the picture service, HSTS on the answers of S6.
- **Safari and Firefox:** only Chrome was used. Both keep pages for Back in their own way, so try sign out and Back there once.
- **5,000 long events (S2):** worked out from smaller numbers, not tried, because other measurements were running on this PC.
- **CI on GitHub, and the real Upstash, Resend and database accounts.** They do not exist yet, or were out of reach from here.
- **`.env.local`:** the tools used its values, but they were neither shown nor judged.
