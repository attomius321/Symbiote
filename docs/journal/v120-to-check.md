# Journal: V120 — To Check: a review starts with the code no test holds

[Index](../JOURNAL.md) · [Plan](../plan/v120-to-check.md)

## V120 spike — which changed lines no test holds (2026-12-23, branch `spike/readable-review`)

Eight merged changes of this repository, from 21 to 1,022 changed lines, each taken as it was when
it was ready for review. Every changed line was broken on purpose, one small slip at a time (1,621
slips), and the tests that reach it were run: Vitest's, then Playwright's, then the compiler. Beside
it: the words on today's first screen, 18 real bugs and their fixes, and what other teams measured.
All of it is in the [spike](../../spikes/readable-review/README.md), with a prototype of the page.

**Learned**:
- **One changed line in nine is left.** 294 of 2,568 lines, in 142 places; 1,046 are held by a test
  and 1,228 are words, types or looks.
- **It finds real gaps.** Five pieces of `main` have no test: without all five, lint, types, 4,822
  unit tests and 679 browser tests still pass.
- **Held is not right.** Of 14 real bugs, tried with the tests of their day, the code at fault was
  marked in 4, only code beside it in 4, and 6 were missed, 4 of them a case nobody had thought of.
  So a changed expectation in an older test is shown on its own.
- **Vitest hands back old results.** `runTestSpecifications` answers with every file the instance
  ever ran. An old failure then counts for a later break: all 343 breaks of the large change seemed
  to be noticed, and 219 were. Clear the state's files, ids and errors before each run; 50 of 50
  then agreed with a new process for each.
- **A long temp path fails browser tests** that look for a file's path on one row of a terminal.
- **Three browser suites at once fill 16 GB**; two at five workers each are fine.
- **The first page of the design was wrong.** It told the agent's story and what lost runs cost. The
  person: "I don't really care about the costs. i care about the integrity of the code per se." And
  of the strip of blocks over the page: "What is this line?" It is left out.

**Verification**: 50 breaks run again in processes of their own, all the same. The step where the
agent goes first was tried by hand on the small fix: 5 of its 7 breaks closed, and the other two
cannot matter. Time: 8 minutes for the small fix, 9 for the feature, 34 for the large change, on a
busy machine with 32 threads.

Not verified: any other repository, and whether a person finds it easier.

## V120 — To Check, built (2026-12-23, branch `milestone/v120-to-check`)

A branch's review opens on **To Check**: the places where Symbiote broke the change and no test
failed. The check runs by itself once an agent is done, the agent gets the list first, and the
person reads what is left. `symbiote to-check <base> [head]` prints the same. Five gaps that the
spike found in `main` have tests now. Decisions 1295–1322; what differs from the plan, and why, is
in its [As built](../plan/v120-to-check.md#as-built-v120).

**Learned**:
- **Running code that nobody has read needs a sandbox, not good manners.** The first runner used a
  worktree of the person's repository. A broken line can delete a folder, push a branch or stop a
  process, and a break is made to do what nobody meant. Now it runs with no network, nothing to
  write to but the copy, and no view of the person's sessions.
- **pnpm's packages are hard links.** A test that writes into `node_modules` writes into every
  checkout of the machine. The copy's packages are copied.
- **Vitest loses failures when it stops early.** With `bail: 1`, versions 4 and 5 drop the failure
  of a test that runs `concurrent`: a noticed break seemed unnoticed. Files with such tests run to
  their end.
- **A child that listens for `disconnect` never ends**: the listener holds the channel open. It
  needs `process.channel?.unref()`.
- **ts-morph's compiler has no library files on disk.** Asked to judge a break, it knew neither
  `Array` nor `Promise` and refused everything, and a refused break counts as held. It reads them
  from its own memory now.
- **A browser test that fails by itself now and then hides a gap**, and "fails twice" is not enough:
  one that fails half the time does so in a quarter of all tries. Where the test fails tells more.
  The break's own failure stands at another line, twice.
- **One break at a time under a hundred browser tests took 31 minutes** for 56 changed lines. Breaks
  that nobody noticed under their 12 likeliest tests share runs now: 14 minutes, the same 11 lines.
- **The page and the engine counted differently.** The page took a function that no test runs by its
  first line only: 6 lines to check, where 12 were. The engine counts, the page only sums.
- **A partial clone's copy has no remote to ask** for the files that the clone left there. The
  person's repository fetches them first, all in one go.
- **Other people's projects find what fixtures cannot.** zustand and TanStack Virtual showed seven
  faults in an evening: an old half of a condition broken as if it were new, a partial clone, `nx
  affected` asking for a `main` that the copy did not have, a test server whose own build was
  skipped, one whose `vite` was not on the path, a type check called `test:types`, and 96 "failing"
  browser tests whose browser was not installed.
