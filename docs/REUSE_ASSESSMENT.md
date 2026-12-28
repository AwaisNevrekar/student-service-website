# REUSE_ASSESSMENT

Source: `kage-study-planner` (Python, Gradio). Target: Next.js, TypeScript, Postgres (MASTER_PROMPT.md).
The languages differ, so almost no code can be reused as is. Verdicts are strict.

| # | Module or file group | Verdict | Reason | Evidence |
|---|---|---|---|---|
| 1 | `planner/validation.py` | REWRITE | Sound pattern (one module, one error type, fixed messages) but Python; rebuild as strict Zod schemas | `planner/validation.py:17-151`; 20 test functions in `tests/test_validation.py` |
| 2 | `planner/models.py` | REWRITE | Study-time allocation is not in the spec; port only if the master adopts it as a Part 2 C feature | `planner/models.py:70-121`; 13 test functions in `tests/test_models.py` |
| 3 | `planner/formatting.py` | DISCARD | Pandas and Gradio specific formatting | `planner/formatting.py:33-87` |
| 4 | `planner/charts.py` | DISCARD | Server-rendered Matplotlib image; alt text is generic | `planner/charts.py:124-141`; commit `e993ef1` message |
| 5 | `planner/app.py` | DISCARD | Gradio UI with no auth, no ownership, no rate limiting | `planner/app.py:133-198`, `:301-333` |
| 6 | `planner/theme.py` | DISCARD | Maps Gradio settings only; loads a font from Google at runtime | `planner/theme.py:14-104`, `:113` |
| 7 | `static/app.css` | REWRITE | Token values are a usable starting input; selectors target Gradio internals with `!important`; dark contrast unverified | `static/app.css:4-58`, `:93`, `:221`, `:274`, `:280` |
| 8 | `static/fonts/` (Onest) | REUSE | Self-contained font file with its licence; satisfies "no third-party network calls" if self-hosted | `static/fonts/Onest.ttf`, `static/fonts/OFL.txt` |
| 9 | `static/icons/` (Lucide SVG) | DISCARD | Six hand-copied icons; install the icon package in the new stack instead | `static/icons/LICENSE.txt` |
| 10 | `static/favicon.*` | DISCARD | Old brand mark; app name is undecided | `static/favicon.svg` |
| 11 | `tests/` | REWRITE | Good boundary-case style, but pytest and coupled to Gradio update shapes; no auth or ownership tests exist | `tests/test_callbacks.py` (indexes `outputs[...]["value"]`) |
| 12 | `tools/screenshots.py` | REWRITE | Useful idea (browser run, no horizontal scroll at 390, 768, 1280, 1440 px); Python Playwright and Gradio selectors | `tools/screenshots.py` |
| 13 | `tools/make_docs.py`, `tools/make_test_log.py`, `tools/build_notebook.py` | DISCARD | University deliverable generators | `tools/` |
| 14 | `docs/` | DISCARD | Coursework documents, report, slides, viva notes | `docs/phase1/` to `docs/viva/` |
| 15 | `notebooks/` | DISCARD | Colab copy of the old app | `notebooks/Kage_Study_Planner.ipynb` |
| 16 | `README.md` | DISCARD | Describes the old app | `README.md:1` |
| 17 | `requirements.txt`, `pyproject.toml` | DISCARD | Python toolchain | `requirements.txt`, `pyproject.toml` |
| 18 | `run_app.py` | DISCARD | Gradio launcher | `run_app.py:10` |
| 19 | `.gitignore` | REWRITE | Python entries; has no `.env*` rule, which the new spec requires | `.gitignore` |
| 20 | Removed landing layer (git history only) | DISCARD | Served a third-party page; deleted on purpose | commits `104373a`, `d411e86` |
| 21 | Local `CLAUDE.md` and `.claude/skills/kage-study-ui/` (untracked) | DISCARD | University brief; contradicts the decisions in `DECISIONS.md` | `CLAUDE.md:1` |

## Totals

| Verdict | Count |
|---|---|
| REUSE | 1 |
| REWRITE | 6 |
| DISCARD | 14 |

Nothing security-related can be reused, because none exists in the old repo.
