# CONTEXT_EXPORT

Source repo: `C:\Users\Lenovo\OneDrive\Documents\kage-study-planner` (read-only export, 2026-11-29).
All paths below are relative to that repo. Line numbers are from the files as read on that date.

## 0. Read this first: the old repo is not the product in MASTER_PROMPT.md

The export brief expected a Next.js student platform with auth, calendar, grades, attendance,
activities, dashboard, landing page and fluid. **None of that exists in this repo.**

| Expected | Found | Evidence |
|---|---|---|
| `package.json` | Absent | `ls package.json` fails; `git ls-files` lists no `package.json` |
| Node or TypeScript code | Absent | `git ls-files` lists only `.py`, `.css`, `.md`, assets and documents |
| Database, auth, sessions | Absent | No schema, migration or auth file in `git ls-files` |
| `.env` or `.env.example` | Absent | `ls .env*` fails |

The owner confirmed on 2026-11-29 that no other old project exists. Nothing from those modules is
inherited; the new product is built from MASTER_PROMPT.md alone.

## 1. What it was, what it became, what was built

| Question | Answer | Evidence |
|---|---|---|
| What it was | "Kage Study Planner", a university coursework project (DBT7286, CA5) | `README.md:1`, `README.md:13`; untracked local `CLAUDE.md:1` |
| What it does | Splits daily study hours between subjects by difficulty, with a 1.5x boost in the last 7 days before an exam | `planner/models.py:86-87`, `planner/models.py:109-121` |
| What it became | One Gradio screen with two tabs, "Planner" and "How it works" | `planner/app.py:308`, `planner/app.py:315`; commit `d411e86` |
| What was removed | A landing page server, 404 page and setup tool, added in commit `104373a`, deleted in `d411e86` | `git log --diff-filter=D`: `server.py`, `static/404.html`, `landing/manifest.json`, `tools/setup_landing.py` |
| Other deliverables | Requirements doc, test log, screenshots, report, slides, viva notes, Colab notebook | `docs/phase1/` to `docs/viva/`, `notebooks/Kage_Study_Planner.ipynb` |

## 2. Stack as installed

No `package.json`. Versions are from `requirements.txt` (pinned).

| Package | Version | Role |
|---|---|---|
| gradio | 6.32.0 | UI and web server |
| numpy | 2.5.5 | Hour allocation maths |
| pandas | 3.1.1 | Schedule table, totals, CSV |
| matplotlib | 3.11.2 | Chart |
| pytest | 9.2.0 | Tests |
| ruff | 0.17.6 | Lint |
| python-docx, python-pptx, nbformat, nbconvert, ipykernel, playwright, pillow | 1.2.0, 1.0.2, 5.11.1, 7.17.2, 7.4.0, 1.65.2, 13.0.0 | Document, notebook and screenshot tooling |

Python version: UNVERIFIED in this export. `README.md` (Required packages section) states 3.10 or newer.

## 3. Folder structure (top two levels plus key files)

```
.gitignore  README.md  pyproject.toml  requirements.txt  run_app.py
planner/    __init__.py  validation.py  models.py  formatting.py  charts.py  theme.py  app.py
tests/      test_validation.py  test_models.py  test_formatting.py  test_callbacks.py
tools/      make_docs.py  make_test_log.py  build_notebook.py  screenshots.py
static/     app.css  favicon.png  favicon.svg  fonts/  icons/
notebooks/  Kage_Study_Planner.ipynb
docs/       phase1/  phase2/  phase3/  report/  slides/  viva/
```

Untracked and git-ignored locally: `CLAUDE.md`, `.claude/`, `.venv/`, `.pytest_cache/`, `.ruff_cache/`.

## 4. How it ran and how tests ran

| Action | Command | Evidence |
|---|---|---|
| Run locally | `python run_app.py`, opens `http://127.0.0.1:7860` | `README.md:46`, `README.md:49`, `run_app.py:10` |
| Run in Colab | Open the notebook, Run all | `README.md:33-35` |
| Tests | `pytest -q` from the repo root | `README.md:95`, `pyproject.toml` (`pythonpath`, `testpaths`) |
| Test count | 53 `def test_` functions and 4 `parametrize` decorators across 4 files. `README.md:95` claims 63 tests | `grep -c "^def test_" tests/*.py` |
| Test result | UNVERIFIED in this export (tests were not re-run, to leave the repo untouched). `docs/phase2/test_log.md` records "12 of 12 cases passed" | `docs/phase2/test_log.md:5` |
| Lint | `ruff`, line length 100 | `pyproject.toml` |

## 5. Features requested in the export brief, module by module

| Module | Status | Where and how |
|---|---|---|
| Auth | NOT PRESENT | No accounts, passwords, sessions or cookies. `git grep` for `password`, `secret`, `token` matches only CSS "tokens" comments (`planner/theme.py:3`, `static/app.css:2`) |
| Calendar and reminders | NOT PRESENT | Nearest thing: a day-by-day study schedule built in memory (`planner/models.py:70-95`). No events, no reminders, no scheduled job, no email |
| Grades | NOT PRESENT | No grade code in any tracked file |
| Attendance | NOT PRESENT | No attendance code in any tracked file |
| Activities and export | NOT PRESENT | Only export is a CSV of the schedule (`planner/app.py:122-130`). No .docx export in the app itself |
| Dashboard | NOT PRESENT | Single screen only (`planner/app.py:301-318`) |
| Landing page | REMOVED | Existed only in commit `104373a` as a server for a third-party page kept in an untracked folder. Deleted in `d411e86` |
| Fluid | NOT PRESENT | No WebGL, shader or canvas code in any tracked file |
| Theming | PRESENT | CSS tokens in `static/app.css:4-58` (light in `:root`, dark in `.dark`). `planner/theme.py:14-104` maps Gradio theme settings to those tokens; `build_theme()` at `planner/theme.py:107` |

## 6. What actually exists in code

| File | What it does | Key lines |
|---|---|---|
| `planner/validation.py` | Every input check, one error type `PlanInputError(ValueError)`, fixed user-facing messages | class `:17`; `parse_hours :21`; `parse_date :47`; `parse_exam_date :70`; `clean_name :96`; limits `:10-14` |
| `planner/models.py` | `StudyPlan` holds hours per day, start date, subjects. `build_schedule()` loops over days and shares hours by weight. `SmartStudyPlan` overrides `weight()` | `:11`, `:70-95`, `:106-121` |
| `planner/formatting.py` | Formats hours, dates, the subjects table, the schedule table, the summary and status messages | `:11-101` |
| `planner/charts.py` | Matplotlib stacked chart, one stepped shape per subject, dashed exam markers | `draw_bars :45`, `plot_plan :124` |
| `planner/app.py` | Three Gradio callbacks and the screen. Errors return "no change" for every output except Status | `start_plan :133`, `add_subject :151`, `build_plan :172`, `build_demo :301`, `launch_options :321` |
| `planner/theme.py` | Gradio theme, CSS loader, icon and favicon paths | `:107-148` |
| `static/app.css` | Tokens, layout, tabs, tables, status box, motion | tokens `:4-58`; motion `:235-255` |
| `tools/` | Builds the Word documents, slides, test log, notebook and browser screenshots | `tools/make_docs.py`, `tools/make_test_log.py`, `tools/build_notebook.py`, `tools/screenshots.py` |
