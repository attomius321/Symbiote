# Journal: Fix — What a night of Hive mode ran into

[Index](../JOURNAL.md) · [Plan](../plan/fix-hive-night-problems.md)

## Fix — a night in Hive mode stops only for what needs a person (2026-12-31, branch `fix/hive-night-problems`, from `main`)

Alpha Ceph drove another project through a night of Hive mode and listed ten problems and four
mistakes of its own. The person: "i want you to loop it, and solve each one". One of them had been
solved earlier that day ([the reviewer's folder](fix-hive-review-in-place.md)). The plan has a row for
each.
Decisions 1358–1386 and 1390–1394. Two helpers built Alpha Ceph's tools and what the reviewer reaches,
each on a branch of its own that is merged into this one.

**Learned**:

- **A resume can come too soon.** Six finished turns of the night were in copies of their sessions,
  each started by a message of Hive's. On Claude Code 2.1.358 a resume 0 to 150 ms after `claude stop`
  starts a copy every time. From 200 ms to 1.3 s it woke the session 12 times out of 12. A copy has
  none of the start's options: no settings, so no hooks, so nothing it does is recorded. It said "Done"
  to nobody, with its work committed.
- **A copy can be given what it lacks.** A resume with a start's options starts a copy that has them.
  So a copy that comes all the same is ended, and one that is recorded takes its place.
- **The branch knows what the records do not.** Hive waited for a hook that would never run, with the
  commit there to be read.
- **More than a third of the failed checks were not the change's.** 8 of 22 failures on record were on
  a commit whose check passed later with nothing changed, within 3 to 8 minutes where the record says
  when. Each had gone to the agent as a problem of its code and had cost a round.
- **A message about a failure must leave a way out.** `hive.check` said "Fix it". An agent whose change
  was not the cause had nothing to do but change something. It is asked first now whether it is.
- **What a check leaves running is the next one's failure.** A server started with `&` also kept the
  check's output open: the command had ended, and the check waited until its 60 minutes ran out.
- **A review finds as long as it looks at everything.** 26 of 88 first reviews on record found
  something, and 32 of 52 later ones did too. In one workspace four reviews in a row found one mistake
  in four places: focus and messages out of sight on a low window.
- **What a review is asked to look at decides when the rounds end.** Four real reviews (Opus, high) of
  two small projects with planted defects, each the second review, after a fix, for $0.80 together:

  | What was wrong | Asked as before | Asked as now |
  |---|---|---|
  | The fix broke the first note; two older defects lose notes; small ones | 6 sent back, 2 of them small | 3 sent back, the ones that matter; 3 small ones named |
  | Only small ones: half an emoji where a title is cut, a `\r` at its end | 1 sent back, so one more round | Approved; 2 named |

- **What is left out must be said.** A small defect in a summary is as easy to miss as the findings that
  were once held back in silence. So it has a field of its own, in the record, on the page and in the
  approval.
- **A stop deleted what was open.** The last round's failure or findings were in the message that Hive
  was about to send, and the stop removed it. A new agent then got the brief alone.
- **A test can pass for the wrong reason.** The "killed" runner of a test lived on in its process and
  cleaned up after itself. With a runner that has no clean-up it failed, and then passed with the fix.
- **A watch that compares before and after misses what fell in between.** `wait` read the workspaces when
  it began. A stop from a minute earlier was there already, so it was no change, and no `wait` ever
  said it. What counts is what this conversation has been told, not what changed.
- **An agent's state is not the workspace's.** Hive stops a workspace whose agent is `ready`, like any
  agent between two turns. Alpha Ceph's tools gave the agent's state alone, so a stop looked like
  nothing. The night's first reviews held back 13 defects between them, and it reported them as
  passed.
- **A hook can keep a turn going without looking like an error.** From a Stop hook, `additionalContext`
  goes on with the turn. `decision: block` does too, but Claude Code shows it as a problem.
- **Git deletes a merged branch only when it is merged where git looks.** `git branch -d` asks the
  checkout's branch or the upstream, so it refuses work that landed in another one. Asking whether the
  tip is an ancestor there, then `git update-ref -d` with that tip, deletes it and never a newer one.
- **Hive's record outlives its workspace.** A new workspace of the same name would have read as landed.
- **A type check at the root can miss a package's errors.** `tsc -p tsconfig.json --noEmit` passed over
  errors in `packages/cli` that `pnpm typecheck` finds.
- **A layer passes no call on to a socket in it.** The file is there and nobody answers. Such a socket has
  to be bound over the layer (Linux 6.6).
- **Docker's daemon does not see a review's layer.** It mounts the workspace's real folder: what the
  review wrote is not there for a container, and what the container writes stays.
- **One failure proves nothing once a server is involved.** A real review's test failed in Symbiote's rerun
  because a container's port refused connections for five seconds. It counted as a proof. The same
  test then passed 16 times out of 16.
- **Claude Code's sandbox shares a temporary folder.** Every sandboxed command may write in
  `/tmp/claude-<uid>`, which is one folder for all sessions of a person. A review in a copy could
  delete another session's files there.

**Verification**:

- Tests first, red for the right reason, for each part, in the runner's tests with stand-ins for the
  agent, the reviewer and the merger.
- **On the real Claude Code** (2.1.358): what a message does so soon after a stop, 18 times. And
  Alpha Ceph's hook, built, over stand-in workspaces: the turn went on 0.1 s after its answer and
  called `wait`. A stop at 25.0 s had started its next turn at 26.5 s.
- **Real reviews**: the four of the table, and the two asked as now once more on the finished code, for
  $0.33 and with the same outcome. Three by Haiku for what the reviewer reaches. With `check` it found
  the planted mistake with a Redis of its own for each test, and removed all six containers. In a
  copy, the code before read and deleted a marker in the shared temporary folder; the new code did
  not see it.
- **Hive's records on this machine**: the counts of checks and reviews were taken twice, the same.
- **`pnpm check`**, with 5,582 unit tests, and `pnpm build` pass.
- **The browser tests** on Chromium 1260: the viewer's 729 and the nexus's 41. One failed. It still
  expected Hive to stop at once, where it now looks for two minutes. It is corrected, and passed with
  138 others on the final code: Hive's, Settings', History's, Nucleus's and Live's.
- **By eye**: the new rows of Settings and the list of small defects, dark and light, 1440 and 1100 px
  wide. The picture of that page in the reference is new; the old one said 3 rounds.

**Not verified**:

- A whole night with real agents on this build. The loop ran with the tests' stand-ins, and the real
  reviewer by itself.
- How many rounds the narrower later reviews save on a big screen. Two small projects say nothing of
  that; the next nights' records will.
- `symbiote view` with a real Claude Code as Alpha Ceph. That Claude Code moves a call to the background
  after two minutes is from its documentation.
- With `check`: a review by Opus of a large project with a database, a command that the reviewer leaves
  in the background, Podman, and a container that needs a GPU. Nor anything of this on a Mac.
- To Check's 14 browser tests: they need Chromium 1255, which this machine does not have.

Merged into main (2027-01-01).
