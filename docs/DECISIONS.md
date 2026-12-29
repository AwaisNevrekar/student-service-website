# DECISIONS

## 1. Decisions visible in the old repo (`kage-study-planner`)

No rationale is added beyond what the code or commit message states.

| # | Decision | Status | Evidence |
|---|---|---|---|
| 1 | All input checks live in one module and raise one error type | evidenced in code | `planner/validation.py:1-5`, `:17` |
| 2 | The time-boost rule is a subclass overriding one method | evidenced in code | `planner/models.py:106-121` |
| 3 | On a validation error, every output except the status message is left unchanged | evidenced in code | `planner/app.py:101-103`, `:142-143`, `:162-163` |
| 4 | Unexpected errors are logged and shown as one generic message | evidenced in code | `planner/app.py:144-146`, `:189-191` |
| 5 | Colours, type, spacing and motion are CSS variables; the framework theme points at them | evidenced in code | `static/app.css:4-42`, `planner/theme.py:13-14` |
| 6 | Dark mode re-values the same tokens under a `.dark` class | evidenced in code | `static/app.css:44-54` |
| 7 | Animation only runs when the user has not asked for reduced motion | evidenced in code | `static/app.css:235` |
| 8 | The chart draws one shape per subject for speed | evidenced in code | comment in `planner/charts.py:45-68` |
| 9 | The framework footer links are hidden | evidenced in code | `planner/app.py:332` |
| 10 | Dependency versions are pinned | evidenced in code | `requirements.txt:1` |
| 11 | The screen was reduced to two tabs and the landing page, its server and 404 page were removed | evidenced in code | commit `d411e86` message and deleted files |
| 12 | The old app deliberately had no accounts | inferred | no auth code exists; `README.md` says no account is needed |

## 2. Decisions made in conversation (not in the code)

- This is now a real production product, not a university project. Ignore all university briefs, rubrics and guidelines.
- The previous build is being scrapped. A new project starts in a fresh repo.
- No AI APIs, no AI keys, no LLM services anywhere in the product. Anything "smart" must be deterministic code. Resend (email) is the only paid external service unless the owner says otherwise.
- Auth is username, email and password only. No Google or any OAuth.
- Both light and dark mode are required. The design should feel light, airy, simple and calm, not dark-only.
- Fluid is wanted, but scoped and performance-gated: scroll-driven, desktop pointer splats, fully idle when nothing moves, never on frequently used screens. The earlier "no fluid" rule is superseded.
- The UI should take inspiration from dubaifutureweek.com without copying layout, assets or copy: scroll transitions and cursor-reactive movement.
- The whole product must be simple and easy for students to navigate. Simple means less clutter, not fewer features.
- The original specification (Part 1 of the master prompt) must never be edited or shortened. Additions go in Part 2 only.
- The owner wants the AI to make placement, layout and feature-addition decisions itself, and to list its main decisions at the end.
- Multiple Claude sessions are to be used (master, UX, UI, backend, security reviewer, QA) to reduce hallucination, coordinated through shared files.
- The app name is undecided. Shortlisted: Pace, Notch. Domain, trademark and app store availability are unchecked.
- Deployment target is Vercel. Target audience is university students, starting with the UAE.

## 3. Decisions log for the new project

Decided on 2026-12-28 by the master unless marked "owner". Every one can be reversed by the owner.

| # | Decision | Reason |
|---|---|---|
| 1 | UI follows `design skill awais nevrekar/SKILL.md` (owner) | Named by the owner as the standard for UI |
| 2 | Work is split across subagents under one orchestrator (owner) | To reduce hallucination |
| 3 | Commit and push to GitHub after every step (owner) | Repository is public, so staged files are scanned first |
| 4 | **No WebGL fluid layer**, so no flag, fallback or mount test for it | MASTER_PROMPT Part 2 A lets the master decide where fluid earns its cost. The owner's newer skill records it was built once and removed, and sets "none by default". Conflict reported to the owner |
| 5 | "Calm" gives way to bold and tactile; "less clutter" stays | Section 13 of the skill records this as the owner's later word |
| 6 | Working name Notch, held in one constant | Name is still open; domain and trademark unchecked |
| 7 | Drizzle, not Prisma | Composite foreign keys, plain SQL migrations, small serverless bundle |
| 8 | No Framer Motion or GSAP | They write inline styles that the strict nonce CSP blocks in server HTML; the skill's recipes are plain CSS and Web Animations |
| 9 | Breached-password check is a bundled list, not the Have I Been Pwned service | Part 2 E: no external API without the owner's yes. HIBP is free and covers far more passwords; adding it is the owner's call |
| 10 | Reminder emails stop at 80% of the monthly cap | Keeps verification and reset emails working |
| 11 | Signup with a taken username creates `name-NNNN` and says so by email | Saying "taken" on screen would reveal that a username exists |
| 12 | Sign in accepts username or email | Students forget usernames; the error stays identical |
| 13 | TypeScript 6 and ESLint 9, not the newest majors | The Next.js lint tooling does not support TypeScript 7 yet |
| 14 | Local services are real servers started from `scripts/`, not mocks inside the app | The app has one code path in every environment |
| 15 | Extra features: weekly timetable, mark as done, search and shortcuts, archive, calendar file | Each removes a daily chore without adding a screen |
| 16 | Vercel Schedules (beta), not Cron Jobs | Vercel calls Cron Jobs a legacy feature since November 2026, and a schedule of more than once a day fails to deploy on the free plan. The route and its secret stay the same, so going back is one edit in `vercel.json` |
| 17 | Confirming an email needs the link and the account's password | With the link alone, someone could sign up first with a student's address and have the student confirm an account that opens with the stranger's password |
| 18 | Fonts Besley and Libre Franklin, stored in the project | Open Font License; no request to a font service |
| 19 | A known-device cookie, and a sign-in limit per account | Limits by address alone let someone with many addresses keep guessing one password. A plain limit per account would let a stranger lock a student out |
| 20 | Emails to unconfirmed addresses have their own 40% of the monthly cap; one student gets at most 10 reminder emails an hour and 30 a day | Otherwise one person could use up everyone's emails (audit H1, H2) |
| 21 | Wrong sign-ins count, right ones give their slot back | The limits of Part 1 stay, and a class behind one campus address can still sign in |
| 22 | A course or item that does not exist, or belongs to someone else, is a normal page that says it was not found, with status 200 | The page starts to stream before the lookup ends, so the status is already sent. The words are the same in both cases. API routes answer 404 |
| 23 | "Show the next 4 weeks" in the agenda moves on, it does not add to the list | The list stays short and the address always says which weeks are shown |
| 24 | Escape in a panel is handled by the app, not by the browser's dialog | Chrome reports Escape twice from a date field, which closed the panel and left the page |
| 25 | One student per tab: requests name the student the page was made for, and other tabs start again after a sign in or out | On a shared computer an old tab must not show or change the records of whoever signs in next (screens audit S1) |
| 26 | A toast with an action has no timer | Nobody has to be quick to press `Undo` (WCAG 2.2.1). It goes when the student does something else |
| 27 | Browser tests use the installed Chrome through `playwright-core` | It was already in the project for the pictures. No browser to download, no new dependency |
| 28 | The starting value of a field does not change while the student is in it | A late answer from the server took away the selection, and "10" typed over "100" was saved as "5010" |
| 29 | 30 sign-ups an hour for each internet address, not the 5 of Part 1 (owner, 2026-12-29) | A campus often shares one address. Confirming and resetting count only links or passwords that are wrong, or the 11th student of an hour could not confirm |

### Open for the owner

- App name, production domain, email sending domain, monthly email cap.
- Reminders run every 15 minutes, the most often Vercel's free plan allows, and can come up to half an hour late there.
  A paid plan can run them every 5 minutes. The free plan is for personal, non-commercial use only: check that it fits.
- Whether to allow the Have I Been Pwned check (decision 9).
- Sign-ups per day for each internet address: 30, our own limit against using up the emails (audit H2). With 30 an hour allowed, a
  campus can use the whole day in its first hour. A higher number suits a campus better and lets one person use up the emails
  for new accounts sooner. It is one number in `lib/http/rate-limit.ts`.
- Terms of service and the legal text of the privacy page.
