# Handoff: qa, 2026-12-29 (part 1, test coverage)

## What changed
| File | Change |
|---|---|
| `docs/qa/COVERAGE.md` | New. Every route, page, auth rule and logic rule with the test that proves it, or `MISSING` |
| `tests/http/routes.test.ts` | New, 216 tests. One table of all 45 methods, compared with the route files: 401, 403, 404, 400, CSRF, 429, and nothing changed in the database |
| `tests/http/pages.test.ts` | New, 63 tests. Who gets which page, from the address bar and from a link in the app; nothing of another student on any page or list |
| `tests/http/sessions.test.ts` | New, 12 tests. Lifetimes, whose session ends, links opened in somebody else's browser, timing of resend and forgot, what Redis holds |
| `tests/http/limits.test.ts` | New, 17 tests. Every rate limit rule of the contract with a clock that the test moves |
| `tests/unit/cron-route.test.ts`, `tests/unit/screen-rules.test.ts` | New, 3 and 14 tests |
| `tests/support/records.ts` | New. One of everything a student can own, and a picture of all rows |
| `grades`, `meetings`, `notifications`, `account` in `tests/http`; `logic-attendance`, `logic-reminders`, `logic-grades`, `logic-time` in `tests/unit` | 10 tests more, and two that now look at the database |

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| none | | |

## Verified
| Command | Result |
|---|---|
| `npx vitest run --project unit` | 229 of 229 passed |
| `npx vitest run --project http`, on the build of 11:48 | 596 of 597 passed. The one: `events`, `returns what touches the range, by time` |
| `npx tsc --noEmit`, `npx eslint tests` | No errors, no warnings |
| A new build, a browser, Lighthouse | Not run |

## Unfinished
- The failing test expects lists without notes. `lib/data/events.ts` changed after the build it ran on. It needs a new build, which this session was told not to make.
- The rows marked `MISSING` in `docs/qa/COVERAGE.md` need a browser: part 2.

## What the next session must know
- A new route or page fails `routes.test.ts` or `pages.test.ts` until it has a line there. That is on purpose.
- The tests that run inside the test process use the source as it is now, those over HTTP use the build in `.next`. Build before the suite, or the two disagree.
- `app/(app)/courses/[courseId]/page.tsx`: the page title is read before the check for a confirmed email and a finished setup. It shows the student's own course name only. For the master to decide; section 5 of the coverage file.
