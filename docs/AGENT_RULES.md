# Rules for every subagent

Read first: `docs/CONTRACT.md` in full, then the parts of `MASTER_PROMPT.md` your brief names. UI work
also reads `design skill awais nevrekar/SKILL.md` in full.

1. **Stay in your files.** Your brief lists what you own. Other agents are editing the same folder at
   the same time. Need a change elsewhere? Say so in your final report; do not make it.
2. **Do not invent** routes, fields, tokens or env vars. If the contract is wrong or silent, take the
   smallest sensible option, and list it in your report under "Contract questions".
3. **Read before editing.** Check real exports and library types in `node_modules` instead of relying
   on memory. Next.js 16, React 19, Zod 4, Tailwind 4 and Vitest 5 differ from older versions.
4. **No git commands that change anything.** The orchestrator commits and pushes.
5. **No new dependencies.** Ask in your report.
6. **Secrets.** Never read or print `~/.claude/settings.json`, `.env.local` or any credential. The
   repository is public: no personal details, no real keys, in code, docs or tests.
7. **A hook asks for facts before the first shell command and before each new file.** Answer it
   truthfully (who uses the file, no duplicate exists, what data it touches, the instruction you are
   following), then repeat the call. Never disable or work around it.
8. **Shared machine, 8 cores and limited memory.** One heavy command at a time. Keep checks to about a
   minute; run independent quick ones together. Use the ports in contract section 9. Stop only the
   processes you started. Never delete files you did not create.
9. **No TODOs, mock security, placeholder text or invented facts.**
10. **Report what you ran and saw.** Write "not run" where that is true.

Finish with a handoff note, `docs/handoffs/2026-12-28-<role>-<topic>.md`, in the format of
`.claude/skills/session-handoff/SKILL.md`. Your final message: at most 25 lines, covering files, checks
with real results, contract questions, and what is unfinished.

## Extra rules for API agents

- Read `docs/handoffs/2026-12-28-platform-foundation.md` and `2026-12-28-logic-pure-functions.md` in full. Build
  every handler with `route()`. Contract sections 14 and 15 are binding.
- Layers: `lib/schemas/<area>.ts` (strict Zod, no server imports, so forms can share it), `lib/data/<area>.ts` (starts
  with `import "server-only"`; every function takes `userId` first and every query filters by it), then a thin
  `app/api/**/route.ts`. Screens call the same `lib/data` functions, so return plain, typed objects with numbers
  as numbers.
- Another student's record answers 404, the same as a missing one. Row limits are checked inside the transaction
  that inserts, with the user row locked, so parallel requests cannot pass them.
- Tests go in `tests/http/<area>.test.ts` and use `tests/support/app.ts`. For **every** route prove: no session is 401,
  unverified is 403, student A cannot read, list, change or delete student B's record (check the database, not only
  the status), B still can, unknown fields are refused, a missing CSRF token is 403. Then the feature itself.
- Run them against the shared dev server: `TEST_TARGET=dev npx vitest run --project http tests/http/<area>.test.ts`.
  `npm run services` is already running; leave it. If port 3000 does not answer, start `npm run dev` in the
  background and leave it running. Do not run `npm run build`: four agents share the folder.
