# Handoff: master, 2026-12-29

## What changed
| File | Change |
|---|---|
| `components/forms/ScoreForm.tsx` | A field keeps its value while the student is in it. Before, "10" typed over "100" could be saved as "5010" when the course arrived at that moment |
| `components/forms/forms.module.css`, `components/ui/overlay.module.css` | A press on a choice or a button is no longer lost while a toast shows and a field has the focus |
| `components/welcome/LibraryCard.tsx`, `lib/client/focus.ts` | Deleting a course in the setup hands the focus to the next one. New helper `focusInstead()` |
| `components/courses/GradesTab.tsx`, `Calculator.tsx` | A target that is moved while the last one is being saved stays |
| `components/calendar/calendar.module.css`, `components/today/today.module.css` | The month keeps its year at 320 px; the date stamp stays clear of "Today" at every width |
| `components/landing/features.module.css` | Going back with the keyboard, the slider is no longer behind the next card |
| `components/settings/settings.module.css` | On phones the "Saved" stamp stands across the line under the setting |
| `components/activities/export.module.css` | One choice on each line |
| `components/ui/Toast.tsx`, `components/calendar/Calendar.tsx` | A message that is fading out can no longer be pressed: its `Undo` lay under that of the next one. The loading line of the calendar can be read out |
| `app/(app)/courses/[courseId]/page.tsx` | The title says nothing before the email is confirmed and the setup finished |
| `vitest.config.ts`, `tests/support/browser.ts`, `tests/browser/`, `tests/http/pages.test.ts`, `tests/http/sessions.test.ts` | `npm test` runs all three suites in order; a failed browser test also notes requests without an answer; new tests for the points above |
| `docs/DECISIONS.md` | Decisions 25 to 28 |
| `docs/qa/*`, `docs/ux/COPY.md`, `README.md` | Results and wording as they are now |

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 5 and 15 | One student per tab: the `x-account` header and the `session` channel | yes |

## Verified
On the production build of all the changes above, on one Windows PC:

| Check | Result |
|---|---|
| `npm test` (unit, HTTP, browser) | 887 of 887 passed, in 6 minutes |
| The same after the last fix (`Toast.tsx`) | All HTTP and browser tests passed. 3 unit tests ran out of time because the PC was busy; they no longer depend on its speed, and 229 of 229 pass |
| `tsc --noEmit`, `eslint .` | Clean |
| Lighthouse, landing page | Phone 98, 97, 97; desktop 100; 100 in the other three categories |
| Every page and form for blocked scripts and errors; `/_next/image` | None; 404 |
| Two tabs, two students | The other tab goes to `/login` and holds nothing of the first student |
| The new score test on the old form | Fails with "5010", as it should |
| Text spacing, text at 200%, contrast theme, landing page by keyboard, the "Saved" stamp | By scripts and pictures, see `docs/qa/ACCESSIBILITY.md` |

**Seen once and not explained:** in one full run the first-day journey waited 15 seconds for Today to report that it had loaded,
although everything was on the page. It did not come back in 9 more runs, nor in 75 fresh loads with 5 windows at once (slowest
4.9 s). If it does, the file in `.dev/browser/` now names the requests that have no answer.

## Unfinished
- Nothing in the specification is left to build, except the fluid layer, which was left out on purpose (decision 4).
- Never tried: Vercel, Upstash and Resend themselves, Safari, Firefox, a real phone, a screen reader.

## What the next session must know
- The questions for the owner are at the end of section 3 of `docs/DECISIONS.md`. `docs/DEPLOYMENT.md` starts with them.
- The browser tests need a build first, and the ports 3100, 54339, 8089 and 8035 free.
- Build after every change before `npm test`: the HTTP and browser tests use what is in `.next`.
