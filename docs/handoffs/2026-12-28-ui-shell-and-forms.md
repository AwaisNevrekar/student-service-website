# Handoff: ui (app shell and forms), 2026-12-28

## What changed
| File | Change |
|---|---|
| `app/(app)/layout.tsx`, `error.tsx` | New: signed-in layout with session check and account data; error page with `Try again` |
| `components/shell/` | New: sidebar, top bar, tab bar, account menu, notifications, search and commands, shortcuts, Add panel, focus after navigation |
| `components/forms/` | New: `EventForm`, `CourseForm`, `ScoreForm`, `ActivityForm`, the sheet round them and their parts |
| `lib/client/courses.ts`, `shortcuts.ts`, `address.ts`, `useOpenAfterMount.ts` | New: course list for forms, single keys, the current address, a workaround for `Dialog` (see below) |

No file of another agent was changed. No dependency was added.

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 15 | `components/ui/Dialog.tsx`: in development a dialog that is mounted with `open` already true never shows. React runs its effect twice, and the clean-up closes the element but leaves `data-state="open"`. Fix: also set `el.dataset.state = "closed"` there. | no |
| 14 | `lib/client/panel.ts` lists `title` as an address key, but NAVIGATION 9 forbids typed text in the address. The shell hands a title over in memory. Remove the key | no |
| 14 | `api()` gives the wait after a 429 only inside its message. A `retryAfter` number would save search from reading it out of the text | no |

## Verified
Chrome, dev server, throwaway students. The machine was busy and other agents were saving server files, so two runs met 500 answers from half-saved routes and were repeated.

| Check | Result |
|---|---|
| ESLint on these files, `tsc --noEmit` on the whole project | Clean, on the final files |
| Adding, 26 steps: the seven kinds saved for real, dates in Dubai time, errors, Save and add another, Back with and without text, search, commands, notifications, single keys, sign out | 25 of 26 on the final code. The one miss is the script reading the score toast before it arrived; the run before it, on the same code, showed "Your grade is now 82.5%." |
| Editing and moving, 19 steps: each form edits and saves, an event keeps its exact moment, delete asks first, a found course opens, focus on the `h1` after the account menu and after search, the error page recovers | 18 of 19 on the final code. The miss was test data: the notifications were already read. The step passed earlier with a fresh student |
| Marker | On the new item 4 to 11 ms after the press, with the page held back 1.5 s. The navigation is the same element after a page change |
| Opening a panel | No page request |
| Sideways scroll at 360, 768, 1024, 1440, both themes | None on Settings; Score, Course, Activity, Exam, notifications and `/welcome` were checked at two or three of these widths |
| Targets | 44 px on touch. 40 px for small buttons with a mouse, as the design system sets |
| Reduced motion, 360 px | Panel, options and toast work |
| `npm run build`, Lighthouse, contrast script | Not run. No new colours, only tokens |

## Unfinished
- `/dashboard`, `/calendar`, `/courses` and `/activities` did not exist yet, so the marker was not seen landing between those real pages, and `openAdd()` choosing the kind by page was not tested on them.
- Not tested: real phones, the on-screen keyboard hiding the tab bar, Safari, Firefox, screen readers, 320 px, very long usernames.
- About ten throwaway students from these checks are still in the local development database.

## What the next session must know

### Rules for every page
1. **Layout.** `<main id="main">` with side padding and a 90rem maximum comes from the layout. A page adds neither. Start with one `<h1 tabIndex={-1} className="enter-settle">`; it gets the focus after navigation, also when a skeleton comes first.
2. **Session.** Every page calls `requireUser()` itself. The layout only asks for `requireUser("verified")`, because `/welcome` shares it. `requireUser()` sends a student who has not finished setup to `/welcome`, and `/welcome` sends one who has to `/dashboard`, so there is no loop. The shell shows only the brand and the account button there, decided by the path.
3. **Close first, then refresh.** If `router.refresh()` starts while a panel is in the address and the address then changes, Next.js loads the whole page again (measured twice). The forms handle this. If you save something yourself inside a sheet, use `useAfterSave()` from `components/forms/form.tsx`: `afterSave(closePanel)`.
4. **Read the address with `useAddress()`** from `lib/client/address.ts` for panels, tabs and filters. `useSearchParams()` lags while a refresh is running; it once saved the wrong kind.
5. **Course page:** put `data-has-parts` on any element of the grades tab when the course has parts, so `N` and Add open Score there. The shell sends people to `/courses/<id>?add=component`: that panel is yours.
6. **`?event=<id>`:** the toast after adding opens it on `/dashboard`, `/calendar` and `/courses/<id>`. Those pages must show the event panel.

### Forms
Each form checks with the route's schema, saves, shows its toast, closes and refreshes. Without the saved record it adds, with it it edits.

| Component | Props |
|---|---|
| `FormSheet` | `open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string` |
| `EventForm` | `event?: EventWithReminders; type?: EventType = "assignment"; start?: { title?: string; date?: string; courseId?: string }; canRepeat?: boolean; onDone: () => void; onSaved?: (event: EventWithReminders) => void` |
| `CourseForm` | `course?: Course; startAt?: "targetGrade" \| "plannedClasses" \| "minAttendance" \| "attendedBefore" \| "missedBefore"; start?: { name?: string }; canRepeat?: boolean; onDone: () => void; onSaved?: (course: Course) => void` |
| `ScoreForm` | `score?: GradeScore; courseId?: string; componentId?: string; canRepeat?: boolean; onDone: () => void; onSaved?: (score: GradeScore) => void` |
| `ActivityForm` | `activity?: Activity; start?: { title?: string; category?: ActivityCategory }; canRepeat?: boolean; onDone: () => void; onSaved?: (activity: Activity) => void` |

Keep `FormSheet` mounted and change `open`. It asks "Leave without saving?" on the close button, Escape, a press outside and Back, and it cannot ask once it is gone.

```tsx
const edit = useAddress().get("edit");

<FormSheet open={edit === "event"} onClose={closePanel} title="Edit assignment">
  {edit === "event" ? <EventForm event={event} onDone={closePanel} /> : null}
</FormSheet>
<FormSheet open={edit === "course"} onClose={closePanel} title="Edit course">
  {edit === "course" ? <CourseForm course={course} startAt="plannedClasses" onDone={closePanel} /> : null}
</FormSheet>
<FormSheet open={edit === "score"} onClose={closePanel} title="Edit score">
  {score ? <ScoreForm score={score} onDone={closePanel} /> : null}
</FormSheet>
<FormSheet open={edit === "activity"} onClose={closePanel} title="Edit activity">
  {activity ? <ActivityForm activity={activity} onDone={closePanel} /> : null}
</FormSheet>
```

Event, score and activity forms bring their own Delete button when editing. `CourseForm` does not: archive and delete belong to the course menu. Load the forms with `next/dynamic`.

### Parts
| Component | Props | Example |
|---|---|---|
| `DeleteButton` | `path: string; title: string; text: string; done: string; onDone?: () => void` | `<DeleteButton path={"/api/courses/" + id} title={question} text={what is lost} done="Course deleted." onDone={leave} />` |
| `ReminderPicker` | `value: readonly number[]; onChange: (next: number[]) => void; label: string; hint?: string; allDay?: boolean; error?: string` | `<ReminderPicker label="Remind me" value={minutes} onChange={setMinutes} />` |
| `ReminderSlip` | `value; onChange` as above; `startsAt: Date \| null; allDay: boolean; saved?: readonly EventReminder[]; error?: string` | `<ReminderSlip value={minutes} onChange={setMinutes} startsAt={start} allDay={false} />` |
| `CourseSelect` | `value: string; onChange: (courseId: string) => void; error?: string; optional?: boolean; saved?: { id: string; name: string; code: string } \| null` | `<CourseSelect optional value={courseId} onChange={setCourseId} />` |

Helpers in `components/forms/`: `toMoment(date, time, zone)` and `fromMoment(iso, zone)` (local date and time to a moment and back), `writtenMoment(date, allDay, zone)`, `reminderSentence(minutes, { allDay })`, `EVENT_NAMES`, `KIND_ICONS`, `CATEGORY_WORDS`.

### Shell
| Function | Use |
|---|---|
| `openAdd()`, `openAddOf(kind, title?)` from `components/shell/addKind.ts` | Open Add. Kinds: `assignment`, `exam`, `score`, `custom`, `class`, `course`, `activity`. `<Button onClick={() => openAddOf("course")}>Add a course</Button>` |
| `openPanel({ add: "score", id: componentId })` | Add a score with its part chosen |
| `?date=YYYY-MM-DD` on `/calendar` | The day Add starts with |
| `useSingleKeys({ t: goToToday, m: showMonth })` from `lib/client/shortcuts.ts` | Single keys of one page. They respect typing, open panels and the student's switch. The calendar's T, M, W and A are listed in the shortcuts panel, so they must exist |
| `useCourses()`, `useCourse(id)`, `forgetCourses()` from `lib/client/courses.ts` | Courses in the browser. Call `forgetCourses()` after you change, archive or delete one |
| `useNotifications()` from `components/shell/notifications.tsx` | `list`, `unread`, `error`, `refresh()`, `markRead({ ids })` or `markRead({ all: true })` |

### Decisions
1. A new event starts as all day. The end time follows the start and keeps its length.
2. "I still do this" is on by default. Turned off, an end date is required, because an empty one would be saved as ongoing.
3. The kind of a saved item cannot be changed.
4. In Add only typed text counts as unsaved. A chosen date or course does not trigger the question.
5. Panels opened by a key appear without movement. The first press of a pointer brings it back.

### For the ux session
These short texts were not in COPY and need a look: "Choose a course.", "Choose a part.", "Choose a course first", "We could not load this course.", "This course", "Archived course", "Unit", "Kind", "Key point 1". The toast after adding a score waits for the new grade, so it comes a moment later than the others.
