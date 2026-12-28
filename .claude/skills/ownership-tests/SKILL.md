---
name: ownership-tests
description: Use when writing or reviewing tests that prove one user cannot read, change or delete another user's data, and when writing auth flow tests (token expiry, single-use tokens, rate limit 429s, enumeration-safe errors). Use after any new or changed API route, server action or query.
---

# Ownership and auth flow tests

Requirement: `MASTER_PROMPT.md` Part 1, Deliverable 4. One test per route proving user A cannot
access user B's data, plus auth flow tests.

## Before writing

1. Read `docs/CONTRACT.md` for the route list. Then read the route code. Test what exists.
2. If a route is in code but not in the contract, stop and tell the master.

## Cross-user test, one per route

Setup: create user A and user B with separate sessions. Create a record owned by B.

| Step | As | Expect |
|---|---|---|
| Read B's record by its ID | A | 404 or 403, never the data |
| List endpoint | A | B's record absent |
| Update B's record | A | 404 or 403, record unchanged in the database |
| Delete B's record | A | 404 or 403, record still present |
| Send B's user ID in the body, URL or query | A | Ignored; the session user is used |
| Same request with no session | none | 401 |
| Same request as B | B | Succeeds (proves the test is not passing by accident) |

Assert on the database state, not only on the status code.

## Auth flow tests

| Test | Proves |
|---|---|
| Expired verification or reset token is rejected | Expiry within 1 hour |
| A token used once is rejected the second time | Single use |
| Tokens and session tokens are stored hashed | No raw token in the database |
| Login creates a new session token; password change rotates it | Rotation |
| Password reset invalidates every existing session | Invalidation |
| Logout deletes the session server-side; the old cookie no longer works | Server-side logout |
| Idle and absolute expiry both end a session | Expiry |
| Wrong username and wrong password give the same message and status | Generic errors |
| Signup, login and reset responses are identical for existing and unknown users | No enumeration |
| Exceeding each limit returns 429 with Retry-After | Rate limiting, for every default in MASTER_PROMPT.md |
| State-changing request without a valid CSRF token is rejected | CSRF |
| Unverified email cannot reach full access | Verification gate |
| Unknown fields in a body are rejected | Strict schemas |

## Rules

- Tests live in `tests/`. Do not change feature code to make a test pass; report the failure.
- Use a test database and a test Redis. Never production.
- Record which routes have a test in `docs/qa/COVERAGE.md` as: route | test file | result.
- Report only results you ran.
