# Journal: Fix — The status bar stays one line high

[Index](../JOURNAL.md)

## Fix — a transition's notice is one short line (2026-11-15, branch `fix/bottom-bar-fix`)

Asked: the person's screenshot showed the status bar 11 lines high, about a fifth of the window.
A workspace had started waiting on a permission, and the bar's notice said
"… waits for you: Permission to run cat > $CLAUDE_JOB_DIR/tmp/gen.mjs <<'EOF' …": the whole
script the agent wanted to write, about 2 KB.

**Learned**:
- **The notice took the ask whole.** `transitionNotice` (`workspaces/transitions.ts`) builds
  "<name> waits for you: <ask>" from `next.blocked`, and for a Bash permission that is
  `Permission to run <command>` (`askedFor`), every line of the command included. The file's
  own header already said "one line in the status bar"; nothing held it to that.
- **The wrap is meant, the length was not.** `.statusbar-notice` wraps on purpose, so a notice
  that says what to do (trust a folder, Copy the prompt) keeps its link. Cutting the bar's height
  in CSS would have hidden those links: the text is cut where it is made instead.
- **Every transition can be long.** A failure says the agent's error, a Codex wait what the
  agent reported. The cut applies to every notice `transitionNotice` makes, not only permissions.

**Fixed**: `transitionNotice` says the first line of what it would say, spaces folded, cut at
`NOTICE_LENGTH` (120 characters, "…" included); "(and 2 more)" stays after it. The full ask
stays on the workspace's page (the notice's Open) and in its card's tip, which read
`next.blocked` unchanged. No CSS changed.

**Verification**: tests first. A unit test in `test/transitions.test.ts` (a 60-line heredoc
permission, and a 600-character failure) failed on `main`'s code with the whole command in the
text. An e2e in `e2e/workspaces.spec.ts` on a real `symbiote view` with the fake agent sends the
same kind of permission and checks the bar's height is unchanged; run against the reverted
source, it failed with 62 lines in the bar. `pnpm check` (287 files, 4,036 tests), `pnpm build`,
`pnpm test:e2e`: 507 of 508 passed; the one failure, `issues-start.spec.ts:216` (a click that
timed out under the full run's load, in a spec this fix does not touch), passed 3 of 3 alone.
Screenshots of the bar at 1440 × 900, 1x, dark and light: one line, the notice cut after
"<<'EOF'…", Open beside it.

Merged into main (2026-11-15).
