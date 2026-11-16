# Journal: Fix — Alpha Ceph knows the issue queue; Hive switches only while Nucleus is at rest

[Index](../JOURNAL.md) · [Plan](../plan/fix-alpha-ceph-follows-hive.md)

## Fix — the queue in Alpha Ceph's text, a guard on queued issues, the switch refused while busy (2026-11-16, branch `fix/alpha-ceph-follows-hive`)

Asked: Alpha Ceph's Hive text said nothing about the issue queue starting work. Also, a Hive
switch made while Nucleus was busy was skipped and never tried again.

**Learned**:
- **HV13 never told Alpha Ceph.** `hive.nucleus` last changed in NU10d. Since HV13b, the queue
  classifies labelled issues and starts them one at a time. To Alpha Ceph, those workspaces came
  from nowhere.
- **The duplicate start is a cross-process race, not an in-process one.** Inside one view, the
  queue and `start_from_issue` share one starter. Its one-at-a-time set and the open-workspace check
  hold. But the queue runs only in the view holding the Hive runner's lock. Alpha Ceph's bridge
  calls the view in the view record, the last one started. With two views, two starters can both
  pass the open-workspace check. Even inside one view, an agent's start skipped the queue's order,
  `atOnce` and HV5's gate. The guard reads the issue's events, as every process does.
- **A queue start had no mark.** The queue's start and the person's **Start in Hive** both recorded
  no `via`. The record's issue now says `queue: true`.
- **The day-long wait was a lapsed ask.** `nucleusFollows` counted every ask by Nucleus, including
  lapsed ones, which stay in `asks()` for 24 hours for a late yes. A late yes is done by Symbiote,
  not the conversation. Now only an unanswered ask, or one being done, counts.
- **The person chose refusal over a deferred switch.** Hive cannot turn on with a workspace in
  normal mode (772), so only Nucleus's conversation crosses the switch. Refusing while it is busy,
  both ways, leaves nothing waiting in memory. The first plan's deferred retry would have been
  lost when its view closed.
- **A second view is not left behind.** There is one conversation per repository, and the view
  that switches renews it. The conversation's busy state comes from Claude Code, which any view
  reads. A Confirm held by the other view is inside a running turn, so it reads as `working`.
  Decision 686's note remains for a switch written from elsewhere. The e2e reproduces one by
  writing `hive.json`.
- **A switch right after a switch raced the reset.** The full e2e suite caught it in
  `orchestrator.spec.ts`: Hive off, then on again at once. The first reset still held the page's
  "Nucleus is being asked" lock, so the second switch was refused as "Nucleus is answering". When
  it went through instead, it found no conversation mid-reset and left the new one under the wrong
  name. On `main`, the second reset was skipped silently. Now a switch waits for the reset still
  under way (`following`) before it checks.
- **Decision numbers collided.** V112a (`feature/v112a-live-wires`) holds 1145–1151 in its index
  row and its worktree. Its branch on origin had only 1145. The numbers planned here, 1145–1148,
  became 1152–1155 when rechecked before the docs commit.

**Verified**:
- Failing first, then passing:
  - `prompts.test.ts` and `nucleus.test.ts`: the text with the watch on and off, a project's own
    text.
  - `issue-start.test.ts`: 6 cases.
  - `server.test.ts`: 9 cases in the 750/1152 block, one a switch right after a switch.
  - `mcp.test.ts`: `overview` and rows.
  - `hive-switch.test.ts`: the words and the readiness item.
- The MCP tools snapshot changed only in the two descriptions this fix rewrote.
- e2e: `alpha-ceph.spec.ts` was rewritten for 1152. It passes with `hive`, `hive-pages`,
  `hive-loop`, `settings`, `nucleus` and `orchestrator`.
- Screenshots of both questions with a busy Nucleus, dark and light, kept out of the repository.
- `pnpm build` passes.
- `pnpm check`: 4,129 of 4,131 tests passed. The 2 failures were 5-second timeouts in
  `merges.test.ts` and `angular.test.ts`, code this fix does not touch. The load average was 13,
  with other workspaces running. Alone, both files pass (119 tests).
- The whole e2e suite, last run: 513 of 514 passed. The failure was `settings.spec.ts:1005`, the
  permission mode on the Start page, code this fix does not touch. It passed 3 of 3 alone, and in
  the run before.
- The full run before the reset race was fixed failed only `orchestrator.spec.ts:214`: that race.

**Not verified**: a real Alpha Ceph run with the label watch on. The text is checked by tests, not
by watching Claude Code act on it.

Merged into main (2026-11-16).
