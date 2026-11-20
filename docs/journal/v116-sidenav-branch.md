# Journal: V116 — The branch on the sidenav's rows

[Index](../JOURNAL.md) · [Plan](../plan/v116-sidenav-branch.md)

## V116 — the branch on the sidenav's rows (2026-11-19, branch `feature/workspaces-refresh`)

Every two-line row in the sidenav shows its branch between its title and its state, in Geist
Mono, muted, cut with "…"; in Hive mode too, and on a starting card. Decision 1217 (replaces 876's
two lines).

**Learned**:
- **The starting card counts.** A start's card turns into its workspace's row once listed; drawn
  without the branch it was 18 px shorter, and the rows under it would jump as it was replaced.
- **Hive mode's choice was made for the person**: they answered only where the line goes. Both
  modes, so a workspace reads the same in either; the one-line rows stay one line.

**Verification**: `look.spec.ts`'s row test red first (no `.ws-row-branch`), then green: the
branch right under the title, right over the state, 18 px, mono, the row 70 px.
`hive-pacing.spec.ts` checks a Hive row's branch. `pnpm check` (4,377 tests), `pnpm build`,
`pnpm test:e2e`: 558 of 559 viewer and 32 nexus passed. The one was V114's
`hive-reviewer.spec.ts:44` again (it reads the senders before the reviewer's load), 3 of 3 alone;
an earlier run had `hive-pages.spec.ts`' arrival frames fail once, 3 of 3 alone. `hive-pages.spec.ts`'
sidenav test said "two lines a row" (876): it checks the branch and three lines now. Screenshots at 1x, dark and light, normal and Hive mode:
`docs/images/v116-sidenav-branch/`.

Not verified: the narrow window's drawer (the rail hides the line, as it hides the state).

Merged into main (2026-11-19).
