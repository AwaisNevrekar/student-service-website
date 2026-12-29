# Copy

Final words for fields, buttons, errors, toasts, questions, statuses, formulas and emails. Page headings and the
loading, empty and error states of a page are in `SCREENS.md`. Menus, search and notifications panel: `NAVIGATION.md`.

`{...}` is filled in by code. `{brand}` comes from `lib/brand.ts`.

## 1. Voice

1. Short sentences, common words, "you". Many readers use English as a second language.
2. No slang, idioms, jokes in errors, exclamation marks or emoji. No blame: say what to do next.
3. Say one thing once. A hint and an error never repeat each other: the error replaces the hint.
4. Numbers as digits. One is singular: `1 class`, `2 classes`. Percentages: 1 decimal, except a number the student typed.
5. Buttons start with a verb and say the result. A button keeps its label while it works.
6. Optional fields have `(optional)` in the label. Required fields have no mark. Never use an asterisk.
7. A screen reader hears the same words that are shown. Toasts and results use `role="status"`; errors that stop a save use `role="alert"`.

**Shared buttons:** `Save`, `Save changes`, `Save and add another`, `Cancel`, `Close`, `Edit`, `Delete`, `Try again`,
`Undo`, `More options`, `Fewer options`, `Show password`, `Hide password`.

## 2. Fields and inline errors

The error text lives next to the rule, in `lib/schemas/`, so the browser and the server say the same words. The server returns it
in `error.fields`, and a screen prints it as it is. Show errors after the first try to save, then update them while typing.

**The same everywhere** (the tables below list only what differs):

| Rule | Text |
|---|---|
| Text over its limit | `Use {max} characters or fewer.` ({max}: 120 titles, organisation, location; 80 course name; 20 code; 2,000 notes and description; 240 key point) |
| Not a number | `Enter a number.` |
| More than 2 decimals | `Use up to 2 decimals.` |
| Date missing or not real | `Choose a date.` |
| Time missing or not real | `Choose a time.` |
| End before or equal to start, with times | `The end must be after the start.` |
| End date before start date | `The end date must be the same as the start date, or later.` |
| A chosen course, part or class was deleted | `This was deleted. Choose another one.` |

### 2.1 Account

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Username` | `username` | `3 to 24 characters. If someone already uses it, we add four numbers and tell you by email.` | Empty: `Enter a username.` Under 3: `Use at least 3 characters.` Over 24: `Use 24 characters or fewer.` Pattern: `Start with a letter. Then use only letters, numbers, - and _.` |
| `Email` | `email` | Sign up: `We will send you a link to confirm it.` Elsewhere none | Empty: `Enter your email.` Not an email: `Enter a full email address, like name@example.com.` Over 254: `Use 254 characters or fewer.` |
| `Password` (sign up), `New password` (reset, settings) | `password`, `newPassword` | `At least 12 characters. A few unrelated words work well.` | Empty: `Enter a password.` The other four come from `passwordProblem()` in `lib/auth/password.ts`; print them as they are: `Use at least 12 characters.` `Use at most 128 characters.` `Do not build your password from your username or email.` `This password is too easy to guess. Try a few unrelated words.` |
| `Username or email` | `identifier` | none | Empty: `Enter your username or email.` |
| `Password` (sign in) | `password` | none | Empty: `Enter your password.` Never check its length here |
| `Password` (confirm the email) | `password` | `The password you chose when you signed up.` | Empty: `Enter your password.` Wrong: `That password does not match this account.` with `Set a new password` under it. Never check its length here |
| `Current password` | `currentPassword` | none | Empty: `Enter your current password.` Wrong: `This is not your current password.` |

There is one password field, never a second "repeat" field. It has `Show password`. Allow paste. Use `autocomplete` values `username`,
`email`, `new-password`, `current-password`. The sign-up form sends the browser's time zone as `timezone` without asking.

The username hint is always shown, to everyone, before anything is typed. That is why it reveals nothing.

### 2.2 Course

Shown first: name, code. Behind `More options`: the rest, under `For the grade` and `For attendance`.

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Course name` | `name` | none | Empty: `Enter a course name.` |
| `Course code (optional)` | `code` | `For example MATH 104` | |
| `Card pattern` | `pattern` | `Helps you spot the course. We chose one for you.` Choices: `Pattern 1` to `Pattern 8` | |
| `Target grade (%) (optional)` | `targetGrade` | `The final grade you want` | Outside 0 to 100: `Enter a number from 0 to 100.` |
| `Classes in the whole term (optional)` | `plannedClasses` | `Count every class, also the ones that already happened. Your course outline may say.` | `Enter a whole number from 0 to 500.` |
| `Minimum attendance (%)` | `minAttendance` | `Check the rule of your university.` Filled with the default from Settings | `Enter a number from 0 to 100.` |
| `Attended so far (optional)` | `attendedBefore` | `Classes before you started using {brand}` | `Enter a whole number from 0 to 500.` |
| `Missed so far (optional)` | `missedBefore` | same line, shown once for both | `Enter a whole number from 0 to 500.` |

### 2.3 Parts and scores

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Part name` | `name` | none | Empty: `Enter a name, like Midterm.` |
| `Kind` | `kind` | Choices: `Assignments`, `Quizzes`, `Midterm`, `Final`, `Project`, `Other`. Choosing one fills an empty name | |
| `Weight (%)` | `weight` | `How much of the final grade this part is worth` | Empty: `Enter a weight.` 0 or less: `Enter a number above 0.` Over 100: `Enter 100 or less.` |
| `How many scores will it have?` | `expectedCount` | `For example 5 quizzes. Use 1 for a single exam.` Filled with 1 | `Enter a whole number from 1 to 50.` |
| `Score` | `score` | none | Empty: `Enter your score.` Under 0: `Enter 0 or more.` Over 1.5 times the maximum: `This is more than 1.5 times the maximum. Check both numbers.` |
| `Out of` | `maxScore` | Filled with the last maximum used in this part, or 100 | Empty: `Enter the highest possible score.` 0 or less: `Enter a number above 0.` Over 10,000: `Enter 10,000 or less.` |
| `Name of this score` | `title` | Filled with `{part}`, or `{part} {next number}` when more than one is expected | Empty: `Enter a name, like Quiz 2.` |
| `Date (optional)` | `scoredOn` | none | |

### 2.4 Class times

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Days` | `weekday` | `Choose every day with this same time.` | None chosen: `Choose at least one day.` |
| `Starts`, `Ends` | `startMinute`, `endMinute` | none | `The end must be after the start.` |
| `Location (optional)` | `location` | none | |
| `First class (optional)`, `Last class (optional)` | `startsOn`, `endsOn` | `Leave empty if the class goes on all term.` | `The end date must be the same as the start date, or later.` |

### 2.5 Attendance

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Date` | `heldOn` | Filled with today | After today: `Choose today or an earlier date.` (a rule of the form) |
| `Were you there?` | `status` | Choices: `Attended`, `Missed` | None: `Choose Attended or Missed.` |
| `Class time (optional)` | `meetingId` | Shown when that weekday has class times | |
| `Note (optional)` | `note` | none | |

### 2.6 Assignments, exams, events, one-off classes

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Title` | `title` | none | Empty: `Enter a title.` |
| `Due date`, `Date` | `startsAt` | Quick choices: `Today`, `Tomorrow`, `In 1 week` | `Choose a date.` |
| `Due time`, `Starts` | `startsAt` | none | `Choose a time.` |
| `Ends (optional)` | `endsAt` | Not shown for assignments | `The end must be after the start.` |
| `All day`; for assignments `No exact time` | `allDay` | `Reminders count back from 09:00 on that day.` | |
| `Course (optional)` | `courseId` | First choice: `No course` | |
| `Reminders` | `reminderOffsets` | See 5.3 | A sixth: `You can set up to 5 reminders.` Over 30 days: `Choose 30 days or less.` The same twice: `You already have this reminder.` |
| `Location (optional)` | `location` | none | |
| `Notes (optional)` | `notes` | none | |

Hints under the kind: Assignment: `Anything with a due date. You can mark it as done.` One-off class:
`For an extra class. Add weekly classes in the timetable of the course.`

### 2.7 Activity

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Category` | `category` | Choices: `Club or society`, `Research`, `Competition`, `Volunteering`, `Role`, `Certification`, `Other` | |
| `Title` | `title` | `What you did or your role` | Empty: `Enter a title.` |
| `Organisation (optional)` | `organisation` | none | |
| `Start date (optional)` | `startDate` | none | |
| `End date (optional)` | `endDate` | Replaced by `Still active` when `I still do this` is on (`endDate` null) | `The end date must be the same as the start date, or later.` |
| `Key points (optional)` | `impact` | `Start with a verb: led, built, organised. Add a number when you have one.` Button: `Add a point` | A ninth: `You can add up to 8 points.` Empty points are dropped without an error |
| `Description (optional)` | `description` | `Used on your CV only when there are no key points.` | |

### 2.8 Settings

| Label | Field | Hint | Errors |
|---|---|---|---|
| `Email reminders` | `emailReminders` | `Reminders in the app stay on.` Values `On`, `Off` | |
| `Remind me` | `defaultReminderOffsets` | `Used for new assignments, exams and events. You can change them each time.` | As Reminders in 2.6 |
| `Time zone` | `timezone` | `Due times and reminders use this. What you already saved keeps its real moment and shows in the new time zone. All-day items keep their date.` | `Choose a time zone from the list.` |
| `First day of the week` | `weekStart` | `Sunday` to `Saturday` | |
| `Minimum attendance for new courses (%)` | `defaultMinAttendance` | `Courses you already have do not change.` | `Enter a number from 0 to 100.` |
| `Username`, `Email` | text only | `These cannot be changed here.` (once for both) | |
| `Delete account` | text | `Deletes your account and everything in it.` | |

## 3. Errors by API code

Show one message, above the button that was pressed, or in a toast when nothing is open. Field errors win: when `error.fields` is there,
print those and put focus on the first.

**Print `error.message` from the server** (default texts: `lib/http/errors.ts`). The browser uses its own text only where the last column says so.

| Code | Text | What the page does | Text from |
|---|---|---|---|
| 400 `invalid_input`, no fields | `Some of the details are not valid. Check them and try again.` | | server |
| 401 `unauthenticated` | `You are signed out. Sign in, then come back and save.` with `Sign in in a new tab` | Only when a form has typed text. Otherwise go to `/login` | browser |
| 401 `invalid_credentials` | Sign in: `Invalid username or password`. Confirm the email: `That password does not match this account.` under the field. Password form and delete question: `This is not your current password.` under the field | Does not send the student to `/login` | server; browser for the second |
| 403 `csrf_invalid` | `This page is out of date. Refresh it and try again.` with `Refresh` | `api()` first gets a new token and tries once more without telling | server |
| 403 `email_unverified` | none | Go to `/check-email` | |
| 404 `not_found` | `We could not find this. It may have been deleted.` | Close the panel, refresh the list | browser |
| 409 `conflict` | An attendance record moved to a day that is already marked: `This class is already marked on that day.` Anything else: the server text | | server |
| 409 `limit_reached` | Section 4 | The route passes the text as `message` | server |
| 413 `too_large` | `That is too much data to send at once.` | | server |
| 429 `rate_limited` | `Too many tries. Please wait {time} and try again.` | Never count down in seconds | browser |
| 503 `email_paused` | `We cannot send emails right now. Please try again later.` | | server |
| 500 or 503 `internal` | `Something went wrong on our side. Please try again.` | | server |
| No connection | `You are offline. What you typed is still here. Try again when you are connected.` | | browser |

**{time}** comes from `Retry-After`: under 60 seconds `{n} seconds`; from 60 seconds, round up: `1 minute`, `12 minutes`; from 60 minutes `1 hour`.

## 4. Limits reached

| What | Text |
|---|---|
| 60 courses | `You have 60 courses, the most you can keep. Delete one you do not need.` |
| 20 parts in a course | `This course has 20 parts, the most it can have. Put small ones together.` |
| 50 scores in a part | `This part has 50 scores, the most it can have.` |
| 20 class times in a course | `This course has 20 class times, the most it can have.` |
| 5,000 calendar items | `Your calendar has 5,000 items, the most it can hold. Delete old ones first.` |
| 1,000 activities | `You have 1,000 activities, the most you can keep. Delete old ones first.` |

## 5. Results

### 5.1 Toasts

One at a time, a new one replaces the old. Without an action they stay 5 seconds, and wait while the pointer or focus is on them. With an
action they stay until it is used, until they are closed or replaced, or until another page opens. After 8 seconds a press or a turn of the
wheel somewhere else closes them too. They never take focus. Every `Undo` also has a control on the page that does the same, so nobody has
to be quick. A screen reader calls the place they stand in `Messages`.

| After | Text | Action |
|---|---|---|
| Assignment, exam, event or one-off class added | `{Kind} added. {Date and time}.` | `View` |
| Same, saved | `Changes saved.` | |
| Same, deleted | `{Kind} deleted.` | |
| Marked as done | `Done. Its reminders are off.` | `Undo` |
| Undone | `Not done. Its reminders are on again.` | |
| Course added | `{course} added.` | `Open` |
| Course archived | `{course} is archived.` | `Undo` |
| Course restored | `{course} is back in your courses.` | |
| Course deleted | `{course} deleted. Its deadlines are still in your calendar.` | |
| Part added, changed, deleted | `{part} added.` `Changes saved.` `{part} deleted.` | |
| Score added | `Score added. Your grade is now {current}%.` | |
| Target saved | `Your target is {target}%.` | |
| Class times added | `Class times added for {days}.` | |
| Marked attended | `Marked as attended.` then the sentence from 7.2 | `Undo` |
| Marked missed | `Marked as missed.` then the sentence from 7.2 | `Undo` |
| Mark removed | `Mark removed.` | `Undo` |
| Activity added, changed, deleted | `Activity added.` `Changes saved.` `Activity deleted.` | |
| Password changed | `Password changed. Your other devices are signed out.` | |

### 5.2 Buttons that show a state

| Button | Words | Rule |
|---|---|---|
| Attendance pair | `Attended`, `Missed` | The chosen one has a tick, a stamped look and `aria-pressed="true"`. Pressing it again removes the mark. Full label: `Attended, {course}, {time}` |
| Done | `Mark as done`, then `Done` | The same. Full label: `Mark as done: {title}`, then `Done: {title}`, so that it begins with the words that are shown |

### 5.3 Reminders

Always use `offsetLabel()` from `lib/logic/reminders.ts`: `1 week before`, `1 day before`, `2 hours before`, `At the time`,
`On the day at 09:00`. In a sentence, join them and keep one "before": `1 week, 1 day and 2 hours before`.

| Where | Text |
|---|---|
| Quick choices | `At the time`, `30 minutes before`, `2 hours before`, `1 day before`, `3 days before`, `1 week before`, and `Other time` (a number with `minutes`, `hours` or `days`) |
| Closed row in the form | `Reminders: 1 week, 1 day and 2 hours before` with `Change`, which a screen reader calls `Change the reminders`, and `Close the reminders` while they are open |
| None chosen | `No reminders` |
| Its time has passed (`skipped_at`, or `planReminders` while typing) | `{offset}: this time has passed, so it will not be sent.` |
| Still to come | `{offset}: {date}, {time}` |
| Email is off | `You will see reminders in the app only. Email reminders are off in Settings.` |

### 5.4 In-app notifications

Dates are written out, because a notification can be read days later.

| Kind | Title | Body | `href` |
|---|---|---|---|
| `reminder`, assignment | `{title}` | `Assignment. Due Tue 10 Feb, 23:59.` | `/calendar?event=<id>` |
| `reminder`, others | `{title}` | `Exam. Starts Tue 10 Feb, 09:00.` (`Event.`, `Class.`) | same |
| `reminder`, all day | `{title}` | `Assignment. Due Tue 10 Feb.` or `Exam. On Tue 10 Feb.` | same |
| `attendance` | `{course}: {status word}` | The sentence from 7.2 | `/courses/<id>?tab=attendance` |

### 5.5 Words on calendar items

| State | Words | Icon | When |
|---|---|---|---|
| Kind | `Assignment`, `Exam`, `Event`, `Class` | one icon per kind | always |
| Done | `Done` | `CircleCheck` | `completed_at` is set. Assignments only |
| Late | `Past due` | `ClockAlert` | an assignment, not done, its time has passed |
| When | `Today`, `Tomorrow`, `in 3 days`, `Yesterday`, `2 days ago` | none | `relativeDayLabel()` |

### 5.6 Files

| File | Before | After | Error |
|---|---|---|---|
| Calendar | `Download calendar file`. Hint: `Your deadlines and events, to open in another calendar app. It does not update by itself.` | `Your file is ready. Check your downloads.` | `We could not make the file. Try again.` |
| Activities | `Copy text`, `Download Word file` | in `SCREENS.md` 13.1 | same place |

If copying is blocked by the browser: `Your browser did not allow copying. Select the text and copy it yourself.`

### 5.7 Short words on the screens

Added while the screens were built, checked against section 1 and accepted by the master.

| Where | Words |
|---|---|
| Landmarks | `Main`, `Menu`, `Footer`, `On this page` |
| Forms | `Choose a course.`, `Choose a part.`, `Choose a course first`, `We could not load this course.`, `This course`, `Archived course`, `Unit`, `Kind`, `Key point {n}` |
| Offline | `You are offline. Try again when you are connected.` |
| Today | The weekday under `Today`; `Not set up` and `No scores yet` under a course name; `Target {n}%` on a grade row; `{n} more today.` with `See them all` when a day has more than 50 events; `{n} class(es) from the last 7 days is/are not marked.` |
| Calendar | `Previous month`, `Next month`, the same for `week` and `4 weeks`; `Calendar, {month year}` and `{n} item(s)` for screen readers; `to {time}`; filters `Course`, `Kind`, `All courses`, `All kinds` |
| Event panel | Title `Edit assignment`, `Edit exam`, `Edit event` or `Edit one-off class`; `Edit` while it loads; `Loading`; `We could not load this item.`; title `Class` when a linked class is gone |
| Courses, headings | `Parts`, `Every week`, `Day`, `Scores`, `Needed`, `Target` |
| Courses, sheets | `Add a part`, `Edit part`, `Edit score`, `Add class times`, `Edit class time`, `Mark a class`, `Change attendance` |
| Courses, the rest | `Options` for `Course options` on phones; `Class time deleted.`; `No class time`; `{n} of {total}` beside `Move up`; `Your target is {target}%.`; `Classes before you started using {brand}: {n} attended, {n} missed.` with `Change` |
| Class times, one day failed | `{day} was saved`, `{day} was not`, `Try again for that one.` |
| Activities | Filter `All`; `Edit activity`; `Format`; `{n} of {total} selected`; `Select newest 100`; `One file holds up to 100 activities. It starts with the newest.` |

With more scores than a part expects, its row says `2 scores`, never `2 of 1 scores`.

## 6. Questions before something is lost

Only for things that cannot be brought back. Marking, archiving and removing an attendance mark give `Undo` instead. The safe button is first and has the focus.

| When | Title | Text | Buttons |
|---|---|---|---|
| Assignment, exam, event, one-off class | `Delete "{title}"?` | `Its reminders are deleted too. You cannot undo this.` | `Keep it`, `Delete` |
| Course | `Delete {course}?` | `This deletes its grades, class times and attendance. Its deadlines stay in your calendar, without a course. You cannot undo this.` / `To keep the grades, archive it.` | `Keep it`, `Archive instead`, `Delete course` |
| Part | `Delete {part}?` | `Its {n} scores are deleted too. You cannot undo this.` (no scores: `You cannot undo this.`) | `Keep it`, `Delete` |
| Score | `Delete {score name}?` | `Your grade will change. You cannot undo this.` | `Keep it`, `Delete` |
| Class time | `Delete this class time?` | `It goes away from Today and your calendar. Classes you already marked stay in your attendance.` | `Keep it`, `Delete` |
| Activity | `Delete "{title}"?` | `You cannot undo this.` | `Keep it`, `Delete` |
| Unsaved text | `Leave without saving?` | `What you typed will be lost.` | `Keep editing`, `Leave` |
| Account | `Delete your account?` | `This deletes your courses, grades, attendance, calendar and activities, and your account. It happens at once. You cannot undo it.` / `Need a copy? Download your calendar file and export your activities first.` / Field `Current password` | `Keep my account`, `Delete my account` |

After the account is deleted, the same dialog shows `Your account is deleted` / `Everything in it is gone. You can close this page.` with `Go to the home page`.

## 7. Statuses and formulas

Icon names are from `lucide-react`. The tone goes with the word, never instead of it: *quiet*, *normal*, *strong* (ink fill, bold). Never the accent.

### 7.1 Grades

**Example used below:** Assignments 30%, 3 scores expected, 2 entered (8 of 10 and 45 of 50). Midterm 30%, 72 of 100. Final 40%, no score. Target 80.

Current grade (`summariseGrades`):

| State | Word | Icon | Sentence |
|---|---|---|---|
| `no_components` | `Not set up` | `CircleDashed` | `Add the parts of this grade first.` |
| `no_scores` | `No scores yet` | `CircleDashed` | `Your grade shows here after the first score.` |
| `graded` | `{current}%` | none | `From the {graded}% of the course that is graded so far.` |

The target (`neededForTarget`):

| State | Word | Icon | Tone | Sentence |
|---|---|---|---|---|
| `no_components` | `Not set up` | `CircleDashed` | quiet | `Add the parts of this grade first.` |
| `possible` | `Within reach` | `Target` | normal | `You need an average of {neededDisplay}% on the work that is left to finish with {target}%.` No scores yet: `You need an average of {neededDisplay}% on every part to finish with {target}%.` |
| `secured` | `Already reached` | `CircleCheck` | normal | `You will finish with at least {guaranteed}%, even with 0 on the work that is left.` |
| `out_of_reach` | `Out of reach` | `CircleSlash` | strong | `With 100% on all the work that is left, you would finish with {bestPossible}%.` Button: `Use {bestPossible, rounded down}% as my target` |
| `complete`, no target set or typed | `All graded` | `CircleCheck` | normal | `Everything is graded. You finished with {current}%.` |
| `complete`, `met` | `Target met` | `CircleCheck` | normal | `Everything is graded. You finished with {current}%.` |
| `complete`, not `met` | `Below target` | `CircleMinus` | strong | `Everything is graded. You finished with {current}%. Your target was {target}%.` |

Weights: under 100: `Your weights add up to {W}%. Add the missing part when you know it. Until then we work with {W}%.` Over 100:
`Your weights add up to {W}%. Check them with your course outline. Until then we work with {W}%.`

**How we work it out** (the student's own numbers; the example in brackets)

1. `Each part gives points: its average × the weight that is graded so far.`
2. One row for each part with scores: `{part}: {mean}% × {weight × gradedShare} = {points}`
   (Assignments: 85.0% × 20 = 17.0. Midterm: 72.0% × 30 = 21.6). When only some scores are in, add
   `{n} of {expected} scores are in, so {weight × gradedShare} of its {weight} counts now.` (2 of 3 scores are in, so 20 of its 30 counts now.)
3. `Together: {earned ÷ 100} points of {graded}. {earned ÷ 100} ÷ {graded} = {current}%` (38.6 points of 50. 38.6 ÷ 50 = 77.2%)
4. For the target: `{target}% of {W} is {target × W ÷ 100} points. You have {earned ÷ 100}, so you need {difference} more. {remaining} points are not graded yet.
   {difference} ÷ {remaining} = {neededDisplay}%` (80% of 100 is 80 points. You have 38.6, so you need 41.4 more. 50 points are not graded yet. 41.4 ÷ 50 = 82.8%)
5. `We calculate with exact numbers and round only what you see. The grade you need is rounded up.`

### 7.2 Attendance

**Example used below:** 30 classes in the term, minimum 75%, 14 attended, 4 missed.

| State | Word | Icon | Tone | Sentence |
|---|---|---|---|---|
| `no_plan` | `Not set up` | `CircleDashed` | quiet | `Add the number of classes in the term to see how many you can miss.` With marks: `So far you attended {A} of {held} classes ({rateNow}%).` |
| `safe` | `Safe` | `ShieldCheck` | normal | `You can miss {canMiss} more classes and still meet the {r}% minimum.` When `canMiss` equals `classesLeft`: `You will meet the {r}% minimum even if you miss the {classesLeft} classes that are left.` |
| `close` | `Close to the limit` | `TriangleAlert` | strong | `You can miss only {canMiss} more {class/classes} and still meet the {r}% minimum.` |
| `at_limit` | `At the limit` | `OctagonAlert` | strong | `You cannot miss any more classes. Attend all {classesLeft} that are left to meet the {r}% minimum.` |
| `below`, classes left | `Past the limit` | `CircleX` | strong | `You missed {M} classes. The most for {r}% is {maxMisses}. If you attend every class that is left, you will finish with {bestCase}%. Ask your instructor what you can do.` |
| `below`, none left | `Past the limit` | `CircleX` | strong | `All classes are finished. You attended {rateNow}%, under the {r}% minimum. Ask your instructor what you can do.` |
| `done` | `Finished` | `CircleCheck` | normal | `All classes are finished. You attended {rateNow}% and met the {r}% minimum.` |

`planExceeded`: `You marked {held} classes, but the total says {P}. We count {held}. Change the total if the term is longer.` with `Change the total`.

**How we work it out** (the student's own numbers; the example in brackets)

1. `You must attend at least {r}% of {P'} classes = {P' × r ÷ 100}, rounded up to {required}.` (75% of 30 = 22.5, rounded up to 23.) Leave out "rounded up" when it is already whole.
2. `So the most you can miss in the whole term is {P'} − {required} = {maxMisses}.` (30 − 23 = 7)
3. `You missed {M}. {maxMisses} − {M} = {canMiss} more.` (You missed 4. 7 − 4 = 3 more.) Past the limit: `You missed {M}. That is {M − maxMisses} over {maxMisses}.`
   When fewer classes are left than that: `Only {classesLeft} classes are left, so the most you can still miss is {classesLeft}.`
4. `Attendance so far: {A} of {held} = {rateNow}%. The best you can still finish with: {bestCase}%.` (14 of 18 = 77.8%. 86.7%.)
5. `Your university keeps the official count. If the numbers differ, theirs is the one that counts.`

In formulas use the signs `×`, `÷`, `−`, `=`. For screen readers write them as words: "times", "divided by", "minus", "equals".

## 8. Emails

Plain and short: one heading, the text, one button. Every email also has a plain text version. Escape every value; take line breaks out of titles before they go in a subject.
Under every button: `If the button does not work, copy this link into your browser:` and the link. No tracking, no remote images.

### 8.1 Confirm your email
- **Subject:** `Confirm your email for {brand}` **Preview:** `Type your password and your account is ready.`
- `Hello {username},`
- `Open the page and type the password you chose when you signed up. The link works once, for 60 minutes.`
- `If the email is not confirmed, the account is deleted 7 days after sign up.`
- **Button:** `Confirm my email` to `{APP_ORIGIN}/verify-email#token={token}`
- **Foot:** `If you did not create an account, you can ignore this email.`

### 8.2 You already have an account
- **Subject:** `You already have a {brand} account` **Preview:** `Nothing was changed.`
- `Hello,`
- `Someone, probably you, tried to create an account with this email address. It already has one, so nothing was changed.`
- `Sign in with this email. If you forgot your password, choose a new one here: {APP_ORIGIN}/forgot-password`
- `If your email is not confirmed yet, sign in and ask for a new link.`
- **Button:** `Sign in` to `{APP_ORIGIN}/login`
- **Foot:** `If this was not you, you can ignore this email.`

### 8.3 Your username was changed at sign up
Sent instead of 8.1, never together with it.
- **Subject:** `Confirm your email. Your username is {newUsername}` **Preview:** `The name you chose was not available.`
- `Hello,`
- `The username {requestedUsername} was not available, so yours is {newUsername}. You can sign in with it, or with your email.`
- `Now open the page and type the password you chose when you signed up. The link works once, for 60 minutes.`
- `If the email is not confirmed, the account is deleted 7 days after sign up.`
- **Button** and **foot:** as 8.1

### 8.4 Choose a new password
- **Subject:** `Choose a new password for {brand}` **Preview:** `The link works for 60 minutes.`
- `Hello {username},`
- `Use this link to choose a new password. It works once, for 60 minutes.`
- **Button:** `Choose a new password` to `{APP_ORIGIN}/reset-password#token={token}`
- **Foot:** `If you did not ask for this, ignore this email. Your password stays the same.`

### 8.5 Your password was changed
Sent after a change in Settings and after a reset.
- **Subject:** `Your {brand} password was changed` **Preview:** `If this was you, there is nothing to do.`
- `Hello {username},`
- `Your password was changed on {Tue 10 Feb 2026} at {14:05} ({timezone}). Your other devices were signed out.`
- `If this was you, there is nothing to do. If it was not you, choose a new password now.`
- **Button:** `Choose a new password` to `{APP_ORIGIN}/forgot-password`

### 8.6 Reminder
- **Subject:** `{title}: due {Tue 10 Feb}, {23:59}` for assignments, `{title}: {Tue 10 Feb}, {09:00}` for the rest. All day: without the time.
  A date, not "tomorrow", so the subject is still true when it is read late.
- **Preview:** `{Kind}` or `{Kind} for {course}`
- **Heading:** `{title}`
- Lines, only those that exist: `Assignment for {course}`; `Due: Tue 10 Feb 2026, 23:59 ({timezone})` or `Starts: ...`; `Where: {location}`
- Assignments: `Already finished? Mark it as done and its reminders stop.`
- **Button:** `Open in {brand}` to `{APP_ORIGIN}/calendar?event={eventId}`
- **Foot:** `You asked for this reminder: {offsetLabel}. To stop reminder emails, turn them off in Settings: {APP_ORIGIN}/settings#reminders`
- Do not send the notes. They may be private.
