# CONTRACT_DRAFT

**DRAFT. Not a source of truth. To be redesigned by the master session.**
It records what the old repo (`kage-study-planner`) implemented. Most sections are empty because
the old repo is a Python and Gradio study planner, not the product in MASTER_PROMPT.md.
See `CONTEXT_EXPORT.md` section 0. Nothing here was invented to fill a gap.

## 1. Data model as implemented

No database, no tables, no migrations, no ORM. State lives in memory only.

| Object | Field | Type | Notes | Evidence |
|---|---|---|---|---|
| `StudyPlan` | `hours_per_day` | float | 0 < h <= 16 | `planner/models.py:14-22`, `planner/validation.py:10` |
| `StudyPlan` | `start_date` | date | Blank input means today | `planner/validation.py:60-67` |
| `StudyPlan` | `subjects` | list of dict | Max 12 | `planner/validation.py:12`, `:127` |
| subject dict | `name` | str | Trimmed, max 40 chars, unique ignoring case and spaces | `planner/validation.py:88-111` |
| subject dict | `exam_date` | date | After start date, within 365 days | `planner/validation.py:70-85` |
| subject dict | `difficulty` | int | 1 to 5 | `planner/validation.py:114-124` |

Relations: none. Ownership scoping: none. One plan per browser session held in `gr.State`
(`planner/app.py:304-305`). There are no users and no user ID.

## 2. API surface as implemented

No authored HTTP routes or server actions. Three Gradio callbacks only.

| Action | Method | Auth | Validation location | Rate limit | Ownership check |
|---|---|---|---|---|---|
| `start_plan(hours_text, start_text)` `planner/app.py:133` | Gradio event | None | `planner/validation.py` via `SmartStudyPlan.__init__` | None | None |
| `add_subject(plan, name, exam_text, difficulty)` `planner/app.py:151` | Gradio event | None | `planner/validation.py` via `StudyPlan.add_subject` | None | None |
| `build_plan(plan)` `planner/app.py:172` | Gradio event | None | `planner/validation.py` (`require_plan`, `require_subjects`) | None | None |

## 3. Design tokens as implemented (`static/app.css:4-58`)

| Token | Light | Dark |
|---|---|---|
| `--paper` | `#f6f2ea` | `#121110` |
| `--paper-2` | `#ece6da` | `#1b1917` |
| `--ink` | `#16130f` | `#f1ece3` |
| `--ink-2` | `#5a544b` | `#a9a296` |
| `--line` | `#d9d1c3` | `#2d2a26` |
| `--accent` | `#e0231c` | same (not overridden) |
| `--accent-ink` | `#ffffff` | same (not overridden) |
| `--danger-bg` | `#fbe9e7` | `#3a1714` |

| Group | Values |
|---|---|
| Font | `"Onest", ui-sans-serif, sans-serif` |
| Type scale | sm 14px; body `clamp(16px, 0.3vw + 15px, 17px)`; lg 21px; h2 `clamp(22px, 2vw + 14px, 28px)`; h1 `clamp(32px, 4vw + 16px, 46px)` |
| Line height, tracking | body 1.55; headings -0.012em |
| Weights | body 400; head 400; strong 600 |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64 px (`--s1` to `--s8`) |
| Radius | one value, 10px (`--r`) |
| Shadows | none (set to `none` in `planner/theme.py`) |
| Motion | ease `cubic-bezier(.2, .7, .2, 1)`; fast 140ms; normal 240ms; loading shimmer 1.6s (`static/app.css:244`) |
| Reduced motion | All animation sits inside `@media (prefers-reduced-motion: no-preference)` (`static/app.css:235`) |
| Breakpoint | 819px (`static/app.css:93`) |

Contrast in dark mode: UNVERIFIED (no recorded measurement in the repo).

## 4. Auth and session design as implemented

NOT IMPLEMENTED. No hashing, tokens, cookies, expiry, CSRF handling, reset or verification flow
exists in the old repo. Design it from MASTER_PROMPT.md Part 1, Security requirements.

## 5. Formulas

| Formula requested | Status |
|---|---|
| Weighted grade | NOT IMPLEMENTED in the old repo |
| "What do I need" calculator | NOT IMPLEMENTED in the old repo |
| Attendance "can still miss" | NOT IMPLEMENTED in the old repo |
| Reminder scheduling and idempotency | NOT IMPLEMENTED in the old repo |

These must be specified fresh by the master and backend sessions. Do not treat any formula as
inherited.

The only reusable logic that does exist is the study-time allocation, quoted exactly:

```python
# planner/models.py:86-87  (inside the loop over study days)
weights = np.array([self.weight(subject, today) for subject in active])
hours = self.hours_per_day * weights / weights.sum()

# planner/models.py:118-121  (SmartStudyPlan.weight; URGENT_DAYS = 7, BOOST = 1.5)
days_until_exam = (subject["exam_date"] - day).days
if days_until_exam <= self.URGENT_DAYS:
    return subject["difficulty"] * self.BOOST
return float(subject["difficulty"])
```

- Study days run from the start date to the day before the latest exam (`planner/models.py:68`).
- A subject is active on a day only if its exam date is after that day (`planner/models.py:50-60`).
- Invariant: each day's hours sum to `hours_per_day`. Totals are column sums rounded to 2 dp (`planner/models.py:103`).

## 6. Environment variables

| Scope | Names | Evidence |
|---|---|---|
| Server-only | None | `grep` for `os.environ`, `getenv`, `process.env` in `planner/`, `tests/`, `tools/`, `run_app.py` returned nothing |
| Public | None | Same search |

No `.env` or `.env.example` exists. Names for the new project are UNKNOWN and must be defined in
`docs/CONTRACT.md` by the master session.
