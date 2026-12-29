# Handoff: ui (accessibility of the shared parts), 2026-12-29

## What changed
| File | Change |
|---|---|
| `components/ui/Toast.tsx` | Rewritten. One place draws the toasts: the innermost open dialog, else the shell (S3). No timer when there is an action (M4). Region named `Messages`; status and problems in separate live regions (Minor 2) |
| `components/ui/Dialog.tsx`, `components/shell/SearchPanel.tsx` | Tell the toasts when they open and close, and render `<Toaster inDialog />` (S3) |
| `components/ui/overlay.module.css`, `components/shell/search.module.css` | Where a toast stands in a sheet, a dialog and the search; room to scroll while one is shown |
| `components/shell/shell.module.css` | Focus stays clear of the tab bar (S1) |
| `components/forms/forms.module.css`, `form.tsx` | Focus and the first error stay clear of the button bar (S2); the empty confirmation line stays rendered (M1) |
| `components/forms/DeleteButton.tsx`, `ReminderPicker.tsx`, `components/shell/NotificationsPanel.tsx` | The focus goes to something that stays (M2, M3); the reminder note is one polite region (Minor 5) |
| `components/forms/ReminderSlip.tsx` | Name of the button (M6); changes of the list are spoken (Minor 4) |
| `components/ui/Button.tsx` | `Working` and `Done` stand before the button, not in it (Minor 1) |
| `components/ui/States.tsx` | `aria-busy` removed from `Loading` (Minor 3) |
| `components/ui/Field.tsx` | The hint of a switch or checkbox is only its description, no longer also in its name (Minor 6) |
| `lib/client/focus.ts` | `focusHeading()` waits until no dialog is open. New: `focusPanelTitle(inside)` |
| `styles/forced-colors.css` | New, imported by `styles/base.css`: the colour tokens as system colours (S4) |
| `docs/qa/ACCESSIBILITY.md` | A `Fixed:` line under each finding above |

No dependency, token name, route or environment variable was added.

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |
|---|---|---|
| `docs/ux/COPY.md` 5.1 | It says that toasts stay 8 seconds. Now: 5 seconds without an action. With one, until it is used, dismissed, replaced or the page changes, or a press or wheel turn elsewhere after 8 seconds | The behaviour was in the brief; the text is not changed, please do |
| `docs/ux/COPY.md` | New words: `Messages` (name of the toast region), `Close the reminders` (name of a button) | no, please add |

## Verified
Chrome, the shared dev server, own students, deleted again. Movement was reduced in the sweeps and pictures.

| Check | Result |
|---|---|
| Faults first, 360 x 640 | Hidden under the tab bar: Today 1, settings 1, course 3. Under the form bar: assignment 1, activity 1, course form 4 (Shift+Tab 2). Forced colours: no edges of fields and buttons, no switch, no current tab |
| Tab and Shift+Tab, 360 x 640: Today, settings, course, month, three forms, a page and a sheet with a toast | No control hidden, none partly. Settings, course, month, activity and course form ran before the last changes to the toast's position and were not repeated |
| Toast in a sheet, then the shell, then another sheet, at 360, 1024 and 1440 | Always one place, spoken once (counted as changes of the live regions), one entrance, on top; `Undo` works in the sheet |
| Toast inside a question on top of a sheet, and inside the search | Always in the innermost one |
| Toast after a save that closes its sheet | Once, in the shell, gone after 5 seconds |
| Timing of a toast with an action | Still there after 11 seconds. Closing by press, wheel and another page as described; the focus inside keeps it |
| `document.activeElement` after `Dismiss`, `Undo`, delete, `Mark all as read`, reminder `Add`, a time turned off | The element before, or a heading, or `Other time`. Never `body` |
| `Save and add another`, sixth reminder, passed reminder, failed `Mark all as read` | The text arrives in a region that was rendered before |
| Names and descriptions of the switches; a press on the hint | Right; the press still turns the switch |
| Forced colours (Chrome's emulation), 15 views, light and dark, 390 and 1440 | Every state visible. The grade chart's key keeps its stripes |
| Ordinary pictures before and after, both themes, 390 and 1440 | Same, except where the "before" picture was spoiled by a page still loading or a build error |
| `npm run contrast` | 76 pairs, 0 failures |
| `tsc --noEmit`, `eslint .`, whole project | Clean |
| Build, Lighthouse, unit and HTTP tests, screen reader, Safari, Firefox, real phone, real Windows contrast theme | Not run |

## Unfinished
- What a screen reader really says (S3, M1, Minor 1 to 5) needs NVDA or VoiceOver. Only the page's structure was checked.
- Dragging a sheet away while it shows a toast was not tested, nor closing a toast by dragging the scrollbar.
- Tab still crosses the page to reach a toast. It now waits for the keyboard, which was the fault that mattered.
- Not mine, seen on the way: in the export sheet (`components/activities`) short titles put two checkboxes on one line without a gap
  at 760 px, in ordinary colours too. One choice per line would fix it.

## What the next session must know
- **A new `showModal()` must render `<Toaster inDialog />` and call `toastsFollow()`**, as `Dialog.tsx` does. Otherwise its toasts
  are drawn behind it, where nobody can hear or press them.
- Only one toast is shown at a time now; it was up to three. `COPY.md` 5.1 asks for one.
- Between 1024 and 1439 px a toast stands beside an open sheet, so it moves sideways when a sheet opens or closes.
- A toast does not close on `scroll`, on purpose: Tab and screen readers scroll the page too. It listens to the wheel and to presses.
- Do not put `scroll-padding-bottom` on a form sheet: when a button in its bar takes the focus, the sheet jumps.
- A new colour token also needs a line in `styles/forced-colors.css`, or it keeps its ordinary colour in a Windows contrast theme.
  Shadows and glass follow by themselves. The date stamp is a picture and keeps its colours.
- Scripts: `.dev/tmp/a11y-a-*.mjs` (git-ignored). `a11y-a-users.ts` makes the students they need; `away` deletes them.
