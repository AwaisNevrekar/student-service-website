# Handoff: platform, 2026-12-28

## What changed

| File | Change |
|---|---|
| `db/schema.ts`, `drizzle.config.ts`, `db/migrations/0000_init.sql` | Contract section 3. The migration is edited by hand in two places; its first lines say where and why |
| `lib/env.ts`, `lib/db.ts`, `lib/log.ts`, `lib/brand.ts` | Core |
| `lib/http/` | `route`, `errors`, `csrf`, `cookies`, `rate-limit`, `ip`, `background`, plus `crypto` (hashing, random tokens) and `cron` (bearer check) |
| `lib/auth/` | `password`, `session`, `tokens`, `require-user` |
| `lib/email/` | `transport`, `cap` |
| `app/api/auth/csrf/route.ts` | The only route so far |
| `proxy.ts`, `next.config.ts`, `vercel.json`, `.env.example` | Contract sections 9 and 10, cron every 10 minutes |
| `scripts/` | `dev-services.ts` with its parts `dev-http`, `dev-redis`, `dev-mail`; `migrate.ts` |
| `.githooks/pre-commit`, `.github/workflows/ci.yml` | Secret scan and CI |
| `tests/unit/platform-*.test.ts`, `tests/http/platform.test.ts` | 44 and 23 tests |

## How to write a route

```ts
// app/api/courses/[courseId]/route.ts
const input = z.strictObject({ name: z.string().trim().min(1, "Give the course a name.").max(80) });

export const PATCH = route(
  { auth: "verified", limit: "api", params: idParam("courseId"), body: input },
  async ({ userId, params, body }) => {
    const course = await renameCourse(userId, params.courseId, body.name); // lib/data, scoped by userId
    if (!course) throw new ApiError("not_found");
    return course;                                                         // sent as { data: course }
  },
);
```

- Return an object, or `reply()` for another status or cookies, or `fileReply()` for a download.
- Fail with `throw new ApiError(code)`. Anything else thrown is logged and becomes a bare 500.
- `userId`, `user` and `sessionTokenHash` exist only when `auth` is `session` or `verified`; using them on a
  `none` route is a type error. `limit` is required.
- Schemas must be `z.strictObject`, also when nested. `z.object` throws when the file loads, so the build fails.
- A body, query or param with no schema is refused, so nothing goes unchecked by accident.
- Done for you: CSRF, body size, JSON type, NUL characters, `no-store`, logging of failed logins, 403, 429 and
  5xx. On signed-in routes a unique clash becomes 409 `conflict` and a foreign parent 404 `not_found`.

## Signatures

```ts
// lib/http/route.ts
route({ auth, limit, params?, query?, body?, minMs? }, handler)     // limit: one name, a list, or "none" (cron only)
reply(data: object, init?: { status?: 200 | 201 | 202; cookies?: string[] }): Response
fileReply(content: string | Uint8Array<ArrayBuffer>, file: { filename: string; contentType: string }): Response
idParam(name): z.ZodObject                                           // malformed UUID answers 404
// lib/http/errors.ts
new ApiError(code, { message?, fields?, status?, retryAfterSeconds? }?)
// lib/http/cookies.ts
sessionCookie(token: string): string        clearSessionCookie(): string
// lib/http/background.ts, lib/http/cron.ts, lib/http/ip.ts
background(name: string, work: () => Promise<void>): void
assertCron(request: Request): void                                   // throws 401
clientIp(request: Request): string                                   // also `ip` in the handler context
// lib/http/rate-limit.ts (route() calls it; direct use is rarely needed)
enforceLimits(names: readonly LimitName[], subject: { ip: string; userId?: string; body?: unknown }): Promise<void>

// lib/auth/password.ts
hashPassword(password: string): Promise<string>
verifyPassword(passwordHash: string | null, password: string): Promise<boolean>   // null = unknown user, same work
passwordProblem(password: string, identity: { username: string; email: string }): string | null
// lib/auth/session.ts
readSession(headers: Headers): Promise<{ tokenHash: string; user: SessionUser } | null>
createSession(userId: string, executor?: Executor): Promise<string>  // raw token, for sessionCookie() only
rotateSession(request: Request, userId: string): Promise<string>     // login
deleteSession(tokenHash: string): Promise<void>                      // logout: pass sessionTokenHash
deleteAllSessions(userId: string, executor?: Executor): Promise<void>
// lib/auth/tokens.ts
issueToken(userId: string, purpose: "verify_email" | "reset_password", executor?: Executor): Promise<string>
consumeToken(token: string, purpose, executor?: Executor): Promise<string | null> // the user id, once
// lib/auth/require-user.ts (server components)
requireUser(stage?: "signed_in" | "verified" | "onboarded"): Promise<SessionUser> // default "onboarded"
currentUser(): Promise<SessionUser | null>

// lib/email/transport.ts
sendEmail(message: { to, subject, html, text }, options: { purpose: "account" | "reminder"; idempotencyKey: string })
  : Promise<{ status: "sent" } | { status: "paused" } | { status: "failed"; retry: boolean }>
// lib/db.ts, lib/env.ts, lib/log.ts
db(): Database        env(): Env        type Executor = Database | Transaction
log.info(event, fields?)    log.warn(event, fields?, error?)    log.error(event, fields?, error?)
// scripts/dev-services.ts
startTestServices(): Promise<Services>   stopTestServices(): Promise<void>   // Services = { env, mailUrl, stop }
```

### For the auth agent

- Login: `limit: "login"`, find the user, always call `verifyPassword(user?.passwordHash ?? null, password)`, then
  `throw new ApiError("invalid_credentials")` or `reply({ next }, { cookies: [sessionCookie(await rotateSession(request, user.id))] })`.
- Password change and reset: one `db().transaction` around `consumeToken` or the check, the update,
  `deleteAllSessions(userId, tx)` and, for a change, `createSession(userId, tx)`.
- Signup, resend, forgot: `minMs: 300`, answer 202, and do the lookup, insert and email inside `background()`.
- The CSRF token depends on the session cookie, so the browser must fetch a new one after login, logout and
  password change.
- A username is at most 24 characters in the database too: shorten the base to 19 before adding `-NNNN`.
- Routes that ask for the current password: use `limit: "login"`. On a signed-in route it counts by address and
  user. `api` would allow 120 guesses a minute with a stolen session.

### For the features and events agents

- Deleting a course or a meeting is one `delete`: the database clears `events.course_id` and
  `attendance_records.meeting_id` itself.
- When reminder offsets change, keep the rows that stay the same. Deleting and re-inserting a reminder gives it a
  new id, and the "never twice" key is built on that id.
- Treat `sendEmail` status `sent` as final. It is also returned when Resend already accepted that key.

### For QA

`vitest.config.ts` points at `tests/support/http-global-setup.ts`, which does not exist. It was outside my files.
The checks below ran with exactly this content (paths adjusted to that folder):

```ts
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { startTestServices, stopTestServices } from "../../scripts/dev-services";

/** Test services, then the production build on port 3100. Run `npm run build` first. */
let app: ChildProcess | undefined;

export async function setup(): Promise<void> {
  if (!existsSync(".next/BUILD_ID")) throw new Error("No production build. Run `npm run build` first.");
  await startTestServices();
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], {
    stdio: "inherit",
  });
  const until = Date.now() + 60_000;
  while (!(await fetch("http://localhost:3100/api/auth/csrf").then((r) => r.ok, () => false))) {
    if (Date.now() > until || app.exitCode !== null) {
      await teardown();
      throw new Error("The app did not start on port 3100.");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export async function teardown(): Promise<void> {
  const running = app;
  app = undefined;
  if (running && running.exitCode === null) {
    const closed = new Promise((resolve) => running.once("exit", resolve));
    running.kill();
    await closed;
  }
  await stopTestServices();
}
```

- Limits count by address. Send a different `x-forwarded-for` per test, or tests block each other.
- Inbox: `GET` and `DELETE` on `http://127.0.0.1:8035/inbox`. The test database is emptied at every start.

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 3 | `events.course_id` and `attendance_records.meeting_id` are cleared by the foreign key, `SET NULL (column)`. The contract does not say what happens to attendance when a class time is deleted; the records stay | no |
| 3 | Limits where the contract has none: component name 120, timezone 64, `end_minute` after the start and up to 1440, end dates not before start dates | no |
| 5 | The bundled list has 49,233 passwords but only 308 of 12 or more characters, so `Password1234` is not in it. The policy also refuses anything the zxcvbn estimator scores under 3 of 4 | no |
| 6 | IPv6 addresses are counted per /64. `login` on a signed-in route counts by address and user | no |
| 6 | CI builds before the HTTP tests, because they run against the build | no |

## Verified

- Services on Windows, from this path with spaces: first start 21 to 46 s, later 1 to 4 s. A real Ctrl+C on
  `npm run services` left all ports closed, and Postgres logged a clean shutdown. After a forced close the next
  start recovered. A second start while running is refused with a clear message.
- `tests/http/platform.test.ts`, 23 passed against `next build` and `next start -p 3100`: migrations on an empty
  database; nine cross-user links refused; 20 parallel logins let exactly 5 through; a token used once under 10
  parallel tries; the email cap exact under 20 parallel calls, reminders stopping at 80%; Redis down gives 503 on
  auth and 200 on signed-in routes.
- Unit tests: 44 passed. `tsc --noEmit` and ESLint on these files: clean. `npm audit --omit=dev`: 0 vulnerabilities.
- Chrome on the production build at `http://localhost:3100`: no CSP violation, `__Host-pre` accepted.
- The pre-commit hook in a throwaway repository: stops without gitleaks, passes a clean file, stops a fake token.

## Unfinished

- Not run: the CI workflow on GitHub; `background()` and `requireUser()` inside a running app (no route or page uses
  them yet); anything on macOS or Linux; a real Upstash or Resend account.
- `npm run test:http`, and so CI, fails until the global setup file above exists.

## What the next session must know

- The hook does nothing until someone runs `git config core.hooksPath .githooks`, and the file needs
  `git add --chmod=+x .githooks/pre-commit`. gitleaks is not installed on this machine, so commits stop once the
  hook is on: `winget install Gitleaks.Gitleaks`.
- `.env.local` now exists, written by `npm run services`.
- `app/design-preview` was in the build. It must go before release (no test routes in production).
- `db/schema.ts` has no column names; `lib/db.ts` sets `casing: "snake_case"`. Always use `db()`.
- An email whose sending timed out stays counted against the cap, because it may have been sent.
