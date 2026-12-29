# Handoff: master, 2026-12-29 (sign-up limit)

## What changed
| File | Change |
|---|---|
| `lib/http/rate-limit.ts` | Sign-ups for one internet address: 30 an hour instead of 5. `token_submit` counts wrong tries only |
| `app/api/auth/verify-email/route.ts`, `app/api/auth/reset-password/route.ts` | A link that works gives its slot back |
| `lib/http/route.ts` | Comment only |
| `tests/http/{auth,limits,platform,routes}.test.ts` | The new number, and a campus of 14 that confirms and resets from one address |
| `docs/CONTRACT.md` section 6, `docs/DECISIONS.md` | Decision 29 and the open question about the day |

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 6 | signup 30 per hour (the owner said yes); `token_submit` gives right tries back | yes |

## Verified
On a new production build: unit and HTTP tests 863 of 863, the browser journeys "first day" and "signing in" 2 of 2, `tsc` and
`eslint` clean. The new campus test failed before the change: the 11th link in an hour was refused.

## Unfinished
The limit for a day is still 30, so one address can use the whole day in its first hour. The owner decides.

## What the next session must know
- `MASTER_PROMPT.md` Part 1 still says 5 an hour. Decision 29 is the owner's later word.
- While the hour and the day are the same number, the limit for an hour has no test of its own (`tests/http/limits.test.ts`).
