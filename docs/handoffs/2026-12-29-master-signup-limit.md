# Handoff: master, 2026-12-29 (sign-up limit)

## What changed
| File | Change |
|---|---|
| `lib/http/rate-limit.ts` | Sign-ups for one internet address: 30 an hour instead of 5, and 150 a day instead of 30. `token_submit` counts wrong tries only |
| `app/api/auth/verify-email/route.ts`, `app/api/auth/reset-password/route.ts` | A link that works gives its slot back |
| `lib/http/route.ts` | Comment only |
| `tests/http/{auth,limits,platform,routes}.test.ts` | The new number, and a campus of 14 that confirms and resets from one address |
| `docs/CONTRACT.md` section 6, `docs/DECISIONS.md` | Decision 29, which now holds both numbers |

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 6 | signup 30 per hour and 150 per day (the owner said yes to both); `token_submit` gives right tries back | yes |

## Verified
On a new production build with both numbers: unit, HTTP and browser tests 888 of 888, `tsc` and `eslint` clean. The new tests
failed before each change: the 11th link in an hour was refused, and so was the 31st sign-up of a day.

## Unfinished
Nothing.

## What the next session must know
- `MASTER_PROMPT.md` Part 1 still says 5 an hour. Decision 29 is the owner's later word.
- One address can now send up to 150 sign-up emails a day. They stop at 40% of the monthly cap, so choose the cap with that in mind.
