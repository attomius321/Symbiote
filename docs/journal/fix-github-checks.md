# Journal: four tests that failed on GitHub and passed here

[Index](../JOURNAL.md)

## Fix — four tests that failed on GitHub and passed here (2027-01-01, branch `fix/github-checks`)

Once `fix/hive-night-problems` and NU12 were on `main`, one test failed in each of GitHub's three
jobs. A fourth failed once those were fixed. Each is a fault of the test. No code of Symbiote's
changed.

| Job | The test that failed | Since | Why |
|---|---|---|---|
| Ubuntu, Node 24 | "a heap of their own size" in `to-check-unit.test.ts` | V120, 24 December | A program that asks for 2,048 MB gets room for new objects besides: 2,240 MB in Node 24, 2,144 in Node 26. The test allowed 2,200 |
| macOS | "works in the workspace's own folder" in `hive-runner.test.ts` | `fix/hive-review-in-place`, 31 December | It was skipped where no layer can be laid, but not where there is no sandbox at all, as on a Mac |
| Ubuntu, Node 22 | "rounds spent on a review" in `hive-stops.test.ts` | `fix/hive-night-problems` | It took 2.8 s in one job and over 5 s, Vitest's limit, in the other |
| Ubuntu, Node 24, in a browser | "a defect proven by a failing test" in `hive-review.spec.ts` | `fix/hive-review-in-place`, behind the first | GitHub's machine refuses a layer over the workspace's folder, so the review works in a copy, as it is meant to. The test asked for the folder itself |

**What changed**:

- **The heap** is compared with what the same Node gives a program that asks for 2,048 MB.
- **The reviewer's unit test** is skipped where Symbiote finds no sandbox, and says why there is
  none.
- **The limit of a test is 20 s on every system.** It was so on macOS alone (fix-ci-green). In the
  same run three more tests with no limit of their own took over 4 s, so the next slow machine would
  have ended another one.
- **The reviewer's browser test** takes a copy where the review's log says why it is one.

**Learned**:

- **GitHub checks every branch that is pushed**, not only `main`. NU12's run had failed with the
  first two tests before the merge, and the merge was made without a look at it.
- **A unit test that fails hides the browser tests.** On GitHub they run in the Node 24 job alone,
  after the unit tests. None ran there for `main` from 24 December on, and the fourth failure was
  behind that.
- **Each failure can be had on this machine**: with Node 24; with a `PATH` that lacks `bwrap`, or
  `mount`; and with six runs at once on one processor thread. Such a `PATH` must not lie in `/tmp`,
  where a review sees none of the machine's files.

**Verification**:

- Each test failed here first, for GitHub's reason, and passes now under the same condition.
- The heap's test still notices a wrong size: it fails when the code asks for 2,200 MB.
- `pnpm check`: 5,708 unit tests passed and 14 were skipped, which need a browser that this machine
  lacks. Format, lint and types are clean.
- On GitHub, with the first three: 5,694 unit tests passed in each Ubuntu job and 5,643 on macOS. Of
  the 731 browser tests 729 passed, one was skipped, and the fourth of the table failed.

Not verified: that GitHub's browser tests stay green. On 23 December three of four runs of `main`
lost one of them, a different one each time.

Merged into main (2027-01-01): no conflicts, `main`'s tree the branch's. GitHub had checked that
tree before the merge, and all three jobs passed: 5,694 unit tests in each Ubuntu job and 5,643 on
macOS; 730 of the viewer's 731 browser tests, with one skipped; the projects window's 41.
