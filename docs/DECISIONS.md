# DECISIONS

## 1. Principles

- No AI services anywhere. Anything "smart" is plain, deterministic code. Resend, for email, is the only paid outside service.
- Sign-in is by username, email and password only. No Google or other OAuth.
- Light and dark themes are equal.
- Easy for students to find their way. Simple means less clutter, not fewer features.
- Hosted on Vercel. For university students, starting with the UAE.

## 2. Decisions

Code and documents refer to these numbers, so they never change. Numbers that are missing were about how the work was organised.

| # | Decision | Reason |
|---|---|---|
| 4 | **No WebGL fluid layer**, so no flag, fallback or mount test for it | Not needed: the materials, the date stamp and plain CSS motion carry the design, without the cost in loading time and battery |
| 6 | The app is called Duestamp, at `duestamp.app`, held in one constant | It fits the date stamp in the design. No other app with the name was found on 2026-12-30; a trademark search was not made |
| 7 | Drizzle, not Prisma | Composite foreign keys, plain SQL migrations, small serverless bundle |
| 8 | No Framer Motion or GSAP | They write inline styles that the strict nonce CSP blocks in server HTML. Plain CSS and Web Animations are enough |
| 9 | New passwords are looked up in Have I Been Pwned, after our own bundled list | Free, no key, and it covers far more leaked passwords. It gets 5 characters of a hash, never the password. When it does not answer, sign-up goes on without it |
| 10 | No reminder emails: reminders appear in the app only | Resend's free plan sends 100 emails a day, and those are needed to confirm accounts and reset passwords |
| 11 | Signup with a taken username creates `name-NNNN` and says so by email | Saying "taken" on screen would reveal that a username exists |
| 12 | Sign in accepts username or email | Students forget usernames; the error stays identical |
| 13 | TypeScript 6 and ESLint 9, not the newest majors | The Next.js lint tooling does not support TypeScript 7 yet |
| 14 | Local services are real servers started from `scripts/`, not mocks inside the app | The app has one code path in every environment |
| 15 | Extra features: weekly timetable, mark as done, search and shortcuts, archive, calendar file | Each removes a daily chore without adding a screen |
| 16 | Vercel Schedules (beta), not Cron Jobs | Vercel calls Cron Jobs a legacy feature since November 2026, and a schedule of more than once a day fails to deploy on the free plan. The route and its secret stay the same, so going back is one edit in `vercel.json` |
| 17 | Confirming an email needs the link and the account's password | With the link alone, someone could sign up first with a student's address and have the student confirm an account that opens with the stranger's password |
| 18 | Fonts Besley and Libre Franklin, stored in the project | Open Font License; no request to a font service |
| 19 | A known-device cookie, and a sign-in limit per account | Limits by address alone let someone with many addresses keep guessing one password. A plain limit per account would let a stranger lock a student out |
| 20 | Emails to unconfirmed addresses stop at 90% of the day's and the month's emails | The rest is for confirmed students who forgot their password |
| 21 | Wrong sign-ins count, right ones give their slot back | The limits stay strict for guessing, and a class behind one campus address can still sign in |
| 22 | A course or item that does not exist, or belongs to someone else, is a normal page that says it was not found, with status 200 | The page starts to stream before the lookup ends, so the status is already sent. The words are the same in both cases. API routes answer 404 |
| 23 | "Show the next 4 weeks" in the agenda moves on, it does not add to the list | The list stays short and the address always says which weeks are shown |
| 24 | Escape in a panel is handled by the app, not by the browser's dialog | Chrome reports Escape twice from a date field, which closed the panel and left the page |
| 25 | One student per tab: requests name the student the page was made for, and other tabs start again after a sign in or out | On a shared computer an old tab must not show or change the records of whoever signs in next |
| 26 | A toast with an action has no timer | Nobody has to be quick to press `Undo` (WCAG 2.2.1). It goes when the student does something else |
| 27 | Browser tests use the installed Chrome through `playwright-core` | It was already in the project for the pictures. No browser to download, no new dependency |
| 28 | The starting value of a field does not change while the student is in it | A late answer from the server took away the selection, and "10" typed over "100" was saved as "5010" |
| 29 | 30 sign-ups an hour and 40 a day for each internet address | A campus often shares one address, but one person must not use up the 90 sign-up emails of a day. Confirming and resetting count only links or passwords that are wrong, or the 11th student of an hour could not confirm |
| 30 | Free plans only: Vercel, Supabase, Upstash, Resend. The app earns nothing | Vercel's free plan is for non-commercial use only. Ads, sales or a company behind it need a paid plan first |
| 31 | Supabase in Mumbai, not Neon | It is always on. Neon's free plan stops the database for the rest of the month after about 13 hours of use a day |
| 32 | An own backup command, encrypted, kept for 30 days | Supabase's free plan has no backups |
| 33 | Row level security on every table, without policies | Supabase puts a web API in front of the database. This keeps it empty even if someone turns it on |
| 34 | Students must be 13 or over; one line above the sign-up button says so, together with the terms | Under 13, UAE law asks for a parent's consent that can be proved. There is no way to do that here |
| 35 | The calendar file carries the reminders as alarms | The only way to alert a phone without a paid service or a new permission. Some apps, possibly Google Calendar, leave alarms out, so the button says so |

## 3. Still open

- The privacy page and the terms, checked by someone qualified, and which country's law applies.
- A trademark search for the name.
- No route to change an email address or a username.
