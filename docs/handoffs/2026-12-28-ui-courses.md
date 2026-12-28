# Handoff: ui (courses), 2026-12-28

## What changed
| File | Change |
|---|---|
| `app/(app)/courses/` | New: the list, `?archived=1`, loading and error states |
| `app/(app)/courses/[courseId]/` | New: the course page, loading and error states |
| `components/courses/CourseCards`, `ArchivedCourses`, `ArchivePocket`, `AddCourse` | New: the list as library cards; a search field above 12 courses |
| `components/courses/CourseView`, `CourseMenu`, `MissingCourse` | New: cover, tabs, menu, the 404 card |
| `components/courses/GradesTab`, `Calculator`, `WeightChart`, `Parts`, `GradeSteps` | New: tab Grades with `What do I need?` |
| `components/courses/AttendanceTab`, `TermStrip`, `MarkedClasses`, `ClassTotalForm`, `AttendanceSteps` | New: tab Attendance |
| `components/courses/TimetableTab`, `WeekPicture` | New: tab Timetable |
| `components/courses/CoursePanels`, `ComponentForm`, `MeetingForm`, `AttendanceForm`, `Tiles` | New: the sheets of the course page |
| `components/courses/*.ts`, `*.module.css` | New: words, small hooks, styles |

No file of another agent was changed. No dependency, token, route or env var was added.

## Contract changes requested or made
None made. Two bugs in shared files were found here, reported, and fixed by the master in commit 2c02d17:

| File | Change | Approved by master (yes/no) |
|---|---|---|
| `components/ui/Dialog.tsx`, `lib/client/panel.ts` | Escape in a date or time field closed twice and left the page. The dialog takes the key itself and `closePanel()` ignores a second call. The guard the course sheets had for this is removed | yes |
| `components/forms/ScoreForm.tsx` | `Save` pressed before the parts had arrived was lost. It waits for them now (`ready` of `useSave`) | yes |

## Verified
Chrome 159, the shared dev server, throwaway students and the demo students.

**The flows on the finished code: 74 of 74 checks at 1440 and 74 of 74 at 360.** Add a course, parts from the
starters, scores, target, move and delete a part, class total, mark, `Undo`, change and delete a mark, class times
on several days with one call made to fail, archive, `Undo`, restore, delete, tabs with Back, not found. This run was
made after the guard was removed. An earlier one stopped at one step at each size: two messages with `Undo` were open
and the script did not say which one it meant. The script was corrected, not the app. The script waits for the parts
before it saves a score, so it does not test the new `ready`.

| Check | Result |
|---|---|
| ESLint on these files, `tsc --noEmit` on the whole project | Clean |
| Numbers against a calculation by hand | 7 targets on one course (82.5, 85.7, 95.0, 96.3, 14.0 guaranteed, 94.0 at best, 100.0), and 9 more courses: grades 78.7, 78.2, 75.0; best 85.75 shown as 85.7; attendance 6 of 28, 1 of 28, 19 of 120, 6 of 45, 8 missed of 30 (73.3% at best), 9 of 13 (69.2%); 48 classes counted from a timetable. All agree |
| Pictures: `full`, `dense`, `empty`, 360, 768, 1440, both themes | 54 taken. Two failed first with a failed database query (one a 500, in the session lookup) and were fine when repeated. A selection was looked at closely at each width, not all 54. After them the heading of the calculator got a new layout: that was measured at four widths, and the 54 were not taken again |
| Every sheet, and the states the demo students do not have | Looked at, each in one or two of the sizes and themes |
| Sideways scroll, CSP and page errors | None. The only 404 is `/favicon.ico`, asked for by the browser: the app has only `icon.svg` |
| Targets at 360 | 44 px or more |
| Dragging the target | The answer follows each step; the slider keeps its place at 360, 768, 1024, 1440 through every answer |
| Motion | Only transform, opacity and colour change on a tab change; with reduced motion nothing moves |
| Focus | Shown on every Tab stop of the three tabs; returns to the opener; goes to the next row after a delete |
| Escape in a date field, after the shared fix | Closes one sheet and stays on the page: `Mark a class`, `Add class times`, the shell's Assignment form. With typed text it asks first, and `Keep editing` keeps the sheet |
| Time zone | A browser in Honolulu gets the account's day (Dubai) in `Mark a class` |
| Another student's course, a deleted one, a wrong id | The 404 card. The other course's name is not in the HTML |
| Contrast of the pairs used only here | 32 pairs measured, both themes, all pass. Lowest text 6.09, lowest graphic 3.55 |
| `npm run build`, Lighthouse, real phones, Safari, Firefox, screen readers | Not run |

## Unfinished
- The error screens of the list and the course, and `We could not load your attendance.`, were written but not seen: nothing was made to fail on purpose.
- Left in the local development database: 4 throwaway students with one course named `Race` each, and 1 with
  `Chemistry`, from scripts of this session that were interrupted. Those names are only used by these scripts. The
  other throwaway students were deleted.

## What the next session must know
1. **The missing course is a normal page, not `notFound()`.** Because of `loading.tsx` the answer has started with 200 before the course is known. In development `notFound()` then left the response open for more than 40 seconds and broke a script in the page. Do not add `notFound()` below a `loading.tsx` without checking this. The status is 200 either way; the API answers 404.
2. **Do not put `display` or `padding` on a `Card` through `className`.** `Card` sets both in the same layer, so the order of the files decides. Use an element inside.
3. **Tabs** only change the address (`history.pushState`), all three are already on the page. Back works.
4. **`openWith(panel, start)`** in `panelStart.ts` opens a sheet with a value filled in or the cursor in a field, in memory, not in the address.
5. **Promises are rounded down, needs are rounded up.** "At least" and "you would finish with" use `roundDown1`; the needed average is `neededDisplay`.
6. The calculator starts at 80 without a saved target, so a finished course can say `Target met` for a target nobody set. SCREENS 12.1 asks for the 80; a question for ux.

### For the ux session: words that are not in COPY
Headings `Parts`, `Every week`, `Day`; sheet titles `Add a part`, `Edit part`, `Edit score`, `Add class times`, `Edit class time`, `Mark a class`, `Change attendance`; button `Options` for `Course options` on phones; chart words `Scores`, `Needed`, `Target`; `Class time deleted.`; `No class time`; `1 of 2` beside `Move up`; `Classes before you started using {brand}: 8 attended, 1 missed.` with `Change`; `Your target is {target}%.` also stands under the slider; one-day forms `was saved`, `was not`, `Try again for that one.`; with more scores than expected the row says `2 scores`, not `2 of 1 scores`.
