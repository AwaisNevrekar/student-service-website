# Handoff: qa, 2026-12-29 (part 2, browser journeys)

## What changed
| File | Change |
|---|---|
| `tests/browser/*.test.ts` | New, 23 tests in 12 files: the 11 journeys that the master asked for |
| `tests/support/browser.ts` | New. Opens Chrome, signs in, finds controls by role and name. Fails a test on page errors, console errors, CSP violations, requests to other websites and refused requests that the test did not name |
| `tests/support/unzip.ts` | New. The zip reader from `export-docx.test.ts`, now shared |
| `tests/support/http-global-setup.ts` | `http` and `browser` share one server when they run in one command |
| `tests/support/records.ts` | `fillTerm`: a full term with long names |
| `tests/http/routes.test.ts` | 37 tests more: every signed-in route refuses a page made for another student |
| `vitest.config.ts`, `package.json`, `.github/workflows/ci.yml`, `README.md` | The project `browser`, the script `test:browser`, one CI step, one table row. Approved by the master |
| `docs/qa/COVERAGE.md`, `docs/qa/ACCESSIBILITY.md` ("To check in a browser" only) | The results. No row is `MISSING` any more |

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| none | | |

## Verified
The production build is the one in `.next` of 13:04. No source file is newer than commit `de2dda9`, so it is current.

| Command | Result |
|---|---|
| `npx vitest run --project browser`, production build | 18 of 23 passed. The 5 are the defects below |
| `TEST_TARGET=dev npx vitest run --project browser` | 19 of 22 passed, before the test "on a phone with touch" and the slower processor in `focus` were added. Alone after that: "on a phone with touch" fails, and `focus` passed 3 of 3. So the lost focus in the setup shows on the production build only |
| `npx vitest run --project http`, production build | 634 of 634 passed, in one command with `browser` |
| `npx vitest run --project unit` | 229 of 229 passed |
| `npx tsc --noEmit`, `npx eslint .` | No errors, no warnings |
| Safari, Firefox, a real phone, a screen reader, CI itself | Not run |

## Unfinished
> Later on 2026-12-29: all five are fixed, and so is a sixth that these tests found in the score form. See
> `2026-12-29-master-release.md`. The table is as it was.

Five tests fail because the app is wrong. They stay as they are, so CI is red until these are fixed.

| Defect | Where | Smallest fix |
|---|---|---|
| A press on a choice is lost while a toast is shown and a field has the focus, below 1024 px. Kept in 0 of 6 tries | `components/forms/forms.module.css:69` | Drop `:has(:focus-visible)` from that selector. Tried in the open page: kept in 6 of 6 |
| In the setup, deleting a course loses the focus, on the production build: 3 of 11 on this PC, 11 of 11 with the processor 4 times slower. Not seen on the dev server | `components/welcome/LibraryCard.tsx`, `drop` | Take the next button before `onDeleted` and focus it, as `MarkedClasses` does. Not tried |
| A target that is moved while the last one is being saved jumps back | `components/courses/GradesTab.tsx:40` | Ignore a saved number that this tab saved itself. Not tried |
| The month above the calendar loses its last digit at 320 and 340 px: "September 202" | `components/calendar/calendar.module.css`, `.title` | `7cqi` instead of `7.8cqi`. `7.2cqi` was tried in a 320 px window and fits there; on a phone it would leave less than 1 px |
| The date stamp covers the end of "Today" at 320 px | `components/today/today.module.css:22` | `--stamp-w: 10rem` below 22rem. Tried in the open page: 4 px free |

Not run by anyone yet: points 2, 5, 6 and 9 of "To check in a browser", and parts of 3 and 8.

## What the next session must know
- `test:http` and `test:browser` use the same ports. One command (`npx vitest run`) runs them one after the other. Two windows at the same time do not work.
- A failed browser test leaves a picture and the screen reader's view of the page in `.dev/browser/`, which is not in git.
- After "load", the server's slow part of a page is there twice for a moment, once in a hidden `div` with the id `S:0`. `ready()` waits for that. It is how React streams, not a defect.
- The first production run failed in three tests that had passed on dev. All three were mistakes in the tests: they read the focus or the page too early. They now wait for what they expect. The lost focus in the setup came up in the run after that, and it is real.
- `requestAnimationFrame` after a change of state is not a safe way to find what React has drawn. On a fast PC it mostly works. `focus.test.ts` slows the processor down in the setup for that reason.
