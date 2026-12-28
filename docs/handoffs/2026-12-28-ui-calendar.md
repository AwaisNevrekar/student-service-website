# Handoff: ui (calendar and event panel), 2026-12-28

## What changed
| File | Change |
|---|---|
| `app/(app)/calendar/page.tsx`, `loading.tsx`, `error.tsx` | New: checks the session, reads the first range with `listCalendar()`, finds the day of a linked event or class |
| `components/calendar/Calendar.tsx`, `calendar.module.css`, `Header.tsx`, `Filters.tsx`, `filters.module.css` | New: the page, its address, keys and layout |
| `components/calendar/MonthSheet.tsx`, `WeekSheet.tsx`, `AgendaSheet.tsx` and their styles | New: the three views |
| `components/calendar/Turn.tsx`, `turn.module.css` | New: turns one card into the next. Also rolls the month name |
| `components/calendar/DayCard.tsx`, `ItemRow.tsx`, `ItemChip.tsx` and their styles | New: the card of the chosen day with the date stamp on it, one line, one slip |
| `components/calendar/ClassPanel.tsx`, `DownloadCalendar.tsx`, `CalendarLoading.tsx` | New: one class on one day with its attendance, the `.ics` button, the first screen |
| `components/calendar/range.ts`, `items.ts`, `open.ts` | New: spans of days, sorting items into days in the account's time zone, opening an item |
| `components/event/EventPanel.tsx`, `EventSheet.tsx`, `state.ts`, `event.module.css` | New: `<EventPanel />`, without props, for any signed-in page |
| `lib/client/calendar.ts` | New: ranges in the browser, neighbours fetched when idle, requests cancelled when no longer wanted |

No file of another agent was changed. No dependency, token, route or environment variable was added.

## Contract changes requested or made
None.

## Verified
Installed Chrome 159, the shared dev server, throwaway students. The machine was often at 100 % CPU, so times are upper limits.

| Check | Result |
|---|---|
| ESLint on these files, `tsc --noEmit` on the whole project | Clean, on the final files |
| Journey at 1440: add on a chosen day, edit, move, done and undo, delete, mark a class, change and undo, filter, views and Back, five months on, download, linked event | 13 of 13 on the final code |
| The same journey at 360 with touch | 13 of 13 on the final code |
| Keyboard: one tab stop, arrows, Enter, Page Up and Down, past the edge, T, W, A, M, marking in the agenda | 8 of 8 on the final code |
| Turning the month, from the press to the new grid | 101 to 134 ms on a quiet machine, 194 to 284 ms in the last runs. The next two months are fetched ahead |
| A saved item on the day's card | 1.3 to 10 s after Save on the busy dev server. To be measured again on a production build |
| Layout shift while loading | 0 on month at 1440 and 360, week at 1280, agenda at 768 |
| Sideways scroll | None at 360, 768, 820, 1280, 1366, 1440 and 1920 |
| Press areas at 360 | All 44 px or more. The title buttons are smaller, but their area is the whole line |
| Contrast, measured on the page | Lowest 5.03 (muted text on a hovered day of another month, light) |
| Motion | Only transform and opacity. A card called back half way turns round. With reduced motion only the opacity changes. After a key the style sheet switches movement off, which was not measured |
| Error, `Try again`, not found | Seen and used. The not found text was seen in the event panel |
| Screenshots looked at | Month, week and agenda, full, dense and empty, at 360, 768 or 820, 1280 to 1440 and 1920, both themes. Not every combination |

Not run: production build, Lighthouse, a screen reader, a real phone, Safari, Firefox, `npm run contrast` (no token changed).

## Unfinished
- **The browser tab crashes now and then. Cause not found.** In 5 of 14 journeys at 1440 and 1 of 7 at 360 the Chrome tab
  died, at different steps. Chrome's own code, logged twice, is `c0000005` (access violation). The keyboard run never met it.
  `2026-12-28-ui-account-screens.md` reports the same on `/signup`, `/check-email` and `/verify-email`, so it is probably not
  the calendar, but that is not proven. The last five runs at 1440 with a result had no crash, nor did 346 presses in a loop, and
  memory stayed level (JavaScript 20 to 60 MB). Next step: repeat the journeys on a production build, on a quiet machine,
  and in a second browser. Playwright's own Chromium does not match the installed package, so that comparison was not made.
- At 1280 the longest words in the week view fade out at the edge of their slip. The full title is on the day's card.

## What the next session must know
- **`<EventPanel />`** reads `?event=<id>` and loads its form when the browser is idle. Put it once on a page and open it with `openPanel({ event: id })`. It asks the page to refresh after a save, so the page behind it must read its data on the server.
- **After a save** the page is read again for the range in the address. Other ranges in the browser are marked as old: they are shown at once and asked for again. Requests that started before the save are cancelled, so an old answer never replaces a new one.
- **`MarkClass` and `DoneButton`** compare with what is saved when they undo. Give them live data, also in a panel that is closing. An old value there makes Undo send nothing.
- **The address:** changing the view is a step for Back. Changing the day or a filter replaces the step.
- **`Show the next 4 weeks`** moves the agenda on by 28 days. It does not add to the list.
- **Choosing a day of another month** turns the card to that month.
- **`ItemRow.tsx` was changed by another session** at 00:07 on 29 December, to pass the new `time` of `MarkClass`. The line used a
  name that did not exist, and the agenda showed its error page to every student with a class up to today. It is fixed, and
  the class panel passes `time` too. Whoever made that change should know that `tsc` finds this.
- **`tests/support/app.ts`** no longer loads the environment by itself, so scripts that import it outside the test runner fail.
- **Day frame:** it may only glide after the `load` event (`data-live`). Before that a late style sheet made it slide in from the first day.
- **Words that are not in COPY.md**, for the ux session to accept or change: `Edit` (title of the event panel); `Loading`; `We could not load this item.`; `All courses`, `All kinds`, `Course`, `Kind`; `{n} item(s)` in the names of days; `Previous month`, `Next month` and the same for `week` and `4 weeks`; `Calendar, {month year}` for screen readers; `to {time}` in the week; `Class` as the title when a linked class is not found.
- **Seen in files that are not mine:** at 360 px the date field of `EventForm` cuts off the last digit of the year beside its icon.
