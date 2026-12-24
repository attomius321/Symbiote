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
spike found in `main` have tests now. Decisions 1295–1337; what differs from the plan, and why, is
in its [As built](../plan/v120-to-check.md#as-built-v120).

**Learned**:
- **Running code that nobody has read needs a sandbox, not good manners.** The first runner used a
  worktree of the person's repository. A broken line can delete a folder, push a branch or stop a
  process, and a break is made to do what nobody meant. Now it runs with no network, nothing to
  write to but the copy, and no view of the person's sessions.
- **A sandbox is as good as what works beside it.** The first one held, and still a check had ways
  out of it: what Symbiote itself did in the copy afterwards. A run could leave a program in the
  copy's git settings, and the next checkout started it, outside. It could leave a link in the place
  of a file that Symbiote writes. `nice`, which starts every run, was looked up in the copy's
  packages first. I found them only by asking of each line "what if that code wants out?", and
  proved the first with a harmless marker. Symbiote works in the copy from inside the sandbox now.
- **Read only is not out of reach.** 17 of this machine's 120 sockets answered in the first sandbox,
  the desktop's display and a proxy of Docker's among them. Connecting is no write.
- **"Run no scripts" is not that.** Tried with four package managers, each told to run none:
  - yarn 4 ran the project's own install scripts;
  - yarn 1 ran those of a package from a git repository;
  - pnpm ran the files that its hooks load;
  - pnpm 8 and 10 wrote a patch's file outside its package.

  yarn 4 has another option that runs none. A change that asks for one of the other three is not
  checked before it is merged.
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
- **Other people's projects find what fixtures cannot.** zustand and TanStack Virtual showed nine
  faults that no fixture had:
  - an old half of a condition, broken as if it were new;
  - a partial clone, whose copy lacked files;
  - `nx affected`, which asked for a `main` that the copy did not have;
  - a test server whose own build was skipped, and one whose `vite` was not on the path;
  - a type check called `test:types`;
  - 96 "failing" browser tests whose browser was not installed;
  - a new test that could not be tried on the old code, and that nobody mentioned;
  - the lists below.
- **A fix can be one name in a list.** TanStack Virtual's `de7d70c` adds three names to two lists,
  and the check called them words: nothing to look at. Items are left out now. Two of the three are
  held by a browser test, and nothing notices when the third, `'scrollToEnd'`, is gone.
- **The scripts of a project say what its tests are, not its configurations.** vite's `test` runs
  three Vitests. The first alone, or two of them, gave a sure and wrong answer: 23 lines to check
  and none held, where 11 are to check and 12 held.
- **Some tests read the code, not only run it.** A guard that looks for a word in every source file
  found Symbiote's switches there and failed. So what fails runs once more on the change as it is
  written, before anything says that a test fails.
- **A difference of three lines was a fault, not chance.** TanStack Virtual's `c36f274` had 9 lines
  to check, and 12 in a later build. That build builds a project before its tests when they want it,
  and tells TypeScript not to check meanwhile. The compiler, asked afterwards what it refuses, read
  that too and refused nothing. Every test passed; only the older answer showed it.
- **"No test runs it" is a claim about all tests.** It was said where the tests that run the code
  want a database, or a browser that is not here. What a test imports says which files it may use,
  also when it did not run.
- **Code for TypeScript may be no code for Vite.** An old bug, played again, had its function under
  "No passing test runs this function", beside 3,862 passing tests. The function takes HTML comments
  out of a text. Symbiote had put a parenthesis before its pattern, and to Vite's parser `(/<!--`
  starts an HTML comment, so the file and its tests did not load. Then I broke every line of this
  repository and 11 public ones, and had Vite's parser, esbuild and TypeScript read the result:
  12,575 files, 1.1 million breaks, and no error but this one, in 9 files.
- **Breaks that are off have to change nothing, and a project's own tests can say so.** I broke
  every line of seven projects at once, turned nothing on, and ran their tests. That showed three
  faults:
  - a page that a test opens in a browser of its own sent notes to a server that knows nothing of
    them, and vite's tests for "no 404" failed;
  - a page that a test opens as a phone was not seen, so no test seemed to run its code;
  - the build's order not to check types stood in each `tsconfig.json`, and a test that reads one
    seemed to fail by itself.

  Now 6 of 23,997 unit tests notice the 201,863 breaks in the code: four read its text, and two
  have some milliseconds to do their work in.
- **An install can reach beyond its project.** My trial on vite deleted Chromium 1255 from this
  machine's `~/.cache/ms-playwright`, and with it this repository's browser tests. Playwright's
  installer removes what no project it knows of asks for. It knew this repository by a worktree that
  was gone. The person has to install the browser again; the check's installs delete nothing now.
- **"Done" is when nothing of it runs any more.** A test's child may outlive the program that
  Symbiote started. Under load, 47 of 200 runs left something alive, and 3 of those still wrote in
  the copy while the next run was in it. Now it is 0 of 400. That was with the sandbox. Without one
  the same fault stood until I ran the tests with every processor busy: the memory guard ended the
  largest run, still saw what that held, and ended the next run too.
- **Short names in fixtures hide a page's faults.** I opened To Check on three real changes. A place
  of 70 characters made the whole list as wide as itself. A failing test's name ran out of the
  inspector, and an older test's long name was centred. The line number 190 stood as "19" over "0".
- **"Nothing uses it" needs to see who does.** A framework calls what a page exports, and no file
  imports the page. It is said only of a module that another one imports by name. Even then it was
  wrong: of 11 exports that it named in 120 merges here, tests use 8. Symbiote had looked in the
  product's code alone. Git looks in every file now, and "only tests use it" is another answer.
- **A fact can be true and say too little.** The page said "No older test removed or switched off",
  and none was. An agent could still make a failing test pass: by a row of its table, its snapshot,
  or a helper. I found seven such ways by thinking. Twelve more came later: three from what the
  check said of its own code, seven when I wrote forty ways down and tried each, and two when I read
  it all again. Among them were an import from a fake file, `{ skip: true }`, a mock in
  `vitest.setup.ts`, and a new test with `only`. The page had named that test as switched off, and
  it was the only one that ran.
- **One test that fails by itself made 50 gaps look closed.** The spike held 37 lines of the large
  change that the product does not. `hive-reviewer.spec.ts` read its list once, while logs were
  still loading, and failed now and then under any break. I made 13 of these breaks by hand. The
  test passed 38 times of 39, and failed each time with one that it does hold.
- **What the page calls quiet or held has to be read too.** A check is wrong in two ways, and only
  "to check" is in front of a person. I read the other two groups. 82 of 7,528 changed lines had
  logic that nothing broke, and 187 of 988 held lines were brackets, comments or a page's words.
- **A bundler and a framework read some code and never run it.** `new URL(…, import.meta.url)`,
  Next's `revalidate = 60` and its `matcher`: broken, the app does not build. At Next's edge even
  asking for `process.getBuiltinModule` ends the build.
- **Code that runs once belongs to all that comes after.** A server loads a file with the first
  request that needs it, and Next makes a page before any test runs. The break seemed to belong to
  one test, or to none, so the page said "no test runs it" of what a test opens. A small Next.js app
  of my own showed it. No fixture and no public project had.
- **"Nothing to check" is a claim as well.** Vitest runs a source file that has tests of its own as
  a test file, and Symbiote leaves test files out. A change to such a file had no line to check, and
  nothing said why. Tests in Cloudflare's `workerd` failed for want of Symbiote's own notes.
- **A check has to end, whatever the tests do.** The first run of a project's tests had no limit. A
  test that waits for what is not here would have kept its card on "Checking" for ever. My first
  limit threw away what all other tests had said. Now the file that hangs is left out and named, and
  the others run on. A check that Symbiote started is over after 3 hours.
- **To stop a program is not to stop what follows it.** Told to stop, a check ended the project's
  type check at once, took that for a failure, built the project and checked the types again. It
  ended 25 s later. A new commit stops the check of the one before, so that would have been seen
  often. In a copy that is stopped nothing starts any more, and it takes less than a second.
- **A break can take the whole machine, and no fixture shows it.** I ran the check on this branch's
  own logic, breaks side by side. Four of them made a loop that never ends and takes memory at every
  turn. They held 9 GB, the machine crawled for five minutes, and Linux ended four programs that had
  nothing to do with the check. They had stood before it in Linux's line, though decision 1320 said
  otherwise. Now such a loop ends at 2 GB, and the check ends its own largest run while 1 GB is
  left. A test then showed the other half of the fault: a break that no test notices was called
  held, because its run had been ended twice. What fails while memory runs out is no answer now.
- **A test that fails once in a full run may be right.** "Linux ends its runs before anything else"
  failed on a busy machine, and it looked like bad luck. It was a race. Symbiote started a program
  and then moved it to the front of Linux's line. By then the sandbox had started its own child,
  which stayed at the back: 31 of 300 such starts, on a machine with more to do than processors.
  Symbiote now stands there itself while it starts the program, and it is 0 of 300.
- **Look at what a run leaves, not only at what it says.** I looked for leftovers once, by chance,
  and found two. A runner had gone on for six hours after its check was ended by force: a sandbox
  ends with the check, and `--no-sandbox` has none. It ends by itself now, with all that its tests
  started, once its channel closes. And the check's own tests had left 3 GB of copies in `/tmp` in
  two days, six times what all other tests left there. Each test removes its copy now.
- **A merge's checks run beside other work, so a test's limit is part of the test.** With every
  processor kept busy, 20 of the check's 265 tests failed, all of them sound: 5 s, 60 s or 120 s
  were too few. One limit of 400 s for all of them asks only that they end.
- **When a test ends is not what its report says.** On that busy machine a line that a browser test
  holds came out "to check". Its page's note had come after the test was over, so nobody asked that
  test. I blamed the note's way to the server, had the page send its own time, and a number was
  wrong again. Measured, a note is 0.4 s late at most. It was the test's end: Playwright's duration
  leaves out the start of the browser, and said 1.2 s where more than 2.7 s had passed. A test now
  lasts until its worker starts the next.
- **Two clocks do not agree on "later".** The check said "It ended before its tests did." of a test
  that never ends. Its timer had ended the run some milliseconds before the machine's clock came to
  that time. The run now says itself that its time was up.
- **The check found gaps in its own code, and faults behind them.** I ran it on a commit of this
  branch, `32511b33`. Of 47 lines 5 were to check, and 3 of those were gaps in tests that I had
  written an hour before. It ran every browser test too, and one of To Check's own failed. The
  engine had learned to break defaults, and the small shop in that spec has one that none of its
  tests held. Then I ran it on all of the branch's own logic, the engine's and the page's: 500 of
  3,527 lines were to check, in 195 places. A test for each rule, or simpler code, brought that to
  80 of 4,033 lines in 72 places. Most of those are fallbacks that only the types want. Nine rules
  were wrong, and showed it as I wrote their tests:
  - the right side of an operator on a line of its own was never broken;
  - a smaller or a moved ring of imports was told as a new one;
  - a package of the project's own was told as new;
  - `await import('node:fs')` and `ws` reached files and the network unseen;
  - `isHTTPError` and `new NetworkError` were told as network calls;
  - `oxlint-disable` switched a check off unseen;
  - a project without unit tests got an error that said nothing;
  - a partial clone was fetched file by file;
  - a copy that stands above its original in one file was not told.
- **The whole browser suite found what the new specs could not**: Escape left no field on the Git
  page any more, because the key's listener had moved into the review's own keys.

**Verification**: tests first for each part, red for the right reason. The check has 490 tests of
its own, and 17 more in a browser.

- **Everything, on 2026-12-24 at `036408fd`**: 5,343 unit tests pass, and so do the build and the
  41 browser tests of the projects window. Of the viewer's 706 browser tests 704 pass. The two
  others are not this branch's. `find.spec.ts:112` fails on `main` too, 9 times of 12: it measures a
  panel's rows, and finds a name and its key 1 px apart. `look.spec.ts:296` passed 6 times of 6
  alone, and had passed in the whole run before.
- **With another browser**: the browser tests ran on Chromium 1248, not on Playwright's own 1255,
  which my trial on vite had deleted.
- **Real changes.** The spike's eight, by the product: 360 of 2,568 lines to check in 141 places,
  772 held, 1,436 with nothing to break. The spike had 294, 1,046 and 1,228. Each line with another
  answer than the spike's was read, and the reasons are in the plan's
  [Results](../plan/v120-to-check.md#results-v120). Forty-eight answers of the feature were tried
  again by themselves, in new processes: all the same. The eight were measured before the last fix
  to when a browser test ends, and not again since. That fix can turn "to check" into "held".
- **Other projects.** Fifteen commits of seven public projects. What was wrong there is under
  Learned.
- **The switches.** Every line of 12 repositories broken and parsed, and seven of them run with
  every break in and off.
- **The sandbox.** Each way out that was found has a test that failed before its fix.
- **A busy machine.** With 32 programs beside them, the check's own tests found the faults told
  above. After the last fix the three tests that had failed passed there once. No more rounds ran.
- **The analysis is `main`'s**: 29 comparisons of the `r1` set, 859 edges, no difference. No golden
  file changed.
- **The page**, on four real changes and in every state: 1,000 to 2,560 px wide, both themes, solid
  and glass, each place opened. On the graphs of the same four changes the first paint took 183 to
  213 ms, on `main` 188 to 213 ms. A pick, a mark and a pan took as long as on `main`.

**Not verified**: a real agent that answers the list in a workspace (the tests use a stand-in, and
the spike tried it by hand); a Mac or Windows, where there is no sandbox and so no check; zod, which
installs with a tool that this machine does not have; a reader test of the new pages of the guides;
and whether a person finds a review easier. Nobody has timed one.

Merged into main (2026-12-24).
