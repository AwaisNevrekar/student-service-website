# Navigation

Where things live, how to reach them, and what the URL holds. Built on contract section 11.

**Where each text lives (no text has two homes):**

| Text | File |
|---|---|
| Menu, search and shortcut words; URL parameters | this file |
| Page headings, section headings, loading, empty and error states | `SCREENS.md` |
| Fields, buttons, inline errors, toasts, dialogs, status words, formulas, emails | `COPY.md` |
| Landing page and `/privacy` | `LANDING.md` |
| Steps and API calls | `FLOWS.md` |

`{brand}` always comes from `lib/brand.ts`. Never type the name in a component.

## 1. Words we use

One thing has one name, everywhere.

| In the code | On screen | Never |
|---|---|---|
| course | Course | module, subject |
| class meeting, class occurrence | Class (one session) | lecture, session |
| event, type `assignment` | Assignment | task, homework, to-do |
| event, type `exam` | Exam | test |
| event, type `class` | One-off class | |
| event, type `custom` | Event | custom |
| grade component | Part ("the parts of your grade") | component, category |
| grade score | Score | mark, result |
| weight | Weight | percentage |
| attendance record | Attended / Missed | present, absent, skipped |
| activity | Activity | achievement |
| impact bullets | Key points | bullets, impact |

"Mark" is a verb only: mark as done, mark a class. "Sign in", "Sign out", "Create your account":
never "log in", "register" or "join". "Delete" is for saved data. "Cancel" leaves without saving.

## 2. Main navigation

Four places, always in this order, always with a word next to or under the icon.

| Label | Route | Lucide icon |
|---|---|---|
| Today | `/dashboard` | `CalendarClock` |
| Calendar | `/calendar` | `CalendarDays` |
| Courses | `/courses` | `BookOpen` |
| Activities | `/activities` | `Award` |

- The current page has the solid accent pill, a bold label and `aria-current="page"`. `/courses/[courseId]`
  keeps Courses current. On `/settings` no item is current and the pill fades out.
- The pill leaves on the click and glides to the new item (skill, section 9).
- The navigation is one persistent element in the `(app)` layout. It does not reload between pages.
- `/welcome` shows no navigation: only the brand, the account button and the setup steps.

**Sidebar, from 1024 px**, top to bottom: brand (links to `/dashboard`), Search, Add, the four places,
then at the bottom Notifications and the account button.

**Below 1024 px**
- Top bar: page name, Search, Notifications, account button.
- Bottom tab bar: Today, Calendar, **Add** (centre), Courses, Activities. It respects the safe area.
  It hides while the on-screen keyboard is open.

**Accent rule for the whole app.** The accent is used for the current-page pill and for one button in
view. Add in the navigation is a solid ink button, never the accent. `SCREENS.md` names the accent button of
every page. When a panel is open, its main button has the accent and the page behind it is dimmed.

## 3. Account menu

Opens from the account button (label: `Account menu`). In order:

1. `{username}` and, under it, `{email}` (text, not links)
2. `Settings` to `/settings`
3. `Dark theme` switch, with the words `On` or `Off`
4. `Keyboard shortcuts` (only where a mouse or trackpad is present)
5. `Sign out`

The theme follows the device until the student uses the switch. Choosing the same theme as the device goes
back to following it (skill, section 10). The public pages show the same switch in the top bar.

## 4. Add

Opens from the Add button, from `N`, from search, and from every empty state. One panel, one form.
On phones it is a bottom sheet, on larger screens a panel. Title: `Add`.

The first row picks the kind. All seven are visible at 360 px without sideways scrolling.

| Kind | `add=` value | Saves with | Must be filled in |
|---|---|---|---|
| Assignment | `assignment` | POST `/api/events` | title, date |
| Exam | `exam` | POST `/api/events` | title, date, start time |
| Score | `score` | POST `/api/components/[componentId]/scores` | course, part, score, maximum |
| Event | `custom` | POST `/api/events` | title, date |
| One-off class | `class` | POST `/api/events` | title, date, start time |
| Course | `course` | POST `/api/courses` | name |
| Activity | `activity` | POST `/api/activities` | title |

**The kind it opens on:** Course on `/courses`; Activity on `/activities`; Score on
`/courses/[courseId]?tab=grades` when the course has parts; Assignment everywhere else.

**What is already filled in**
- Course: the course of the page you are on.
- Date: the day selected in the calendar. Elsewhere empty, with the quick choices `Today`, `Tomorrow`, `In 1 week`.
- Assignment due time: 23:59. Exam and one-off class: 09:00 to 10:00.
- Reminders: the student's own defaults (`default_reminder_offsets`).
- Changing the kind keeps everything already typed that the new kind also has.

**Rules**
- The cursor starts in the first field. Enter saves, except in Notes, Description and Key points.
- Optional fields sit behind `More options`. If a hidden field has an error, that group opens.
- Buttons: `Save` and `Save and add another`. After the second, the panel stays open, the course and the
  kind stay, the rest is cleared and the cursor returns to the first field.
- Leaving with unsaved text asks first (COPY, section 6).

## 5. Search and command palette

Opens from the Search button, `Ctrl K` (`Cmd K` on a Mac), or `/`. Field label: `Search or type a command`.

**Before typing**, in two groups:

| Group | Rows |
|---|---|
| Actions | Add an assignment. Add an exam. Add a score. Add an event. Add a one-off class. Add a course. Add an activity. |
| Go to | Today. Calendar. Courses. Activities. Archived courses. Settings. |

These rows appear only when the typed words match: `Switch to dark theme` / `Switch to light theme`,
`Download calendar file`, `Export activities`, `Change password`, `Keyboard shortcuts`, `Sign out`.

**While typing**: matching actions and pages first (matched in the browser, instantly), then results from
GET `/api/search?q=` in the groups `Courses`, `Calendar`, `Activities`, up to 6 each.
- Ask the server from 2 characters, 300 ms after the last key, and cancel the older request. The limit is
  30 a minute, shared with export.
- A result shows its title, its kind in words, and one detail: course code, date, or organisation.
- Results open: course to `/courses/[courseId]`; event to `/calendar?event=<id>`; activity to `/activities?activity=<id>`.

**Keys inside:** up and down move, Enter opens, Escape closes. The first row is always selected. Use the
combobox and listbox pattern, and announce the number of results (`4 results`).

| State | Text |
|---|---|
| Loading | Skeleton rows under the actions. Screen reader: `Searching` |
| Nothing found | `Nothing found for "{q}".` then `Check the spelling, or search for one word.` and the action `Add "{q}" as an assignment`, which opens Add with the title filled in |
| Error | `Search is not working right now. Try again in a moment.` The actions and pages still work |
| Too many | `You are searching very fast. Wait {time} and try again.` |

## 6. Notifications

Bell button label: `Notifications, {n} unread`, or `Notifications` when there are none. The unread count is
a number, not only a dot; above 9 it shows `9+`.

Panel title: `Notifications`. Rows newest first: icon by kind, title, body, when it arrived. An unread row
has the word `New`, not only a tone. A press marks it read (POST `/api/notifications/read` with `ids`) and
goes to its `href`. Button: `Mark all as read` (sends `all: true`).

Load on page load, when the tab becomes visible again, and when the panel opens. The list is the latest 30.

| State | Text |
|---|---|
| Loading | Three skeleton rows. Screen reader: `Loading notifications` |
| Empty | `No notifications yet.` / `Reminders for your deadlines will show here.` |
| 30 rows | Last line: `These are your latest 30 notifications.` |
| Error | `We could not load your notifications.` and `Try again` |

## 7. Keyboard shortcuts

| Keys | What it does |
|---|---|
| `Ctrl K` / `Cmd K` | Open or close search |
| `/` | Open search |
| `N` | Add |
| `1` `2` `3` `4` | Today, Calendar, Courses, Activities |
| `?` | Show the shortcuts |
| `Esc` | Close the top panel or menu |
| Calendar: `T` | Go to today |
| Calendar: `M` `W` `A` | Month, Week, Agenda |
| Month grid: arrows | Move by day |
| Month grid: `Page Up` `Page Down` | Previous, next month |
| Month grid: `Enter` | Select the day |

- Single keys do nothing while typing in a field, while Ctrl, Alt or Cmd is held, or while a panel is
  open (`Esc` always works). Keyboard actions do not animate.
- The shortcuts panel lists the table above and has one switch: `Single-key shortcuts`, on by default, with the
  hint `Turn this off if you use speech control or press keys by accident.` WCAG 2.1.4 requires it. The choice is
  kept on the device (`localStorage`), not in the account.

## 8. Focus order

1. Skip link: `Skip to the page`
2. From 1024 px: brand, Search, Add, the four places, Notifications, account button. Below: Search,
   Notifications, account button.
3. The page: heading, page controls, content in reading order
4. Toasts
5. Below 1024 px: the tab bar, left to right

**Panels, sheets and dialogs:** focus moves to the first field (forms), the panel heading (lists) or the safe
button (delete questions). Tab stays inside. Escape and Back close it. Focus returns to the control that opened it,
or to the page heading if that control is gone.

After a page change, focus goes to the `h1` and the new title is announced. After a failed save, focus goes to the
first field with an error. After deleting a row, focus goes to the next row, or to the section heading.

## 9. What lives in the URL

Unknown or badly formed values are ignored and the default is shown. No page ever puts an email address, a
username, typed text or a token in the query string.

| Page | Parameters |
|---|---|
| Any signed-in page except `/welcome` | `add=` one of the seven kinds; `panel=search`, `notifications` or `shortcuts` |
| `/welcome` | `step=1`, `2` or `3` (default 1) |
| `/dashboard` | `event=<eventId>` |
| `/calendar` | `view=month`, `week` or `agenda` (default month); `date=YYYY-MM-DD` (default today); `course=<courseId>`; `type=assignment`, `exam`, `class` or `custom`; `event=<eventId>`; `class=<meetingId>` with `on=YYYY-MM-DD` |
| `/courses` | `archived=1` |
| `/courses/[courseId]` | `tab=grades`, `attendance` or `timetable` (default grades); `add=component`, `meeting` or `attendance` as well as the seven kinds; `edit=course`, or `edit=component`, `score`, `meeting` or `attendance` with `id=<id>`; `event=<eventId>` |
| `/activities` | `category=` one of the contract values; `activity=<activityId>`; `panel=export` |
| `/settings` | `#reminders`, `#calendar`, `#password`, `#delete` |
| `/verify-email`, `/reset-password` | `#token=...`, read once, then removed from the address bar |
| `/`, `/privacy`, `/signup`, `/login`, `/forgot-password`, `/check-email` | none (the landing page uses `#features`, `#how`, `#questions`) |

- **One panel at a time.** `add`, `panel`, `event`, `class`, `edit` and `activity` replace each other.
- **History.** Opening a panel, changing tab or changing view adds a step, so Back closes or returns.
  Filters and previous or next month replace the current step.
- `/calendar?event=<id>` without `date` opens on the day of that event. Reminder emails and in-app reminders link here.
- A panel whose record does not exist shows `We could not find this. It may have been deleted.` and `Close`.

## 10. Page titles

`{page} | {brand}`: Today, Calendar, Courses, the course name, Activities, Settings, Set up, Sign in, Create your
account, Forgot password, Choose a new password, Confirm your email, Check your email, Privacy, Page not found,
Something went wrong. The landing page: `{brand} | A planner for university students`.
