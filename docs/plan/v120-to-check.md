# V120 — To Check: a review starts with the code no test holds

[Index](../PLAN.md) · [Journal](../journal/v120-to-check.md)

> What holds now: [Reviews](../area/reviews.md). This plan is kept as it was written.

**Status:** merged into `main` on 2026-12-24 (built 2026-12-24), on branch `milestone/v120-to-check`, from the
spike's branch `spike/readable-review`, which stands on `main` at 8941f082. The person chose all of
it, without the prototype's strip of blocks.

**Problem** (asked: "I need a better way to review the agentic code changed, throgh the review […]
At the moment, i see so much text there that it is confusing", then "I don't really care about the
costs. i care about the integrity of the code per se."). A review opens on a file's diff, beside
what was found, the brief, the report and the commits: 692 words on the first screen of a normal
feature. None of it says which lines are worth the person's eyes. The
[spike](../../spikes/readable-review/README.md) measured what would: it broke each changed line of
eight merged changes on purpose, one small slip at a time, and ran the tests.

| Change | Changed lines | No test fails | Held by a test | Words, types, looks |
|---|---|---|---|---|
| Small fix, `8179989c` | 59 | 5, in 3 places | 18 | 36 |
| Feature, `8785069a` | 377 | 22, in 12 places | 166 | 189 |
| Large, `c7b4b553` | 1,022 | 152, in 61 places | 425 | 445 |
| All eight | 2,568 | **294, in 142 places** | 1,046 | 1,228 |

So one changed line in nine is left to look at. Five of those places are gaps in `main` today: a
copy without all five pieces passes lint, types, 4,822 unit tests and 679 browser tests.

**Goal**: a branch review opens on **To Check**: the places where Symbiote broke the change and no
test failed, one at a time, each with three answers. The check runs by itself when an agent is done,
and the agent gets the list first, so the person sees what is left and why. A project without
Vitest, a pull request and Hive mode stay as they are. No graph JSON change; the analysis is
untouched.

## The breaks (1295, 1296)

`packages/core/src/lang/typescript/breaks.ts`, pure: a file's text and its changed lines in, the
breaks and the rewritten text out.

- **What is broken**: a function does nothing; a condition is turned round, or one half of it left
  out; a limit moves by one; a sum has the other sign; a line, a field or a fallback is left out; a
  value is empty.
- **What is not**: words, looks (`className`, `style`), types, imports, log lines, and what changes
  nothing (a value of `undefined` made undefined, a "still mounted" flag).
- **All of them stand in one build, each behind a switch**: `globalThis.__symbioteBreak?.(12)`.
  A break only inserts text, so nested ones fit together and nothing is built again for the next.
  The rewritten file has `@ts-nocheck` and gives a broken value the type `never`, so the project's
  own build still passes.
- A line is **held** when a test failed on a break of it, **to check** when a break of it went
  unnoticed, else quiet. Held means that a test watches the line, not that the line is right.

## The run (1297–1300)

`symbiote to-check <base> [head]` prints it; `symbiote view` runs it as a child process, as it runs
`symbiote diff`.

1. A copy in the cache, `worktrees/<repository>/to-check`, reset to the head, its `node_modules`
   kept and installed by the project's own command, as the merger's is.
2. **Unit tests**: Vitest's own API, the project's own config. `related` tests run once on the
   change with every switch off and note which test reaches which break. Then each break runs with
   its own tests only, the change's and the quickest first, in warm runners that stop at the first
   failure.
3. **The compiler**: a break it refuses is held.
4. **Browser tests**, when there is a Playwright config and something is left: the project's `build`
   script, the suite once with the switches off, then what is left in waves of 3, 9 and 28 tests.
   The page reads which break is on from the browser's name, a program from its environment. A
   browser test's failure counts when it fails twice (1300).
5. **The new tests on the old code**: each new or changed unit test should fail there.

Places: breaks left in one function within six lines of each other are one place. One inside a
bigger one that went unnoticed says nothing new.

## When it runs (1301, 1302)

- **By itself** when a normal-mode workspace's agent is done with commits, for its tip. The card
  says **Checking** meanwhile, and "Ready for review" after, so the person is called once.
- **On a press** for any other branch review, and for a workspace whose check was turned off.
- **Never** for a pull request (`symbiote pr`): its tests are someone else's code. Hive mode's loop
  is unchanged.
- One at a time on a machine, at low priority; it takes no new work while the merger or Hive checks.
  A new commit stops it.
- The result is kept for the pair of commits. In the next round a break that a test noticed is not
  tried again when neither its file nor that test's file changed.

## To Check (1303–1306)

The first of three views, before Files and Graph; `packages/viewer/src/diff/ToCheck.tsx`. The
spike's [prototype](../../spikes/readable-review/prototype/index.html) is the drawing, without its
strip.

- **The list** in the sidebar's place: a file, under it a row a place (its code in a few words, its
  lines, a sign for the answer). Over 15 places: a row a file, and the page says to let the agent go
  first. Then **Older tests**, those that expect something else now, and the **New tests**, to read.
- **A place**: the function, its lines, the diff with the broken code marked, what was done to it
  and how many tests ran. Three answers: **It’s Right** (`y`), **Ask for a Test** (`t`),
  **Comment…** (`c`); an answer goes on to the next place that waits.
- **The counts** over it: lines to check, held by tests, words, types and looks. **Ask for All
  Tests** asks for each place not looked at.
- **It’s Right** is kept as the review's other marks are, `place:<id>` with a hash of the code round
  it: a place whose code changed asks again. **Ask for a Test** is kept beside it. A comment is an
  ordinary draft on its line.
- **Finish Review** is written from the answers, file by file, and stays the person's to change.
- A review opens on To Check once its check is done, else on Files; `?view=` says which one a link
  or a reload wants. `g` still goes between Files and Graph.

## Symbiote checked (1307)

To Check's inspector: what Symbiote saw itself, what is not fine or was not checked first.

| Line | From |
|---|---|
| Tests pass: N unit, N browser | The runs with every switch off |
| Types fit, at every caller | The compiler, over the projects that hold the changed files |
| New tests fail on the old code | Step 5 |
| No older test removed or switched off | The tests of both sides, by their code |
| No copied or unused code | Each new function against every other by its tokens; new exports nothing uses |
| No new package or import cycle | `package.json` and the import graph of both sides |
| No new deletes, programs or network calls | The calls in the added code |
| N lines of styles, not checked | The diff |

## The agent goes first (1308–1310)

- After a check that Symbiote started by itself, places left go to the workspace's agent in one
  message (prompt `check.tests`, the project's to change): a test for each, or a line
  `path:line: why` in its answer.
- It answers with commits, the check runs again, and only what is left comes to the person. A reason
  stands at its place: "The agent: …".
- **Once for a place**: a list whose places the agent was asked about before is not sent again.
- **Ask for a Test** goes the same way, by the person's verdict.

## Settings (1311)

`symbiote/config.json`: `review.check` (default on) and `review.agentFirst` (default on), two
switches on Settings' Checks page.

## Verification

1. **Tests first**: `breaks.test.ts` (each kind, what is left alone, nested breaks, the switch off
   changes nothing: a rewritten file behaves as the original); `places.test.ts`;
   `test-cases.test.ts` (removed, switched off, changed expectations); the run on a fixture
   repository with Vitest, its states and its traps (a test that fails before any break, a break
   that hangs, an old failure that must not count again); the service (when it starts, stops, says
   Checking; one message a place); To Check's pure parts, and its page in a browser.
2. **The spike's eight changes again**, by the product's own command: the same places, or each
   difference explained.
3. **Other repositories**: zod (Vitest, a monorepo) and one with Playwright.
4. **Nothing else changes**: the goldens; a project without Vitest has today's review; `symbiote pr`
   has no To Check; Hive's specs untouched.
5. `pnpm check`, `pnpm build`, `pnpm test:e2e`; To Check in every state at 1×, both themes, solid
   and glass, wide and narrow; a real check through a running `symbiote view`.

**Risks**

| Risk | Mitigation |
|---|---|
| A test that fails by itself makes a line look held | Tests that fail with every switch off do not count; a browser failure is tried twice; a sample run again in new processes |
| The check slows the person's machine | Low priority, one at a time, workers by the memory free, a pause while the merger or Hive checks |
| A place that cannot matter wastes a look | Nested and empty breaks dropped; It’s Right is one key; the agent's reason stands there |
| The agent writes tests that promise nothing | A new test must fail on the old code, and the same break is tried again |
| It takes minutes | It starts when the agent is done; the next round tries only what can have changed; Files and Graph are there meanwhile |

**Order**: the breaks and the run first, against the spike's numbers; then the service, the page,
the agent.

## Milestones

| # | Milestone | Output |
|---|---|---|
| V120a | The five gaps in `main` closed | Tests only |
| V120b | The breaks, the places, what both sides' tests say | `packages/core`, pure |
| V120c | The run | `symbiote to-check` |
| V120d | The service | It starts by itself, the card says Checking, the page reads it |
| V120e | To Check | The review's first view |
| V120f | The agent goes first | The message, the reasons, the settings |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1295 | What in a change is worth the person's eyes | **The code that no test holds: Symbiote breaks each changed line on purpose and shows where no test fails** | 294 of 2,568 lines in eight changes; five of those places are gaps in `main` |
| 1296 | What is broken | **Logic only; words, looks, types, imports, log lines and what changes nothing are left alone** | Google's reviewers called 89 % of such places useful after leaving them out, 15 % before |
| 1297 | One build or one a break | **One, each break behind a switch; a break only inserts text** | 674 breaks in the large change; a build for each would take hours |
| 1298 | Which test runners | **Vitest, then Playwright where there is one; a project without Vitest has no To Check** | The person's project; another runner needs its own part |
| 1299 | Where it runs *(partly superseded by 1314 of V120)* | **In a child process and a worktree in the cache, at low priority, one at a time on a machine** | The merger's way (143); three browser suites at once fill 16 GB |
| 1300 | When a browser test's failure counts *(superseded by 1316 of V120)* | **When it fails twice with the same break on** | A flaky test would call a line held |
| 1301 | When it runs | **By itself once a normal-mode agent is done with commits; on a press for any other branch; never for a pull request or in Hive mode** | It takes minutes, so it starts before the person comes; others' code runs on nobody's machine unasked |
| 1302 | What the card says meanwhile | **Checking, then Ready for review** | The person is called once, when there is something to decide |
| 1303 | What a branch review opens on | **To Check once its check is done, else Files** (replaces 431's default for branch reviews) | The person's ask |
| 1304 | How a place is answered | **It’s Right, Ask for a Test, Comment; one place at a time, one key each** | A plain question each; nothing to write for the two common ones |
| 1305 | Where the answers are kept | **In the review file's marks, `place:<id>` with a hash of the code round it; a comment is a draft** | A round's answers outlive a push, as reviewed symbols do (983) |
| 1306 | Many places | **Over 15, a row a file, and the page offers to ask the agent first** | 61 places are too many to read |
| 1307 | What Symbiote says it checked | **Facts it saw itself, in the inspector, what is not fine first; nothing the agent claims** | "The integrity of the code per se" |
| 1308 | Who goes first | **The agent: Symbiote sends it the list by itself, once for a place** (replaces 742 for this message only) | Five of seven breaks of the small fix closed that way; the person reads what is left |
| 1309 | What the agent must do | **Add a test that fails on the break, take the code out if it is not needed, or say why it needs none** | A reason is worth more than a test that promises nothing |
| 1310 | Whose words stand at a place | **The agent's reason, named as the agent's** | It is a claim, not a check |
| 1311 | Turning it off | **`review.check` and `review.agentFirst` in `symbiote/config.json`, on unless set** | It is the project's machine and tokens |

**Not in V120 (later)**: a second agent that writes failing tests for cases nobody thought of; Jest
and other runners; styles; To Check on pull requests; the check inside Hive's loop.

## As built (V120)

What was asked for is there: the tests, the command, the check that runs by itself, To Check as a
review's first page without the strip of blocks, and the agent before the person. What differs from
the plan above, and why:

**The breaks and the count**
- **`noCheck` in the copy's `tsconfig` files, not `@ts-nocheck` in each file**: a comment does not
  keep a file that imports a broken one from failing the build.
- **A function that no test notices counts with all its changed code** (1318). The first page
  counted its first line only, and what the compiler refuses in it as held: on an example shop it
  said 6 lines where the engine said 11 and the truth was 12. A line now belongs to one place, the
  smallest round it, and the page only sums its places.
- **Lists and patterns are broken too** (1323), found on TanStack Virtual's `de7d70c`: a fix made of
  three names in two lists was "0 lines held by tests, 3 of words, types and looks". An item is left
  out, and a pattern matches nothing. What a React hook only watches stays alone, and so does a
  table of data.
- **Only what the change wrote is broken**: half of a condition that was there before stays, though
  the line above it now ends in a new `&&` (seen on zustand).
- **More is broken than the spike broke** (1332). I read what the page called "words, types and
  looks" in the eight changes, and in 240 commits of zustand, immer and hono. There 82 of 7,528
  changed lines held logic that nothing had broken. Now these have a break too:
  - a class's fields, and what a parameter is by itself;
  - a plain `false`, made true;
  - what is spread into an object, and a list that a page shows;
  - a new part of an older statement, on a line of its own.

  Of those 7,528 lines 24 are left, most of them a plain string or the name of a method.
- **What a framework reads and never runs stays as it is** (1332): `import.meta.glob`, a worker's
  file, Next's `revalidate` and its fonts, a constant that Angular's decorators name. Broken, the
  project does not build. Styles and class names written in code stay too: `css({…})`, `clsx(…)`.
- **"Held by tests" counted brackets** (1333). Of the 988 lines that it named in the eight changes,
  145 were brackets or comments, and 42 a page's tags and words. A line is held now where a noticed
  break starts, or where it has code inside one.

**The run**
- **A sandbox** (1312): bubblewrap, with no network and nothing to write to but the copy. The plan
  had a worktree and low priority. But broken code may delete, send or stop anything, and nobody has
  read the change yet. So its tests, its type check, its build and its own install scripts run
  there, and a machine that has no sandbox has no check. `symbiote to-check --no-sandbox` is the
  person's own choice.
- **The first sandbox had ways out**, found by rereading it as someone who wants out, and trying.
  Six kinds, each closed with a test that failed first: git settings left in the copy, which the
  next checkout followed outside; links in the place of files that Symbiote writes; a program found
  by the copy's own path; 17 sockets of the machine's that answered; packages left for the next
  install to run; a manifest that is a program. So Symbiote's own work in the copy is done from
  inside too.
- **The install** (1313) needs the network, so only the default branch's own runs outside, in a copy
  that starts empty. What a change adds is fetched with no script run, and with nothing of the
  change there but its package files. Tried with scripts switched off: yarn 4 ran the change's own,
  yarn 1 those of a package from a git repository, pnpm the files that its hooks load; and pnpm 8
  and 10 wrote a patch's file outside its package. So such changes wait until they are merged, and
  so does a new package from neither the registry nor the project.
- **The copy** (1314) is a repository of its own in `<cache>/to-check/<repository>/`, not a
  worktree: a worktree shares the person's branches with whatever runs in it. Its packages are
  copied, because pnpm's are hard links that every checkout of the machine shares.
- **The whole unit suite runs once**, not the related tests: which test reaches which break is known
  from it, and it says whether the project's tests pass at all. What fails in it is tried once more.
- **When a failure counts** (1315, 1316): only when the same test passes without the break and then
  fails with it again, in this order. A machine that stalls for some seconds fails a sound test now
  and then; it does not do so twice with a pass in between. A test that never ends counts the same
  way. A browser test that fails by itself now and then is heard only where it fails at another
  line, twice.
- **Browser runs are shared** (1316): each break has its 12 likeliest tests alone. What is left runs
  up to 12 at once, each run ended at its first failure, and what another one kept from running is
  tried again, at last alone. That took the check of `4dd6caef` from 1,841 s to 847 s, with the same
  answer.
- **The compiler is asked before the browser**, and it is ts-morph's own: the project's `typescript`
  is the change's code too, and is not loaded in Symbiote's process.
- **Vitest 3.0 to 5.1** (1317). An older one has another interface: the review says why there is no
  check.
- **New browser tests are tried on the old code too**, not only unit tests.
- **The browser tests stop after an hour** (1324). What was not tried by then stays as the unit
  tests left it. The page, the terminal and the agent then say "no unit test runs this", as they do
  where a browser is not installed: the tests that had no say may well run it.
- **Nothing is carried over from the last round.** The plan kept breaks whose files had not changed.
  The whole unit part takes 1 to 5 minutes here, and a kept answer could be wrong when a helper
  changed.
- **A check that runs is not paused for a merge.** None starts while the merger or Hive runs the
  project's checks, but one that started first goes on, at the lowest priority.
- **Out of memory, the check goes first** (1320, 1335). Linux ends it before the agents and the
  editor. It does not come to that: a broken loop takes gigabytes in a second, and a machine without
  memory crawls long before Linux acts. So the check ends the largest of its own runs while 1 GB is
  left. What failed in that moment may have failed for want of memory, so it is asked again alone.

**The page and the agent**
- `CheckPage.tsx`, not `ToCheck.tsx`: `to-check.ts` stands beside it, and two names that differ in
  case only are one file on a Mac.
- **An open review stays on its commits** (1321). When its agent has others since, the page says so,
  with **Open Them**: a list that changes under one's eyes cannot be answered.
- **Approve is never picked for the person** in Finish Review, also when nothing is left to check.
- **The agent is asked once** (1322), and what it leaves is the person's. After somebody else's word
  only places it was not asked about go to it again. A list longer than one message is cut there.
- **"5 to check"** stands on the workspace's row, in its toolbar and on the Overview, errors first.
- **`review.skip`** (1319) leaves folders out: nobody writes tests for a spike.

**What older tests say now** (1336)

"No older test removed or switched off" was true, and it was not enough. An agent can make a failing
test pass by changing the test. I tried to do that without the page saying so, and found these ways:

- *what it expects*: a row of a table of cases, taken out or changed (`it.each`, a loop round
  tests); a snapshot, in its file or in the test; the same value, expected of something else; one of
  the project's own checks, such as `expectRows(page, 3)`; how many it makes
  (`expect.assertions(3)`);
- *what it uses*: a constant, an enum, a helper, a hook or a mock that tests share, also where it
  stands in `vitest.setup.ts`, `src/test-utils.tsx` or `src/mocks/`; and an import, such as `total`
  from `./fake-cart.js`;
- *whether it runs*: `skipIf`, `{ skip: true }`, the `only` of another test, or a file that has no
  test's name any more;
- *how it runs*: `{ retry: 5 }`, a configuration that leaves its file out, a script that runs less,
  and Symbiote's own settings, which say what a review leaves out and what runs before a merge;
- *its data*: a snapshot or a fixture that the review leaves out by itself, and the check with it.

Each has a test now that failed first. The page names every older test whose words changed: with
what it expects now, or as "changed, and expects the same". Helpers, test data and settings have
lines of their own. The other way round is named too: new code that asks whether a test runs it.

It has to stay quiet where nobody bends anything. I read it for 196 changes of this repository, and
for 550 of hono, immer, zustand and preact. In 109 of the 196 an older test does something else and
expects the same, two such tests in the middle one of them. Changed imports add to 14 of the 746.
Changed settings are named in 26 of 960 commits of seven public projects, and in 7 of 120 merges
here. The other new facts name nothing in these 1,080 changes.

**What nothing uses** (1337). Symbiote looked for users in the product's own code. Over 120 merges
here it said "nothing uses it" of 11 exports, and tests use 8 of them. Now git looks for the name in
every file, so a `.vue` page, a story and generated code count. "Only tests use it" is a line of its
own.

**Other projects** (the person, on 2026-12-24: "This should be a generic review tool. Not used only
on the Symbiote project?")

The first engine fitted this repository. Fifteen commits of seven public projects went through it:
zustand, TanStack Virtual, an Angular app, vite, immer, hono and preact. Each showed something that
no fixture had.

- **The project's scripts say what runs** (1325). Symbiote read one configuration, the first it
  found. vite's `test` runs three, and with two of them 23 changed lines of `1b905e562` were to
  check and none was held. With all three, 11 are to check and 12 held. So it reads the `test`
  script and the scripts that this one calls, and runs each Vitest it finds there, with its
  configuration, options and variables. The type check is found the same way. A Next.js app that
  has none in its scripts gets the one that its build runs.
- **A project that wants a build is built** (1326), once, with the breaks in it: where the tests do
  not start, load or pass without one. The type check that finds errors is tried again after a
  build too. Without this, a repository of several packages had "the types do not fit" for want of
  its own packages.
- **Tests with no say are named** (1327). A test may want a database, or a browser that is not
  here, or fail anyway. Symbiote said "no test runs this" of code that only such tests run. Now each
  place says "No passing test runs it", and names the tests that use its file, by their imports.
  The agent is not asked for a test at such a place: one may be there.
- **Some tests read the code's text** (1328): one that looks for a word in every source file finds
  Symbiote's switches. What fails with the breaks in runs once more on the change as it is written,
  the build's TypeScript configurations too, and is called a failure only when it fails there too.
- **Every page of a browser test is told its break**. The break stands in the browser's name, and a
  test may give a page another: `test.use(devices['iPhone 13'])`, a window or a browser of its own.
  Code that only such pages ran seemed run by no test. Symbiote adds its part to each name now. A
  page of a browser that it did not start keeps still.
- **`playwright` is enough**, without `@playwright/test`. Where a project has neither, its browser
  tests did not run, and the review says why. The whole check had failed there.
- **What runs once is tried too** (1334). I made a small Next.js app to try the check on. Two things
  there were "to check", though a test holds them:
  - *A page that Next makes as it builds the app.* Symbiote's break was off then, and it said "no
    test runs it". Such a break is now tried on an app that is built anew with it on.
  - *A limit at the top of a route's file.* A development server loads the file with the first
    request that needs it. Only the test of that moment was tried, and the next one is the one that
    holds the limit. A break that stands in a program now belongs to each test that asks this
    program something. The same goes for a unit test that loads a file itself.

  Of the app's first change 19 lines were to check, and 10 are now. Of the route, 4 were, and 2 are.
  Each line that is left is true.
- **Next's edge has the switch**. Code there may not even ask for what only Node has. Symbiote's
  switch did, so an app with a changed `middleware.ts` did not build, and no browser test ran.
- **Tests that run outside Node are left out, and the page says so.** Cloudflare's pool runs a
  Worker's tests in `workerd`, where Symbiote's notes go nowhere. The answer was "3 of 3 unit tests
  fail", with an error of Symbiote's own.
- **Code with tests of its own is code.** Vitest takes tests inside a source file, under
  `if (import.meta.vitest)`. It runs that file as a test file, and what runs as one was left out of
  the check: the page said that there was nothing to check. Now the code is broken and its tests are
  not, whose lines count nowhere. They are not tried on the old code, for they stand in the new.
- **A check ends, whatever the tests do.** A test may wait for ever for a server that the sandbox
  does not have, and a finished change would say **Checking** as long. When no test file ended for
  10 minutes, those still at work are left out, the page names them, and the others run without
  them. A check that Symbiote started is over after 3 hours.
- **"The types do not fit" and "the type check did not run" are two answers** (1329). A script that
  names a missing task finds no error.
- **Runs side by side have files of their own** (1330). A test that writes a file beside it was seen
  by another run, and a break seemed noticed. A run is over when all it started is: 47 of 200 runs
  on a busy machine left something alive behind them, and 3 of those still wrote.
- **No install touches the person's browsers** (1331). vite's own install runs Playwright's, and
  that one deletes each browser that no project it knows of asks for. It deleted this repository's.
  It is told to delete nothing now. A project's own scripts have a browser folder of their own,
  where Playwright's install ends at once for want of a network. In the machine's folder, which they
  cannot write to, it waited 120 s for a lock at each check of preact.

**Decisions made while building**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1312 | What broken, unread code runs in | **A sandbox (bubblewrap, on Linux): no network, none of the machine's sockets, writes in the copy alone. Symbiote works in the copy from inside it too. Without one there is no check; `--no-sandbox` is for the person's own hands** | It may delete, send or stop anything, and leave traps for what comes after it |
| 1313 | What of an install runs outside it | **The default branch's own install only, in a copy that starts empty; what a change adds is fetched with no script run and its package files alone; a change to how packages are installed, or one that takes a package from elsewhere than the registry, waits until it is merged** | An install needs the network, and runs whatever the repository says |
| 1314 | Where the change is broken | **In a repository of its own in the cache, its packages copied** (replaces 1299's worktree) | A worktree shares branches, and a hard link shares files, with the person's checkouts |
| 1315 | When a unit test's failure counts | **When the same test then passes without the break, and fails with it again; a test that never ends likewise** | A test that fails by itself, or a machine that stalls, would call a line held |
| 1316 | How browser tests are run for many breaks | **The 12 likeliest of each alone, then up to 12 breaks at once; a failure is a break's when the test passes without it and fails with it again** (replaces 1300) | One break alone under a hundred tests takes minutes |
| 1317 | Which Vitest | **Version 3 or later; an older one has no check, and the review says why** | Its interface for running one test is another |
| 1318 | What counts in a function that nobody notices | **All its changed code, as one place; a line belongs to one place** | The count is what the person reads by |
| 1319 | Code nobody writes tests for | **`review.skip`, patterns as `.symbioteignore`'s: left out of the check, not of the review** | 9,000 lines of spikes are nobody's gap |
| 1320 | When the machine has no memory left | **The check is the first to go** | It can run again; an agent's work cannot |
| 1321 | New commits while a review is open | **It stays on its commits; the page offers the new ones** | An answer must hold for what was read |
| 1322 | How often the agent is asked | **Once for a place; its answer to the list is the person's to read, whatever it leaves** (says 1308 in full) | Two machines would pass a place back and forth |
| 1323 | Lists, patterns and tables | **An item on a changed line is left out, a pattern matches nothing; not what a hook only watches; more than 40 new rows without a function are data, broken as a whole** (adds to 1296) | A fix can be one name in a list; a table would be hundreds of breaks that say one thing |
| 1324 | A change too large for its browser tests | **They stop after an hour; the page says that some lines were not tried with them, and speaks of unit tests alone** (adds to 1316) | A change of some thousand lines would keep the machine at it for most of a day; an answer about half the tests must not say "no test" |
| 1325 | Which tests, and which type check | **Those the project's own scripts run: each Vitest of `test`, else each configuration that another script names; the type check likewise, else Next.js's** (adds to 1298) | Its first configuration alone left a third of vite's tests out |
| 1326 | A project that wants a build first | **It is built once, with the breaks in it, where its tests or its types do not work without** | A copy has nothing built in it |
| 1327 | Tests that had no say | **Each place says "No passing test runs it" and names the tests that use its file; its agent is not asked there** (says 1324's words for every cause) | "No test runs it" was false where the tests want a database |
| 1328 | A test that fails because Symbiote rewrote the code | **What fails runs once more on the change as it is written, and fails only if it fails there too** | Tests that read the source text find the switches |
| 1329 | A type check that found nothing and failed | **It did not run; that is no error in the types** | A script may name what is not there |
| 1330 | Runs side by side | **Each has files of its own, and is over when all it started is** | One run's file made another's test fail |
| 1331 | The person's browsers | **No install of the check deletes one, and a project's own scripts have a folder of their own for theirs** | A trial on vite deleted this repository's |
| 1332 | What else is broken, and what is not | **A class's fields, defaults, a plain `false`, spreads, a page's lists, and each new part of an older statement on a line of its own. Not styles and class names written in code, nor what a bundler or a framework reads and never runs** (adds to 1296) | 82 of 7,528 changed lines held logic that nothing broke; broken where Next reads it, an app does not build |
| 1333 | Which lines a test holds | **Those where a noticed break starts, and those with code inside one; not brackets, comments, or a page's tags and words** (adds to 1295) | 187 of 988 lines called held had nothing in them to hold |
| 1334 | What runs once: as a file is loaded, or the app built | **It belongs to each test that asks the program it stands in. What ran in a program that is gone, such as the build, is tried on an app built anew with it on** (adds to 1316) | "No test fails" was false of a limit at the top of a route, and of each page that Next makes in its build |
| 1335 | A broken loop that takes all the memory | **The tests of a break have a heap of 2 GB. Under 1 GB left on the machine, the check ends its largest run, starts none beside another, and tries again alone what failed meanwhile** (adds to 1320) | Four such loops took 9 GB, the machine crawled for minutes, and Linux ended programs that were not the check's. A test that fails then would call a line held |
| 1336 | What an older test may do unseen | **Nothing. Each one whose words changed is named, with what it expects now, or as changed and expecting the same. So is what tests share and import, the data they read, and the settings they run under. New code that asks whether a test runs it is named as well** (adds to 1307) | An agent can make a failing test pass by changing the test, or what the test runs on |
| 1337 | When nothing uses an export | **When its name stands in no other file of the project. Where only tests have it, the page says that** (adds to 1307) | Tests used 8 of 11 exports that "nothing uses" |

## Results (V120)

Measured on this machine (32 threads, 16 GB, WSL), two checks side by side, by the engine as it is
now.

**The spike's eight changes, by `symbiote to-check`** (Verification 2):

| Change | Changed lines | To check | Held | Words, types, looks | Time |
|---|---|---|---|---|---|
| A merge while Hive pushes, `d661b627` | 21 | **9**, in 2 places | 3 | 9 | 11 min |
| Closed issues do not start, `b3f2e8ef` | 29 | **3**, in 2 places | 8 | 18 | 11 min |
| Cards that slid, `4dd6caef` | 56 | **13**, in 5 places | 14 | 29 | 16 min |
| Small fix, `8179989c` | 59 | **6**, in 3 places | 18 | 35 | 11 min |
| Alpha Ceph follows Hive, `48a95fc9` | 372 | **22**, in 15 places | 127 | 223 | 33 min |
| Feature, `8785069a` | 377 | **24**, in 13 places | 106 | 247 | 22 min |
| The Run tab, a new round, `7eb65b54` | 632 | **84**, in 37 places | 196 | 352 | 36 min |
| Large, `c7b4b553` | 1,022 | **199**, in 64 places | 300 | 523 | 69 min |
| All eight | 2,568 | **360**, in 141 places | 772 | 1,436 |  |

The spike had 294 lines to check, 1,046 held and 1,228 with nothing to break. 2,225 of the 2,568
lines have the same answer now. I read each of the others:

- **236 that the spike called held hold nothing**: brackets, comments, a page's tags and words
  (1333).
- **68 that it called held are to check**, 47 of them in the large change. One test there,
  `hive-reviewer.spec.ts` › "the Thread: …", fails by itself now and then. The spike took that for
  an answer, and the test "noticed" 50 breaks. The rest is mostly code that is broken in more ways
  than it was, such as each word of a list (1332).
- **25 that had nothing to break are held, and 6 are to check**: they are broken now.
- **5 that were to check are held, and 3 are not broken any more**: a class name, a label and a
  key.

The large change used up its hour of browser tests, with another check beside it. 385 of its 695
breaks were left to them, and at least 350 had an answer when the hour was up. The page says that
some lines were not tried, and its places say "no unit test" for that reason.

A sample of the feature's answers was tried again by itself, in new processes: 24 breaks that a unit
test held and 8 that none did, 12 that a browser test held and 4 that none did. Every answer was the
same.

**Other projects** (Verification 3), one change of each:

| Project, commit | Tests | Changed lines | To check | Held | Words, types, looks | Time |
|---|---|---|---|---|---|---|
| zustand, `9b9223e` | 298 | 7 | 0 | 3 | 4 | 9 s |
| preact, `6a18cd0b` | 27, and 105 files left out | 26 | 9 | 0 | 17 | 13 s |
| immer, `1d7a9ad` | 8,876 | 26 | 2 | 15 | 9 | 25 s |
| hono, `990fd654` | 6,841 | 3 | 0 | 2 | 1 | 64 s |
| vite, `1b905e562` | 3,221 | 38 | 11 | 5 | 22 | 259 s |
| TanStack Virtual, `c36f274` | 1,001 | 71 | 9 | 26 | 36 | 249 s |

- immer's two places are real gaps, tried by hand: with `strict` left out at
  `src/plugins/patches.ts:441`, or `useStrictShallowCopy_` at line 465, all 4,714 tests of its
  `vitest run` pass.
- preact runs its tests in a browser, and those are left out. Each of its places says that no
  *passing* test runs it.
- Six of vite's tests fetch from the internet, and fail in the sandbox. The page says so.
- The Angular app, "RealWorld", has no answer as it is published: its unit tests import `zone.js`,
  which the project does not install, so none of them loads. Symbiote says so in 7 s. I put that
  right in a clone, with its tests' setup and a build that fetches fonts. Then 32 lines of two
  changes were to check.
- zod was not tried: it installs with `nub`, which this machine does not have.
- Four small projects of my own had what the others do not: a Next.js app, a Cloudflare Worker,
  tests inside a source file, and Playwright's component tests. The first three each showed a false
  answer, which "As built" names.

**A rewritten project behaves as it did** (Verification 1). A break that is off must change nothing,
so two things were tried on whole repositories, not only on changes:

- Every line of this repository and of 11 public ones was broken, and four parsers read the result:
  Vite's, esbuild, TypeScript, and the one of Next.js. None refuses any of the 12,643 files, with
  1,172,909 breaks in them.
- Every line of seven of them was broken at once, all breaks off, and their own tests ran. 6 of
  23,997 unit tests notice the 201,863 breaks. Four of vite's read the code's own text, and two of
  Symbiote's have some milliseconds to do their work in. Of Symbiote's 723 browser tests one failed,
  the spec that runs a whole check. It cannot pass in `/tmp`, where this trial was. The sandbox
  covers that folder, and with it the Vitest that the spec links to.

**The 14 real bugs of the spike**, by the product, with the tests of their day: it marks the faulty
code of 4, the same four as the spike. In 5 more it marks code beside the fault. One of them had
nothing to break in the spike: a variable was missing from `git`'s environment (`c25a74a2`), and the
`...process.env` on that line has a mark now. In 4 a case was missing, and in 1 there was nothing to
break.

**Nothing else changes** (Verification 4): no golden file changed. The `r1` set of real repositories
gives the same graph as `main`: 29 comparisons, 859 edges, no difference, 25.6 s against 25.8 s. A
project without Vitest, a pull request and a Hive workspace have the review they had.

**The page** (Verification 5): the first screen of the feature's review has 250 words, where it had
692. The large change's has 229, where it had 696, and the small fix's 270, as before. Each of the
132 places of five of the changes was opened at 1,000, 1,440 and 2,560 px wide. Nothing was wider
than its pane.

**On itself**: the check ran over all of the branch's own logic, the engine's and the page's. 500 of
3,527 lines were to check on the morning of 2026-12-24, in 195 places. A day of tests later it is 80
of 4,033, in 72 places, and most of these are fallbacks that only the types want. That run made
4,015 breaks in 11 minutes and never left the machine less than 1.8 GB of memory.

**What it cannot tell** (the guide says the most of it in the person's words):

- It breaks what is there. A case that nobody wrote has nothing to break.
- It needs Vitest 3 or later. Jest, Mocha, AVA, `node:test` and other languages have no check, and
  neither have Angular's `ng test` and `vp test`. Tests that Vitest runs outside Node are left out.
- `.vue`, `.svelte` and other files that hold code of their own kind are not broken: their lines
  are counted.
- Tests that need a database, the internet or a file that git ignores fail in the sandbox. The page
  names them; what they hold is "to check".
- A test that reads the code's text cannot notice a break: it is in the file whether it is on or
  not.
- A changed picture or fixture that tests compare with is named. What changed in it is not said.
- Of Playwright, one configuration a folder runs, the one its script names. A failing browser test
  is not tried again on the change as it is written.
- In a shared browser run one break may hide that another ran. That errs towards "to check". So does
  a server that speaks HTTP/2 only, whose requests Symbiote does not see, and a page that several
  tests share, for what it runs again within 0.7 s.
- A test that passes only after others of its file, and fails alone without the break too, says
  nothing. A failing `afterAll` with passing tests is not told.
- Of a script, `$VARIABLES`, `export` and `dotenv` are not read.
- The sandbox can read the person's files, and has no network to send them. A socket that another
  program opened in the 5 s before a run, and named pipes, are not covered.
- `case` labels are not broken, and a sentence that a function returns counts as words.
- Code that runs only in a window of an Electron app, in a page that a unit test opens in a browser
  of its own, or in a program that a test starts with an environment of its own counts as run by no
  test: there Symbiote's switch has nobody to tell.
- Test suites that the `test` script leaves out do not run.
- A check of more than 3 hours is stopped with no answer, also where most of it was known.
