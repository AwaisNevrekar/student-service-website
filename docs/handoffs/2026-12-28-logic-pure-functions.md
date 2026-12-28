# Handoff: logic, 2026-12-28

## What changed
| File | Change |
|---|---|
| `lib/logic/grades.ts`, `attendance.ts`, `reminders.ts`, `time.ts`, `activityText.ts`, `ics.ts`, `patterns.ts`, `index.ts` | New: pure functions of CONTRACT section 4, iCalendar export, course pattern choice |
| `tests/unit/logic-{grades,attendance,reminders,time,text,ics}.test.ts` | New: 81 tests, written first |

## Exported functions

Import from `@/lib/logic`. All dates named `date` are `"YYYY-MM-DD"` strings.

| Signature | Example |
|---|---|
| `summariseGrades(components: readonly GradeComponentInput[]): GradeSummary` | `summariseGrades([{weight:40, expectedCount:4, scores:[{score:8,maxScore:10},{score:9,maxScore:10}]}])` gives `state:"graded", current:85, graded:20, remaining:20` |
| `neededForTarget(components, target: number): TargetResult` | same components, target 90: `state:"possible", needed:95, neededDisplay:95` |
| `roundUp1(value: number): number` | `roundUp1(72.01)` is `72.1` |
| `summariseAttendance(input: AttendanceInput): AttendanceSummary` | planned 28, minimum 75, attended 10, missed 2: `required:21, maxMisses:7, canMiss:5, status:"safe"` |
| `remindAt(startsAt: Date, offsetMinutes: number): Date` | 12:00Z, 120 gives 10:00Z |
| `reminderBase(event: ReminderEvent, timeZone: string): Date` | all-day 12 Jan, `Asia/Dubai`: `2027-01-12T05:00Z` |
| `planReminders(event, offsets: readonly number[], timeZone, now: Date): PlannedReminder[]` | `[120,10080,120]` gives 10080 then 120, each with `isPast` |
| `diffReminders<T extends ExistingReminder>(existing: readonly T[], planned, now): ReminderDiff<T>` | unchanged `remindAt` lands in `keep`; otherwise `add`, `remove`, `reschedule` |
| `offsetLabel(offsetMinutes: number, options?: {allDay?: boolean}): string` | `offsetLabel(120)` is `"2 hours before"` |
| `isValidTimeZone(timeZone: string): boolean` | `"Mars/Base"` is `false` |
| `localParts(instant: Date, timeZone): LocalParts` | `2026-12-31T20:00Z` in Dubai: 2027-01-01 00:00, weekday 5 |
| `localDate(instant: Date, timeZone): string` | same instant: `"2027-01-01"` |
| `addDays(date: string, days: number): string` | `addDays("2026-12-31", 1)` is `"2027-01-01"` |
| `weekdayOf(date: string): number` | `weekdayOf("2027-03-28")` is `0` |
| `zonedTimeToUtc(date: string, minuteOfDay: number, timeZone): Date` | `("2027-03-28", 90, "Europe/London")` gives `01:30Z` (02:30 BST) |
| `localDayBounds(date: string, timeZone): {start: Date; end: Date}` | London 2027-03-28 lasts 23 hours; `end` is exclusive |
| `expandMeetings<M extends MeetingRule>(meetings: readonly M[], from: Date, to: Date, timeZone): Occurrence<M>[]` | Monday 10:00 London gives `10:00Z` on 22 March and `09:00Z` on 29 March 2027 |
| `relativeDayLabel(instant: Date, now: Date, timeZone): string` | `"Today"`, `"Tomorrow"`, `"in 3 days"`, `"3 days ago"` |
| `structureActivities(activities: readonly ActivityInput[]): ActivitySection[]` | one club activity gives `[{category:"club", heading:"Clubs and societies", entries:[...]}]` |
| `activitiesToText(activities: readonly ActivityInput[]): string` | entry line `"Old, Chess (Sep 2024 to May 2025)"` |
| `buildIcs(input: IcsInput): string` | `buildIcs({calendarName: APP_NAME, timeZone, now, events, classes, classRange: {from, to}})` |
| `nextPattern(used: readonly number[]): number` | `nextPattern([0,1,3])` is `2` |

Constants: `ALL_DAY_REMINDER_MINUTE`, `ACTIVITY_CATEGORIES`, `ACTIVITY_HEADINGS`, `PATTERN_COUNT`.

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 4.2 | `no_plan` when planned classes P = 0 (contract says P' = 0). With P=0, attended 3, missed 1, minimum 75 the literal rule gives P'=4, maxMisses 1, no classes left: "done" for a course with no plan. Numbers and `planExceeded` follow the contract | no |
| 4.3 | Implemented as written: an offset is exact minutes. Event Sun 28 Mar 2027 10:00 London, "1 day before", fires Sat 09:00 local. All-day 09:00 behaves the same way (08:00) | no |

## Verified
- `npx vitest run --project unit tests/unit/logic-`: 6 files, 81 tests passed (Node 24.18.0).
- `npx tsc --noEmit`: no errors in `lib/logic/` or `tests/unit/logic-*`.
- `npm` lint: the project ESLint config does not load (`no-console` with `allow: []` is rejected by ESLint 9.39.5). Linted these 14 files with `eslint-config-next/typescript` alone: 0 problems.
- Coverage: not run (no coverage package installed). Calendar file not opened in a calendar application.

## Unfinished
Nothing in the brief.

## What the next session must know
- `vitest.config.ts`: `@/...` imports failed to resolve here ("Cannot find package '@/lib/logic'"). Likely cause: `root` ends in a backslash on Windows and the alias key `"@/"` never matches. The logic tests use relative imports. Other tests importing `@/` will fail until fixed.
- Skipped local times move forward by the jump; repeated times take the first.
- The final grade is relative to the total weight: with weights adding to 85, the target is a share of 85.
- `out_of_reach` and `bestPossible` assume at most 100% on remaining work; extra credit is not assumed.
- `buildIcs` includes weekly classes only inside `classRange`. The caller picks events (for example, whether completed ones are exported). All-day events are written as local dates, not UTC times.
- Inputs are assumed validated by the Zod schemas; scores with `maxScore <= 0` are ignored.
