# Handoff: ui (account screens), 2026-12-28

## What changed

| File | Change |
|---|---|
| `app/(auth)/layout.tsx` and `signup`, `login`, `forgot-password`, `reset-password`, `verify-email`, `check-email` | The pages before sign in |
| `components/auth/Stage.tsx`, `auth.module.css` | The frame: a form card on the cloth cover, the date stamp beside it (above it on a phone), `useStrike()` for the moment of success |
| `components/auth/useForm.ts` | One form hook for these screens: errors, focus, offline and server failures |
| `components/auth/useLinkToken.ts` | Takes the token out of the address bar and keeps it in memory only |
| `components/auth/visit.ts`, `goOn.ts` | The email between sign up and `/check-email`; full page loads to a fixed list of places; the server redirect for a signed-in student |
| `components/auth/*Form.tsx`, `ForgotPassword`, `ResetPassword`, `VerifyEmail`, `CheckEmail`, `ResendLink`, `links`, `words` | The screens |
| `app/(app)/settings/**`, `components/settings/**` | Settings: reminders, calendar and classes, account, password, delete account |
| `app/(app)/welcome/**`, `components/welcome/**` | First-run setup in two or three steps, beside the student's library card |

No file of another session, no token and no dependency was changed.

## Contract changes requested or made

None made. Assumptions to confirm:

| Section | Point | Approved by master |
|---|---|---|
| COPY 2.1 | The hint "The password you chose when you signed up." is left out on `/verify-email`, because the line above the field says the same | no |
| NAVIGATION | The Account section of settings has the id `account`, which the list of ids does not name | no |
| SCREENS, settings | `UTC` was added to the time zones | no |
| SCREENS, welcome | Prefilled times: classes 09:00 to 10:00, due 23:59, exam 09:00. A course with only a name is deleted without a question | no |

## Verified

Against the shared dev server, with `playwright-core` and Chrome.

- **Full journey**, a new student each time, at 1440 light, 1440 dark, 360 light and 360 dark. The last run of each passed,
  except for one check at 1440 light: the script took `%40` in the name of a Next.js file for an email address. That check
  was corrected and passed in the three later runs.
  It covers sign up, two confirmation emails, cut-short, replaced and used links, wrong then right password, setup,
  settings after a reload, password change, sign out and in, reset, and deletion.
- The token is not in the address bar, history state or storage. No email, name, password or token was in a requested URL.
- Rate limit message on `/login` after 5 wrong tries. Offline message on `/signup`, with the text kept.
- Not confirmed yet: `/settings`, `/welcome`, `/login` and `/signup` lead to `/check-email`; sign out and delete work there.
- A failed save in settings brings the old value back (answer made up in the browser).
- Reduced motion: confirming still goes on (answer made up in the browser).
- Tab order and a visible focus outline on `/signup`, `/login`, `/settings`, `/welcome`.
- At 360: no target under 44 px and no sideways scroll on `/signup`, `/login`, `/forgot-password`, `/check-email`,
  `/settings`, `/welcome`.
- `/signup` does not scroll at 1024x700, 1440x753, 1366x768, 1280x800, 1440x860 and 1440x900.
- ESLint with no warnings and `tsc` with no errors in these folders.

## Unfinished

- **`/dashboard` answered 404** while this was tested: it is not built yet. The journey proves that students are sent to
  that address, not what they find there. `I have confirmed it` also leads there, as SCREENS 3 says, so the way back to
  `/check-email` depends on that page calling `requireUser()`.
- **Browser crashes, cause not found.** Headless Chrome reported a crashed page in three script runs, on `/signup`,
  `/check-email`, `/verify-email` and after the 404 on `/dashboard`. The same checks passed when repeated. 23 further
  opens in a loop had no crash, and memory stayed level at about 95 to 150 MB, like the landing page.
- `tsc` reports 8 errors outside these folders: `app/api/activities/export`, `app/api/auth/csrf`, `app/api/calendar/export`,
  `app/api/search`, `lib/auth/flows.ts`, `lib/http/rate-limit.ts` and two in `tests/http/platform.test.ts`.
- The setup is 74rem wide and the bar above it 60rem, so their edges do not line up. One of the two has to change.
- At 360 a long word in a course name breaks without a hyphen on the setup card ("Thermodynami cs").
- Not run: production build, Lighthouse, a screen reader, a real phone, Safari and Firefox, `npm run contrast` (no token
  changed).

## What the next session must know

- `components/shell/notifications.tsx` asks the server when the tab comes back into view. After an account is deleted that
  would send the student to `/login`, so `DeleteAccount.tsx` stops that event. A stop in the shell itself would be cleaner.
- `CardMark` goes last on a page, so that nothing moves when the mark lands on a phone.
- The delete dialog is one `Dialog` whose content changes. A second one that mounts open stayed hidden in development.
- `useForm` is separate from `components/forms/form.tsx` on purpose: passwords stay in the inputs, not in React state, and
  `method="post"` keeps an early press out of the address bar.
- Stopped runs left a few test students in the shared dev database: names of `u` or `x` and eight hex digits,
  `@example.com`.
