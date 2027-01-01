# Fix — What the night's fixes left open

[Index](../PLAN.md) · [Journal](../journal/fix-hive-night-gaps.md)

**Status:** merged into `main` on 2027-01-01; built 2027-01-01, on branch `fix/hive-night-gaps` (from `main` at `dce08206`).

**Problem** (the person: "Can you check one more time that everything is covered (tests, lint..etc)").
[A night of Hive mode](fix-hive-night-problems.md) had ten problems, solved the day before. A check of
each fix, by taking it out and running the tests, found them all in place, and four gaps:

| # | The gap | What it does |
|---|---|---|
| 1 | In a workspace's last round a failed check still stops Hive at once | The machine's fault ends the work, as it did in the night. In an earlier round the agent can say that its change is not the cause, and Hive waits and tries again (1365). The third landing has the same gap (1368) |
| 2 | One test makes others fail at random | A new test's socket vanished while To Check's tests started their sandbox. 7 of 10 runs side by side failed, and 2 of 4 runs of all unit tests |
| 3 | Five lines of the fixes are held by no test | They work, and nothing would say so if they stopped. One keeps the review of a workspace from an issue, which anybody may write, away from the network |
| 4 | GitHub skips 28 unit tests | 14 need a browser, and 14 the layer that the reviewer works through. Those 14 asked Symbiote's own code whether a layer can be laid, so a fault in it would have skipped them and failed none |

**Goal**: a fault of the machine's stops no workspace at its first try, whichever round it falls in.
The tests fail for what is broken, and for nothing else. A change that is at fault in its last round
still stops, 10 minutes later than before.

## The last round, and the third landing (gap 1)

- **The same commit gets one more try, after 10 minutes.** Where the writer can be asked, a first
  failure goes to it, and only the second waits. In the last round nobody is asked, so the first
  waits. A pass goes on. A failure stops Hive, as it did, with the latest failure as what is open.
- **Once, not the whole ladder** of 10, 20 and 40 minutes. What passed later on record did so within 3
  to 8 minutes. A change that is at fault would otherwise hold its stop for over an hour.
- **Not another round for the writer.** It would be one more than the project's `hive.rounds`.
- **A failure that the writer was asked about** in the round before goes the long way, as before.
- **The wait ends early** with the person's message, a new commit, or more rounds in the settings. With
  more rounds the check runs at once, and a failure goes to the writer.
- **A landing's check is alike**: with both merges of the start branch asked for, the commit lands once
  more, 10 minutes later. A conflict, or a branch that moved, stops it at once as before.
- **The stop says what happened**: "the check failed in round 5 of 5, and once more after a wait". It
  said "the check failed 5 times", also where four of the rounds were a review's.
- **The pages**: "Paused: npm test failed, it runs again at 14:15". It said "fails with nothing
  changed", which is not so of a new commit. Of a stop after the last round they said "Each failure went
  back to the writer". The last one never did, so they say "Each earlier failure" now.

## The sandbox and its tests (gaps 2 and 4)

- **The test's socket** is in a folder of `/run/user` now. Every sandbox hides that one whole. A socket
  elsewhere is covered one by one, and bubblewrap starts nothing where one is gone by then.
- **The same could happen to a review in a copy.** The list of sockets was made once, as the review
  began. A program that ended while it ran would have kept every later test of the reviewer's from
  starting, each then "not proven". The list is made for each run now, as in the layer.
- **Whether a layer can be laid is asked of the machine**, by a command of the tests' own.
- **On GitHub one of the two Ubuntu jobs has a browser before its unit tests**, and lets a program in
  bubblewrap mount. The other stays as Ubuntu is, and tests the copy.

## Verification

1. **Tests first**, red for the right reason, on a clock that the test moves. They hold the wait, a pass
   and a failure after it, what ends it early, and the third landing.
2. **Each new line taken out**, one at a time: a test must notice. The same for the five lines of gap 3.
3. **The random failure**: To Check's tests with the reviewer's folder's over and over beside them.
4. `pnpm check`, `pnpm build`, the browser tests, and GitHub's three jobs on the branch.

**Known limits**

| Limit | What happens |
|---|---|
| A fault of the machine's that lasts over 10 minutes in the last round | Hive stops, and says that it tried once more after a wait |
| A change that is at fault in its last round | Its stop comes 10 minutes and one check later |
| A program that ends in the moment a sandbox starts, its socket outside `/tmp` and `/run` | That one run does not start, as before. The list and the start are some milliseconds apart |
| A machine without `/run/user/<id>` | The tests use `/var/tmp` there, and can still get in each other's way |
| A message to a workspace that its landings stopped | Its rounds start again, but its count of landings does not (769), as before. The next landing that fails stops it again, at most one wait later |

**Decisions** (1405–1406, free on `main` and every branch on 2027-01-01):

| # | Question | Decision | Why |
|---|---|---|---|
| 1405 | What of a check that fails where nobody is left to ask: in the last round, or on the landing after the last merge? (extends 1365 and 1368; narrows 1358's and 769's stop at once) | **The same commit is tried once more, 10 minutes later; a pass goes on, a failure stops Hive as before, and the stop says both** | It may be the machine's, as in any other round. What passed later on record did so within 3 to 8 minutes |
| 1406 | Where do GitHub's tests have a browser and a layer? | **In the Ubuntu job of Node 24, before the unit tests. Node 22's stays as Ubuntu is** | 28 tests ran nowhere but here. A person's Ubuntu refuses the layer too, so the copy must be tested there as well |

## As built

- **That no merge was left to ask for is kept in the record's count** (`merges`), not worked out from its
  runs. The count ends at the third, since the person's message does not clear it.
- **Two browser tests stopped a workspace by a failed check in its only round.** They would wait 10
  minutes now. They leave a file uncommitted instead, which still stops Hive at once.
- **Ubuntu 26.04, GitHub's system, has a profile for bubblewrap in AppArmor**, under which what runs in
  it may not mount. The switch for user namespaces does not lift that, so the job removes the profile.

**Results**

| | Before | Now |
|---|---|---|
| A check that fails in the last round, its cause gone 10 minutes later | Hive stops | The workspace goes on |
| Lines taken out that a test notices: of the 10 new ones | | 10 |
| The same, of the five that no test held | 0 | 5 |
| The layer's mount option made wrong | 14 tests skip, none fails | 5 of the 7 tried fail |
| To Check's tests beside the reviewer's folder's | 7 of 10 runs failed | None, in one run with the other 14 times over beside it |
| Unit tests that GitHub skips, Node 24 | 28 | 0 |
| The same, Node 22 | 28 | 28: there the copy is tested |
