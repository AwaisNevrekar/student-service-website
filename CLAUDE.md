# CLAUDE.md

## Project

`[APP NAME]` (undecided; shortlist: Pace, Notch). A student productivity platform: deadlines,
grades, attendance and university activities in one place. A real production product for
university students, starting with the UAE. Deploys to Vercel.

The full specification is `MASTER_PROMPT.md`. Part 1 is never edited or shortened. Additions go in
Part 2 only. This file is a summary; when they differ, `MASTER_PROMPT.md` wins.

## Read first, every session

1. `CLAUDE.md` (this file)
2. `MASTER_PROMPT.md`
3. `docs/CONTRACT.md` (source of truth: data model, API surface, tokens, auth design, env vars)
4. `docs/DECISIONS.md`
5. The latest handoff note in `docs/handoffs/`
6. `docs/REUSE_ASSESSMENT.md` and `docs/LESSONS_AND_PITFALLS.md` before touching anything from the old project

`docs/CONTRACT_DRAFT.md` and `docs/CONTEXT_EXPORT.md` describe the OLD project. They are background,
not truth. The old project was a Python study planner and contains none of this product.

## Stack (defaults from MASTER_PROMPT.md; change only with a stated reason)

Next.js App Router, TypeScript strict, Postgres, Drizzle or Prisma, Zod, argon2id, Upstash Redis,
Resend, Tailwind, Framer Motion or GSAP ScrollTrigger, Vercel.

## Commands

The repo is not scaffolded yet. These are proposed defaults. The master session confirms or
replaces them in this table when the project is created.

| Task | Command (proposed, UNVERIFIED) |
|---|---|
| Dev server | `npm run dev` |
| Build | `npm run build` |
| Lint and types | `npm run lint`, `npm run typecheck` |
| Tests | `npm test` |
| Migrations | `npm run db:migrate` |
| Dependency audit | `npm audit` |
| Secret scan | `gitleaks detect` |

## Folder conventions (proposed; master confirms in docs/CONTRACT.md)

| Path | Holds | Owner |
|---|---|---|
| `app/` | Routes: public site, auth pages, signed-in app, `app/api/` | UI (pages), Backend (`app/api/`, server actions) |
| `components/` | UI components, motion, fluid layer and its fallback | UI |
| `styles/` or `tokens/` | Design tokens | UI |
| `lib/` | auth, db, validation schemas, rate limiting, email, pure logic (grades, attendance, reminders) | Backend |
| `db/` | Schema and migrations | Backend |
| `tests/` | Unit, auth flow, ownership, fluid mount, Lighthouse checks | QA |
| `docs/` | Contract, decisions, UX output, audits, handoffs | Master (others write only their own files) |

## Security rules (short form; full text in MASTER_PROMPT.md Part 1)

- Passwords: argon2id only. Minimum length 12, checked against a breached-password list.
- Sessions: opaque random tokens, stored hashed, idle and absolute expiry, deleted on logout, rotated on login and password change, all invalidated on password reset.
- Verification and reset tokens: random, hashed, single use, expire within 1 hour.
- Cookies: HttpOnly, Secure, SameSite Lax or Strict, `__Host-` prefix. CSRF protection on every state-changing request.
- Errors never reveal whether a username or email exists. Equalise response timing.
- User ID comes only from the verified session. Every query is scoped by user ID. Every read, update and delete checks ownership on the server. IDs are UUIDv4 or ULID.
- Every input goes through a strict Zod schema on the server (`.strict()`). ORM or parameterised queries only. No `dangerouslySetInnerHTML` with user content.
- Rate limits via Upstash Redis with the defaults in MASTER_PROMPT.md. Return 429 with Retry-After.
- Secrets live in server-only env vars. Nothing sensitive under `NEXT_PUBLIC_`. `.env*` is git-ignored. `.env.example` has empty values. gitleaks runs pre-commit and in CI.
- Production: HTTPS, HSTS preload, strict CSP with nonces, nosniff, Referrer-Policy, frame-ancestors none, Permissions-Policy, restricted CORS, no stack traces to users, no test or seed routes, no source maps.
- No TODOs, mock auth or placeholder security.

## No AI APIs

No AI, LLM or paid third-party AI service, SDK, key or env var, anywhere, directly or through the
backend. Anything "smart" is plain deterministic code. Resend is the only paid external service,
with a hard monthly cap and backend-only calls. If a feature seems to need another paid or
external API, do not add it: tell the owner what, why and the cost, and wait.

## Multi-session workflow

| Session | Does | Does not |
|---|---|---|
| master | Plan, contract, assignment, review, conflict resolution | Write feature code |
| ux | Information architecture, flows, navigation, copy, states | Write components |
| ui | Components, layout, tokens, motion, fluid layer | Touch schema, auth or API |
| backend | Schema, auth, API, validation, rate limiting, reminders job | Touch components or tokens |
| security-reviewer | Audits other sessions' work | Write features |
| qa | Auth flow tests, cross-user tests, fluid mount checks, Lighthouse | Change feature code |

Order: master, then ux, then ui and backend, then security-reviewer and qa, then master review.
Agent definitions are in `.claude/agents/`. Ready-to-paste prompts are in `docs/SESSION_BRIEFS.md`.

## Behaviour rules

- Read the actual files before editing. Never assume a function, route, column or token exists.
- Never invent a route, field, token or env var. If it is not in `docs/CONTRACT.md`, ask the master to add it first.
- If something is unknown, write UNKNOWN and ask. Do not guess.
- Do not edit files owned by another session without master approval.
- Reuse old-project code only where `docs/REUSE_ASSESSMENT.md` says REUSE.
- When requirements conflict or are unsafe, stop and tell the owner, with the smallest change that resolves it.
- No new dependency without naming its size and licence and running the dependency audit.
- End every session with a handoff note (skill: `session-handoff`).
- Report results as observed. Never claim a test, audit or Lighthouse number that was not run.

## Skills

| Skill | Use when |
|---|---|
| `security-audit` | Auditing auth, authorization, validation, rate limiting, secrets, hardening |
| `ownership-tests` | Writing cross-user access tests and auth flow tests |
| `fluid-gate` | Building, changing or checking the fluid layer |
| `design-tokens` | Creating or changing tokens, contrast, motion |
| `session-handoff` | Starting or ending any session |
