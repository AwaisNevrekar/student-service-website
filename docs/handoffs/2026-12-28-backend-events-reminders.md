# Handoff: backend (events, notifications, calendar file, reminders), 2026-12-28

## What changed

| File | Change |
|---|---|
| `lib/schemas/events.ts` | Strict input schemas with the words of COPY 2.6. Safe to import in the browser |
| `lib/data/events.ts`, `notifications.ts`, `calendar-export.ts` | All queries, each scoped to `userId` |
| `lib/reminders/run.ts`, `queue.ts`, `emails.ts`, `words.ts` | The job of contract section 8. `run.ts` explains why nothing is sent twice |
| `lib/email/templates/reminder.ts` | Email 8.6, self-contained |
| `app/api/events`, `events/[eventId]`, `notifications`, `notifications/read`, `calendar/export`, `cron/reminders` | Contract section 7 |
| `tests/http/events.test.ts`, `notifications.test.ts`, `reminders.test.ts` | 18, 4 and 8 tests |
| `tests/http/reminders-faults.test.ts` | 22 tests. A fourth file, because it needs its own database and a mail server that can fail |

## Functions for the screens

All take `userId` first. All moments are ISO 8601 text, the same as in the API answers.

```ts
// @/lib/data/events
listCalendar(userId: string, range: { from: Date; to: Date }): Promise<Calendar>            // to is excluded
getToday(userId: string, options?: { now?: Date; limit?: number }): Promise<Today>          // limit 5 per deadline list
getEvent(userId: string, eventId: string): Promise<EventWithReminders | null>
createEvent(userId: string, input: NewEvent): Promise<EventWithReminders>
updateEvent(userId: string, eventId: string, patch: EventPatch): Promise<EventWithReminders | null>
deleteEvent(userId: string, eventId: string): Promise<boolean>

interface Calendar { events: CalendarEvent[]; classes: ClassOccurrence[] }
interface CalendarEvent {
  id: string; type: "assignment" | "exam" | "class" | "custom"; title: string; notes: string; location: string;
  startsAt: string; endsAt: string | null; allDay: boolean; completedAt: string | null;
  courseId: string | null; course: { id: string; name: string; code: string; pattern: number } | null;
  createdAt: string; updatedAt: string;
}
type EventWithReminders = CalendarEvent & {
  reminders: { id: string; offsetMinutes: number; remindAt: string; skippedAt: string | null }[];
}
interface ClassOccurrence {
  meetingId: string; courseId: string; heldOn: string /* YYYY-MM-DD */; startsAt: string; endsAt: string;
  location: string; attendance: { id: string; status: "attended" | "missed" } | null;
}
interface Today {
  date: string; events: CalendarEvent[]; classes: ClassOccurrence[]; nextClass: ClassOccurrence | null;
  unmarkedClasses: number; hasClassTimes: boolean;
  overdue: { items: CalendarEvent[]; total: number }; upcoming: { items: CalendarEvent[]; total: number };
}

// @/lib/data/notifications
listNotifications(userId: string): Promise<{ notifications: Notification[]; unread: number }>
markRead(userId: string, which: { ids: string[] } | { all: true }): Promise<{ unread: number }>
interface Notification { id: string; kind: "reminder" | "attendance"; title: string; body: string;
  href: string | null; readAt: string | null; createdAt: string }

// @/lib/data/calendar-export
exportCalendar(userId: string, now?: Date): Promise<{ filename: string; content: string }>
```

- `getToday().events` holds every kind of today, so an exam or assignment due today is also in `upcoming` or `overdue`.
  `overdue` holds assignments of the last 30 days. An all-day item is late from the next day on.
- `ClassOccurrence` has only `courseId`: take the name from `listCourses()`. Classes exist for active courses only. Events
  carry their `course`, because an archived course is not in that list.
- For the forms, from `@/lib/schemas/events`: `newEvent`, `eventPatch`, `endProblem()`, `EVENT_WORDS`, `MAX_REMINDERS`.
- All day: send local midnight. `endsAt` is the midnight of the last day, which is included.
- POST and PATCH answer the whole event with status 200. DELETE answers `{ ok: true }`.

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 7 | `completed: true` on anything but an assignment is 400 `fields.completed`; changing the type away from assignment clears it. COPY 5.5 says only assignments can be done, and a hidden "done" would switch off an exam's reminders | no |
| 7 | An event answer includes `course` (id, name, code, pattern) | no |
| 7 | `from` and `to` are both required ISO moments. A course that is missing or not the student's: 404 with `fields.courseId` | no |
| 7 | The calendar file uses `export_search`. It has all events, done ones too, and the class times whose last date is set and not over, up to 366 days away | no |
| 8 | A due reminder of a student without emails gets an email row marked `skipped`, so turning emails on later does not send old ones | no |
| 8 | A reminder no run picked up within 24 hours gets `skipped_at` and is logged as `reminders_missed` | no |
| 8 | No email is claimed in the last 10 minutes of its 24 hours, because Resend may forget the key during that claim | no |

**Requests to others**

- **Auth or master, a real bug until done:** a new timezone in Settings does not move all-day events. One saved in Dubai as
  12 Jan is stored as 11 Jan 20:00 UTC. After a switch to London the calendar, notification and email say **11 Jan**, and its
  reminder comes at 05:00. Moving east keeps the day but shifts the hour. Smallest fix: in the PATCH `/api/account` transaction,
  give all-day events the same local date in the new zone, and move their reminders that are not due yet.
- **Platform:** `sendEmail()` answers `retry: false` for 401 and 403, a wrong key or an unverified domain. The job then gives up
  on 3 emails in each run (logged) until the key is fixed. `retry: true` for those two would lose none.
- **Logic:** `expandMeetings()` took 1.9 s for 1,200 class times over 62 days, the most a student can store. Remembering
  `zonedTimeToUtc()` per date and minute would fix that. A normal timetable has about 15.
- **Auth:** the note `2026-12-28-backend-auth-account.md` says the reminder email uses the shared layout. It does not yet, as
  my brief asked. It can move now: `renderMail()`, `appUrl()` and `mailDate()` cover it, and `writtenOut()` in `words.ts`
  then goes too.

## Verified

- All four test files together: 52 passed. Final run against a production build on port 3000 that contains the final code,
  with `TEST_TARGET=dev`. The default mode (test services, port 3100) was not run: another agent uses that port.
- `npx tsc --noEmit` and ESLint on my files: no errors, no warnings.
- Do the tests catch mistakes? 14 safety rules were removed one at a time, in memory. 13 made a test fail. The first round
  showed two weak tests (parallel claims, batches), which are now fixed. The one that still passes, "notify only for a new
  delivery row", has a second guard: the unique `dedupe_key`.
- Query plans with 600,000 reminders and 1.1 million deliveries: finding due reminders 158 ms (1,928 ms before I changed the
  order), closing missed ones 947 ms, claiming emails under 1 ms.
- The server log of the final run: no email address, title or note in it.

## Unfinished

- Not run: a real Resend account, Vercel's scheduler, a run that really lasts 240 seconds, the calendar file in a calendar
  application.
- Old notifications and deliveries are never deleted. The contract has no rule for it.

## What the next session must know

- Never delete and re-insert an `event_reminders` row that stays. "Never twice" depends on its id.
- The job sends one email a second, to leave room under Resend's request limit for sign-up emails: about 240 a run, 1,440 an
  hour. The limit of the owner's plan is UNKNOWN; `GAP_MS` in `emails.ts` is the one number to change.
- The route sets `maxDuration = 300` and the job stops after 240. If the platform stops it earlier, nothing is sent twice:
  the emails under way wait 10 minutes and are tried again.
- After a failure the next try comes 10 to 20 minutes later, five tries in all. The notification in the app never waits.
- Watch the logs for `reminders_missed`, `reminder_emails_expired`, `reminder_email_failed` and `mail_cap_reached`. Each run
  logs its counts as `reminders_run`.
- `npm run dev` did not start here: a dev server on port 3100 holds the lock for this folder. Port 3000 was free when I left.
