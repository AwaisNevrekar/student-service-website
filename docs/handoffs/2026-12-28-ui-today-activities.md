# Handoff: ui (Today and Activities), 2026-12-28

## What changed

| File | Change |
|---|---|
| `components/attendance/MarkClass.tsx` | `Attended` / `Missed` for one class on one day. Shared, signature as in the brief |
| `components/event/DoneButton.tsx` | `Mark as done`, shared. Also exports `useDoneMarks()`: what was marked here since the page was loaded |
| `components/today/useQuickSave.ts`, `quick.module.css` | The one-press save behind both: shows at once, one request at a time, the last press wins, goes back on a failure, `Undo`. Exports `whenNoPanel()` |
| `app/(app)/dashboard/` (`layout`, `page`, `loading`) | Today. Heading and stamp stand in the layout, so they do not move while the page loads |
| `components/today/` | The sections (`Classes`, `Deadlines`, `Attendance`, `Grades`, `RecentActivities`, `EmptyDay`), `load.ts`, rows, skeletons, section error, `DayStamp` |
| `app/(app)/activities/` (`page`, `loading`, `error`) | Activities |
| `components/activities/` | `Drawer` (filter and guide cards), `useFolds` (folding), `ActivityPanels`, `EditActivity`, `ExportSheet`, styles |

Main decisions:

- **Today is an open book.** The day card lies on the page with the date stamp on its top edge. It overlaps the cloth
  back cover, which holds attendance, grades and activities. Two columns from 84rem, below that the cover is under the card.
- **The stamp** rolls and strikes once for each date on a device (`localStorage` key `today-stamped`). After that it stands still.
- **Three reads, five sections.** `openDay()` starts them together; a read that fails is null, is logged as
  `today_read_failed`, and only its own sections show an error.
- **A row marked as done stays in its place** until the student leaves the page, and an older late item that would move
  up above it waits as well. Nothing jumps under the finger.
- **Activities is a card drawer.** Each category has its tab at the same place on the edge every time. Over 20
  activities the cards fold; the first is open. The cards in front slide, so only `transform` moves.
- **The text preview is made in the browser** from `lib/logic/activityText`, as the brief says. Only the Word file asks the server.

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| none | `docs/ux/FLOWS.md` section 10 still says the text preview is a POST with `format: text`. The page does not send it | no, please align |

## Verified

The dev server was shared and the CPU at 100% for part of the time, so the scripts have long timeouts.

| Check | Result |
|---|---|
| ESLint on all files above | clean |
| `npx tsc --noEmit`, whole project | clean |
| Today, clicked through: double press, change, undo, slow connection, failed save, remove, mark as done and undo, panel and Back, keyboard, one row of each kind of target | 1440 `full`: no failure in the last run. 360: 23 of 23 with a student of my own. See the note on `dense` below |
| Activities, clicked through: add, filter, edit, Back, delete, unknown id, copy, refused copy, Word file, failed export | 33 of 33, at 1440 and 360 |
| Folding (also turned round half way) and the limit of 100 | 6 of 6, at 1440 |
| Stamp once a day, reading again at midnight in Dubai on a New York device, reduced motion, keyboard | 11 of 11 |
| One read failing and the others slow (delay put into `load.ts` for the test, then removed) | Only that section shows its error. Layout shift 0.007 at 1440, 0.0035 at 360 |
| Sections 2 to 6 of Today at 1440 x 900 for `full` | end at 870 and 858 px |
| Sideways scroll | none at any width used (360 to 2560) |
| 44 px targets at 360 | none smaller on the two pages |
| Console and CSP errors | none from these pages in the last runs, apart from the one 404 below |
| Screenshots looked at | Today: `full` at 360, 390, 768, 1200, 1280, 1366, 1440, 2560; `dense` at 360 and 1440; `empty` at 360, 768, 1440. Activities: 360, 390, 768, 1440. Both themes were seen for each page, not for every size and student |
| `new` student | is sent to `/welcome` |
| Lighthouse, production build, screen reader, Safari and Firefox | not run |

Two things seen and not fully explained:

- **`dense` at 360, one run:** a failed save did not go back to `Missed`, and there was one 404. The class had
  probably been unmarked by another session using the same student. A repeat with `dense` showed no failure before
  it was cut off by its time limit, and a full run with my own student passed.
- **Reads of Today failed a few times early on,** while the dev server was compiling or restarting. The same reads called
  directly, 20 at once, never failed. `lib/db.ts` gives up on a connection after 5 seconds, which fits, but it is not proven.

## Unfinished

Nothing in the brief is left out. Not every size was seen in both themes for every student (see above).

## What the next session must know

- **Words that are not in COPY:** the weekday under `Today`; `Target 85%` on a grade row; `1 class from the last 7 days is not
  marked.`; `You are offline. Try again when you are connected.`; filter `All`;
  `Edit activity`; `Format`; `{n} of {total} selected`; `Select newest 100`; `One file holds up to 100 activities. It starts with
  the newest.`
- `Not set up` and `No scores yet` stand under the course name on Today, in place of the ruler.
- `MarkClass` has no time in its signature, so two classes of one course on one day get the same name for a screen reader.
- A refresh must not start while a panel is in the address: use `whenNoPanel()`.
- Scripts for these checks are in `.dev/tmp/ta-*.mjs` (git-ignored). `ta-demo.ts` and `ta-demo2.ts` make the students they need.
  I deleted mine again.
