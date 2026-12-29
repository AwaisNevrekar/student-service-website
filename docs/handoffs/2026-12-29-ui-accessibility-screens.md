# Handoff: ui (accessibility of the screens), 2026-12-29

## What changed
| File | Change |
|---|---|
| `components/welcome/` | Focus stays clear of the bar at the foot (S1); step number read with each heading; whole course names in the choices; long words stay whole at 360 px, or are divided with a hyphen |
| `components/activities/export.module.css`, `Drawer.tsx` | Focus stays clear of the bar (S2); `Show all` and `All` keep the focus (M3) |
| `components/calendar/Calendar.tsx`, `Filters.tsx`, `AgendaSheet.tsx`, `DayCard.tsx` | `Show the next 4 weeks`, `Clear filter` and `Try again` keep the focus (M3) |
| `components/calendar/items.ts`, `ItemRow.tsx` | A class begins with its code (M5); rows have their time as a description (M6) |
| `components/courses/ArchivedCourses.tsx`, `CourseView.tsx` | `Restore` keeps the focus (M2); document title for each tab |
| `components/courses/Parts.tsx`, `Calculator.tsx`, `CourseCards.tsx`, `MarkedClasses.tsx`, `words.ts` | M3, M5, M6; names of the tabs in one place |
| `components/courses/ListHeading.tsx`, `TryAgain.tsx` | New, small: the heading of the list and its archive; `Try again` of the two course error pages |
| `app/(app)/courses/` | Titles from the address; both error pages now have a heading and a card |
| `components/event/DoneButton.tsx`, `EventSheet.tsx` | `Mark as done: {title}` or `Done: {title}`; the title of the panel says what is edited |
| `components/today/Row.tsx`, `PanelLink.tsx` | The time or date describes the link (M6) |
| `components/auth/VerifyEmail.tsx`, `ResetPassword.tsx` | A refused link gives its heading the focus (M7) |
| `components/settings/SettingsForm.tsx` | `On` and `Off` hidden from screen readers |

No dependency, token, route or environment variable was added. Two things beyond the findings, of the same kind as M3: the links
between `/courses` and its archive lost the focus, because both have one path, and so did `Try again` on the error pages.

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| `docs/ux/COPY.md` 5.2 | When it is done, the full label is `Done: {title}` | no, please add |
| `docs/ux/COPY.md` 5.7 | Title of the event panel: `Edit assignment`, `Edit exam`, `Edit event`, `Edit one-off class`. `Edit` only while it loads | no, please add |

## Verified
Chrome 159, the shared dev server, own students, deleted again.

| Check | Result |
|---|---|
| Faults first | Each action of M2 and M3 left the focus on `body`, except `Clear filter` in the agenda: there it stayed on the same button, which had become another one. 15 of 51 Tab stops of the setup and 1 of 9 of the export sheet were under a bar |
| `document.activeElement` after each action | Never `body`. With the keyboard, with movement on and off for the agenda |
| Tab and Shift+Tab at 360 x 640: setup, export sheet, Today, calendar, agenda, course, attendance, activities, courses | No control under a bar. The text preview of the export is taller than the window and still passes under it |
| Setup with a save that fails (500 made by the script) | Nothing under the message above the bar |
| Names and descriptions, from Chrome's accessibility tree | As listed under each finding in `docs/qa/ACCESSIBILITY.md` |
| Titles: first load, press on a tab, Back, archive and back, no code, unknown tab | Right |
| Refused link, both pages | Heading has the focus. A link that was dead from the start: not moved |
| Setup page and its bar | The shell agent made the bar 74rem wide. Same edges at 1024, 1180, 1240, 1440 and 1920. Below 1024 the bar is 4 to 28 px wider on each side, as the bars of all pages |
| Error pages of the list and of one course, and `We could not load your attendance.` | Made with a temporary throw behind a cookie, removed again. Seen in both themes at 390 and 1440. The two pages had no `h1` and no card, and stood lost on a wide screen. The attendance one needed nothing |
| Pictures | Setup: 360 both themes, 1440 light. Focus after the actions: 360 and 1440, both themes |
| `tsc --noEmit`, `eslint .`, whole project | Clean |
| Build, Lighthouse, screen reader, Safari, Firefox, real phone | Not run |

## Unfinished
- **The hyphen was not seen.** Chrome loads its hyphenation dictionary by itself in a normal profile, the test browser has none.
  Without it, words up to about 16 letters (`Electromagnetism`) now stay whole at 360 px; a longer one still breaks as before.
- The error pages of the calendar, activities and settings, and `app/(app)/error.tsx`, have the same two faults: no `h1`, and
  `Try again` loses the focus. They were not in the brief. `TryAgain.tsx` would fix the second one there too.
- The calendar views keep the title `Calendar`.

## What the next session must know
- A button that goes away after its work must give the focus to something first. `focusHeading()` is the last choice.
- The name of the switch in Settings is still `Email reminders Reminders in the app stay on.`, with the hint read twice: the hint is
  inside the label in `components/ui/Field.tsx`, not in these files.
- In `CourseView`, `document.title` is set by hand, because a press on a tab does not ask the server. Page and server use
  `tabTitle()` from `components/courses/words.ts`.
- Scripts: `.dev/tmp/a11y-b-*.mjs` (git-ignored). `a11y-b-users.ts` makes the students they need.
