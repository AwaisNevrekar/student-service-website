# Handoff: security-reviewer, 2026-12-29

## What changed

| File | Change |
|---|---|
| `docs/security/AUDIT-SCREENS.md` | New. Audit of all pages, headers and browser code, both route tables with today's lines, recheck of `AUDIT.md`, 6 issues |
| `docs/handoffs/2026-12-29-security-reviewer-screens.md` | This note |

No source file was changed. Nothing is committed.

## Contract changes requested or made

| Section | Change | Approved by master (yes/no) |
|---|---|---|
| 5, auth design | Tabs tell each other about sign-out and sign-in through a `BroadcastChannel`, and load again (S1) | no |
| 6, rate limits | Say that pages are limited by address in Vercel's firewall, not by the app (S2) | no |
| 10, headers | `images: { unoptimized: true }`, so `/_next/image` answers 404 (S5) | no |

## Verified

- Read: every page, layout and error page, `proxy.ts`, `next.config.ts`, `lib/http`, `lib/auth`, `lib/client`, `lib/data`, and the components that take
  input, open links, keep something in the browser or send a request. The other components and the landing page were searched for raw HTML,
  links, storage and requests, not read line by line.
- Ran on the production build on port 3190, with throwaway students: every page as five kinds of visitor, ids of another student, odd addresses, all headers, 24
  pages in Chrome for policy violations, sign out with Back and with two tabs, link tokens, a form without scripts, single timed requests.
- gitleaks over 21 commits: no leaks. `npm audit --omit=dev`: 0 vulnerabilities. No server name or source map in `.next/static`.
- H1 to H3 and M1 to M5 of `AUDIT.md`: fixed, each one opened in the code. H3 was also timed again.
- Not run: the test suites, and any load test.

## Unfinished

- Nothing is fixed. S1 and S4 belong to ui, S2 and S3 to ui and backend, S5 to backend, the firewall words in `docs/DEPLOYMENT.md` to the master.
- After the fixes, check S1 to S5 again and update the status in `AUDIT-SCREENS.md`.
- Section 6 of the report lists what could not be checked: Vercel, Safari and Firefox, CI, the real accounts.

## What the next session must know

- Do S1 first. It is the only way found in which two students' data can mix.
- S2 and an error in the calendar have the same cause: an event that started more than 400 days ago is missing from the calendar now.
- `.dev/tmp/sec-session.mjs` shows S1, `.dev/tmp/sec-cost.mjs` S2. Both need new students first: run `.dev/tmp/sec-users.ts`, and `.dev/tmp/sec-clean.ts` afterwards.
- My throwaway students are deleted, by id. One more may be left from a run that broke off when the server restarted (made about 11:47 on 2026-12-29, name `t` and ten
  letters or digits, no courses). It could not be told apart from the test students of other sessions, so it was left alone.
- The demo students were not changed.
