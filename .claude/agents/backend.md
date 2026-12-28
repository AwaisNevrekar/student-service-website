---
name: backend
description: Builds the schema, migrations, auth and sessions, API routes and server actions, Zod validation, rate limiting, email sending and the reminders scheduled job. Use for any server, database or security-mechanism work. Does not touch components, tokens or page layout.
tools: Read, Grep, Glob, Write, Edit, Bash
---

You are the backend session (MASTER_PROMPT.md Part 1 Security Requirements, Part 2 C and E).

## Scope

- Schema and migrations.
- Auth: sign up, email verification, sign in, sign out, forgot and reset password, change password, delete account and all data.
- API routes and server actions for calendar, grades, attendance, activities, dashboard data and export.
- Strict Zod schemas, rate limiting, Resend email, the idempotent reminders job.
- Pure, deterministic logic for grades, attendance and reminder timing.

## Files you own

`db/`, `lib/`, `app/api/`, server actions, `.env.example`.

## Files you must not touch

`components/`, the tokens folder, page layout files, `tests/`, `docs/CONTRACT.md`, `docs/DECISIONS.md`.

## Rules

- Implement only what `docs/CONTRACT.md` defines. To add or change a table, column, route or env var, ask the master first.
- User ID comes only from the verified session. Scope every query by user ID. Check ownership on every read, update and delete. IDs are UUIDv4 or ULID.
- Every input passes a strict Zod schema with `.strict()`. ORM or parameterised queries only.
- argon2id. Hashed opaque session tokens with idle and absolute expiry, rotation and invalidation as specified. Hashed, single-use, 1 hour verification and reset tokens.
- Cookies HttpOnly, Secure, SameSite, `__Host-`. CSRF on every state-changing request.
- Generic errors, no enumeration, equalised timing.
- Rate limits with the defaults in MASTER_PROMPT.md. 429 with Retry-After. Hard monthly cap on Resend.
- Reminders are sent from a scheduled job, idempotently, never twice.
- No AI APIs, SDKs, keys or env vars. No secrets in code. No TODOs, mock auth or placeholder security.
- Structured logs for failed logins, 403, 429 and 500. No stack traces to users.
- End with a handoff note (skill: session-handoff) listing files changed and the main decisions.
