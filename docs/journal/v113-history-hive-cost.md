# Journal: V113 — A Hive workspace's total cost in History

[Index](../JOURNAL.md) · [Plan](../plan/v113-history-hive-cost.md)

## V113 — the cost kept at Clean up, shown on History's rows and cards (2026-11-19, branch `feature/history-hive-cost`)

A finished workspace with a Hive record now shows what it cost on its History row (where the
agent's name is on other rows) and in its card's facts: its writer's spend plus its reviews'
costs, at list prices, with each part in the tooltip. Clean up keeps the writer's spend in the
workspace record (`spent`), read from its transcripts before its sessions are removed; History
fills it in once for workspaces cleaned up before. Decisions 1197–1200.

**Learned**:
- **The transcripts go at the end of the month**: the 14 Hive workspaces here finished between
  2026-10-31 and 2026-11-02. Their writers' transcripts (13 of 14 still there, 1–10.6 MB each)
  go 30 days after their last change. The first History read after this lands keeps their
  spend; a read after about 2026-11-30 would find most of them gone.
- **Hive's record is the wrong place to keep it**: its runner writes the record whole from the
  copy it read, and its list holds finished workspaces still at a step it drives (5 of the 14:
  3 `writing`, 1 `checking`, 1 `landing`). A
  field written beside it could be lost. A finished workspace's own record is written by Clean
  up alone.
- **A sum with a transcript gone looks exact and is low**: `pacing.writer` sums the transcripts
  it can read, which suits a budget. For History a writer is known only when every transcript
  its thread names is still there; else Hive's last count; else not known.
- **`hive: true` is not who Hive drove**: `chore/check-timeout-comment` has a Hive record and no
  flag (it predates the flag). A Hive record of the branch decides.
- **An `unavailable` review made no model call**: Claude Code refuses to start without its
  sandbox, so its missing cost adds nothing. A `failed` one without a cost leaves the reviews'
  part not wholly known (none here).
- **The row has no room for a fourth fact at 1,440 px**: with the cost after the agent, a Hive
  row's branch was cut to `feature/…` or `c…`, and words in the card's facts cut its branch to
  `chore/…`. The cost took the agent's place on the row (the agent named in the tooltip), and the
  card shows the same figure, the words in the tooltip.

**Verification**: tests first, red for the right reason (the functions missing, then `spent`
undefined at Clean up); `pnpm check` (4,352 tests); `pnpm build`;
`pnpm test:e2e` (551 viewer and 32 nexus tests; a first full run failed
`workspaces.spec.ts:1197` once: the status bar showed "Its branch is gone" where it waits for
"Cleaned up …", a list read landing between Clean up's branch deletion and its record's write,
which V113 does not touch; 8 of 8 alone, then the whole suite again, passed); History's e2e with three Hive records (kept, filled in from a transcript, a
writer not known) and a normal one. On a copy of this checkout's records (223, 219 finished): the
first read filled in 14 records in 425 ms, once; later reads took 53–63 ms against `main`'s
46–56 ms. The 13 writers read equal their transcripts' newest `cost-state`. Screenshots of
History in both themes at 1,440 × 900, the branch's build and `main`'s on the same records.

Not verified: a real Clean up of a Hive workspace through the app (a unit test with a fake Claude
Code, and the e2e's Clean up of a normal workspace, cover it); a Codex Hive writer on real records
(none here).

Merged into main (2026-11-19).
