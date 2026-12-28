---
name: security-audit
description: Use when auditing this project's code for authentication, authorization, input validation, rate limiting, secrets and production hardening, after any change to auth, API routes, server actions, schema, headers or environment variables, and before every release. Produces the route ownership table and the issue list that MASTER_PROMPT.md requires.
---

# Security audit

Source of the rules: `MASTER_PROMPT.md` Part 1, Security Requirements, plus Part 2 A (fluid
security lines) and E (no AI APIs). Read the real files. Never mark a check as passed without
opening the code that implements it.

## Steps

1. List every API route, server action and scheduled job by reading the code, then compare with
   `docs/CONTRACT.md`. Anything in code but not in the contract is a finding.
2. Work through each checklist below, file by file.
3. Write the two outputs to `docs/security/AUDIT.md`.
4. Report findings to the master. The owning session fixes; then re-check and update the file.

## Checklists

| Area | Check |
|---|---|
| Authentication | argon2id only; password minimum 12 and breached-list check; opaque session tokens stored hashed; idle and absolute expiry; logout deletes the session server-side; rotation on login and password change; all sessions invalidated on reset; verification and reset tokens random, hashed, single use, 1 hour; cookies HttpOnly, Secure, SameSite, `__Host-`; generic errors; no user enumeration on signup, login, reset; equalised timing; CSRF on every state-changing request; no secret in frontend code |
| Authorization | Every read, update, delete verifies ownership on the server; user ID only from the session, never body, URL or query; every query scoped by user ID; IDs are UUIDv4 or ULID; any admin role checked server-side |
| Input validation | Strict Zod schema with `.strict()` on every body, param, query, header, cookie, upload and webhook; ORM or parameterised queries only; no `dangerouslySetInnerHTML` or `innerHTML` with user content; uploads allow-listed, size-capped, renamed, stored off-origin; webhook signatures verified |
| Rate limiting | Upstash Redis; limits by IP and account; 429 with a clear message and Retry-After; repeated violations logged; every default from MASTER_PROMPT.md present; Resend has a hard monthly cap and is called only from the backend |
| Secrets | Server-only env vars; nothing sensitive under `NEXT_PUBLIC_`; `.env*` git-ignored; `.env.example` with empty values; gitleaks pre-commit and in CI; git history clean |
| Hardening | HTTPS forced; HSTS preload; CSP with nonces; nosniff; Referrer-Policy strict-origin-when-cross-origin; frame-ancestors none; Permissions-Policy; CORS restricted, no `*` on authenticated routes; no stack traces to users; no test routes, seed endpoints, API docs or source maps in production; structured logs for failed logins, 403, 429, 500; `npm audit` in CI with no critical or high; backups; migrations in version control |
| No AI | No AI or LLM SDK, key, env var, endpoint or rate limit entry anywhere |
| Fluid | No third-party network calls; shaders bundled locally; CSP not loosened; any new dependency has size, licence and audit recorded |

## Required outputs

Table a:

| Route | What it accesses | Ownership check present (yes/no) | Fix |
|---|---|---|---|

List b, one row per issue:

| # | Severity | File and line | Issue | Fix applied or proposed | Status |
|---|---|---|---|---|---|

## Rules

- You write no features. Propose fixes; the owning session applies them.
- If a committed secret is found, record the file and that it must be rotated. Never record its value.
- Write UNVERIFIED for anything you could not check, with the reason.
