# Handoff: backend (courses, grades, class times, attendance), 2026-12-28

## What changed

| File | Change |
|---|---|
| `lib/schemas/courses.ts` | Course and class time input, and the field helpers the other two files share |
| `lib/schemas/grades.ts` | Part and score input, `COMPONENT_KINDS` |
| `lib/schemas/attendance.ts` | Attendance input, `ATTENDANCE_WORDS`, `attendanceSentence()` |
| `lib/data/courses.ts`, `grades.ts`, `meetings.ts`, `attendance.ts` | All queries |
| `app/api/courses/**`, `components/**`, `scores/**`, `meetings/**`, `attendance/**` | 10 route files, 18 handlers, all `verified` with limit `api` |
| `tests/http/courses.test.ts`, `grades.test.ts`, `meetings.test.ts`, `attendance.test.ts` | 57 tests |

## Functions for the screens

The types are the same from the function and from the API. Moments are ISO 8601 text, days are `YYYY-MM-DD`.

```ts
// lib/data/courses.ts
listCourses(userId, { archived: boolean }): Promise<CourseOverview[]>     // by name; archived: true gives only archived ones
getCourse(userId, courseId): Promise<CourseDetail | null>                 // null: call notFound()
createCourse(userId, CourseInput): Promise<Course>
updateCourse(userId, courseId, CoursePatch): Promise<CourseDetail>
deleteCourse(userId, courseId): Promise<void>
// lib/data/attendance.ts
listAttendance(userId, courseId): Promise<AttendanceRecord[] | null>      // newest first
saveAttendance(userId, courseId, AttendanceInput): Promise<AttendanceResult>
updateAttendance(userId, recordId, AttendancePatch): Promise<AttendanceResult>
deleteAttendance(userId, recordId): Promise<AttendanceResult>             // the removed record, and the new count
// lib/data/grades.ts
createComponent(userId, courseId, ComponentInput): Promise<GradeComponent>
updateComponent(userId, componentId, ComponentPatch): Promise<GradeComponent>
deleteComponent(userId, componentId): Promise<void>
createScore(userId, componentId, ScoreInput): Promise<GradeScore>
updateScore(userId, scoreId, ScorePatch): Promise<GradeScore>
deleteScore(userId, scoreId): Promise<void>
// lib/data/meetings.ts
createMeeting(userId, courseId, MeetingInput): Promise<Meeting>
updateMeeting(userId, meetingId, MeetingPatch): Promise<Meeting>
deleteMeeting(userId, meetingId): Promise<void>
```

```ts
interface CourseOverview { course: Course; meetings: Meeting[]; grade: GradeSummary; attendance: AttendanceSummary }
interface CourseDetail extends CourseOverview { components: (GradeComponent & { scores: GradeScore[] })[] }
interface AttendanceResult { record: AttendanceRecord; summary: AttendanceSummary }
type Course = { id; name; code; pattern; targetGrade: number | null; plannedClasses; minAttendance; attendedBefore;
                missedBefore; archivedAt: string | null; createdAt: string; updatedAt: string }
type Meeting = { id; courseId; weekday; startMinute; endMinute; location; startsOn: string | null; endsOn: string | null }
type GradeComponent = { id; courseId; name; kind; weight; expectedCount; position }
type GradeScore = { id; componentId; title; score; maxScore; scoredOn: string | null; createdAt: string }
type AttendanceRecord = { id; courseId; meetingId: string | null; heldOn: string; status: "attended" | "missed"; note }
```

- `GradeSummary` and `AttendanceSummary` come from `lib/logic`. `grade.components[i]` belongs to `components[i]`.
- Parts are in the student's order, scores newest first (`scores[0].maxScore` is the last maximum used), class times by
  weekday (from Sunday) and start.
- `neededForTarget(detail.components, target)` works on the returned parts as they are.
- Every write function throws `ApiError` (`not_found`, `limit_reached`, `invalid_input`, `conflict`). Screens change data
  through the API.
- `attendanceSentence(summary)` and `ATTENDANCE_WORDS[status]` are the words of COPY 7.2, safe in the browser. Use them for
  toasts and warnings.
- Forms can use `courseInput`, `meetingInput`, `componentInput`, `scoreInput` and `attendanceInput` from `lib/schemas` for
  the same messages as the server.

## API answers

| Route | Answer |
|---|---|
| GET `/api/courses` | `CourseOverview[]` |
| POST `/api/courses` | `Course` |
| GET, PATCH `/api/courses/[courseId]` | `CourseDetail` |
| POST and PATCH of a part, score or class time | that record |
| GET `/api/courses/[courseId]/attendance` | `AttendanceRecord[]` |
| POST, PATCH, DELETE of attendance | `{ record, summary }` |
| DELETE of a course, part, score or class time | `{ ok: true }` |

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 3 | At most 500 attendance records in a course, 409 `limit_reached`: `This course has 500 marked classes, the most it can have.` The contract has no limit, so rows could grow without end | no |
| 3 | Days must be from 1900-01-01 to 2199-12-31 (`Choose a date.`). Year 0 is an error in Postgres, and years under 100 break the date functions | no |
| 7 | `DELETE` answers `{ ok: true }`, as events, activities and account do. Attendance answers `{ record, summary }`, because the screen needs the new count | no |
| 7 | A `meetingId` that is missing, another student's or another course's: 404 with `fields.meetingId`, `This was deleted. Choose another one.` | no |
| 7 | A day on which the class does not take place: 400 with `fields.heldOn`, `This class is not on that day. Choose another date.` New text, not in COPY | no |
| 7 | `position` is 0 to 19; past the end means last | no |
| 14 Q11 | POST and PATCH create the notification, DELETE does not. A correction that improves the status, for example from `below` to `at_limit`, also counts as moving into it | no |

## Verified

- All four files, 57 of 57 passed on the final code, on a dev server compiling the current source.
- For all 18 handlers: 401 without a session, 403 unverified, unknown field refused; for the 15 that write, 403 without a
  CSRF token. Another student gets 404 for every route with an id, the course list leaves the record out, and the
  database rows are unchanged. Then the owner's same request works.
- Limits with parallel requests, exact each time: 60 courses, 20 parts, 50 scores, 20 class times, 500 records.
  10 parallel marks of one class and day left one record.
- `listCourses` sends 5 queries for one course and 5 for five courses.
- Database locks sampled during a full run: longest wait 0.2 s, no deadlocks.
- `tsc --noEmit` and ESLint on these files: no findings.

## Unfinished

- Not run: these tests against a production build of the final code. An earlier build passed 56 of 57; the one failure was
  a wrong extra message for a maximum of 0, fixed since then.

## What the next session must know

- On 2026-12-28 port 3000 served `next start`, not `next dev`, so new code was missing there until someone rebuilt.
  The final run used the dev server another agent had started on 3100, whose `APP_ORIGIN` is `http://localhost:3100`.
- With several agents testing at once, one test passed its 30 s limit (`stop at 50 in a part`). Alone it took 1 to 2 s, three
  times out of three. If it returns on a quiet machine, look again.
- Every write that needs a check runs in `change()` (`lib/data/courses.ts`), which locks the student's row first. Inside it
  use only `tx`: a second connection could starve the pool of 5.
- A deleted course leaves its attendance notifications, and their link opens the 404 page. The contract does not say.
- `attendanceSentence()` would fit better in `lib/logic`; it is in `lib/schemas` because of file ownership.
- The default pattern skips patterns of active courses only; archived courses give theirs back.
