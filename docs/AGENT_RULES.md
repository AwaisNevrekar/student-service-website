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
