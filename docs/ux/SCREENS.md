# Screens

Every page in contract section 11: its job, what matters most, its accent button, its routes and its states.
This is priority and content, not layout. Fields, buttons, errors, toasts and status words are in `COPY.md`.
Menus and URL parameters are in `NAVIGATION.md`. "Order" lists run from most to least important.

## 0. Rules for every screen

**Reading and writing.** Pages read through `lib/data/` on the server. The browser writes through the API routes
named here, then calls `router.refresh()`. So "Routes" lists what the browser calls.

| State | Rule |
|---|---|
| Loading | Skeletons in the shape of the final layout, shown after 200 ms, never over old content. One screen reader line per page, given below. No spinner for a whole page |
| Empty | Says what will appear here, and gives one button that makes it appear |
| Sparse | One or two items look intended: they keep their normal size, share the page edges, and never sit in a row of empty boxes |
| Dense | Lists on Today stop at the number given and link to the rest. Titles wrap to 2 lines, then cut with an ellipsis; the full title is in the panel |
| Error, whole page | `We could not load {thing}.` / `Check your connection and try again.` / button `Try again`. The navigation stays |
| Error, one section | The same words inside that section. The other sections still work |
| Error, saving | The panel stays open with everything typed. See COPY, sections 3 and 4 |

**Status** is an icon, a word and a tone, together, everywhere. **Courses** are told apart by hatch pattern and code.
With no code, show the full name. Never shorten a name to make a code.

**Dates and times.** Always in the account's time zone, in one English pattern: `Tue 10 Feb`, `Tue 10 Feb 2026` when the
year is not this year, `09:00 to 10:15`, 24-hour clock. Month and day are never both numbers. Build the pattern from
parts (Node and browsers can differ in commas and in "Sep" or "Sept"). Relative words come from `relativeDayLabel`.
Date and time inputs may show the device's own format.

**Percentages** have 1 decimal. A whole number a student typed (75) shows without one.

---

## 1. `/`, `/privacy` and `/terms`

Content, order and copy: `LANDING.md`. Accent: the `Create your account` button that is in view, one at a time.
Loading: none; the page is complete in the first HTML. Error: the public error page (section 14).

## 2. `/signup`

- **Job:** create an account in three fields.
- **Order, 360:** heading, username, email, password, the line about age and terms (COPY 2.1), button, `Already have an account? Sign in`, privacy line.
- **1440:** the same column, with the date stamp beside it. The whole form fits on a laptop screen.
- **Accent:** `Create your account`. **Routes:** GET `/api/auth/csrf`, POST `/api/auth/signup`.
- **Heading:** `Create your account`. **Privacy line:** `See what we store on the Privacy page.`

| State | Text or behaviour |
|---|---|
| Loading | The form is there at once. The button shows a loader and keeps its label |
| Success | Always go to `/check-email`, whatever the server found |
| Field error | Inline (COPY 2.1). Typed text stays, the password too |
| 429, 503, 500, offline | Message above the button (COPY 3) |
| Already signed in | Send to `/dashboard` |

**Never say that a username or email is taken**, in an error, a hint after typing, or a timing difference.

## 3. `/check-email`

- **Job:** tell the student to open the email, and help when it does not arrive.
- **Accent:** `Sign in` when signed out, `I have confirmed it` when signed in (goes to `/dashboard`, which sends an
  unconfirmed student straight back here).
- **Routes:** POST `/api/auth/resend-verification`; signed in also POST `/api/auth/logout`, DELETE `/api/account`.

**Order:** heading, message, accent button, `No email?` help, `Wrong address?` help.

| Part | Signed out, just after sign up | Signed in, not confirmed |
|---|---|---|
| Heading | `Check your email` | `Confirm your email to continue` |
| Message | `We are sending a message to {email}. It tells you what to do next.` | `We sent a link to {email}. Open it and press the button there.` |
| `No email?` | `It can take a few minutes. Look in your spam or junk folder too.` Then the email field and `Send a new link` | The same, without the field: the account's address is used |
| `Wrong address?` | `Create your account again with the right address.` Link to `/signup` | `Delete this account, then create it again with the right address.` Opens the delete question (COPY 6). Below it: `Sign out` |

- Signed out, the address comes from this tab's `sessionStorage`, written by the sign-up form and removed after sign in.
  If it is missing, the message is `We are sending you a message. It tells you what to do next.` and the field is empty.
- Never show the username here, and never say that an address does or does not have an account.
- After `Send a new link`: `If this address still needs confirming, a new link is on its way. Only the newest link works.`
- Errors: under the field (email), or COPY 3.

## 4. `/verify-email`

- **Job:** confirm the email and sign in, with the link and the password.
- **Accent:** `Confirm and sign in`. **Routes:** GET `/api/auth/csrf`, POST
  `/api/auth/verify-email`, POST `/api/auth/resend-verification`.
- Read the token from the fragment, then remove it from the address bar. Post it only on the press.

| State | Heading | Text and buttons |
|---|---|---|
| Ready | `Confirm your email` | `Type the password you chose when you signed up.` / one password field (COPY 2.1) / `Confirm and sign in` |
| Done | none | A small stamp strike, then straight to `next` from the answer. The student is signed in |
| Wrong password | stays on Ready | `That password does not match this account.` under the field, and `Set a new password` (to `/forgot-password`). Keep the token, clear the password, focus the field |
| Link used, old, or cut short | `This link does not work any more` | `Links work once, for 60 minutes. If you already confirmed your email, sign in.` / `Sign in` / email field with `Send a new link` |
| Error | stays on Ready | COPY 3, above the button |

## 5. `/login`

- **Job:** get in. **Order:** heading, `Username or email`, password, button, `Forgot your password?`,
  `New here? Create your account`.
- **Accent:** `Sign in`. **Routes:** GET `/api/auth/csrf`, POST `/api/auth/login`; then go to `next` from the answer.
- **Heading:** `Sign in`.

| State | Text or behaviour |
|---|---|
| Wrong details | `Invalid username or password` above the button, exactly these words, whatever the reason. Keep the username, clear the password, focus the password |
| 429 | `Too many tries. Please wait {time} and try again. You can also reset your password.` |
| Other errors | COPY 3 |
| Already signed in | Send to `/dashboard` |

## 6. `/forgot-password`

- **Job:** ask for a reset link. **Accent:** `Send the link`. **Routes:** GET `/api/auth/csrf`, POST `/api/auth/forgot-password`.
- **Heading:** `Forgot your password?` **Text:** `Enter the email you signed up with. We will send you a link to choose a new password.`
- **Order:** heading, text, email, button, `Back to sign in`.
- **After sending (always the same):** heading `Check your email`, text `If {email} has an account, a link is on its way. It
  works for 60 minutes. Look in your spam or junk folder too.`, buttons `Send it again` and `Back to sign in`. Focus moves to the heading.
- Errors: COPY 2.1 and 3.

## 7. `/reset-password`

- **Job:** choose a new password. **Accent:** `Save new password`, then `Sign in`. **Routes:** GET `/api/auth/csrf`, POST `/api/auth/reset-password`.
- The token is handled as in section 4.

| State | Heading | Text and buttons |
|---|---|---|
| Ready | `Choose a new password` | One password field with its hint / `Save new password` |
| Done | `Your password is changed` | `You are signed out on every device. Sign in with your new password.` / `Sign in` |
| Link used, old, or cut short | `This link does not work any more` | `Links work once, for 60 minutes. Ask for a new one.` / `Send a new link` (to `/forgot-password`) |
| Error | stays on Ready | COPY 2.1 under the field, COPY 3 above the button |

---

## 8. `/welcome`

- **Job:** put the first real things into the app in under a minute. Every step can be skipped.
- **Accent:** `Next` on steps 1 and 2, `Finish` on step 3. `Skip setup` is always visible.
- **Routes:** POST `/api/courses`, DELETE `/api/courses/[courseId]`, POST `/api/courses/[courseId]/meetings`,
  POST `/api/events`, PATCH `/api/account` with `onboarded: true`.
- **Order:** progress words (`Step 1 of 3`), heading, text, the form, what was added so far, buttons.

| Step | Heading | Text | Form |
|---|---|---|---|
| 1 | `Welcome, {username}` | `Which courses are you taking? Names are enough for now.` | One field, `Course name`. Enter adds it to the list and clears the field. Each added course has `Delete` |
| 2 | `When are your classes?` | `Then you can mark each class with one tap. Skip this if your timetable is not ready.` | Choose a course, tap the days, start and end time, `Add these times`. Repeat. Without courses this step is left out and the words become `Step 2 of 2` |
| 3 | `What is due next?` | `Add one assignment or exam. We will remind you {offsets}.` | Kind (Assignment or Exam), title, date with quick choices, time, course |

| State | Text or behaviour |
|---|---|
| Under the step 1 text | `Your username is {username}. You can sign in with it or with your email.` This is the second place, after the email, where a changed username is explained |
| Nothing typed, `Next` pressed | Go on. It is not an error |
| Half-typed form, `Next` or `Finish` pressed | Try to save it first. Show errors if it cannot be saved |
| Saving fails | Inline or COPY 3. Added items stay |
| Finish or skip fails | `We could not save that. Try again.` The student stays on the step |
| Loading | Screen reader: `Loading setup` |
| Coming back later | Courses already added are listed again |

## 9. `/dashboard` (Today)

- **Job:** show what needs attention now, and let the student deal with it on the spot.
- **Accent:** `Attended` on the first class today that has started and is not marked. If there is none, no button has the accent.
- **Routes:** POST `/api/courses/[courseId]/attendance`, PATCH and DELETE `/api/attendance/[recordId]`,
  PATCH `/api/events/[eventId]`.

| Order | Section | What it shows | Limit |
|---|---|---|---|
| 1 | `Today` (h1) with the date as a date stamp | The date, once | |
| 2 | `Classes and events` | Today's weekly classes, one-off classes and events, by time: time, course or title, location. Weekly classes have `Attended` and `Missed` | all |
| 3 | `Next deadlines` | First `Past due` (assignments not done, last 30 days), then the next assignments and exams that are not done: date stamp, title, course, relative day, time. Assignments have `Mark as done` | 5, then `See all in Calendar` |
| 4 | `Attendance warnings` | Courses that are Close to the limit, At the limit, or Past the limit, worst first: status, course, one sentence (COPY 7.2) | all |
| 5 | `Grades` | Each course: current grade, and target when set | all active courses |
| 6 | `Recent activities` | The last 3 added: title, organisation, category | 3 |

- **360:** in this order. **1440:** 2 and 3 are the main column; 4, 5 and 6 sit beside them and are all visible on the first screen
  for a normal day.
- Rows open their panel or page: deadline to `event=`, class to its course, warning to `tab=attendance`, grade to `tab=grades`,
  activity to `/activities?activity=`.
- A one-off class with a course has the link `Mark attendance`, which opens the form on the course page. It has no
  one-tap buttons, because the app cannot tell whether it is already marked.
- Below the classes, when it is true: `{n} classes from the last 7 days are not marked.` with `Mark them`, to
  `/calendar?view=agenda&date=<7 days ago>`.

| State | Text |
|---|---|
| Loading | Skeleton rows per section. Screen reader: `Loading your day` |
| Empty account | One card replaces sections 2 to 6. Heading `Your day will show here`. Text `Start with your courses. Then add class times and deadlines.` Buttons `Add a course` (accent), `Add an assignment` |
| No classes today | `No classes today.` then `Next class: {course}, {date}, {time}.` when there is one. With courses but no class times at all: `Add your class times to mark attendance here.` with `Add class times` |
| No deadlines | `Nothing due. Add your next assignment or exam.` with `Add an assignment` |
| No warnings, totals set | `Attendance is fine in every course.` |
| No warnings, a course has no class total | `Add the number of classes in the term to see how many you can miss.` with `Add it for {course}` |
| No scores | Row text `No scores yet`. With no courses, sections 4 and 5 are left out |
| No activities | `Clubs, research and volunteering go here.` with `Add an activity` |
| Dense | Deadlines stop at 5: `See all {n} in Calendar`. Up to 12 courses in Grades, then `See all courses` |
| Section error | `We could not load your classes.` (or `deadlines`, `attendance`, `grades`, `activities`) with `Try again` |

## 10. `/calendar`

- **Job:** see when things happen, and add or move them.
- **Accent:** `Add on {date}` in the selected day.
- **Routes:** GET, POST `/api/events`; GET, PATCH, DELETE `/api/events/[eventId]`; the attendance routes of section 9;
  GET `/api/calendar/export`; GET `/api/courses` for the filter.
- **Default view:** Month at every width, so the page never jumps after it loads. The selected day's list is always next to or under the
  grid, so Month works on a phone too.

**Order, 360:** month name with previous, `Today`, next; view switch (`Month`, `Week`, `Agenda`); the grid; the selected
day's list; `Filter`; `Download calendar file`.
**1440:** the grid is the largest thing; the selected day's list sits beside it; filters are open in the header row.

| View | Range read | 360 | 1440 |
|---|---|---|---|
| Month | 42 days | Day number and a count (`3`). The list below shows the items | Up to 3 items a day, then `{n} more`, which selects the day |
| Week | 7 days | Seven day buttons with counts, then the chosen day by time | Seven columns by time. All-day items on top |
| Agenda | 28 days from `date` | One list grouped by day. `Show the next 4 weeks` at the end | The same, with the day as a date column |

- Item: kind icon, title, time, course code and pattern. Done assignments have a tick, the word `Done` and a line through the title.
  Late ones have `Past due`.
- **Weekly class** opens a small panel (`class=` and `on=`): course, time, location, `Attended` / `Missed`, `Open course`. Up to today it
  can be marked, later dates show `You can mark this class from {date}.` In Agenda the buttons are on the row itself.
- **Everything else** opens the event panel: the form already filled in and ready to edit, with `Mark as done` (assignments
  only), `Save changes` and `Delete`. Each reminder shows what happened to it (COPY 5.3).
- Archived courses: their weekly classes are hidden, their events stay.

| State | Text |
|---|---|
| Loading | The empty grid with real day numbers, then the items. Screen reader: `Loading your calendar`. Changing month keeps the old grid until the new one is ready |
| Empty calendar | Under the grid: `Your calendar is empty.` / `Add an assignment, an exam or your class times.` / `Add an assignment` |
| Empty day | `Nothing on {date}.` |
| Empty agenda range | `Nothing in these 4 weeks.` with `Show the next 4 weeks` |
| Filter finds nothing | `Nothing matches this filter.` with `Clear filter` |
| Dense day | The list scrolls with the page, never inside a small box |
| Error | `We could not load your calendar.` with `Try again` |
| File download | COPY 5.6 |

## 11. `/courses`

- **Job:** see how each course is going, and open one.
- **Accent:** `Add a course`. **Routes:** GET, POST `/api/courses`; PATCH `/api/courses/[courseId]` (restore).
- **Each course, in order:** name, code and pattern; current grade; attendance status and sentence. The whole card is the link.
- **360:** one column. **1440:** a grid; two courses sit side by side, one course takes the full width.
- Sorted by name. At the end: `Archived courses` (`?archived=1`), only when there are any.

| State | Text |
|---|---|
| Loading | Card skeletons. Screen reader: `Loading your courses` |
| Empty | `No courses yet.` / `Add a course to track its grade, attendance and class times.` / `Add a course` |
| Sparse, one course | Under the card: `Add your other courses to see them together.` |
| Dense, over 12 | The same grid, smaller gaps, and a field `Find a course` that filters the page |
| Archived list | Heading `Archived courses`. Each has `Restore`. Link `Back to your courses` |
| Archived, empty | `No archived courses.` / `Archive a course when the term ends. Its grades stay here.` |
| Error | `We could not load your courses.` with `Try again` |

## 12. `/courses/[courseId]`

- **Job:** answer "how am I doing in this course?" for grades, attendance and class times.
- **Header:** name (h1), code, pattern, and the menu `Course options`: `Edit course`, `Archive course` (or `Restore course`),
  `Delete course`. Then the tabs `Grades`, `Attendance`, `Timetable`.
- An archived course shows `This course is archived. It is not on Today.` with `Restore`.
- **Reads** GET `/api/courses/[courseId]`: `{ course, components, meetings, grade, attendance }`.

| State | Text |
|---|---|
| Loading | Header and tab skeletons. Screen reader: `Loading this course` |
| Not found, or another student's | The 404 design with `We could not find this course.` / `It may have been deleted.` / `See all courses` |
| Error | `We could not load this course.` with `Try again` |

### 12.1 Tab `grades`

- **Accent:** `Add a part` when there are no parts, otherwise `Add a score`.
- **Routes:** POST `/api/courses/[courseId]/components`; PATCH, DELETE `/api/components/[componentId]`;
  POST `/api/components/[componentId]/scores`; PATCH, DELETE `/api/scores/[scoreId]`; PATCH `/api/courses/[courseId]` (`targetGrade`).
- **Order, 360:** current grade; `What do I need?`; parts with their scores; how it is worked out.
- **1440:** the parts are the main column; the grade and the calculator stay beside them.

| Block | Content |
|---|---|
| `Current grade` | The percentage, large, rolling when it changes. Under it: `From the {graded}% of the course that is graded so far.` |
| `What do I need?` | Target field, filled with the course target or 80, and the answer (COPY 7.1). It changes as the student types, in the browser, with `neededForTarget`. When the number differs from the saved target: `Save as my target` |
| Parts | Each: name, weight, average, `{n} of {expected} scores`, its scores (title, score, maximum, percentage, date), `Add score`, `Edit` |
| `How we work it out` | Closed by default. COPY 7.1 |

| State | Text |
|---|---|
| No parts | `What is this grade made of?` / `Add each part and its weight. You can find them in your course outline.` with one-press starters `Assignments`, `Quizzes`, `Midterm`, `Final`, `Project`, which open the form with the name and kind filled in |
| Parts, no scores | Grade reads `No scores yet`. Calculator still works |
| Weights not 100 | A line above the parts (COPY 7.1). It never blocks anything |
| More scores than expected | `You have {n} scores and expected {e}. We count all {n}.` with `Change to {n}` |
| Dense, over 6 scores in a part | The newest 6, then `Show all {n} scores` |

### 12.2 Tab `attendance`

- **Accent:** `Mark a class`. If there is no class total, `Save` in that small form.
- **Routes:** GET, POST `/api/courses/[courseId]/attendance`; PATCH, DELETE `/api/attendance/[recordId]`; PATCH `/api/courses/[courseId]`.
- **Order:** how many classes can still be missed, with status; the three counts `Attended`, `Missed`, `Classes left`;
  how it is worked out (open by default); `Classes you marked`, newest first.
- **1440:** the answer and the formula sit beside the list.
- `Mark a class`: date (today), Attended or Missed, the class time if that day has any, note. Each row has `Change` and `Delete`.

| State | Text |
|---|---|
| No class total | `How many classes are in the whole term?` / `With this number we can tell you how many you can miss.` Fields: `Classes in the whole term`, `Minimum attendance (%)`, `Save` |
| Suggested total | When every class time has a first and last date: `Your timetable has {n} classes from {date} to {date}.` with `Use {n}` and the hint `Change it if your course outline says something else.` Counted with `expandMeetings` |
| Total set, nothing marked | `No classes marked yet.` / `Mark today's classes on Today, or add an earlier one here.` |
| Joined mid-term | Link `Add classes from before you used {brand}`. Opens `Edit course` at `Attended so far` and `Missed so far` |
| Total too small | COPY 7.2, `planExceeded` |
| Dense, over 20 | Grouped by month, newest month open |
| Error | `We could not load your attendance.` with `Try again` |

### 12.3 Tab `timetable`

- **Accent:** `Add class times`. **Routes:** POST `/api/courses/[courseId]/meetings` (one call for each day chosen); PATCH, DELETE `/api/meetings/[meetingId]`.
- **Order:** the week, starting on the student's first day of the week: day, time, location, dates if set. Each row opens its form.

| State | Text |
|---|---|
| Empty | `No class times yet.` / `Add them once. They show on Today and in your calendar every week.` / `Add class times` |
| Some days fail to save | `{days} were saved. {days} were not. Try again for those.` The form keeps only the days that failed |
| Two classes overlap | Both show, with the words `Same time as {course}`. It is not an error |

## 13. `/activities` and `/settings`

### 13.1 `/activities`

- **Job:** keep a record of what the student has done, and turn it into CV text.
- **Accent:** `Add an activity`. In the export panel: `Copy text` or `Download Word file`, whichever format is chosen.
- **Routes:** GET, POST `/api/activities`; GET, PATCH, DELETE `/api/activities/[activityId]`; POST `/api/activities/export`.
- **Order, 360:** heading, `Add an activity`, `Export`, category filter, the list by category (headings from `ACTIVITY_HEADINGS`,
  newest first). **1440:** the same, with the dates as a date column.
- **Each activity:** title, organisation, dates, then the key points, or the description when there are none.

| State | Text |
|---|---|
| Loading | Row skeletons. Screen reader: `Loading your activities` |
| Empty | `No activities yet.` / `Add a club, a competition, volunteering or a certificate. When you need a CV, the text is ready.` / `Add an activity` |
| Filter finds nothing | `No activities in {category}.` with `Show all` |
| No key points | On the card: `Add key points to make this stronger on a CV.` |
| Dense, over 20 | Categories fold. Their headings show a count |
| Error | `We could not load your activities.` with `Try again` |

**Export panel** (`panel=export`), heading `Export activities`: format (`Text` or `Word file`); the list with everything
selected; `Select all` / `Clear`; a preview for Text.

| State | Text |
|---|---|
| Nothing selected | `Choose at least one activity.` The button stays pressable and shows this |
| Working | Only after 300 ms: `Putting your activities in order`, then `Writing the file`. The space is reserved |
| Done | Text: the button changes to `Copied`. Word: `Your file is ready. Check your downloads.` |
| Error | `We could not make the export. Try again.` For 429: COPY 3 |

### 13.2 `/settings`

- **Job:** change how the app behaves, and control the account.
- **Accent:** none on the page. In the password form: `Save new password`. Deleting never has the accent.
- **Routes:** PATCH `/api/account`; POST `/api/account/password`; DELETE `/api/account`.
- **Order (both widths; at 1440 the section names are a list beside it):**

| # | Section | Holds |
|---|---|---|
| 1 | `Reminders` (`#reminders`) | `Remind me` (default offsets) |
| 2 | `Calendar and classes` (`#calendar`) | `Time zone`; `First day of the week`; `Minimum attendance for new courses (%)` |
| 3 | `Account` | Username and email, as text; link to `/privacy` |
| 4 | `Password` (`#password`) | Current password, new password |
| 5 | `Delete account` (`#delete`) | One sentence and `Delete my account` |

- Sections 1 and 2 save as soon as a value changes (a number when leaving the field). `Saved` appears next to the field.
- **Loading:** `Loading your settings`. **Error, page:** `We could not load your settings.` **Error, one value:** the old value
  comes back, with `We could not save that. Try again.` beside it.

## 14. 404 and error pages

Same design as the rest, with a giant numeral that reacts like the date stamp.

| Page | Heading | Text | Buttons |
|---|---|---|---|
| 404 | `This card is not in the drawer` | `The page does not exist, or it has moved.` | `Go to the home page` (accent, to `/`); links Today, Calendar, Courses, Activities |
| Error | `Something went wrong` | `The problem is on our side. Try again. If it happens again, wait a few minutes.` | `Try again` (accent), `Go to the home page` |

Never show an error code, a stack trace or a technical word.
