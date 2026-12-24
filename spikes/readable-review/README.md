# Spike: a review that checks the code first

**Question** (the person, 23 December 2026): a better way to review what agents change. "I see so
much text there that it is confusing", and "I care about the integrity of the code per se."

This is research and a design. No product code changed.

- **The prototype**: open [prototype/index.html](prototype/index.html) in a browser. It works, on
  three real changes: `#change=small`, `feature` or `large`, and `&theme=light`.
- **The page around it**, with today's review beside it:
  <https://claude.ai/artifact/HKwH5bCHn8Yq8xT4Gx7Uqb> (private to its owner until shared).

## The answer

Symbiote breaks each changed line on purpose, one small slip at a time, and runs the tests that
reach it. When a test fails, the line is held: a test watches it. When none fails, the line is a
place **to check**. Those places are a new first side of a review, before Files and Graph.

| Change | Changed lines | To check | Held by tests | Words, types, looks |
|---|---|---|---|---|
| A merge while Hive pushes, `d661b627` | 21 | 8, in 2 places | 4 | 9 |
| Closed issues do not start, `b3f2e8ef` | 29 | 1 | 11 | 17 |
| Cards that slid, `4dd6caef` | 56 | 12, in 5 places | 16 | 28 |
| Small fix, `8179989c` | 59 | 5, in 3 places | 18 | 36 |
| Alpha Ceph follows Hive, `48a95fc9` | 372 | 20, in 15 places | 147 | 205 |
| Feature, `8785069a` | 377 | 22, in 12 places | 166 | 189 |
| The Run tab, a new round, `7eb65b54` | 632 | 74, in 43 places | 259 | 299 |
| Large, `c7b4b553` | 1,022 | 152, in 61 places | 425 | 445 |
| **All eight** | **2,568** | **294, in 142 places** | **1,046** | **1,228** |

The first screen has fewer words than today's, except for the small fix: 270 → 278, 692 → 260 and
696 → 249 (2560 × 1392, text size Large, code included). [Today's screens](today/).

## Five gaps in merged code

These pieces of `main` (`8941f082`) are right, but no test holds them. A copy without all five
passes types and lint, all 4,822 unit tests and the viewer's 679 browser tests. (One of these,
`find.spec.ts:112`, needed a second try. It compares rows to the pixel, and on this machine it fails
7 of 10 times on an untouched `main` too.)

| Piece | Without it |
|---|---|
| `hive-forge.ts:264` and `268`, `!atOnce &&` | A fixed bug is back (decision 1092): Hive stops a workspace whose request is already merged. That bug's own test still passes, because it runs with `requestPollMs: 0`, where every read is due |
| `hive-landing.ts:325`, `MERGING.has(entry.state) \|\|` | Hive takes a merge that waits its turn for a failed one, takes it out of the queue and sends the writer back to work |
| `merge-land.ts:106`, `hive &&` | A person's own merge shows as landed only after its push |
| `mcp-workspaces.ts:239`, `&& (own !== undefined \|\| …)` | The question before a start that names its agent but no mode can name the wrong permission mode |
| `WorkspaceAgentsPage.tsx:59`, `setNotice(…)` | A save that fails in Settings says nothing |

[four-tests.patch](four-tests.patch) applies to that `main`. Three of its tests fail without the
first three pieces, one each, and pass with them. The fourth closes three more breaks of the small
fix.

## Tried on real bugs

Would it have shown bugs that were really there? `tools/prove/bugs.mjs` lists the fixes that changed 1
to 6 lines of code in the CLI, core or forge, all brought in by one merge at most 12 days before. That
rule was written before any was tried. It gives 18, from 21 October to 18 November 2026. In each
change only the lines that the fix touched were broken, with the tests of that day.

By that rule alone 9 of the 18 had a line that no test held. Then the fixes were read: 14 were bugs of
that change ([one by one](real-bugs.md)).

| | Bugs |
|---|---|
| The code at fault would have been marked | 4 |
| Only code beside it | 4 |
| Tests held the line, and a case was missing | 4 |
| Nothing there to break | 2 |

So "held" means that a test watches the line, not that the line is right.

## The design

- **A place** shows its function with the marked code, what Symbiote broke, and how many tests ran.
  Three answers: It's Right, Ask for a Test, Comment.
- **Finish Review** is written from the answers, file by file.
- **More than 15 places** are listed by file, and the page says to let the agent add tests first.
- **Older tests** that expect something else now are a place of their own. A test can be made to
  pass by changing what it expects.
- **Symbiote checked**, at the right, lists what Symbiote saw itself: the tests and the types pass,
  new tests fail on the old code, no test was removed or switched off. It also looks for copied or
  unused code, a new package or import cycle, and new deletes, programs and network calls. What was
  not checked (styles) stands first.

## How it is measured

`breaks.mjs` makes the slips. A condition is turned round, or half of it left out. A line, a field or
a fallback is left out. A limit moves by one, a return gives nothing, a function does nothing. All of
them are in one build, each behind a switch, so nothing is built again.

1. The unit tests run once and note which test reaches which break. Then each break runs with its
   own tests only.
2. What is left goes through the browser tests in the same way.
3. The compiler sees some: a field left out that a type needs.
4. Some change nothing, such as a fallback of `undefined`. They are not shown.

It took 8 and 9 minutes for the small fix and the feature, and 34 for the large change, on a busy
machine with 32 threads. The browser suite takes about 5 of them.

**A trap.** Vitest's `runTestSpecifications` answers with every file the instance ever ran, not the
last ones. An old failure then counts for a later break: in the large change all 343 breaks that a
unit test reaches seemed to be noticed, and only 219 are. Clear the state before each run
(`shard.mjs`), and check a sample with a new process for each break (`fresh.mjs`): 50 of 50 said the
same.

## Build it in three steps

| | What | Size | Where |
|---|---|---|---|
| 1 | The check: the breaks, run in the background when the agent is done, in a copy, as the merger runs `merge.checks` | Large | `packages/core` for the breaks, `packages/cli` to run them. Vitest and Playwright first; another test runner needs its own part |
| 2 | To Check, as in the prototype | Medium | `packages/viewer/src/diff` |
| 3 | The agent goes first: it gets the list, adds tests or says why one needs none, and the check runs again | Small | `prompt-text.ts` |

Build 1 and 2 together.

## What it cannot tell

- Whether the tests promise the right thing, or think of every case. So changed expectations are shown
  on their own. A second agent that tries to write a failing test could look for a missing case. That
  was not tried.
- Much about a project with few tests: nearly every line is left. Only this repository was tried.
- How it looks: styles are not broken.
- Which places are harmless. In the feature 4 of the 12 are, such as a fallback behind another.
- Whether it is easier for the person. Nobody has read a real change with it or timed it.
- Step 3 was tried by hand on the small fix only: 5 of its 7 breaks closed, and the other two
  cannot matter.
- Large changes stay large. 61 places are too many to read, so they go to the agent first.

## What others found

| Finding | So here |
|---|---|
| Google breaks changed lines in review. After it left out breaks that do not matter, developers called 89 % useful, up from 15 % ([2021](https://arxiv.org/abs/2102.11378)) | Words, looks and log lines are left alone |
| For 70 % of 1,502 serious bugs at Google, breaking the change that brought the bug in would have shown a gap in the tests at the right place ([2021](https://arxiv.org/abs/2103.07189)) | What no test notices comes first, and Ask for a Test is one of three answers |
| Meta made 22,126 tests to catch bugs in changes, showed 41, and 4 were serious bugs ([2026](https://arxiv.org/abs/2601.22832)) | Few places, each a plain question |
| 80 % of agents' test changes check little or nothing ([2026](https://arxiv.org/abs/2606.18168)) | A new test must fail on the old code |
| Agents repeat existing code more than people do, and reviewers do not object ([one repository, 2026](https://arxiv.org/abs/2601.21276)) | Symbiote looks for copies itself |
| With practice, reviewers of agents' pull requests approve more, 28 to 42 %, and write less ([400 reviewers, 2026](https://arxiv.org/abs/2606.22721)) | A few places to answer, not everything to read |
| A defect in the last file has 64 % lower odds of being found ([2022](https://arxiv.org/abs/2208.04259)) | What no test holds comes first |

## Run it

From the repository's root, after `pnpm install`. `WORK` needs a short path: some browser tests look
for a file's path on one row of a terminal.

```sh
export WORK=/tmp/w
spikes/readable-review/tools/prove/one.sh d661b627     # one merge, from start to finish
node spikes/readable-review/tools/prove/bugs.mjs       # the fixes tried; with a fix's id, tries that one
node spikes/readable-review/tools/checks/scan.mjs 0 1  # tests removed or switched off, new deletes…: 80 merges
node spikes/readable-review/tools/checks/structure.mjs 0 1   # copies, import cycles, unused exports
node spikes/readable-review/tools/flow.mjs             # uses the prototype as a person would
git apply spikes/readable-review/four-tests.patch      # the four tests, on main at 8941f082
```

`prototype/app.css` is the app's own stylesheet, built from the same `main`.
