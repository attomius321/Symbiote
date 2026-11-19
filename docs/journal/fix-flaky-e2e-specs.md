# Journal: Fix — the flaky e2e specs that failed merge checks

[Index](../JOURNAL.md)

## Fix — seven product races, four in the tests and a clock, each reproduced first (2026-11-18, branch `fix/flaky-e2e-specs`)

AR3 counted 21 failed merge checks of 73 since 4 November, at least 11 of the 13 sent to an agent
not the branch's ([AR3](../plan/ar3-optimize-symbiote.md), "What fails and repeats"). Each spec it
named was run 30 times alone (`--repeat-each 30`, 4 workers) and 20 times with 8 workers beside
`main`'s whole viewer suite run again and again (load average 15–29 on 32 cores), on `main`
(`bd1f7c4`, built from `git archive`) and on this branch.

**Learned**:
- **`settings.spec.ts:1006` (now 1098), the permission mode: a product race, 5 of 30 alone on
  `main`.** After a start, the next Start page showed the started form's "Accept edits". The Start
  page saved the draft's kind only when it was taken down. The spec typed an address right after
  the start: the page was never taken down, or its request was cut, and the server kept the whole
  form. A person who reloads just after a start sees the same. The kind is now saved as the start
  succeeds.
- **A page's own requests go with it.** A reload or a closed window cancels a save on its way, and
  a save waiting for another is never sent. `ui/saves.ts` now holds one value's saves (the review's
  marks and drafts, the Start page's draft). It sends them one at a time in the order made, and
  only the newest when several wait. On `pagehide` it sends the newest unanswered value with
  `keepalive` (60 KB at most, Chromium's limit for all of them) and drops the one on its way. The
  server takes each state's and the draft's requests one at a time, in the order they came
  (`turns()` in `server-http.ts`). A write reads its body after it came, so a reloaded page could
  read its drafts before the write its old page had sent.
- **`pr.spec.ts:24` (now 27): the harness, 19 of 30 on `main` at load 19.** It failed in AR3's
  fresh build 4 of 4, and here in that build 1 of 3. The trace showed one save for two comments:
  the second was still on its 0 ms timer at the reload. The page sends it on `pagehide`, and
  `symbiote pr` refused it for want of the page key. The harness gives the key as Playwright's
  `extraHTTPHeaders`, which reach a live page's requests, not one sent as the page goes. A page
  Symbiote opens keeps its key in storage. `keepPageKey(page)` (`e2e/page-key.ts`) does that for
  `pr.spec`, `settings.spec` and `start.spec`.
- **`settings.spec.ts:771` (now 774), the advisor page: two product races.** It passed 30 of 30
  alone and 20 of 20 under load on `main`. Its known failure ("advisor.claude.effort still in the
  config after Home") came two ways:
  - The Effort was drawn anew when its model's save was answered (`key` on the model), and the
    focus went with the old one. A key pressed then reached nothing. It keeps its element now.
  - With that fixed, it failed 1 of 20 under load: the Effort took the level from whichever answer
    came first. The model's answer, read before the Home's save, put "medium" back, and the page
    saved it again ("asks at medium" in the failure's snapshot). On another model the level shown
    is the person's now; the server's only on the first read.
- **`orchestrator.spec.ts:214`: a product race, not reproduced by repeats.** It passed 90 of 90 alone
  and 20 of 20 under load. AR3's failed merge check kept its page in the merger's worktree
  (`<cache>/worktrees/<repo>/merge/packages/viewer/test-results/`). It said: "Asked because: Not
  from Alpha Ceph's own process: Nucleus has no conversation". The spec turns Hive off and on.
  Each switch is answered, then renews Nucleus's conversation: its record is removed, and a new one
  is written once `claude --bg` returns. Alpha Ceph's call came in between and waited for a
  Confirm until the 120 s timeout. The proof now waits for the renewal under way, as the switch
  already did ([fix-alpha-ceph-follows-hive](fix-alpha-ceph-follows-hive.md)).
- **`hive-pacing.spec.ts:129`: the clock, fixed on 4 November.** The page rightly says "goes on
  tomorrow at 00:14" when the fake usage window ends after midnight. `02487a82` made the three
  patterns accept it; branches started before it still failed in the evening. With the local time
  moved by `TZ` (Etc zones, the browser's and Node's both):

  | The spec | 23:xx | 00:xx | 12:xx |
  |---|---|---|---|
  | Without `02487a82` | 5 of 20 failed, all line 129 | 20 of 20 | 20 of 20 |
  | `main`'s | 20 of 20 | 20 of 20 | 20 of 20 |

  Started at 23:59:35 local, so that both of its pauses end after midnight while the tests run:
  `main`'s first two tests 8 of 8 (4 each). The spec is right as it is; not changed here.
- **`issues-start.spec.ts:216` (now 218): a test race, 1 of 30 alone and 4 of 20 under load on
  `main`.** The card shows the workspace once its record is written, before its writer's
  `claude --bg` has run (by design, [fix-e2e-flakes](fix-e2e-flakes.md)). The spec read the fake's
  calls once. It now waits for the start, as at line 146, which had the same race. With that
  fixed, the same test failed 1 of 140 at load 46: it closes the issue on the forge "after the
  page read it" and clicks Start, but a later read of `/api/issues/1` came first, and the page
  rightly took Start away (its snapshot says "Issue #1 is closed"). The page's reads of #1 say
  open until the click, which is the case the test means.
- **The issues specs' teardown removed the repository while `symbiote view` still wrote in it.** In
  the final repeats they failed 5 times in about 350, each in `stop()`: ENOTEMPTY. `stop()` sent
  SIGINT and removed the folder at once, while the view, with Hive on, stopped Hive's checks and
  closed. `stopped()` (`serveCommits`) waits for the process to exit, then removes it. Not caught
  again in 560 more runs, so what was written is not known.
- **`issues-queue.spec.ts`: not reproduced.** 120 of 120 alone, 80 of 80 under load on `main`.
  AR3's records do not name the line that failed, and the merger's worktree keeps only its last
  run.
- **`terminal-view.spec.ts:165` (now 162): not reproduced.** 30 of 30 alone, 20 of 20 under load
  on `main`. `d2a998e5` fixed its count on 3 November (the agent's attach counted once its pane is
  drawn). The four fix journals that call it a known flake are of that day.
- **Found here: `shell.spec.ts:140`, the sidenav's keys, a product race.** It failed in one of two
  runs of `main`'s whole suite under load, never in 30 repeats of itself. After Enter opened a
  workspace, the spec clicked the page and pressed `g`, and the page stayed. The agent's terminal
  focused itself at the end of its opening, however late, and took the key. It now takes the focus
  only if no click or key of the person's came while it opened.
- **Found here: `live-run.spec.ts:47`, a test race, 10 of 30 on `main` under load (13 of 30 on
  the branch before its fix).** It failed the second full run. It turned Hive off as soon as the
  canvas showed "Check failed", before the failure was sent to the writer (a probe: no message
  sent at the switch in 9 of 9 runs), and on again before Hive had recorded the writer it
  stopped. A check under way when Hive goes off runs again once it is on, so the writer got one
  message in all, not the two the test counts. It now waits for the first message and the
  recorded stop, as `hive-loop.spec.ts` does: 30 of 30 under load (load average 37).
- **What the merge check has that a spec's repeats lack:** the whole suite (544 tests) on its
  default workers beside other workspaces' checks. Two of the races above showed only there
  (`shell.spec.ts:140`) or once in 20 at 8 workers (`settings.spec.ts:774`). A failed check's
  page snapshot stays in the merger's worktree until its next check: read it first.
- **`page.route` cannot hold a request a page sends as it goes:** Playwright drops it. The
  unload paths are tested in `test/store.test.ts` with a fake `fetch`, and in e2e with the save
  still on its timer at the reload (the summary's 300 ms).

**Verification**: tests first, each red on `main`'s code for the reason above:
- unit: `store.test.ts` (5: a save on its way and one waiting, sent kept alive on `pagehide`; too
  large to outlive the page), `server.test.ts` (a read after a slow write answers once it is
  written, for `/api/state` and the draft; a dropped write holds up nothing);
- e2e: `start.spec.ts` (the start's own draft save answered late), `pr.spec.ts` (a summary typed
  just before a reload), `settings.spec.ts` (the Effort keeps the focus when its model's save is
  answered; and the level just picked when an older answer comes after), `orchestrator.spec.ts`
  (a call while Nucleus follows Hive), `terminal-view.spec.ts` (a click while the terminal opens).

After, on this branch:

Passed of run: alone, 30 repeats on 4 workers; under load, 20 on 8 workers beside `main`'s
whole suite (load average up to 52 at the end, other workspaces included).

| Spec (line now) | `main`, alone | `main`, under load | Branch, alone | Branch, under load |
|---|---|---|---|---|
| `settings.spec.ts:1006` (1098) | 25 of 30 | not run | 30 of 30 | 20 of 20 |
| `settings.spec.ts:771` (774) | 30 of 30 | 20 of 20 | 30 of 30 | 20 of 20 |
| `orchestrator.spec.ts:214` | 90 of 90 (its 3 tests) | 20 of 20 | 30 of 30 | 20 of 20 |
| `hive-pacing.spec.ts:129` (its test, 110) | 30 of 30 | not run | 30 of 30 | 20 of 20 |
| `issues-start.spec.ts` | 209 of 210 (216: 29 of 30) | 76 of 80 (216: 16 of 20) | the two specs 210 of 210 | the two specs 140 of 140 |
| `issues-queue.spec.ts` | 120 of 120 | 80 of 80 | (with issues-start) | (with issues-start) |
| `pr.spec.ts:24` (27) | 11 of 30 (load 19) | not run | 30 of 30 | 20 of 20 |
| `terminal-view.spec.ts:165` (162) | 30 of 30 | 20 of 20 | 30 of 30 | 20 of 20 |
| `shell.spec.ts:140` | 30 of 30; 1 of 2 whole suites failed it | | 30 of 30 | 20 of 20 |
| `live-run.spec.ts:47` (54) | 20 of 20 | 20 of 30 | 20 of 20 (before its fix) | 30 of 30 |
| The six new e2e tests | | | 30 of 30 each | 20 of 20 each |

The issues rows: alone after their teardown fix, under load after the closed-issue test's too.
Before them the repeats failed 5 times in 350 (ENOTEMPTY) and once in 140 (Start taken away).

On the final state, twice: `pnpm check` (4,338 unit tests), `pnpm build`, and `pnpm test:e2e`
in full (the viewer's 546 and the nexus's 32), 3.5 and 3.4 min, load average 4–8. An earlier full
run before `live-run.spec.ts`'s fix failed that test once (above).
