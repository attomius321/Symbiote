# Journal: Fix — What the night's fixes left open

[Index](../JOURNAL.md) · [Plan](../plan/fix-hive-night-gaps.md)

## Fix — a failed check gets its second try in the last round too, and four gaps in the tests (2027-01-01, branch `fix/hive-night-gaps`, from `main`)

The person asked whether all that [a night of Hive mode](fix-hive-night-problems.md) had shown was
covered. To see that, 55 parts of the fixes were taken out, one at a time, and so was each place where
they pass a setting on. All the fixes worked. But one case was not solved, no test held five of the
lines, one new test made others fail at random, and GitHub skipped 28 tests. Decisions 1405–1406.

**Learned**:

- **A rule for a repeated case misses the case that cannot repeat.** The waits of 1365 begin with the
  second failure of a commit, because the agent is asked after the first. In the last round nobody is
  asked, so the first failure was the end. The third landing had the same hole, found only while the
  first was being closed.
- **A test can skip for the fault that it should find.** The layer's tests asked Symbiote's code
  whether a layer can be laid. With a wrong mount option in that code, 14 of them would have skipped
  and none failed. Asked of the machine, 5 of 7 fail.
- **A test can pass on words from another place.** One looked for the check's output in a new agent's
  prompt. The check was `echo "no such table"; false`, and the prompt's brief quotes the command.
- **A faked age is seen by every program of the machine.** The sandbox covers only sockets that are
  some seconds old, since a young one may be gone as it starts. A test dated its socket back to be
  covered, in a folder that the other tests' sandboxes see too.
- **Nothing in bubblewrap skips a cover whose target is gone.** `--ro-bind-try` skips a source that is
  missing. Bubblewrap names its first process (`--info-fd`) before it fails, so that name is no sign
  that a program started.
- **A number kept for one reader reaches the others.** The count of landings is stored for the new wait,
  and the text for the agent prints it. After a message from the person it said "time 4" of 2.
- **A rule used in a new place has to be read on the pages too.** "Fails with nothing changed" became
  untrue in the last round. "Each failure went back to the writer" had never been true of the last one.

**Verification**:

- Eight tests for the last round and the third landing. Six failed on the code as it was. The other two
  hold what stays: the person's message ends the wait, and a failure that the agent was asked about
  takes the longer waits. (The commit says seven, all red before. That was a miscount.)
- A ninth test for the count of landings, found in a last reread of the code. It failed before its fix.
- Ten new lines were taken out, one at a time, and the five that nothing had held. The layer's mount
  option was made wrong. The tests notice all 16.
- `pnpm check` passes on the final code: 5,721 unit tests, and 14 skipped. Those are To Check's browser
  tests, which need the Chromium that this machine lacks. `pnpm build` passes.
- The browser tests, on Chromium 1260, since this machine lacks the 1255 they ask for: the
  viewer's 731 and the projects window's 41 pass. The wording changed after that, and 112 that show it,
  or the desktop app, ran on the final one.
- On GitHub, at `2fe9b24a`, the Node 24 job ran all 5,734 unit tests and skipped none, in 424 s (336 s
  before). The Node 22 job ran 5,706 and skipped 28, as it is meant to.
- On GitHub the unit tests passed in all three jobs, at `7343832c` and at `3042e2d8`. In each of those two
  runs one browser test failed, another one each time. This branch has no part in either (below).

**Found, not fixed here**: two browser tests that fail at random. [A fix of the same
day](fix-random-browser-tests.md) mends both, and found the cause of the second.

- **The viewer's `look.spec.ts`, "a background picked as the page is left is on the next page"**, on `main`
  too. [The fix of 23 December](fix-look-kept-on-leave.md) left a case open. The pick and the next page are
  two requests of the same moment, and the page can reach the server first. On two cores it did for 16 of
  150 picks, by 0.3 to 52 ms. Just those 16 pages showed the background before. An order kept in the server
  cannot help there. The pick itself is always kept.
- **The projects window's `look.spec.ts`, "a look chosen in a Symbiote is the window’s…"**, once on GitHub.
  Its checks passed, then its clean-up, which stops four servers, used up the 60 s. The cause is not known.
  No clean-up hung here in 180 runs of the test, 131 of them on one core. Two of those 131 failed another
  way: under that load the window had dropped a tab's page. Both kinds of server were also stopped 1,285
  times at a random moment of a page's load, and the slowest took 362 ms. None of the rules changed on this
  branch ran in that test.

Not verified: a night with real agents. It is not known either how often a fault of the machine's falls in
a last round. Of the 13 failed checks on record here two did, both on a commit that had failed before.

Merged into main (2027-01-01), together with [the fix of both browser
tests](fix-random-browser-tests.md).
