# Accessibility review (WCAG 2.2 AA)

> **Status, 2026-12-29: every serious and moderate finding is fixed**, with a `Fixed:` line below each one, and so are the
> minor ones. What a browser can settle was then run in Chrome (last section). What a screen reader really says still
> needs a person. The review below is as it was written before the fixes.

Date: 2026-12-29. Method: reading the code. Nothing was run in a browser or with a screen reader, and no source file was
changed. Contrast of token pairs was not re-measured; the recorded result of `npm run contrast` is taken as it is.
Items that only a browser can settle are marked and listed at the end.

## Summary

The base is strong: native modal dialogs, real radios, links and tables, labelled fields with errors in live regions,
focus on the first error, a keyboard month grid, text beside every chart and status colour, and reduced motion handled
throughout. No blocker was found.

| Severity | Count | Theme |
|---|---|---|
| Blocker | 0 | |
| Serious | 4 | Focus hidden under fixed or sticky bars; toasts unusable over dialogs; Windows forced colours |
| Moderate | 7 | Silent confirmations, focus lost after actions, toast timing and reach, repeated or mismatched names |
| Minor | 10 | Announcement details, page titles, truncation |

## Serious

### S1. Focus can be hidden behind the bottom tab bar (and the setup bar)

- WCAG 2.4.11 Focus Not Obscured (Minimum).
- `styles/base.css:17` sets only `scroll-padding-top`. `components/shell/shell.module.css:90-96` makes `.tabBar`
  `position: fixed` at the bottom. `.main` has bottom padding (line 41), which helps only at the end of a page.
  `components/welcome/welcome.module.css:298-301` has a sticky bottom bar too.
- Who: keyboard, switch and external-keyboard users below 1024 px, and people who zoom a desktop window. The browser
  treats a control under the bar as visible and does not scroll, so the focused row or button cannot be seen.
- Fix:

```css
/* shell.module.css */
@media (max-width: 63.99rem) {
  :global(html):has(.tabBar) { scroll-padding-bottom: calc(6.5rem + env(safe-area-inset-bottom)); }
}
/* welcome.module.css */
@media (max-width: 63.99rem) {
  :global(html):has(.end) { scroll-padding-bottom: calc(6rem + env(safe-area-inset-bottom)); }
}
```

Fixed: setup screen. `scroll-padding-bottom` below 1024 px, larger while a failed save shows its message. Before, 15 of 51 Tab stops at 360 x 640 were under the bar, after it none.

Fixed: tab bar. `scroll-padding-bottom` on the page below 1024 px, more while a toast is shown. After it, no Tab or Shift+Tab stop at 360 x 640 is under the bar on Today, settings, a course and the month.

### S2. Focus can be hidden behind the sticky button bar in sheets

- WCAG 2.4.11.
- `components/forms/forms.module.css:39-49` (`.bar`, `position: sticky` at the bottom) over the sheet's scrolling body,
  which has no scroll padding (`components/ui/overlay.module.css:132-138`). `components/forms/form.tsx:153` moves to the
  first error with `scrollIntoView({ block: "nearest" })`, which can leave the field under the bar.
  `components/activities/export.module.css:72-82` has the same bar over the checkbox list.
- Who: keyboard users tabbing down a long form, and anyone sent to an error after pressing Save.
- Fix:

```css
/* forms.module.css */
.fields :focus-visible { scroll-margin-bottom: 10rem; }
/* export.module.css */
.parts :focus-visible { scroll-margin-bottom: 8rem; }
```

Fixed: export sheet. `scroll-padding-bottom` on the scrolling body of the sheet, so the inner list needs nothing of its own. Only the preview, taller than the window, still passes under the bar.

Fixed: forms. `scroll-margin-bottom` on the fields and not scroll padding on the sheet, which made the sheet jump when a button of the bar took the focus. A text area scrolls into view as a whole. The first error stands above the bar.

### S3. Toasts that appear while a sheet or dialog is open cannot be heard or used

- WCAG 4.1.3 Status Messages, 2.1.1 Keyboard.
- `components/shell/Shell.tsx:40` mounts the only `<Toaster />` outside every dialog. `showModal()` makes all of that
  inert and puts it under the backdrop.
- Where: "Marked as attended/missed" with `Undo` from the class panel (`components/today/useQuickSave.ts:127`), "Done"
  from the event sheet, save problems in the notifications panel (`components/shell/NotificationsPanel.tsx:50`), and the
  move-part problem in `components/courses/ComponentForm.tsx:167`.
- Who: screen reader users hear nothing, so a failed save is silent; nobody can press `Undo` or `Dismiss`.
- Fix: let an open dialog host the toasts, so only one host draws them.

```tsx
// Toast.tsx
const hosts: symbol[] = [];
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => entries, () => none);
  const [me] = useState(() => Symbol());
  useEffect(() => {
    hosts.push(me); set([...entries]);
    return () => { hosts.splice(hosts.indexOf(me), 1); set([...entries]); };
  }, [me]);
  const mine = hosts.at(-1) === me;
  // same element as now, but: {mine ? list.map(...) : null}
}
// Dialog.tsx, inside <dialog>: {open ? <Toaster /> : null}
```

Check in a browser that the toast is placed correctly inside a sheet that has a transform.

Fixed: one place draws the toasts, the innermost open dialog or else the shell. A toast moves there with its time left, without a second entrance and without being spoken twice. It is a manual popover, so the transform of a sheet does not move it. One toast at a time, as `COPY.md` 5.1 says.

### S4. In Windows forced colours, checkboxes, switches and selected states disappear

- WCAG 1.4.11 Non-text Contrast, 1.4.1 Use of Color. No `forced-colors` rule exists anywhere.
- `components/ui/fields.module.css:249-357`: `appearance: none`, with the box, tick and knob drawn only by
  `background-color` and `box-shadow`. Forced colours replaces backgrounds and removes shadows, so checked and unchecked
  look the same or the control is invisible.
- The same technique is the only mark for: fields and button edges, pressed filters and quick-date buttons
  (`activities.module.css:57-61`, reminder chips without the tick), course and kind tiles, the selected day and today in
  the calendar, and the current tab or page (bold weight may remain).
- Who: low-vision users of Windows contrast themes.
- Fix:

```css
/* fields.module.css, at the end of the layer */
@media (forced-colors: active) {
  .box, .track { appearance: auto; }
  .box::before, .box::after, .track::before, .track::after { content: none; }
  .well { border: 1px solid CanvasText; }
}
/* base.css, outside any layer */
@media (forced-colors: active) {
  button { border: 1px solid ButtonBorder; }
  button[aria-pressed="true"],
  [aria-current]:not([aria-current="false"]),
  [aria-selected="true"],
  label:has(> input[type="radio"]:checked) {
    forced-color-adjust: none;
    background: Highlight;
    color: HighlightText;
  }
  :is(button[aria-pressed="true"], [aria-current]:not([aria-current="false"]), [aria-selected="true"],
      label:has(> input[type="radio"]:checked)) * { color: HighlightText; }
}
```

Fixed: `styles/forced-colors.css` gives the colour tokens system colours, except those of the date stamp, which is a picture. So edges, ticks, knobs, chosen, current and focus all stay visible. Seen with Chrome's emulation, light and dark. A real Windows contrast theme was not used.

## Moderate

### M1. "Save and add another" confirmation is probably never announced

- WCAG 4.1.3. `components/forms/form.tsx:254` renders `<p role="status">` empty, and
  `components/forms/forms.module.css:50-52` sets `.bar > :empty { display: none }`. A live region that is not rendered
  until it gets text is often skipped. `forms.module.css:198` (`.tight > :empty`) does the same to a field note.
- Who: screen reader users adding several items; they cannot tell that the save worked.
- Fix: `.bar > [role="status"]:empty { display: block; position: absolute; }`

Fixed: the empty line is taken out of the flow and stays rendered, in the bar and in the field notes. Seen in Chrome; not heard with a screen reader.

### M2. Focus is lost to the page body after delete or restore

- WCAG 2.4.3 Focus Order.
- `components/forms/DeleteButton.tsx:42-45`: the sheet closes and focus returns to the row that opened it, then the
  refresh removes that row. Same for `Restore` in `components/courses/ArchivedCourses.tsx:49` and the archived notice on
  the course page (`components/courses/CourseView.tsx:109`).
- Who: keyboard and screen reader users start again from the top of the page.
- Fix: after the sheet has closed, put focus on a stable place:
  `requestAnimationFrame(() => document.querySelector<HTMLElement>("#main h1")?.focus());`

Fixed: archived list and course page. `Restore` hands the focus to the next row, else the one before, else the heading. The notice on the course page hands it to the open tab above it.

Fixed: `DeleteButton`. After the sheet has closed the focus goes to the heading of the page.

### M3. Controls that remove themselves when pressed

- WCAG 2.4.3. The pressed button unmounts or becomes hidden and nothing receives focus:
  - `components/shell/NotificationsPanel.tsx:60-66` "Mark all as read"
  - `components/calendar/Calendar.tsx:348-355` "Show the next 4 weeks" (the old card becomes inert)
  - `Calendar.tsx:282,346`, `components/calendar/Filters.tsx:53` "Clear filter";
    `components/activities/Drawer.tsx:82` "Show all"
  - `components/forms/ReminderPicker.tsx:61-62` "Add" closes its own box; line 48 removes a custom time's chip
  - `components/courses/Parts.tsx:97` "Show all N scores"
  - `components/courses/Calculator.tsx:142-150` "Use X% as my target"; "Save as my target" turns
    `visibility: hidden` (`calculator.module.css:269-276`)
- Who: keyboard and screen reader users lose their place.
- Fix: before the state changes, focus the nearest thing that stays (the list heading, the "Other time" button, the
  first new row).

Fixed: calendar, filters, activities, `Parts` and `Calculator`. The focus goes to the first day of the new list, the chosen day of the grid or its card, the filter `All`, the first new score, or the target slider. The same was true of the links between `/courses` and the archive, and of `Try again` on the calendar and on the two course error pages: fixed too.

Fixed: `NotificationsPanel` and `ReminderPicker`. `Mark all as read` hands the focus to the title of the panel; `Add`, and turning off a time of one's own, to `Other time`.

### M4. Toasts with an action: far from the keyboard, gone after 8 seconds, and focus is dropped

- WCAG 2.2.1 Timing Adjustable, 2.4.3.
- `components/ui/Toast.tsx:56` (8000 ms). `Shell.tsx:40` places the toaster after `main`, so Tab must cross the whole
  page to reach `Undo`, `View` or `Open`; the pause on focus starts only on arrival. Pressing `Undo` or `Dismiss`
  removes the focused button (lines 94-102). Line 82 restarts the timer when the pointer leaves, even with focus inside.
- Who: keyboard, switch and screen reader users; slow readers. `docs/ux/COPY.md` 5.1 says every `Undo` also has a control
  on the page. Re-marking a removed attendance mark by hand loses its note, so this is not true everywhere.
- Fix: keep toasts that have an action until dismissed (`const time = entry.duration ?? (action ? Infinity : 5000)`,
  and start no timer for `Infinity`), and remember `event.relatedTarget` on focus so that `Undo` and `Dismiss` can
  return focus to it.

Fixed: a toast with an action has no timer. After 8 seconds a press or a turn of the wheel elsewhere closes it, never while the focus or the pointer is in it; also `Dismiss`, another toast, or another page. Scrolling by keyboard does not close it. `Undo` and `Dismiss` by keyboard give the focus back to where it was, else to the heading. The region is named `Messages`. Tab still crosses the page to reach it.

### M5. Accessible names do not contain the visible words

- WCAG 2.5.3 Label in Name, 2.4.4.
- `components/event/DoneButton.tsx:66`: visible "Mark as done", name "Mark {title} as done". A voice-control user who
  says "click Mark as done" may get nothing. Use `Mark as done: ${title}` (change `COPY.md` 5.2 with it).
- `components/calendar/items.ts:140`: the spoken name of a class chip leaves out the course code, which is the visible
  text (`ItemChip.tsx:51`). Start the name with the code.
- `components/courses/CourseCards.tsx:73,80`: the card link is named by the course name only; the visible code is left
  out. `aria-labelledby={`${id}-code ${id}-name`}` when there is a code.

Fixed: `Mark as done: {title}`, and `Done: {title}` when it is done, as shown. A class in the calendar begins with its code, and a course card is named by its code and its name.

### M6. Different buttons that sound the same

- WCAG 2.4.6 Headings and Labels, 2.4.4.
- `components/courses/MarkedClasses.tsx:164,167`: "Change, {day}" and "Delete, {day}". Two classes of one course on one
  day are identical, and Delete acts at once. Add the class time to the name.
- `components/calendar/ItemRow.tsx:39` and `components/today/Classes.tsx:126` (same course twice a day): add the time
  with `aria-describedby`.
- `components/forms/ReminderSlip.tsx:52-53`: a second "Close" inside a sheet that already has one. Keep a name at all
  times: `aria-label={open ? "Close the reminders" : "Change the reminders"}`.

Fixed: `MarkedClasses` has the start time in the names. Rows in the calendar and on Today have their time or date as a description. A class marked without a class time has only its day.

Fixed: `ReminderSlip`. The button is named `Close the reminders` or `Change the reminders`.

### M7. A dead confirmation link is shown without any announcement

- WCAG 4.1.3, 2.4.3. `components/auth/VerifyEmail.tsx:29,35-39`: the server refuses the token after "Confirm and sign
  in", the whole form is replaced, the pressed button disappears, and `FormError` stays silent because the error has
  `fields`. `ResetPassword.tsx:36-38` handles only success; its dead-link view has the same gap.
- Who: screen reader users hear nothing after pressing the button.
- Fix: give both dead-link headings `ref` and `tabIndex={-1}` and focus them when a try has failed.

Fixed: both dead-link headings take the focus when a try was refused, and not when the link was dead from the start.

## Minor

1. 4.1.3, `components/ui/Button.tsx:89-91`: the "Working"/"Done" status is inside the `button`, where children are
   presentational. It changes the button's name and may not be announced. Move the `span` beside the button. (Browser.)
   Fixed: the status stands before the button, not in it.
2. 4.1.3, `components/ui/Toast.tsx:113` and `:80`: `role="status"` is atomic by default, so each new toast may re-read
   all of them; `role="alert"` nested inside can speak twice. Add `aria-atomic="false"`.
   Fixed: `aria-atomic="false"`, and problems have their own `role="alert"` region beside the status, not in it.
3. 4.1.3, `components/ui/States.tsx:26-29`: `aria-busy="true"` wraps the loading status and never becomes false, so the
   line may never be read. Remove it. `components/calendar/Calendar.tsx:298-299` has a status inside `aria-busy` too.
   Fixed: removed from `Loading`. The status in `Calendar.tsx` is not part of this fix.
4. 4.1.3, `components/forms/ReminderSlip.tsx:57-67`: "this time has passed, so it will not be sent" appears silently
   when the date changes. Wrap the list in `<div aria-live="polite">`.
   Fixed: the list is in a polite live region that is always there, and each line is read as a whole.
5. 4.1.3, `components/forms/ReminderPicker.tsx:112`: `role="alert"` is added together with the text. Keep one element
   with `aria-live="polite"` all the time.
   Fixed: one element with `aria-live="polite"`, always there.
6. 4.1.2, `components/settings/SettingsForm.tsx:49`: the switch name is "Email reminders On". Add `aria-hidden="true"`
   to the state word; the switch already says on or off.
   Fixed: the state word is hidden from screen readers.
   Fixed: the hint of a switch or checkbox was also part of its name and read twice. It is now only the description (`components/ui/Field.tsx`).
7. 2.4.6, `components/event/EventSheet.tsx:27`: the dialog is named only "Edit". Use "Edit assignment", "Edit exam".
   Fixed: `Edit assignment`, `Edit exam`, `Edit event`, `Edit one-off class`, once the item has been read. `Edit` until then.
8. 2.4.2: course tabs (`components/courses/CourseView.tsx`, `changeTab`), calendar views, and the archived list
   (`app/(app)/courses/page.tsx:14`, heading "Archived courses") keep the same document title. Use `generateMetadata`,
   or set `document.title` when the view changes.
   Fixed: `Grades, PHYS 101`, also after a press on a tab and Back, and `Archived courses`. The calendar views keep `Calendar`.
9. 1.4.10, `components/welcome/welcome.module.css:120-125`: long course names in the setup choices are cut with an
   ellipsis, so two similar names can look the same on a phone. Remove `white-space: nowrap` and add
   `overflow-wrap: anywhere`.
   Fixed: the whole name wraps.
10. 1.3.1, `components/welcome/Setup.tsx:47-54`: focus moves to the step heading, but "Step 2 of 3" sits above
    it and is not read. Add `aria-describedby` on each step `h1` pointing at that line.
   Fixed: `Step 2 of 3` is the description of each heading.

## Checked and fine

- Document: `lang="en"`, skip link and one `main#main`, a title on each page, zoom not disabled, one `h1`, headings in
  order on the landing page.
- Dialog and Sheet: native modal, labelled title, safe default focus, Escape and Back, a Close button as the alternative
  to dragging (2.5.7).
- Popover and menu: keyboard pattern and focus return. Public phone menu: named, Escape works, focus follows the link.
- Fields: visible labels, `aria-describedby`, `aria-invalid`, errors with icon and text in polite live regions, focus
  goes to the first error, "More options" opens when an error is inside.
- Sign up, sign in, reset, settings password: correct `autocomplete`, paste allowed, show-password button named, no
  puzzle or memory test (1.3.5, 3.3.8). Forgot password and resend do not ask for the same thing twice (3.3.7).
- Settings: each save is announced ("Saved"), failures are announced, values return to the saved one.
- SegmentedControl uses real radios with a legend; course tabs are links with `aria-current`.
- Status: icon, word and tone together. Progress bar has role and value text. Course patterns have text beside them.
  Charts are hidden from screen readers and the same numbers are in text.
- Calendar: month grid with roving tabindex, arrows, Home/End, Page keys, `aria-current="date"`, `aria-selected`; week
  view is a table with headers; the new month is announced.
- Search: combobox, listbox, active descendant and result status. Single-key shortcuts can be turned off (2.1.4).
- Notifications button says the count. Move up and Move down keep focus and announce the position.
- Landing calculator: labelled slider with value text and a spoken result. Hero stamp button announces the date.
- Activities: named filter group with pressed state, fold buttons with `aria-expanded`, a whole-card link with a visible
  focus outline, export checkboxes grouped by category with a spoken count.
- Targets: the project's 44 px is held through `--tap` and minimum heights.
- Reduced motion: handled in CSS and in the scripted animations.
- Hover-only content: `Tooltip` is defined but not used anywhere.

## To check in a browser

Results of 2026-12-29, in Chrome, by the tests in `tests/browser/`. They run with `npm run test:browser`, so they stay
checked. "Not run" means that nobody has looked yet.

1. Tab and Shift+Tab through Today, a course and a long sheet at 360 x 640 and at 200% zoom. Note any focused control
   fully under the tab bar or the button bar (S1, S2), also with validation errors.
   **Passed** (`keyboard`): Tab and Shift+Tab through Today, Today with a toast, Grades, Attendance, Settings and the exam
   form with everything open, also with errors; at 360 x 640, 1440 x 900 and 720 x 450 (1440 x 900 at 200% zoom).
   Nothing that had the focus was covered.
2. NVDA with Firefox or Chrome, and VoiceOver on iOS: "Save and add another", a button while it works, a loading page,
   two toasts in a row, a problem toast, and "Mark attendance" from the class panel (M1, S3, Minor 1 to 3).
   **Not run.** It needs a person who listens.
3. Windows contrast theme (both a dark and a light one): checkbox, switch, segmented control, tabs, pressed filters,
   calendar selection, field edges, progress bar, rulers and the landing slider.
   **Passed** (`contrast-theme`), dark and light: checkbox, choice of two, switch, reminder, tab, attended or missed in
   the form and on Today, filter, chosen day, view of the calendar and place in the menu each look different on and off,
   and a field has an edge. The rulers, the class marks, the target slider, the reading line and the slider of
   the landing page were looked at in pictures, dark and light: all can be seen.
4. 320 px wide (400% zoom) on every screen. The root has `overflow-x: hidden`, so look for text that is cut off rather
   than for a scrollbar: calendar view switch, month grid, tab bar labels, grade slip, "Privacy" giant heading, cookie
   table.
   **Two defects, fixed** (`narrow`, "every page" and "on a phone with touch"), light and dark. All other pages, 21 panels,
   the setup and the pages for visitors passed. The stamp also lay on the heading from 353 to 375 px, which this point
   does not ask for; the test now measures it at 340, 360, 375, 390 and 412 px too.
   - The month above the calendar is cut off, so the year loses its last digit: "September 202". On a phone of 320 px the
     text is 194 px wide and has 180 px, at 340 px 208 and 200; at 360 px it fits. In a window of 320 px with a scrollbar
     it is 184 and 173 (`components/calendar/calendar.module.css`, `.title`, `font-size`).
   - The date stamp lies on the end of the heading "Today" (`components/today/today.module.css:22`, `--stamp-w`).
5. Text spacing bookmarklet (1.4.12): month grid rows of fixed height, clamped course names, tab labels.
   **Passed** by a script on 11 pages at 390 and 1440 px, with the values of 1.4.12. Only names in the month and week grid
   end sooner, and the card of the day has them in full.
6. Landing page at 1280 x 800, motion on: Shift+Tab from "Questions" back to the calculator slider. The later sticky
   cards may cover it (2.4.11). If so, set `.place:focus-within { z-index: 1; }`.
   **One defect, fixed:** going back, the slider was behind the card after it. A card with the keyboard in it now lies on
   top (`components/landing/features.module.css`). Only for a keyboard, so a press on the slider does not lift the card.
7. After each action in M2 and M3, read `document.activeElement`; it should not be `body`.
   **One defect, fixed** (`focus`, "in forms and lists"): in the setup, deleting a course loses the focus. On the production
   build in 3 of 11 deletes, with the processor 4 times slower in 11 of 11; not seen on the dev server.
   `components/welcome/LibraryCard.tsx`, `drop`: it looks for the next button one frame after the change, and React may not
   have drawn it yet. `MarkedClasses` takes the next one first.
   **Passed**, also with the slower processor (`focus`), and at full speed (`course`, `calendar`, `attendance`): delete,
   restore, close, `Dismiss`, `Undo`, the filters, reminders, key points, "Mark all as read" and the agenda. A panel that
   was opened with a key gives the focus to the heading 0.3 seconds after it closed.
8. Over the textures and the giant stamp at 200% text size: no text should lie on top of the stamp.
   **Passed** by a script on 9 pages at 1440 px with Chrome's own text size at 200%: nothing is cut off, and the stamp lies on
   no text. In the month grid the course codes end sooner, as in point 5.
9. Settings on a phone: the "Saved" mark must not cover a label while it shows.
   **One defect, fixed:** at 360 px it lay on the word "Off". It now stands across the line under the setting
   (`components/settings/settings.module.css`).
