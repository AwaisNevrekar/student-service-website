# START HERE

For the owner. Follow in order.

## Before you trust this kit

1. Read `docs/REUSE_ASSESSMENT.md` and `docs/LESSONS_AND_PITFALLS.md`.
2. Spot-check three or four claims against the old code before relying on them. Suggested checks:
   - `planner/models.py` lines 86 to 87 hold the allocation formula quoted in `docs/CONTRACT_DRAFT.md`.
   - `static/app.css` lines 4 to 58 hold the token values in `docs/CONTRACT_DRAFT.md`.
   - The old repo has no `package.json` and no auth code.
   - `static/fonts/OFL.txt` exists next to `Onest.ttf`.
3. Know the main limit: the old project was a Python study planner. It had no auth, database,
   calendar, grades, attendance, activity log, dashboard or fluid. `docs/CONTRACT_DRAFT.md` is
   therefore mostly empty, and the grade, attendance and reminder formulas must be designed new.
   You confirmed on 2026-11-29 that no other old project exists, so nothing is inherited.

## Set up

1. Create a new, empty repository.
2. Copy everything in this folder into the repository root, including the hidden `.claude` folder.
3. Decide the app name, or leave `[APP NAME]` and tell the master it is undecided.
4. Do not copy any `.env` file from anywhere. Secrets are created fresh.

## Run the sessions

1. Start the **master** session first. Paste the master brief from `docs/SESSION_BRIEFS.md`.
   It must read `CLAUDE.md`, `MASTER_PROMPT.md` and everything in `docs/` before doing anything.
2. Let the master fill `docs/CONTRACT.md` and confirm the commands and folders in `CLAUDE.md`.
3. Run **ux**, then **ui** and **backend**, each with its brief.
4. Run **security-reviewer** and **qa** on the result.
5. Return to **master** to review, resolve conflicts and report to you.

Each session ends with a handoff note in `docs/handoffs/`. Read the latest one before starting the next session.

## Decisions still waiting on you

| Decision | Status |
|---|---|
| App name (Pace or Notch shortlisted) | Open. Domain, trademark and app store availability unchecked |
| Production domain and email sending domain | UNKNOWN |
| Drizzle or Prisma | Master proposes, you confirm |
| Whether to keep the study-time split from the old planner as a feature | Open |
| Monthly cap for Resend | UNKNOWN |

## Rules that never change

- `MASTER_PROMPT.md` Part 1 is never edited or shortened. Additions go in Part 2 only.
- No AI APIs or AI keys anywhere in the product.
- No session invents a route, field or token that is not in `docs/CONTRACT.md`.
