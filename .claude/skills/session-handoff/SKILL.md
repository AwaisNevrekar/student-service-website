---
name: session-handoff
description: Use at the start of every session to load the shared contract, and at the end of every session to write the handoff note. Applies to the master, ux, ui, backend, security-reviewer and qa sessions.
---

# Session handoff

Source: `MASTER_PROMPT.md` Part 2 F.

## At the start of a session

Read, in this order:

1. `CLAUDE.md`
2. `MASTER_PROMPT.md`
3. `docs/CONTRACT.md`
4. `docs/DECISIONS.md`
5. The newest file in `docs/handoffs/`, and the newest one written by your own role
6. The files you are about to change

Then state in one short paragraph: your role, the files you own, and the task. If the contract
is missing something you need, ask the master before writing code.

## During the session

- Read a file before editing it. Never assume a function, route, column or token exists.
- Do not invent an endpoint, field, token or env var. It must be in `docs/CONTRACT.md` first.
- Do not edit files owned by another role without master approval.
- If something is unknown, write UNKNOWN and ask the master.
- If requirements conflict or are unsafe, stop and report it with the smallest fix.

## At the end of a session

Write `docs/handoffs/YYYY-MM-DD-<role>-<short-topic>.md` with exactly these sections:

```
# Handoff: <role>, <date>

## What changed
| File | Change |

## Contract changes requested or made
| Section | Change | Approved by master (yes/no) |

## Verified
What was run and the real result (tests, audit, Lighthouse). Write "not run" where it was not.

## Unfinished
What is incomplete and why.

## What the next session must know
Risks, assumptions, open questions for the master or the owner.
```

## Rules

- One note per session, even if nothing was finished.
- Report only what was actually run and observed.
- The master reviews each note against `MASTER_PROMPT.md` Parts 1 and 2 before accepting the work, and reports conflicts between sessions to the owner.
