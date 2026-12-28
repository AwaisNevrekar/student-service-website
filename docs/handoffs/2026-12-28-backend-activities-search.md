# Handoff: backend (activities, export, search), 2026-12-28

## What changed

| File | Change |
|---|---|
| `lib/schemas/activities.ts`, `lib/schemas/search.ts` | Strict input schemas with the texts from COPY 2.7. No server imports, so forms can use them |
| `lib/data/activities.ts`, `lib/data/search.ts` | All queries |
| `lib/export/docx.ts` | The Word file, built from `structureActivities()` |
| `app/api/activities/`, `app/api/search/` | The routes of contract section 7 |
| `tests/http/activities.test.ts`, `tests/http/search.test.ts`, `tests/unit/export-docx.test.ts` | 32, 14 and 6 tests |

## For the screens

Import from `@/lib/data/activities` and `@/lib/data/search`. The API sends the same objects as `data`.

```ts
listActivities(userId: string): Promise<Activity[]>                                  // newest first
recentActivities(userId: string, limit = 3): Promise<Activity[]>                     // last added, for Today
getActivity(userId: string, activityId: string): Promise<Activity | null>            // activityId must be a UUID
createActivity(userId: string, input: NewActivity): Promise<Activity>                // throws ApiError limit_reached
updateActivity(userId: string, activityId: string, patch: ActivityPatch): Promise<Activity | null>  // throws ApiError invalid_input
deleteActivity(userId: string, activityId: string): Promise<boolean>
activitiesToExport(userId: string, ids: readonly string[]): Promise<Activity[] | null>  // null if any id is not theirs
search(userId: string, text: string): Promise<SearchResults>

interface Activity {
  id: string; category: ActivityCategory; title: string; organisation: string;
  startDate: string | null; endDate: string | null;   // YYYY-MM-DD
  description: string; impact: string[];
  createdAt: string; updatedAt: string;               // ISO 8601
}
interface SearchResults { courses: CourseHit[]; events: EventHit[]; activities: ActivityHit[] }  // up to 6 each
interface CourseHit { id: string; name: string; code: string; pattern: number; archived: boolean }
interface EventHit {
  id: string; type: "assignment" | "exam" | "class" | "custom"; title: string;
  startsAt: string; allDay: boolean;                  // ISO 8601
  course: { id: string; name: string; code: string } | null;
}
type ActivityHit = Pick<Activity, "id" | "category" | "title" | "organisation" | "startDate" | "endDate">;
```

`activitiesNewestFirst` is also exported, but it is the SQL order shared with search, not for screens.

| Route | Answer |
|---|---|
| GET `/api/activities` | `Activity[]` |
| POST `/api/activities`; GET, PATCH `/api/activities/[activityId]` | `Activity`, status 200 |
| DELETE `/api/activities/[activityId]` | `{ ok: true }` |
| POST `/api/activities/export` | `{ text }`, or the file `activities.docx` |
| GET `/api/search?q=` | `SearchResults` |

- `activityDatesProblem(startDate, endDate)` in the schema file gives the date error for an edit form, which knows both dates.
- Export takes at most 100 (`MAX_EXPORT`), and a student can have 1000. FLOWS 10 selects everything at first: with more
  than 100 the panel must select fewer, or it shows `Choose up to 100 activities at a time.`
- `getActivity` with an id that is not a UUID is a database error. Check `activity=` from the URL first, or find it in the list.

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 7 | DELETE answers `{ ok: true }`; the row reads as if it answers the activity. Events does the same | no |
| 7 | POST also accepts `null` for `startDate` and `endDate`, so one form value works for new and edit | no |
| 3 | Dates must be from 1900 to 2100. Year 0000 passes the date check but Postgres refuses it, which would be a 500 | no |
| 14, Q15 | Search also finds archived courses, after current ones of the same match, with `archived: true` | no |
| COPY | Texts that were missing: `Choose a start date too, or clear the end date.` (on `startDate`), `Choose a category.`, `Choose up to 100 activities at a time.`, `Choose text or a Word file.`, `Type what you are looking for.` | no |

The export and search count only against `export_search`, not also against `api`.

## Verified

- HTTP tests: 46 of 46 passed with `TEST_TARGET=dev` against port 3000, which was a production build another agent had started
  (`next start`), and 46 of 46 against my own dev server. One earlier run failed on timeouts while the machine was at 100% CPU.
- The row-limit test fails when the user-row lock is taken out (checked on a copy).
- Unit tests: 6 of 6. `npx tsc --noEmit`: exit 0 for the whole project. ESLint on these files: exit 0.
- A sample with English and Arabic opened in Microsoft Word without a repair message: Heading 1, Heading 2 and lists recognised,
  Arabic word order and mixed lines right in the PDF made from it. The 100 largest possible activities took 123 ms.
- **Search index: none needed, so no migration proposed.** Measured with 5,000 events for one student among 205,000, 60 courses and
  1,000 activities. The CPU was at 100% from other work throughout, so the times are upper bounds and vary a lot.
  - The events query took 36 to 46 ms in the first run and 63 to 97 ms (median) in the second. It already uses an index on `user_id`; the rest is comparing text.
  - A whole `search()` had a median of 37 to 545 ms in the second run, while my type check ran beside it. Not measured on an idle machine.
  - A trigram index on the title was not used by Postgres, because the match also covers the course name and code.
  - A covering index on `user_id` cut the pages read from 4,018 to 142 but gave no clear gain in time, and took 31 MB beside a
    77 MB table. It is the one to try if the database ever outgrows its memory.

## Unfinished

- Nothing in the brief. Not run: search timing on an idle machine, the Word file in Google Docs or LibreOffice.

## What the next session must know

- Port 3000 was serving `next start`, not `npm run dev`, so new routes answered 404 until its owner rebuilt.
- In a Word file each paragraph takes its direction from its first letter, and Latin words inside Arabic get their own run.
  Without that, Word reorders the words.
- The file's properties hold the title "Activities" and the time it was made. No name, no app name.
- `unzip` exists twice in the tests (unit in full, HTTP short). QA could move it to `tests/support/`.
- Case is ignored for accents too, but this depends on the database's locale. The local one is the built-in provider; check it
  on the hosted database (`tests/http/search.test.ts`, "finds Arabic, accents and emoji").
