# V116 — The branch on the sidenav's rows

[Index](../PLAN.md) · [Journal](../journal/v116-sidenav-branch.md)

**Status:** merged into `main` on 2026-11-19; built (2026-11-19), on branch `feature/workspaces-refresh` (the workspace's, from
`main` at `c7b4b55`, after V115).

**Problem** (asked: "Can you put the branch name in the workspace card from the sidenav?", then
"Between the title and status"). Since V93 (decision 876) a row is two lines, its title and its
state; the branch is only in the row's tip, so finding a workspace by its branch takes a hover per
row.

**Goal**: every two-line row shows its branch between its title and its state, in both modes.
Nothing else on the row moves; the one-line rows (Done today, Hive's Landed today) and the folded
rail stay as they are.

## Viewer

- `.ws-row-branch`: a line of its own in the row's grid (columns 2 to the end), Geist Mono
  (`--mono`) at the caption size on the state's 18 px line, `--muted`, one line cut with "…".
- Drawn by `WorkspaceRowItem` (`shell/SidenavRow.tsx`), Hive's `HiveRow` (`shell/HiveSidenav.tsx`,
  not a landed row) and the starting card (`StartingCard` in `shell/Sidenav.tsx`): the row a start
  becomes is as tall as its starting card, so the rows under it do not jump when it is listed.
- Not when folded; hidden on the narrow rail, as the state's line is.
- The tip keeps the kind and the branch; the screen reader's words are the tip's, unchanged.

## Verification

1. **e2e, red before**: `look.spec.ts`'s row test: the branch whole, mono, 18 px, cut with "…",
   right under the title and right over the state; the row 70 px (6 + 21 + 18 + 18 + 7; 52 before).
   `hive-pacing.spec.ts`: a Hive row's branch.
2. `pnpm check`, `pnpm build`, `pnpm test:e2e`.
3. Screenshots at 1x, dark and light, normal and Hive mode, a long branch, a hovered row.

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1217 | The branch on a sidenav row? (replaces 876's two lines) | **A line of its own between the title and the state, mono and muted, cut with "…"; both modes and the starting card; not on one-line rows or the rail** | The person's words; mono as Git's names; 18 px more a row, nothing else moves |

## As built (V116)

As planned. **Results**: a row is 70 px (52 before), so a 900 px window shows about a quarter fewer
rows. A 58-character branch shows its first 41 characters and "…" in the 400 px sidenav.
