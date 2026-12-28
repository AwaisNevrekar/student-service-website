# Handoff: backend (auth and account), 2026-12-28

## What changed

| File | Change |
|---|---|
| `lib/schemas/auth.ts`, `lib/schemas/account.ts` | Strict input schemas with the words of COPY 2.1 and 2.8. Safe to import in the browser |
| `lib/auth/flows.ts` | Sign up, resend, forgot, sign in, verify, reset, and the "password changed" email |
| `lib/data/account.ts` | `updateAccount`, `changePassword`, `deleteAccount`, `deleteUnconfirmedAccounts` |
| `lib/auth/session.ts` | `rotateSession()` takes an optional transaction |
| `docs/ux/FLOWS.md` 1, `COPY.md` 2.1, 3, 8.1, 8.3, `SCREENS.md` 4 | Confirming the email now needs the password |
| `lib/email/templates/layout.ts` | Shared email layout, link and date helpers. The reminder email uses it too |
| `lib/email/templates/auth.ts` | Emails 8.1 to 8.5 |
| `app/api/auth/{signup,login,logout,verify-email,resend-verification,forgot-password,reset-password}/route.ts` | Contract section 7 |
| `app/api/account/route.ts`, `app/api/account/password/route.ts` | Contract section 7 |
| `tests/http/auth.test.ts`, `tests/http/account.test.ts` | 40 and 30 tests |

## Exact answers

Every success is `{ "data": ... }`. Any route can also answer 400 `invalid_input` with `fields`, 403 `csrf_invalid`,
413 `too_large`, 429 `rate_limited` with `Retry-After`, 500 `internal` (503 when the rate limiter is down).

| Route | Success | Its own failures |
|---|---|---|
| POST `/api/auth/signup` | 202 `{ ok: true }`, whoever has the address or name | 400 `fields.password` for the password rule; 503 `email_paused` |
| POST `/api/auth/resend-verification`, `/forgot-password` | 202 `{ ok: true }`, always | 503 `email_paused` |
| POST `/api/auth/login` | 200 `{ next }` and the session cookie. `next`: `/check-email`, `/welcome` or `/dashboard` | 401 `invalid_credentials`, `Invalid username or password`, no `fields` |
| POST `/api/auth/logout` | 200 `{ ok: true }`, cookie cleared | 401 `unauthenticated` |
| POST `/api/auth/verify-email` | 200 `{ next }` (`/welcome` or `/dashboard`) and a new session cookie. Every other session of the account ends | 400 `fields.token` (link dead, checked first): `This link does not work any more.` 401 `invalid_credentials` with `fields.password`: `That password does not match this account.` The link stays usable |
| POST `/api/auth/reset-password` | 200 `{ ok: true }`, no cookie, all sessions ended | 400 `fields.token` (link dead), or `fields.password` (link still usable) |
| PATCH `/api/account` | 200 `{ user }`, the shape of `SessionUser`, dates as ISO text | 401 `unauthenticated`, 403 `email_unverified` |
| POST `/api/account/password` | 200 `{ ok: true }` and a new session cookie | 401 `unauthenticated`; 401 `invalid_credentials` with `fields.currentPassword`; 400 `fields.newPassword` |
| DELETE `/api/account` | 200 `{ ok: true }`, cookie cleared | 401 `unauthenticated`; 401 `invalid_credentials` with `fields.password` |

A dead link and a refused password never come together: the link is checked first.

## For the auth and settings screens

- From `@/lib/schemas/auth`: `signupInput`, `loginInput`, `emailInput` (resend and forgot), `verifyEmailInput`,
  `resetPasswordInput`, `newPassword`, `LINK_NOT_VALID`,
  `PASSWORD_NOT_THIS_ACCOUNT`, type `NextPage`.
- From `@/lib/schemas/account`: `updateAccountInput`, `changePasswordInput`, `deleteAccountInput`, `WRONG_PASSWORD`,
  `canonicalTimeZone`.
- The schemas check the password length only. "Too easy to guess" and "built from your username" come from the server in
  `fields`, because the breached list is server-only.
- Get a new CSRF token after login, confirming the email, logout, password change and account deletion.
- Build the time zone list on the server with `Intl.supportedValuesOf("timeZone")`. The API stores the spelling Node uses
  (`Asia/Kolkata` is saved as `Asia/Calcutta`). A browser may list another spelling and then not show the saved zone.
- Server components read the user with `requireUser()`; `updateAccount()` returns the same shape.

## For the reminder email

`renderMail({ subject, preview, heading, lines, button, foot })` from `@/lib/email/templates/layout` returns
`{ subject, html, text }` and escapes everything. A line can be `{ text, url }`. `appUrl("/calendar?event=...")` builds
links, `mailDate(instant, timeZone)` gives `{ day: "Tue 10 Feb", date: "Tue 10 Feb 2026", time: "14:05" }`.

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 5, 7 | Closed: a stranger who signs up first with a student's address can no longer have the student confirm that account. Confirming needs the link and the password | yes |
| 5 | A password reset cancels every outstanding link, confirmation links too: the reset has already confirmed the address | yes |
| 6 | `/api/account/password` uses `login` and `email_send`, because it also sends an email | yes |
| 7 | An unknown `timezone` at sign up falls back to the default instead of failing, because the student never sees that field. PATCH refuses it. Bare offsets such as `+04:00` are refused: Postgres reads them with the opposite sign | yes |
| 7 | A full email cap does not stop a password change or reset; only the "password changed" email is missing | yes |
| 5 | `rotateSession()` takes a transaction, and `signIn` uses it | yes |

## Verified

Second round, after the confirm flow changed:

- `TEST_TARGET=dev TEST_SERVER=http://localhost:3100 APP_ORIGIN=http://localhost:3100 npx vitest run --project http
  tests/http/auth.test.ts tests/http/account.test.ts`: 70 passed in 64 s, on `next dev`. Not run again on a production build.
- `npx tsc --noEmit` and ESLint on the changed files: clean, run again after the last edit.
- The clean-up's row lock and its limit of 1,000 were removed one at a time, in memory only; the matching test failed each time.

First round:

- `TEST_TARGET=dev npx vitest run --project http tests/http/auth.test.ts tests/http/account.test.ts`: 64 passed in 46 s,
  against the production build served on port 3000 (built by someone else at about 17:20).
- `npx tsc --noEmit`: clean. ESLint with `--max-warnings 0` on every file above: clean.
- Five guards were removed one at a time, in memory only, and the matching test failed each time: the password re-check at
  sign in and at password change, the lock order, the dummy hash, and account lookups before the answer. The first versions
  of the lock and timing tests did not notice, so both were rewritten.
- Earlier runs, while four agents kept the processor at 100%, had timeouts and a few 503 answers: Redis took over 1.5 s and
  Postgres over 5 s to connect. The same tests passed once the load dropped.
- Contrast in the emails, calculated: text 16.3, small text 10.1, button 14.1 to 1.
- Not run: `npm run test:http` in its normal mode on port 3100, a real Resend or Upstash account, the emails in real mail
  programs, `background()` on Vercel.

## Unfinished

Nothing in the brief. `lib/email/templates/reminder.ts` (events agent) has its own HTML layout instead of `renderMail()`, so
reminder emails can look different from the account emails.

## What the next session must know

- Locks: always the user row first, then tokens and sessions. `issueToken()` does it that way; doing it in the other
  order deadlocks when a new link is requested while the old one is used.
- Sign in, password change and account deletion re-check the password hash inside their write, so a reset that finishes
  at the same moment wins.
- `background()` work is not retried. If the email fails after signup, the student uses `Send a new link`.
- `deleteUnconfirmedAccounts()` is **not called anywhere yet**. The emails already promise deletion after 7 days, so wire it
  into the scheduled job before release. It deletes at most 1,000 accounts a call and returns the count.
- Confirming on one device signs the others out, so `I have confirmed it` on a waiting laptop leads to `/login`.
- Port 3000 is `next start`, not `npm run dev`. It serves the last build, so new routes answer 404 there until the next one.
  This session started `next dev` on port 3100 with `APP_ORIGIN=http://localhost:3100`; the courses agent was still using it,
  so it was left running. Stop it before running the HTTP tests in their normal mode, which need that port.
- Vitest keeps transformed files in `node_modules/.vitest-cache`. A config that changes code through a plugin needs its own
  `fsModuleCachePath`, or it silently reuses the earlier version.
