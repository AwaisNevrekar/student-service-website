# Duestamp

A planner for university students: deadlines, grades, attendance and activities in one place.

## What it does

- **Today:** what is due, today's classes, one tap to mark a class as attended or missed.
- **Calendar:** month, week and agenda, with reminders in the app.
- **Courses:** weighted grades, "what do I need on the final?", how many classes you can still miss, weekly timetable.
- **Activities:** a record of clubs, projects and volunteering, exported as text or as a Word file.
- Search and shortcuts, light and dark themes, a calendar file with reminders for other apps.

No AI services, no ads and no trackers. It runs on the free plans of Vercel, Supabase, Upstash and Resend.

## Stack

Next.js (App Router), TypeScript in strict mode, Postgres with Drizzle, Zod, argon2id, Upstash Redis for rate limits,
Resend for email, Tailwind 4 with CSS tokens. Hosted on Vercel.

## Run it on your computer

You need Node.js 22 or newer. Nothing else: the database, Redis and mail server for local work come with the project.

```powershell
npm install
```

```powershell
npm run services
```

Leave that window open. It starts a real Postgres, a small Redis-compatible server and a mail server on your computer
only, applies the migrations, and writes `.env.local` with fresh random secrets if it does not exist. Then, in a second window:

```powershell
npm run dev
```

Open <http://localhost:3000>. Emails are not sent: read them at <http://127.0.0.1:8025>.

Turn on the secret scan before your first commit. It needs [gitleaks](https://github.com/gitleaks/gitleaks):

```powershell
git config core.hooksPath .githooks
```

## Environment variables

All are server-only. `.env.example` lists them without values, and `lib/env.ts` checks them on first use.

| Name | What it is |
|---|---|
| `APP_ORIGIN` | The exact public address, such as `https://example.com`, with no slash at the end |
| `DATABASE_URL` | Postgres, the pooled address |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email |
| `RESEND_API_URL` | Optional. Only local work changes it |
| `EMAIL_MONTHLY_CAP` | The most emails the app may send in a calendar month |
| `EMAIL_DAILY_CAP` | Optional. The most in a day, 100 unless you say otherwise |
| `DATABASE_CA` | Optional. The certificate that signs the database's own, which Supabase needs |
| `PWNED_PASSWORDS_URL` | Optional. Only local work changes it |
| `CSRF_SECRET`, `CRON_SECRET` | Two different random values of at least 32 characters |

## Tests and checks

| Command | What it checks |
|---|---|
| `npm run test:unit` | Grades, attendance, dates, reminders, exports, passwords, the browser API helper |
| `npm run test:http` | The real app over HTTP: sign-in flows, every route, and that student A can never reach student B's data. Run `npm run build` first. It starts its own database, Redis and mail server on other ports |
| `npm run test:browser` | The main journeys in the installed Google Chrome: signing up, courses, attendance, the calendar, activities, settings, with the keyboard only, at 320 px, and in a Windows contrast theme. Run `npm run build` first. It uses the ports of `test:http`, so run them one after the other |
| `npm run lint`, `npm run typecheck` | Code style and types |
| `npm run contrast` | Contrast of every colour pair in both themes |
| `npm audit --omit=dev` | Known problems in what we ship |

To run one HTTP test file against `npm run dev` instead, set `TEST_TARGET=dev`:

```powershell
$env:TEST_TARGET="dev"; npx vitest run --project http tests/http/courses.test.ts
```

GitHub runs all of this, and a secret scan of the whole history, on every push (`.github/workflows/ci.yml`).

## Where things are

| Path | Holds |
|---|---|
| `app/`, `components/`, `styles/` | Pages, components, design tokens |
| `app/api/` | Route handlers, all built with `route()` from `lib/http/route.ts` |
| `lib/data/` | Every database query. Each takes the user's id first and filters by it |
| `lib/logic/` | Grade, attendance, reminder and date rules, without input or output |
| `lib/schemas/` | What each route accepts. The forms use the same rules |
| `db/` | Schema and migrations |
| `docs/CONTRACT.md` | The agreed design: data, routes, sign-in, limits, tokens |
| `docs/DECISIONS.md` | What was decided, and why |
| `docs/DEPLOYMENT.md` | Going live, step by step |
| `docs/DESIGN_TOKENS.md` | Colours, type, spacing and motion, with the measured contrast |
| `docs/ux/` | Screens, flows, navigation and every word in the app |

## Change the database

Edit `db/schema.ts`, run `npm run db:generate`, read the SQL it writes in `db/migrations/`, then run `npm run db:migrate`. For the students' database, see `docs/DEPLOYMENT.md`.
