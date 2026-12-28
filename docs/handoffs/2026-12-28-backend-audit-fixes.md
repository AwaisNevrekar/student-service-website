# Handoff: backend (fixes for the security audit), 2026-12-28

Every finding of `docs/security/AUDIT.md` is fixed except L6, which is accepted (DECISIONS 11).

## What changed

One row for each finding. Tests are named by file and by the first words of the test.

| # | What changed | Where | Proved by |
|---|---|---|---|
| H1 | One student gets at most 10 reminder emails in an hour and 30 in a day; the rest are written as `skipped` and still arrive in the app. The earliest go first. Runs queue one batch at a time, so two runs cannot hand out the same places. Deleting events does not make room: the count starts from the notifications, which stay | `lib/reminders/queue.ts:14`, `:53`, `:114` | `reminders-faults`: "emails one student at most 10 times", "at most 30 times in a day", "counts only emails that were not skipped", "does not make room", "holds over several batches" |
| H2 | Emails to unconfirmed addresses stop at 40% of the cap, counted in `signup_sent` by the same single statement, and given back when the provider refuses. Sign-up and resend check cap and share, forgot only the cap, all before any lookup. `mail_cap_warning` at 50% and 100% | `lib/email/cap.ts:23`, `:37`, `:59`, `:73`; `lib/auth/flows.ts:41`, `:63`; `db/migrations/0001_email_signup_share.sql` | `platform`: "is 40% of the cap", "is counted on its own", "gets an email back", "logs 50% and 100%"; `auth`: "stops sign-up and resend at the share", "takes every email to an unconfirmed address" |
| H3 | The text is cut before the patterns run, and a word cut in half is left out, so half an address or token is never shown. No other pattern in `lib/` that sees user input grows like this one did | `lib/log.ts:15`, `:17` | `platform-http`: "takes no longer for a long text", "does not show half of an email" |
| M1 | 30 tries an hour for one name over all addresses; names nobody has count alike. A browser that knew the password has 5 tries of its own through `__Host-device`. Change password and delete account count per account (`password_check`). A right password gives its try back | `lib/auth/device.ts:26`, `:36`; `lib/http/rate-limit.ts:30-50`, `:197`; `lib/http/cookies.ts:29-43` | `platform`: "lets 30 tries an hour", "gives a known device 5 tries", "takes the device cookie of another account", "counts only wrong passwords"; `auth`: "login: 30 per hour for a name", "login: a browser that signed in before", "remembers no browser before that"; `account`: "allows 5 guesses" |
| M2 | No limit on the CSRF token route, which also works while Redis is down. Right sign-ins do not count, and a known device skips the rule for the address | `app/api/auth/csrf/route.ts`, `app/api/auth/login/route.ts` | `auth`: "the CSRF token has no limit", "login: right passwords do not count"; `platform`: "refuses auth routes and keeps signed-in routes working" |
| M3 | 5 real time zone changes an hour. The move itself takes about half the time (below) | `app/api/account/route.ts:12`, `lib/data/events.ts:389` | `account`: "changes the time zone at most 5 times", "a new time zone" (not changed) |
| M4 | 100 class times over all courses, archived ones too. `export_file` 5 a minute. The calendar file is made again without notes above 4 MB. The Word file has at most 401 pieces in a paragraph; the text stays whole | `lib/data/meetings.ts:10`, `lib/data/calendar-export.ts:12`, `lib/export/docx.ts:14` | `meetings`: "stops at 100 over all courses"; `events`: "leaves the notes out", "allows 5 files a minute"; `export-docx`: "keeps every letter" |
| M5 | A short list of UAE places, universities, first names and the app's name. Without them, and without the digits and signs at the end, 8 characters must be left | `lib/auth/local-words.ts`, `lib/auth/password.ts:60` | `platform-password`: 13 refused, 8 accepted |
| L1 | Sign-up: 3 an hour for one email, 30 a day for one address | `lib/http/rate-limit.ts:51` | `platform`: "limits sign-up and email links"; `auth`: "signup: 5 per hour" |
| L2 | Signed-in routes count before CSRF and the email check. Without a session CSRF comes first | `lib/http/route.ts:76` | `platform`: "counts what it refuses", "does not let another website" |
| L3 | `/textures/` and `/fonts/` answer with `default-src 'none'; frame-ancestors 'none'` | `next.config.ts:35` | `platform`: "lets no other site frame an error page" |
| L4 | A database on another machine needs `sslmode=require`, `verify-ca` or `verify-full`. A second `sslmode` or a `host` in the query cannot get around it | `lib/env.ts:15` | `platform-start`: 15 addresses |
| L5 | One error in the log at start in production outside Vercel: `client_address_not_trusted`. Nothing fails | `instrumentation.ts` (new) | `platform-start`: "is logged once" and 4 cases without it |

**Tests that changed to the contract's new numbers or cookies**

- `platform`: the limits `export_search` and `anon` are now `search` and `token_submit`. The limiter tests use new names each
  run, because a name now has a limit over all addresses.
- `auth`: the cookies at sign-in, confirm and reset. "Signs up five times at once" is three times, and the other two get 429. "503
  when the cap is reached" loads the real cap file, because the check moved there.
- `account`: the cookies at password change and deletion. The five guesses now come from different addresses.
- `activities`: 5 exports a minute, apart from search. Three tests use a student of their own, or they would reach that limit.

## Contract changes requested or made

I changed nothing in the contract. For the master:

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 5 | **Built stricter than written.** `__Host-device` is set only once the address is confirmed. As written, a stranger could open an account with a student's address, sign in many times and collect devices. Each would keep 5 tries every 15 minutes after the student took the account over with a reset, outside the limit per name | yes |
| 8 | H1 counts the emails of deleted events too. As written ("counted over the deliveries"), a student could delete the events after each run and get 10 more, 960 a day | yes |
| 8 | Reminders 80% and unconfirmed addresses 40% make 120%. After many reminders, sign-ups can still take the last 20%, which was meant for password resets. Built as written | changed by the master: emails to unconfirmed addresses also stop at 90% of the whole cap |
| 14 | "Expire within one hour" for the rate limit keys is now up to one day, because of the rules per day | yes |

## Verified

All on the shared development server, with the PC at 100% for much of the time. `npm run build` not run, as asked.

| Check | Result |
|---|---|
| Unit tests | 193 passed (11 files) |
| HTTP tests, all 16 files, in parts | All pass but one: "sends the security headers and a new nonce with every page". It fails on any development server, whose policy allows `unsafe-eval`, and it failed before this work |
| Runs that failed on the way | Six tests once waited over 30 s for the busy server, and "answers login in the same time" was once 165 ms apart, limit 150. All passed when repeated. `reminders` failed once beside `cleanup`, which runs the same job on the same database, and passed alone. So no single run of all files was green on this PC |
| Fixes broken on purpose, in a separate copy | 12 of 12 noticed by the tests (M1, M2, L1, L2, H1, H2) |
| Written test first, seen failing, then fixed | H1, H3, M4, M5, L4 and L5 (no such file yet). For H2, M1, M2, M3, L1, L2 and L3 the code came first; most of these are in the row above. M3 and L3 are not |
| Type check, lint, `npm audit --omit=dev` | Nothing in these files; 0 vulnerabilities. No new package |
| Tiny separate app with the real `next.config.ts`, `proxy.ts` and `instrumentation.ts`, built and started in production | One log line at start, none while building; the policy is on both folders |
| gitleaks | Not run: not installed here. CI runs it |

**Measured**, before and after in turns on the same data where it says so:

| What | Before | After |
|---|---|---|
| Time zone, 5,000 all-day events, 25,000 reminders, dates 72 minutes apart (in turns) | 3.9 to 5.7 s | 1.7 to 2.6 s |
| The same, every date different (in turns) | 4.2 to 7.9 s | 2.2 to 5.3 s |
| Calendar file, 5,000 events with long notes (not in turns) | 1.2 to 2.1 s, 11.3 MB | 0.3 s, 0.9 MB |
| Word file, 100 activities that change direction at each letter | 2.5 to 3.0 s | 0.5 to 0.6 s |
| Word file, 100 activities of 1,000 lines | 1.6 to 1.9 s | 2.1 to 2.3 s, not changed: every line is a paragraph |
| Queueing 5,000 due reminders of one student | 3.1 to 6.4 s | 4.6 to 9.0 s, for the count of H1 |

The old and the new time zone move gave the same rows in 8 of 8 comparisons. About 1.6 s of the rest is the database writing 30,000 rows.

## Unfinished

Nothing of the task.

## What the next session must know

- **Before deploying:** run the migration first. It only adds a column. The local database has it.
- The local database holds 163 test students (`t` and 10 letters or digits), at least some from test runs that I cut short. I left them, because
  I cannot tell mine from those of other sessions.
- `docs/DEPLOYMENT.md` should list the new log event `client_address_not_trusted`.
- 30 reminder emails a day are 900 a month. About three students who misuse it can still use up the reminders' part of a cap of 3,000.
- Password checks in Settings refuse with 503 while Redis is down, as before. Other signed-in routes carry on.
- A device cookie stays valid for 180 days, also after a reset. Someone who once knew the password keeps 5 tries every 15 minutes for each one.
- 5,000 events with the longest titles and places in Arabic or emoji could pass 4 MB even without notes. Not measured.
- **For the screens:** `PATCH /api/account` answers 429 at the sixth real time zone change in an hour. Sign-up answers 429 also for an email
  that was used 3 times. A new class time can answer 409 with "You have 100 class times, the most your account can have."
  A large calendar file comes without notes, and nothing tells the student. No new message for passwords.
