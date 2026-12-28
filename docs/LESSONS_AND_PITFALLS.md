# LESSONS_AND_PITFALLS

Source: `kage-study-planner`. Claims cite files there. UNVERIFIED means not checked in this export.

## 1. Biggest pitfall: wrong baseline

The old repo is a Python and Gradio study planner. It contains none of the product in
MASTER_PROMPT.md. Any session that assumes existing auth, schema, routes or fluid code is wrong.
Evidence: `git ls-files` (no `package.json`, no schema, no auth files).

## 2. Known bugs, TODOs, FIXMEs

| Item | Finding | Evidence |
|---|---|---|
| TODO, FIXME, XXX, HACK markers | None | `grep` over `planner/`, `tests/`, `tools/`, `run_app.py`, `static/app.css`, `README.md` returned nothing |
| Temp files never cleaned | Each build writes a CSV into a new temp folder that is never deleted | `planner/app.py:127-129` |
| Data loss on refresh | The plan lives only in `gr.State`; nothing is persisted | `planner/app.py:304-305` |
| Generic chart alt text | Recorded as a known gap | commit `e993ef1` message |
| Brittle CSS | Layout fixes override framework internals with `!important` and repeated media queries | `static/app.css:93`, `:221`, `:274`, `:280` |
| Stale instructions | Untracked local `CLAUDE.md` still describes a landing page and a university rubric that the code no longer matches | `CLAUDE.md:1`; commit `d411e86` |

## 3. Tests

| Item | Finding | Evidence |
|---|---|---|
| Failing tests | UNVERIFIED (not re-run in this export) | none |
| Recorded result | "12 of 12 cases passed" | `docs/phase2/test_log.md:5` |
| Count mismatch to watch | 53 `def test_` functions plus 4 parametrize decorators; README says 63 | `tests/*.py`, `README.md:95` |
| Missing tests | No auth, ownership, rate limit, token or CSRF tests, because those features do not exist | `tests/` |
| Coupling | Callback tests index framework update dicts | `tests/test_callbacks.py` |

## 4. Security gaps against MASTER_PROMPT.md Part 1

| Requirement | Old repo | Evidence |
|---|---|---|
| Authentication (argon2id, sessions, cookies, tokens) | Absent | no auth code in `git ls-files` |
| Authorization and ownership scoping | Absent; no users | `planner/app.py:304-305` |
| Strict server-side schemas | Partial idea only: Python checks, no schema library | `planner/validation.py` |
| Rate limiting | Absent | `planner/app.py` |
| CSRF protection | Not configured by the project; framework default UNVERIFIED | `planner/app.py:321-333` |
| Security headers, CSP, HSTS, CORS | Not configured by the project | `run_app.py`, `planner/app.py` |
| Secrets handling, `.env.example`, gitleaks | Absent; `.gitignore` has no `.env*` rule | `.gitignore` |
| Structured security logging | Only `logger.exception` on unexpected errors | `planner/app.py:145`, `:165`, `:190` |
| Third-party network calls | Font fetched from Google Fonts at runtime | `planner/theme.py:113` |
| Public exposure | Notebook launches with a public share link (`share=True`) | `tools/build_notebook.py` (LAUNCH constant) |
| Output escaping | Subject names go into Markdown; relies on the framework sanitiser, UNVERIFIED | `planner/formatting.py:70-86` |

Committed secrets: a pattern search of the tracked tree and of `git log -p --all` for API key,
secret key and private key patterns found no matches. This was a grep, not gitleaks, so treat it
as UNVERIFIED for completeness. No `.env` files exist.

## 5. Performance

| Item | Finding | Evidence |
|---|---|---|
| Fluid or WebGL slowness | None in code. The old repo has no fluid or WebGL code, so it holds no evidence about why fluid was slow | `git ls-files` |
| Chart drawing | Drawing one shape per subject replaced thousands of separate bars because the latter was slow for year-long plans | comment in `planner/charts.py:45-68` |
| Table building | Loops over plain lists because per-cell DataFrame access was slow | comment in `planner/formatting.py:51-67` |
| Timing check | A test requires the largest plan (12 subjects, 365 days) to build in under 0.3 s, best of three | `tests/test_callbacks.py` |
| Lighthouse scores | none recorded | none |
| Frame-time numbers | none recorded | none |

## 6. Dependency audit

None recorded. No `npm audit` or `pip-audit` output exists in the repo, and none was run in this
export (installing tools was not allowed).

## 7. Conflicts with the spec

| Conflict | Detail |
|---|---|
| Stack | Old: Python, Gradio. New default: Next.js, TypeScript, Postgres |
| Purpose | Old: study-time split for coursework. New: deadlines, grades, attendance, activities |
| Fonts | Old loads Onest from Google at runtime; new spec forbids third-party calls for the fluid layer and requires a strict CSP |
| Palette | Old tokens are warm paper, ink and one vermilion accent; the owner now wants light, airy and calm in both modes, so the values need review, not copying |
| History | A landing page was added then removed within one day (commits `104373a`, `d411e86`); do not look for it in the working tree |

## 8. Lessons worth carrying over

- Keep validation in one place with exact, user-facing messages (`planner/validation.py`).
- On error, change nothing except the message (`planner/app.py:101-103`, `:142-143`).
- Check real pages in a browser at several widths and assert no horizontal scroll (`tools/screenshots.py`).
- Generate reported numbers from running code, never by hand (`tools/make_test_log.py`).
