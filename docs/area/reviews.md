# Reviews

[Index](../PLAN.md) · [Its decisions](../decisions.md#reviews) · Checked against the code on
2026-12-24

This page says how branch reviews work today. Read it before you change them. The plans listed
in the index under "Reviews" say why each part was built, as it was decided then. If a plan and
this page disagree, trust this page: it was checked against the code. Change this page in the
commit that changes what it says.

## What a branch review is

A *branch review* is a person's review of a branch's own commits, kept on their machine. It
holds the symbols they marked reviewed, their draft comments, and the *verdicts* that end each
round: Approve, Request changes or Comment. An agent reads the last verdict and acts on it when
the person asks. An approval also names the branch to merge into. The person then starts the
merge, and [the merger](merger.md) does it. Reviews of pull requests (`symbiote pr`) are not
branch reviews: their comments go to the forge, GitHub or GitLab.

Terms used below:

- A *workspace* is a branch and a worktree that Symbiote made for one agent's task. Its record
  names the branch it started `from`.
- The *main checkout* is the repository's first worktree. The *cache* is Symbiote's own folder,
  `SYMBIOTE_CACHE_DIR`, else `~/.cache/symbiote` on Linux.
- A *fork point* is the commit where a branch left another one (`git merge-base`).
- A *symbol* is a function, class, method, type or template that the change touched. Marking it
  reviewed records its fingerprint, a hash of its code.
- A *break* is one small slip that Symbiote makes in a copy of the change, to see whether a test
  fails. A *place* is code where a break went unnoticed. A change's *check* finds them (V120). It is
  not the project's own check, the commands that run before a merge lands (`merge.checks`).

## Where a review is kept

Symbiote writes each review to `symbiote/reviews/<branch>/<reviewer>.json` in the main checkout.
The branch's slashes are folders, and the reviewer is `git config user.email`. Every worktree of
the repository reads the same folder.

- **Out of git**: before the first review, Symbiote writes `symbiote/.gitignore` with `*`,
  `!config.json` and `!merge.md`. After that the file is the project's, and Symbiote leaves it
  alone. The one exception: Symbiote replaces it if it still holds, word for word, the text an
  older Symbiote wrote. To commit reviews, delete the file.
- **In the cache instead**: if `user.email` is not set, or if `symbiote/` holds files of the
  project itself. The tooltip on "Review of <branch>" says why.
- **The fields**: `about` first (what an agent should read), then `base`, `branch`, `drafts`,
  `head`, `marks`, `reviewer`, `summary`, `updated` and `verdicts`. A mark is a symbol's ID with
  its fingerprint, so a symbol that changed since is no longer marked; a file viewed is
  `file:<path>` with its blob (V90); an answer on To Check is `place:<id>` (V120, below). The file
  keeps the person's own marks only: what they imply (a file viewed reviews its symbols, V108) is
  read, never written.

## Where a review starts

- **A workspace's branch**: at the commit the workspace started from. Once the branch has merged
  its `from` branch in, the start moves to the fork point with `from`, so `from`'s commits do not
  count as the workspace's.
- **A branch picked to review against**: a person can pick another branch in the changes panel's
  **since**. The review then starts at the fork point with that branch, and the workspace's record
  keeps the pick as `against`.
- **Any other branch**: at its fork point with the default branch, computed again each time.
- **The default branch**: only if it has an upstream, from where it was last pushed to its tip.
- **"+n" on a branch's badge** counts the branch's own commits after the review's `head`.
  Symbiote sets `head` to the branch's tip each time it saves the review: a mark, a draft or a
  verdict. Commits the branch took in from its target (the default branch, or the branch it is
  reviewed against) are not counted.

## How a review ends, and what each verdict asks

The person finishes a round in **Finish Review**, the panel that the toolbar's button opens on
both pages (V119, in place of V76's Review tab): a summary, the verdict and what each asks,
whether the branch merges cleanly, how many comments are drafted. Symbiote appends the verdict to
`verdicts`, at the reviewed commit (`head`), with its comments, and clears the drafts.

The panel then says what was recorded and offers what comes next. **Copy for the Agent** puts the
same verdict on the clipboard as text. On a workspace's branch, **Send to the Agent** puts that
text in the workspace agent's input box instead. After an approval, **Merge into main** queues the
merge, its choices beside it. Once that merge landed the panel says so, at which commit, with
**Show the Merge** (`MergeNow` finds it among the merges by the head reviewed): a review opened
again does not offer the same merge twice. **Write another** brings the form back.

| Verdict | What the agent does when asked |
|---|---|
| Request changes | Fixes each comment in new commits, then says per comment what it changed |
| Comment | Answers each comment; changes code only where a comment asks |
| Approve, with `into` | Nothing: the person merges with **Merge into ▾**, and the merger does the merge. Through Symbiote's MCP, the approval queues the merge in the same Confirm (MC3) |
| Approve, without `into` | Pushes the approved commits if the project's rules say to push. Only a review of the default branch's own unpushed commits has no `into` |

On the page, Approve and **Merge into** are two presses, and neither waits for a Confirm. Through
Symbiote's MCP (MC3, decision 991), `finish_review`'s approve asks once, "Approve fix/a at abc1234
and merge it into main", and its yes takes the same two steps in the same order: the verdict
recorded, then the merge queued (`approveAndQueue`, `packages/cli/src/approve-merge.ts`). With
`merge: false` it records the verdict alone. A queue that refuses after the approval is said, and
the approval stands. `queue_merge` on a branch nobody approved, a workspace's or not, approves its
tip in its one Confirm too (decision 992); that verdict's summary says it was not reviewed in
Symbiote.

Symbiote pushes nothing on Approve. The `into` an approval names is the branch the review was
made against: the workspace's `against`, else its `from`, else the default branch.

A verdict can carry `via`: `nucleus` or `mcp` when an agent of the person's wrote it on their
Confirm, `hive` when Hive approved a workspace it drives, to land it (HV4, decision 767). Hive's
approval is written in the person's review file, the one the merger reads; its summary says what
was checked and reviewed, and Git's page says **Approved by Hive**.

A comment carries its file, side (`head` or `base`) and line at the reviewed commit, the line's
code, the innermost symbol holding the line, the text and an ID. A comment without a line is
about its whole symbol.

A verdict's `tests` are the places where the person asked for a test (V120): id, path, line, name,
what was broken there or which code no test runs, and which tests had no say. The server writes them
from the check it keeps, not from what the page sends, and refuses a review whose places a newer
check no longer has. The agent reads the same words as in Symbiote's own message, the prompt
`check.tests`.

## How agents learn the rules

Symbiote writes `symbiote/AGENTS.md` beside the reviews. It says what each verdict asks, how to
resolve a conflict (on the branch, never on the target), and what an agent must never do, such as
rewrite reviewed commits. Claude Code loads that file by itself when it reads a review there.
Other agents follow `about`, the first key of every review file. A project can replace the text
with its own `reviews` prompt ([configuration](../reference/configuration.md)).

## Conflicts before the merge

While a branch review is open, Symbiote checks in the background whether the branch merges
cleanly into its target, with `git merge-tree`. The check touches no checkout, index or ref.
Finish Review and the workspace's page show the result, and each conflicting file has a button
that opens it in VS Code. The result is not stored.

## A review's page

Since V119 a review is one page on the window's frame (decisions 1254, 1255), with one toolbar for
its sides, **Files** and **Graph** (key `g`), and since V120 **To Check** before them on a branch's
review that can have one (keys `1`, `2`, `3`). It opens on To Check when its check is done as the
page opens, else on Files. `?view=check|files|graph` keeps the side on reload; Files stands in the
address only where To Check is there too (`diffPage` and `withDiffView` in `shell/pages.ts`):

- **The toolbar** (`PageHead`): back, the title (the workspace's or the request's, else the
  commits compared), the branch and what it goes into, the switch, previous and next, **Open in VS
  Code**, **⋯** (the next file not viewed, the next change not reviewed), **Finish Review…**, the
  inspector's button (`]`). Under 740 px the toolbar takes two lines, and Finish Review hangs from
  the toolbar, not from its button.
- **The list** stands in the sidebar's place (`PageSidebar`), the same on Files and Graph:
  **Files**, with each file's findings and comments under it, and **Changes**, with the search. `[`
  hides it. At its foot is how far the review is. To Check has a list of its own, its places.
- **The inspector**: the change's facts (`ChangeFacts.tsx`: the commits, the files, the symbols, the
  findings by severity, what changed since the last review), or on Graph the picked symbol's
  details. On Files the facts are away until `]`. Under 1,280 px the inspector lies over the page.
- **The canvas** (`CanvasCard.tsx`) fills its pane under the summary. **Show** holds what the graph
  draws, the legend and the small map, which is off until ticked (`symbiote.viewer.small-map`).

The same page is served without the shell around it by `symbiote pr` and for `?graph=`
(`AloneFrame` in `shell/WindowFrame.tsx`). What a review says of a state is a sign and a word
(1257): `SeveritySign.tsx` has a finding's signs, `FindingWords.tsx` its sentence with the names
as code.

## To Check

V120: a branch's review starts with the code that no test holds. Symbiote breaks each changed line
on purpose, one small slip at a time, and runs the tests that reach it. What nobody noticed is a
*place*, and the person answers one place at a time. A line that a test holds is watched, not proven
right: of 14 real bugs, tried with the tests of their day, the faulty code of 4 was marked.

### What is broken

`breakFile` (core, `breaks.ts`) rewrites a changed file with all of its breaks in it, each behind a
switch: `globalThis.__symbioteBreak?.(12)`. A break only inserts text, so nested ones fit together,
and one build serves them all.

- **Broken**: a function does nothing; a condition is turned round, or loses a half; a limit moves
  by one; a sum has the other sign; a line, a field, an item of a list, a default or a fallback is
  left out; a value is empty, or true; a pattern matches nothing. Only what stands on a changed line
  is. Of a statement that was there before, a new part is broken where it begins its line.
- **Left alone**: words, looks, types, imports, log lines, what changes nothing, and what a React
  hook only watches. A list or an object of more than 40 new rows with no function among them is a
  table: data, broken as a whole.
- **Left alone too, because nobody runs it** (`readUnrun`): what a bundler or a framework reads in
  the source as it is written. `import.meta.glob(…)`, `new Worker(new URL(…))`, Next's settings of a
  page and its fonts, what Angular's decorators name. Broken, the project does not build. Styles in
  code are looks (`isStyles`; `*.css.ts` whole).
- **A test file is never broken**: one by its name, and one that the project ran as a test, whatever
  its name. Code with tests of its own (`if (import.meta.vitest)`) is code, but for these lines
  (`ownTestLines`).
- **What the compiler refuses** is held: no slip can write it (`refusedBreaks`, asked by ts-morph's
  own compiler, never the project's).
- **A line is held** where a noticed break starts, or where it has code inside one. A bracket, a
  comment, and a page's tags and words are none (`codeLines` in `places.ts`).
- **A place** (`checkPlaces`) is the breaks nobody noticed within six lines of each other in one
  function. A function that can do nothing at all without a test failing is one place, with all its
  changed code. Each line to check belongs to one place, the smallest round it, so the places' lines
  add up to the count that the page shows.

### How a change is checked

`toCheck` in the CLI's `to-check.ts`, run by `symbiote to-check <base> [head]`. `symbiote view` runs
the same command as a process of its own, at the lowest priority, first to go when memory runs out.

1. **The copy**: a repository of its own in `<cache>/to-check/<repository>/copy`, which borrows the
   objects and shares nothing else. Its packages are copied, not linked. It has the default branch
   by its name, at the commit the change left it, because a build may ask git what is not in `main`.
   What a partial clone left at its remote is fetched into the person's repository first. One check
   at a time uses the copy on a machine, told by a lock (`command-to-check.ts`).
2. **The install** (`to-check-install.ts`), when the packages are not those of the last check:
   outside the sandbox runs only the default branch's own install, code the person merged, in a copy
   that starts empty. What the change adds is fetched there too, with no script run, and with
   nothing of the change beside it but its package files. What could still run or write outside has
   no check until it is merged (`to-check-packages.ts`): a change to how packages are installed
   (`.npmrc`, `.pnpmfile.cjs`, pnpm's own settings), a new package from neither the registry nor the
   project, a link in the place of a package file, a patch that leads out of its package.
3. **The type check** (`to-check-project.ts`), before anything is broken: the project's script for
   it, else the compiler in another script, else Next.js's own. Where it finds errors it is run
   again after the project's `build`. It fits, does not fit, or did not run (`types.broken`).
4. **The unit tests** (`to-check-unit.ts`, `to-check-vitest.ts`), for each Vitest that the project's
   `test` script runs, through the scripts it calls (`to-check-scripts.ts`, `to-check-suites.ts`):
   all of them once with nothing broken, which also says which test reaches which break; then each
   break under its own tests, in warm runners. A failure counts only when the same test then passes
   without the break, and fails with it again: a stall of the machine fails a sound test, and not
   twice with a pass in between. Where tests do not start, load or pass, the project is built once,
   with the breaks in it, and they run again. What still fails runs on the change as it is written:
   a test may read the code's text, and find the switches there. One that passes then is not said to
   fail, and has no say.
5. **The browser tests** (`to-check-browser.ts`, `to-check-together.ts`), for what is left: the
   whole suite once, then the 12 likeliest tests of each break alone, then up to 12 breaks at once
   under the rest, each run stopped at its first failure. The project's `build` runs once before,
   and in the first run the server's own command whole: it may build another app. Later runs leave
   out its parts that say "build", never its last part, which is the server. A page finds its break
   in the browser's name, which gets it from the configuration that Symbiote writes, also where a
   test opens the page as another device (`playwrightConfig`). Tests whose browser is not installed
   count as not run (`lacking`). An hour is the most they get (`LONGEST_BROWSER_MS`): what was not
   tried by then stays as the unit tests left it, and `why` says so.
   - **What runs once** (`Reach`). Code at the top of a file runs as the file is loaded, and holds
     for all that comes after. The switch is told so (`__symbioteBreak?.(12, 1)`). Such a break
     *stands* in its program, and belongs to each test that asks this program something: the door
     notes each request.
   - **What ran in a program that is gone** (`Reach.made`), such as the build, is tried in a second
     turn, on an app made anew with the break on: one run at a time, after all others.
6. **The new tests on the old code** (`to-check-old.ts`): each should fail there.

**What had no say is told apart.** Tests fail with nothing broken, do not load, never end, or cannot
run here. A place then says that no *passing* test runs it (`CheckPlace.silent`), and names the test
files that use its file, by what they import (`absent`; `usersOf` in `to-check-vitest.ts`). The
agent is not asked at those.

**Runs side by side have files of their own** (`Box.ownFiles`), at the copy's own path, and share
its packages and its git. A run is over when its sandbox's first process is gone, and without a
sandbox when none of its process group is left: Symbiote ends what stays behind.

**Memory** (`to-check-memory.ts`, on Linux). A broken loop takes 1 to 5 GB a second. So the program
of a broken unit test file has a heap of 2 GB at most (`HEAP_MB`), unless the project sets one.
Under 1 GB left on the machine, the check ends the largest of its runs, and starts none beside
another. What it starts is the first that Linux would end. A test that failed while a program was
ended for want of memory (`Box.shortages`) said nothing: it is asked again alone, and that answer
stands. The first run of all the tests goes again with half the workers.

Everything but step 2 runs in a sandbox (`to-check-sandbox.ts`): bubblewrap, with no network, and
the file system read only but for the copy and the run's own folders (a home, `/tmp`, `Box.out`).
None of the person's secrets are in its environment, and no program of the machine's answers it:
`/run`, the desktop's folders and every socket in the file system are covered. A machine without
bubblewrap has no check, and neither has a Mac. `--no-sandbox` is the person's own choice on the
command line; `symbiote view` never passes it.

`confine` has a second caller, Hive's running reviewer (`hive-folder.ts`). Only that one may leave
the network and the sockets open (`Confined.reaches`, decision 1382). To Check never does.

**Symbiote works in the copy from inside the sandbox too** (`Box.git`, `Box.write`, `Box.take`).
What ran there may have left a link that leads out of the copy, or a git setting that starts a
program. A run cannot write in the copy's `.git`. It has its packages' own commands first on its
path, as a package manager gives a script, and that path is set inside the sandbox only.

### What Symbiote reads of both sides

`readChange` (`to-check-read.ts`) reads the changed files as they were and as they are, and asks
core's pure functions. No test says any of this. Each is a fact for the person, not an error.

- **Older tests** (`compareTests`, `test-changes.ts`). A test of before is paired with the one that
  it is now: by its name, else by its words, so one that was renamed or moved is no new test. Each
  one whose words changed is then told: *removed*, *switched off* (always, or in some places),
  *expects something else*, or *changed, and expects the same*. What it expects is a value, a row of
  a table of cases, a snapshot, how many checks it makes, or the project's own check, such as
  `expectRows(page, 3)`. Its options are words of it: `{ retry: 5 }`, but not how long it may take.
- **Tests that others leave out.** A test or a block with `only` is told by itself. A test whose
  file lost its `.test` or `.spec` name is off, unless some suite ran that file (`renamed`).
- **What tests share** (`testsIn`, `test-cases.ts`): the constants, enums, helpers, hooks, mocks and
  imports of a test file, by their own names. An import counts by the file it means, so a moved file
  is no change. A helper that went into a file of its own is compared there. Types are none, and so
  is what only holds tests, such as a loop or a function that makes them.
- **Tests' code outside a test folder** (`to-check-read.ts`). A file that a configuration runs
  before the tests, such as `vitest.setup.ts`, is a test file (`setupsIn`). One that is for tests by
  its name, such as `src/test-utils.tsx` or `src/mocks/api.ts` (`FOR_TESTS`), is compared like one,
  and it is broken all the same: a product may ship it.
- **Settings of tests, types and lint** that code of before runs under: a configuration, a
  package's script that tests or checks (`SETTINGS`, `isCheckedOtherwise`), and Symbiote's own
  `review`, `merge.checks` and `.symbioteignore`. They are named, and not read. A branch's own
  `review.skip` counts only once it is merged: the page goes by the main checkout's.
- **Test data**: a changed file that tests read, such as a picture's snapshot or a file in
  `fixtures/`, by its name. A snapshot of text is compared case by case. A review leaves these
  folders out by itself; the check leaves out only what `review.skip` names.
- **Copies, exports, rings, packages** (`code-fit.ts`). An export is told only where another file
  imports its module by name, and where git finds its name in no other file, whatever the language
  (`usedNowhere`). Where only tests have it, the page says that. A ring of imports is new when it
  has a file that the changed file's old ring had not.
- **What new code reaches** (`reaches.ts`): calls that delete, start or end a program, or use the
  network, by what the file imports; code that asks whether a test runs it, such as
  `process.env.VITEST`; and comments that switch a check off.

### When, and what the card says

- **By itself** once a normal-mode workspace's agent ended its turn with new commits and has been
  quiet for 10 s (`to-check-service.ts`, asked as a workspace is read). The card says **Checking**
  until it ends, then **Ready for review** with "5 to check", so the person is called once. No card
  waits for ever: when no unit test file ended for 10 minutes (`SILENT_MS`), those at work are left
  out and named (`endless`), and a check is over after 3 hours (`LONGEST_MS`).
- **On a press** for any other branch: **Check This Change**.
- **Never** for a pull request, in Hive mode, or on a commit the person already judged. What an
  agent finished before `symbiote view` started waits for its review to be opened.
- One at a time, and none starts while the merger or Hive runs the project's check. A new commit, a
  verdict or **Stop** ends it.
- The answers are kept by their two commits in `<cache>/state/<repository>/to-check/`, the newest
  200.

### The agent first

Once a check that began by itself is done, its places go to the workspace's agent in one message
(`to-check-agent.ts`): a test for each, or the code taken out, or a line `path:line: why`. Its
commits are checked again, and what is left is the person's, with the agent's reason at its place. A
place is asked about once, also when a test holds part of it since. An answer to Symbiote's list is
the person's to read whatever it leaves; after somebody else's word, places not asked before go
again. The asks are kept beside the answers, in `asked/`, and go with **Clean Up**.

### The page

- **The list**: the places by file, then **Older tests, changed**, then **New tests**. Over 15
  places (`MANY_PLACES`) a row is a file.
- **An answer** is a mark, `place:<id>`: `right:<hash>` holds while the code round the place is the
  same; `test:<head>`, `asked:<head>` (a test asked for in a review that was sent) and `said:<head>`
  (a comment) hold for this version only.
- **The three counts** are the lines to check, which go down with each answer, those held, and those
  with nothing to break.
- **"Symbiote checked"** (`check-facts.ts`) says what Symbiote saw itself, what is wrong first. It
  never repeats what the agent claims.
- **The commits stay** those the review was opened on. When the agent has others since, the page
  says so, with **Open Them**.

## The Files page

Where a review has no check that is done, it opens on its **Files** page, on the first file in order
of risk (V102, below). A file shows git's diff of the whole file, folded to 3 lines of context, on
the page's ground from edge to edge, its findings' words at the end of their lines. On a branch
review, every line shown takes a comment. Under `symbiote pr`, only added and removed lines take
one, because forges accept comments only in their own hunks. A comment's form comes into view whole
as it opens. A diff over 5 MB is not sent, and a file's diff draws 2,000 rows before **Show all**.
Code that Symbiote broke with no test failing is marked here too, once the change is checked (V120).

A file is marked **Viewed** with its box or `v`. The mark is kept in the review's `marks` as
`file:<path>`, valued with the file's blob (`git diff --raw`, its base blob for a deleted file),
so a file changed since shows unviewed again. A comment under its line can be written again with
**Edit**, and Ctrl+Enter in the summary finishes the review.

Since V108 the two kinds of marks meet (983). A file viewed at the blob it has now reviews its
changed symbols on Graph, and a file whose changed symbols all carry their own current marks reads
viewed on Files. Both are derived when read (`derivedMarks` in `diff/review.ts`), never stored:
`useReview` keeps the person's own marks, saves only those, and gives both pages the derived ones,
so an older review loads as it was and reads with what it implies. A symbol is in its file as
`fileFindings` places a finding (the head's file, the base's for a removed symbol, a renamed
file's old path held under its new one: `fileSymbols`). The blobs come from the server that keeps
the review: `useReview` reads `./api/files` through the read the Files page's list makes, once
per graph (`readChangeFiles`). Without blobs (a graph opened from a file, or before the read
arrives) a file reads viewed through its symbols only. The toggles keep the two meeting: `r` on a
symbol reviewed through its file's mark drops that mark and gives the file's other symbols marks
of their own; `v` on a file viewed through its symbols unmarks them; `R` (Shift+R, 985) marks
every changed symbol of the picked symbol's file in one write, and again unmarks them.

Since V108 both pages show one progress line (984), since V119 at the list's foot
(`ReviewProgress` in `Sidebar.tsx`): "10 of 18 files viewed" under Files, "19 of 19 changes
reviewed" under Changes, a thin bar of the same count, and both in the tooltip. When nothing is
left it is a check with both counts. **⋯** goes to the next thing left after the current one,
wrapping: **Next Change Not Reviewed** in the change list's order on Graph, **Next File Not
Viewed** in the order of risk on Files. A stylesheet or a test file drawn as one card is one
change. The line counts the whole change (`progressLine`): the list's `--since` filter does not
apply to it.

Since V93 a diff of TypeScript, JavaScript or HTML is in colour, the Files page's and a symbol's in
the detail panel (decision 889, replacing 845's "none"): `ui/syntax.ts`, a tokenizer of our own,
line by line with a block comment or a template string carried over; 2,000 rows in 2.8 ms
median. Each use in the details opens in VS Code by the arrow at its line's end (888). A finding's
title is its message (890).

Since V99 a pick lands readable. The reading zoom puts the graph's 12 px names at the size of the
person's code (V119, amending 967, which took the body's): 1.17 for 14 px, 1.08 and 1.25 for
Settings' Compact and Large (`readingZoom` in `graph/mapzoom.ts`). The zoom control calls it 100 %
(`zoomPercent`). A pick whose name would be drawn under 11 px comes to it; a readable pick in view
moves nothing, and one out of view is panned to at the person's zoom (966, amending 886;
`pickView`). The first layout is fitted whole once drawn (886), and no fit comes closer than the
reading zoom: the first, Focus, a group's reveal, a file or a frame clicked on the map. Where the
inspector lies over the page, the pick is centred in what shows beside it (`data-makes-room`).

The picked symbol's lines are drawn over every other, taking no pointer (836). Since V119 they go
around the cards between (`graph/routes.ts`): where React Flow's curve would meet a card, the line
passes that column at the nearest free height. A line back to the left leaves from the left side,
and one to a card straight under goes down from the foot. Only those lines are routed, from the
layout as it stands: no card moves, and every other edge stays React Flow's own. On Bitwarden's
737ee3f a pick costs 1 to 3 ms, and 79 ms with 452 lines. Every line runs under the boxes (V119):
a box is a wash the lines show through, and its name, and a project's, has a ground of its own, so
no line goes through a word. V90 drew the picked symbol's over the cards, which hid them. Of the 990
lines of 737ee3f's 86 changed symbols, picked one by one, 9 find no way around a card and pass under
it, all in the whole change; with Focus on, none.

Since V109 the Graph page opens on the riskiest finding (986, amending 886's first fit and 966).
A change with an error or a warning opens on its first error in the list, else its first
warning: the symbol picked, Focus on (its links and type references, V101), its details open. The
first time the page shows a graph, nothing picked yet, `useFirstView` sets the pick and Focus
while App renders, so the worker lays out the focused view first. A pick carried from Files
(V104's `g` on a line) is kept instead. The first fit and Focus's fit come to the reading zoom
around the pick when the whole fit would draw its name under 11 px (`unreadablePick` in
`Canvas.tsx`). `F` (Shift+f) goes to the whole change from any pick, fitted as the first layout is
(`framing`), and from the whole change back to the riskiest finding; the choice is kept in the
browser and by Symbiote's window (`FIRST_VIEW_KEY`), and the page opens on it next time. A change
with only infos, or none, opens as before, and `F` does nothing there.

Since V100 the page counts what its list says: a line per severity, infos as "notes" (968, amending
839), since V119 among the change's facts. Each is a button: on either page it goes to the first
finding of its severity in the list and focuses it. A `signature-changed` info whose change is
compatible, or that leaves no user untouched, is *settled* (`settled` in `graph/flow.ts`). The
list folds the settled ones into one row per project, below the files, opened on a click (969,
`foldFindings` in `diff/review.ts`), and the facts do not count them. On the map, a file's name
takes the colour of its worst listed finding, and its box draws its symbols' counts at their
cards' top-right corners (`.map-count`), scaled like the names (970). The box draws them because
the map draws a box and its name above its cards. In a project's frame, the frame draws them
instead, above its name (998, V96, amending 970): the map draws a frame above its files. Since V119
a count never hides its file's name (1290): where the name, as large at every zoom, would run past
that card, the count stands just under it (`clearOfName` in `graph/map-labels.ts`).

A finding's sentence is the page's, not core's (V119, 1276): "was removed but is still used by
render", where the graph JSON, `symbiote diff` and a posted review say "is still used by 1 symbol:
render" (`findingMessage` in `diff/finding-message.ts`).

Since V102 the list is in order of risk (973, amending 431's first file), and the page opens on
its first file. Files with listed findings come first: the worst severity first, then the most
of each severity in turn. Then other code, then tests (a `.test.` or `.spec.` name, or a file in a
`test/`, `tests/`, `__tests__/` or `e2e/` folder), then every other file. Each group keeps git's
order. A finding counts in its symbol's file (the head's, the base's for a removed symbol), and
a settled change does not count (`fileFindings`, `riskOrder` in `diff/file-order.ts`). The order
comes from `useReviewFiles`, so `j`/`k` and the arrows walk it. Under each file stand its listed
findings, sign and words, then its comments (V119, in place of 974's count on the row;
`FileList.tsx`, `review-list.ts`). A sentence of more than 150 characters is cut at four lines,
whole in its tooltip. The row's accessible name gives the severities and the comments. A
workspace's Changes panel keeps git's order.

Since V105 a stylesheet is one thing to look at and to mark (979–980). A file whose changed
symbols are all stylesheet symbols, two or more (`stylesheetFiles` in `graph/flow.ts`), is one
card on the canvas, `rules:<file>`: its name, its counts by kind of change, its rules' findings.
Its symbols leave the layout and their links become the card's (`foldStylesheets`). A click opens
it as a group opens (`expanded`, `toggleSummary`). A pick inside a closed card rings the card and
leaves it closed; Focus on it opens it. In the change list it is one row: a box marking all its
rules, a caret showing them (with no box of their own). The progress, the count of Changes and
`j`/`k` count it once (`reviewItems` in `diff/review.ts`), `j` landing on its first rule, and
marking any of its rules marks them all (`toggleMark`): the marks stay one per rule, by
fingerprint.

Since V103 the detail panel's code wraps at its width (975; the panel is 376 px at first, from 320
up to 60 % of the page as the person drags it, V119): a wrapped line
goes on under its own code, at its indent (`hangOf`, at most 8 columns), in its row's colour, its
line number beside its first line. Its rules are the panel's own, `.symbol-code`. A changed
signature is one (976): `signatureDiff` strikes the removed words and marks the added ones, and
draws the two whole when more than half differs. Past 400 characters `foldSignature` keeps 60
around each change (an unchanged one its first 300), with **Show the whole signature**. Core cuts
a signature at 2,000 characters (`MAX_DISPLAY`), not 300.

Since V104 `g` follows the pick (977). With a symbol picked, `g` opens its file on Files with
its first changed row centred and boxed: its first added row, else its first removed one, else
its first row. A removed symbol, and one whose old lines are in another listed file (moved),
shows its removed rows in the file it left (`symbolFocus`, `firstChangedRow` in
`diff/file-diff.ts`). A symbol in no listed file leaves Files as it was. On Files, every row
takes a click once the graph is there, and the row clicked is boxed. `g` then picks the
innermost symbol holding that line (`symbolAt`), while its file is shown. The page switch does
what `g` does. The panel's **Show in the file** (978, over its code) does it too, where the file's
diff is served. A row asked for past the 2,000 rows drawn draws every row.

Since V118 the Graph page says what a change is for (1247–1252). A band above the canvas, a card
until V119 (`SummaryCard.tsx`, its words in `diff/summary.ts`), gives what the branch does (a
workspace's brief as the review page reads it, else `symbiote pr`'s pull request description, else
the commits' subjects; both from a relative `./api/about`), what it touches (counted from the graph,
its tests apart, by the files git lists: a `test(…)` is no symbol, 1339), and what to check first (the list's first error or warning, a click picking it;
else the notes in one line). It folds to one line, kept in the browser
(`symbiote.viewer.summary-card`). The canvas draws only the repository's own code: an untraced call
(`unknown`) or a package export (`external`) is never a card, whatever **Unchanged code** says; the
panel says the package calls the branch added or dropped and counts the untraced ones (`outsideCode`
in `diff/detail.ts`). A test file with two or more changed symbols is one card, `tests:<file>`, with
its top-level code, folded as a stylesheet is (`cardFiles`, `cardId` in `graph/flow.ts`); one row,
one item, one mark. A card counts what the list says: a settled change only in the list's fold. The
words are the human-review-graph spike's glossary: "12 callers" or "12 places use it", "It calls or
uses 92", **What calls it** (a type: **What uses it**), **What it calls or uses**, a link's verb on
its row, the kind of change a word on its card, toggles **Only its links**, **Unchanged code**,
**Type uses**, a legend of the three kinds of line only. A card is its name with its sign and word,
and its signature under it (V119): 50 units high, 208 to 448 wide, its kind and "not changed" in the
tooltip. `nodeWidth` estimates it from characters, so a size or a padding in `SymbolNode.css`
changes with its number in `flow.ts`. A card reviewed, or not changed since the review, steps back:
its box's ground and quiet words, never faded (V119), so its words are still 4.5:1 and a line behind
it stays behind it; on the map, where a block has no words, it fades. The detail panel shows a
symbol's code first (1252, superseding 841): the head, its findings one line each in it (V119, in
place of 1252's line to them), its code (80 rows before **Show all**; with none drawn, its signature
and members), the comment box and **Reviewed**, its links, its signature and members.

## Opening a review

While a review's change is analyzed, its page shows the six steps of the analysis as a timeline
(`DiffProgress.tsx`, V90). Each step's time is what the page saw: it asks every 500 ms, so a step
that started and ended between two asks has no time, and the step before holds it. Beside the
steps, what needs no graph: the change's files, which the server reads from git for the pair
before the graph exists, and for a workspace's branch the agent's newest report, its commits and
its brief. The commits show only when the workspace's changes start at the review's own base. The
Files page opens meanwhile, read only: comments wait for the graph, because a comment names the
symbol holding its line. Its list is in git's order until the graph arrives. Then it takes the
order of risk, and the file open stays open: App holds the first file by path while Files is
shown, and the first graph does not reset it (V104, in place of V102's `useKeptOpen`).

## Where things are

| What | Where |
|---|---|
| Where reviews are kept, the review files, finishing a review, the merge check | `packages/cli/src/reviews.ts` |
| Where a review starts | `packages/cli/src/review-base.ts` |
| The text of `AGENTS.md` | the `reviews` prompt, `DEFAULT_PROMPTS.reviews` in the CLI's `prompt-text.ts` |
| To Check, what is broken and what the tests say (core, pure): the breaks, the places, what the compiler refuses, the tests of both sides, the facts in the code | `packages/core/src/lang/typescript/breaks.ts`, `places.ts`, `refused.ts`, `test-cases.ts` (what is in a test file), `test-changes.ts` (both sides compared), `code-words.ts`, `code-fit.ts`, `reaches.ts`; its types, `packages/core/src/to-check.ts` |
| To Check, the run | `packages/cli/src/to-check.ts` (the steps), `to-check-runs.ts` (what the suites say together), `to-check-read.ts` (what git says of the change), `to-check-box.ts` (the copy, and what is done in it), `clear-folder.ts` (deletes what a test locked too; Hive's reviews use it as well), `to-check-memory.ts` (what a broken loop may take), `to-check-sandbox.ts`, `to-check-install.ts`, `to-check-packages.ts` (what waits until it is merged), `to-check-scripts.ts` and `to-check-suites.ts` (what the project's scripts run), `to-check-project.ts` (types, build), `to-check-unit.ts` and `to-check-vitest.ts` (the runner in the project's Vitest), `to-check-browser.ts`, `to-check-together.ts` and `to-check-report.ts`, `to-check-planted.ts` (what is put in the copy), `to-check-old.ts`; the command, `command-to-check.ts` |
| To Check under `symbiote view`: when, one at a time, the answers, the agent first, the settings | `packages/cli/src/to-check-view.ts` (put together), `to-check-service.ts`, `to-check-runner.ts`, `to-check-store.ts`, `to-check-agent.ts`, `to-check-ask.ts`, `to-check-setting.ts`; `GET`/`POST /api/check` in `server-sites.ts`, `/api/settings/to-check` |
| To Check, the page | `packages/viewer/src/diff/CheckPage.tsx` (its states), `CheckList.tsx`, `CheckPlace.tsx`, `CheckTests.tsx`, `CheckAnswers.tsx`, `CheckFacts.tsx`, `CheckPage.css`; the items and their answers, `to-check.ts`; the facts' words, `check-facts.ts`; `useToCheck.ts`, `useCheckReview.ts` |
| To Check elsewhere: a workspace's row, the Overview, Settings | `workspaces/row-words.ts`, `overview/normal-overview.ts`, `settings/BeforeReview.tsx` |
| The page: its toolbar, the list, the inspector, both sides | `packages/viewer/src/diff/App.tsx`, `DiffHead.tsx` (the title, the switch, the tracks), `ChangeFacts.tsx` |
| The list: the files with their findings and comments, the changes, the search, the progress | `packages/viewer/src/diff/Sidebar.tsx`, `FileList.tsx`, `ChangeList.tsx`; what stands under a file, `review-list.ts`; a finding's sentence, `finding-message.ts` and `FindingWords.tsx` |
| Finish Review: the verdict, what comes after it, the merge | `packages/viewer/src/diff/FinishReview.tsx`, `ReviewMerge.tsx` (`MergeChoices` is `workspaces/`'s) |
| The marks, the drafts and the verdict picked, for both pages | `packages/viewer/src/diff/useReview.ts` |
| The marks and drafts saved to `symbiote view`: one write at a time, and what is not written when the page goes goes with it, kept alive | `serverStore` in `packages/viewer/src/diff/store.ts` over `packages/viewer/src/ui/saves.ts`; `/api/state` in `packages/cli/src/server-sites.ts`, its requests in the order they came (`turns` in `server-http.ts`) |
| The Files page and its diff | `packages/viewer/src/diff/FilesPage.tsx`, `packages/viewer/src/diff/file-diff.ts` |
| The Graph page's first view: the riskiest finding, `F`, the kept choice | `riskiest`, `viewAfterF` in `packages/viewer/src/diff/first-view.ts`; `useFirstView.ts`; `framing` and `unreadablePick` in `Canvas.tsx` |
| Graph and Files following the pick: `g`, the page switch, **Show in the file** | `follow` and `pickedLines` in `packages/viewer/src/diff/App.tsx`; `symbolFocus`, `firstChangedRow`, `anchorKey`, `foldsDrawn` in `diff/file-diff.ts`; the button in `DetailPanel.tsx` |
| The Files page's order and each file's findings | `riskOrder`, `fileFindings`, `fileKind` in `packages/viewer/src/diff/file-order.ts`; applied in `useReviewFiles` (`FilesPage.tsx`) |
| The findings by severity in the facts; the settled ones' fold | `packages/viewer/src/diff/ChangeFacts.tsx`; `foldFindings`, `findingCounts` in `diff/review.ts`; `FileList.tsx` |
| The picked symbol's lines, around the cards | `packages/viewer/src/graph/routes.ts`, drawn by `RoutedEdge` in `diff/Canvas.tsx` |
| Findings on the map: a file name's colour, the counts | `layoutFlow` in `packages/viewer/src/graph/flow.ts` (`FileData.severity`, `counts`), `FileNode.tsx`, `map.css`; in a frame, `mapLabels` in `graph/map-labels.ts` and `ProjectNode.tsx` |
| The marks both pages read (a file viewed and its symbols), `R`, the progress line | `derivedMarks`, `fileSymbols`, `viewedIn`, `toggleMark`, `toggleFileViewed`, `toggleFileSymbols`, `progressLine`, `leftAfter` in `packages/viewer/src/diff/review.ts`; `useReview.ts`; `readChangeFiles` in `diff/change-files.ts`; `ReviewProgress` in `Sidebar.tsx` |
| A stylesheet as one card, one row and one item | `stylesheetFiles`, `foldStylesheets` in `packages/viewer/src/graph/flow.ts`, `StylesheetNode.tsx`; `reviewItems`, `reviewProgress`, `toggleMark` in `diff/review.ts`; `ChangeList.tsx` |
| The summary: what the branch does, what it touches, what to check first | `packages/viewer/src/diff/SummaryCard.tsx`, `diff/summary.ts`; `./api/about` in `packages/cli/src/server-sites.ts` (`subjects` in `command-diff.ts`'s `changeFiles`; `pullRequest` from `command-pr.ts`) |
| Only the change's own code; test files as cards; the panel's package and untraced lines | `layoutFlow`, `cardFiles`, `cardId`, `canvasLabel` in `packages/viewer/src/graph/flow.ts`; `outsideCode`, `neighbourGroups`, `linkVerb` in `diff/detail.ts` |
| Opening a review: the steps, their times, what needs no graph | `packages/viewer/src/diff/DiffProgress.tsx`, `analysis-steps.ts` |
| The files before the graph exists | `pairFiles` in `packages/cli/src/server-sites.ts` |
| Comments and sending a verdict | `packages/viewer/src/diff/comments.ts` (`POST /api/review`) |
| The page as a browser spec uses it: the list's sides, the Show menu, the facts, Finish Review, the progress | `packages/viewer/e2e/review-page.ts` |
| The reviews list | `GET /api/reviews` in `packages/cli/src/server-sites.ts`; `branchReviews().list` caches each review's git (V94); pushed to pages as the `reviews` part of `/api/events` (`packages/cli/src/events.ts`) |

## Decisions in force

The table gives each decision as it holds today. A decision's row in its plan can say otherwise,
when a later decision or a fix changed it.

| # | The rule now | Made in |
|---|---|---|
| 71 | Reviews live in `symbiote/reviews/`, out of git through a `.gitignore` Symbiote writes once (now also un-ignoring `merge.md`) | [V15](../plan/v15-branch-reviews.md), changed by [a fix](../journal/fix-merge-md-shared.md) |
| 72 | A review is keyed by the branch name without its remote; marks are checked by fingerprint | V15 |
| 73 | One file per reviewer, named by `user.email` | V15 |
| 74 | A branch that is not a workspace's starts at its fork point with the default branch | V15; the default branch by 81, a workspace by 471–474 |
| 75 | The cache keeps compare-mode pairs and `symbiote pr` reviews | V15 |
| 76 | A round ends with a verdict at the tip; the drafts are cleared | [V16](../plan/v16-finish-review.md) |
| 77 | The agent reads the last entry of `verdicts`; **Copy for the agent** gives it as text | V16 |
| 78 | A comment carries file, side, line, symbol, code line, text and ID | V16 |
| 79 | A branch badge shows "+n" commits since, else ✓, ✗ or …, as a filled chip in its tone | V16, changed by [a fix](../journal/fix-review-mark-visible.md) |
| 81 | The default branch is reviewable from where it was last pushed, if it has an upstream | V16 |
| 82 | Approve records the approved commit and `into`; Symbiote pushes nothing then | [V17](../plan/v17-approve-means-merge.md); the merge by 142, `into` by 473 |
| 83 | "Since a review" counts only the branch's own commits | V17 |
| 84 | The merge check is `git merge-tree`, in the background, not stored | V17 |
| 85 | `symbiote/AGENTS.md` tells agents what a verdict means; `about` heads every review file | V17 |
| 86 | An agent resolves a conflict on the branch, never on the target, never by rebasing | V17 |
| 87 | Approving the default branch's own review names no `into` | V17 |
| 431–436 | The Files page: the default view, git's whole-file diff, which lines take comments, the symbol a comment names, the limits | [V60](../plan/v60-files-page.md) |
| 471–474 | A workspace's review starts where it started, or at the fork point with a picked branch; an approval merges into that branch | [V65](../plan/v65-review-against.md) |
| 836 | The picked symbol's lines above every other, taking no pointer; around the cards between, from the side that faces the other end, and under the names (V119) | [V90](../plan/v90-redesign-reviews.md), changed by [V119](../plan/v119-mac-glass.md) |
| 843–844 | A file viewed as a `file:<path>` mark by its blob; comments under their lines with Edit; Ctrl+Enter finishes | [V90](../plan/v90-redesign-reviews.md) |
| 846–847 | Opening a review: the steps as a timeline with their times as the page saw them; the files (served from the pair), a workspace's report, commits and brief at once; the Files page read only meanwhile | [V90](../plan/v90-redesign-reviews.md) |
| 900 | The reviews list keeps what git said of each review under a key of its file's commits, its refs' tips, the tips it is counted against and its verdict's target's tips: git runs only for a review whose key changed | [V94](../plan/v94-push-not-polling.md) |
| 886, 888–890 | A review as proof 03: the first fit whole, no zoom to a pick but from the map; each use opens in VS Code; syntax colours from our own tokenizer (supersedes 845); a finding's message as its title | [V93](../plan/v93-redesign-finish.md) |
| 968–970 | Each severity the list says counted among the change's facts, infos as notes, a click going to the first (amends 839; in the head until V119); settled signature changes folded per project, counted in their fold only; on the map a file's name in its worst listed finding's colour, its box drawing its symbols' counts | [V100](../plan/v100-findings-where-you-look.md) |
| 998 | On the map, a project's frame draws its files' findings counts, above its name (amends 970's "its box draws its symbols' counts") | [V96](../plan/v96-map-labels.md) |
| 979–980 | A stylesheet with two or more changed symbols, all stylesheet symbols, is one card (its counts, its rules' findings, links merged onto it) opened like a group; a pick inside it rings it, Focus opens it. It is one row, one item of the progress, one `j`/`k` stop, and one mark for all its rules | [V105](../plan/v105-stylesheet-cards.md) |
| 966–967 | A pick lands readable: a name under 11 px on screen comes to the reading zoom, a readable pick in view moves nothing (amends 886); the reading zoom is the code's size over the graph's 12 px names (the body's until V119), shown as 100 %, and no fit comes closer | [V99](../plan/v99-picks-land-readable.md) |
| 973–974 | The Files page in order of risk: files with listed findings (worst severity, then the most of each), other code, tests, then every other file, git's order inside each and until the graph arrives (amends 431's first file); a file's listed findings under it, sign and words (V119; a count on its row until then) | [V102](../plan/v102-files-by-risk.md) |
| 975–976 | The panel's code wraps under its own code, at its indent; a changed signature is one, removed words struck and added words marked, folded past 400 characters; core cuts a signature at 2,000 | [V103](../plan/v103-panel-code-whole.md) |
| 983–985 | A file viewed at its current blob reviews its changed symbols, and a file whose changed symbols are all reviewed reads viewed: derived when read, the store keeping the person's own marks (amends 843). One progress line on both pages, since V119 at the list's foot: files viewed or changes reviewed, a bar; what is left next in **⋯** (amends 840's row). `R` marks every changed symbol of the picked symbol's file | [V108](../plan/v108-one-review-progress.md) |
| 986 | The Graph page's first view: with an error or a warning, the first such finding's symbol, focused, its panel open, readable (the first fit and Focus's come to the reading zoom around the pick when the whole fit would draw it under 11 px); otherwise, or once the person chose it with `F`, the whole change fitted; `F` between the two, kept in the browser (amends 886's first fit and 966) | [V109](../plan/v109-open-on-the-risk.md) |
| 991 | An approval through Symbiote's MCP queues its merge in the same Confirm: the verdict, then the entry, as the page's Approve and **Merge into**; `merge: false`, the verdict alone | [MC3](../plan/mc3-mcp-batch-confirm.md) |
| 992 | `queue_merge` on a branch nobody approved, a workspace's or not, approves its tip in the same Confirm | MC3 |
| 1247 | A summary above the canvas, a band since V119: what the branch does (a workspace's brief, else a pull request's description, else its commits' subjects, `./api/about`), what it touches, what to check first; folded to a line on demand, kept in the browser | [V118](../plan/v118-review-graph-plain.md) |
| 1248 | The spike's glossary on the Graph page: a verb in each direction, "users"/"uses" gone, "note" for an info; a legend of at most 3 entries | V118 |
| 1249 | Untraced calls and package exports are never drawn; the panel names the package calls the branch added or dropped and counts the untraced ones | V118 |
| 1250 | A test file with two or more changed symbols is one card with its top-level code, as V105's stylesheet (979–980) | V118 |
| 1251 | A card counts what the list says: a settled signature change only in its fold (amends 835's count) | V118 |
| 1252 | The detail panel: head with its findings (a line to them until V119), code (or signature and members when none is drawn), comments and Reviewed, links, signature, members; 80 rows before Show all (supersedes 841) | V118 |
| 1254–1255, 1257 | A review on the window's frame: one toolbar, its list in the sidebar's place, panes that meet at a hairline, facts and details in an inspector; a state as a sign and a word | [V119](../plan/v119-mac-glass.md) |
| 1284–1285 | The list stands in the sidebar's place on both pages, `[` hides it; what the change is, in the inspector. A round ends in **Finish Review…**, a panel from the toolbar: the summary, the verdict, then the merge (supersedes 557, 560, 568, 842) | V119 |
| 1286–1289 | The picked symbol's lines go around cards and under names (amends 836); a reviewed card goes quiet, never faded; 100 % is the zoom at which code is as large as on Files (amends 967); findings stand in the head of a symbol's details and under their file, the small map is off until asked for (amends 968, 974, 1252) | V119 |
| 1276, 1290 | A finding in the page's own words; on the map a count stands clear of its file's name (amends 970) | V119 |
| 1295–1297, 1323 | What is worth the person's eyes is the code that no test holds. Logic only is broken, the items of a list and patterns with it; all breaks stand in one build, each behind a switch | [V120](../plan/v120-to-check.md) |
| 1298, 1317, 1325–1326 | Vitest 3 or later, then Playwright where there is one; without such a Vitest a change has no check, and Symbiote says why. Which tests and which type check: those the project's own scripts run. A project that wants a build first gets one | V120 |
| 1299, 1312–1314 | A process of its own, at the lowest priority, one at a time on a machine; everything but the default branch's own install in a sandbox, without which nothing is checked; a copy that shares nothing (replaces 1299's worktree) | V120 |
| 1300, 1315–1316, 1324 | A failure counts only when the same test passes without the break, and fails with it again. A browser test that fails by itself now and then is heard only where it fails at another line, twice. What the likeliest 12 tests do not notice runs with others, up to 12 at once. They stop after an hour; then, and where a browser is not installed, the words are "no unit test" | V120 |
| 1320, 1335 | The check gives way where memory runs out: it ends its own largest run before Linux ends anybody's, and what failed meanwhile is tried again alone | V120 |
| 1327–1330 | Tests that had no say are named at each place, and a test that only reads Symbiote's switches has not failed. A type check that found nothing and failed did not run. Runs side by side have files of their own | V120 |
| 1331 | No install of the check deletes a browser of the person's | V120 |
| 1301–1302 | By itself once a normal-mode agent is done with commits, on a press for any other branch, never for a pull request or in Hive mode; the card says **Checking**, then **Ready for review** | V120 |
| 1338 | On a GitHub pull request of one's own the panel sends only a comment: **Approve** and **Request changes** are off, and a line says why | [V119](../plan/v119-mac-glass.md) |
| 1339 | The band counts the test files that git lists as changed, not those with a changed symbol (refines 1247) | [V118](../plan/v118-review-graph-plain.md) |
| 1303 | A branch's review opens on To Check once its check is done, else on Files (replaces 431's default for branch reviews) | V120 |
| 1304–1306, 1318 | One place at a time: **It’s Right**, **Ask for a Test**, **Comment…**. The first two are marks, a comment is a draft. Over 15 places a row a file. A function that nobody notices counts with all its changed code | V120 |
| 1307, 1336–1337 | "Symbiote checked": facts it saw itself, what is wrong first, never the agent's claims. Every older test whose words changed is named, and so are what tests share or import, and the settings they run under. Nothing uses an export only where its name stands in no other file | V120 |
| 1308–1310 | The agent goes first, once for a place; it adds a failing test, takes the code out or says why neither; its reason stands at the place, named as the agent's | V120 |
| 1311, 1319 | `review.check` and `review.agentFirst`, on unless `false`; `review.skip`, folders whose code nobody writes tests for | V120 |
| 977–978 | `g` follows the pick: from Graph, the symbol's first changed row on Files (its removed rows, in the file it left, for a removed or moved symbol); from Files, the symbol holding the line last clicked or commented, picked; the panel's **Show in the file** does the same | [V104](../plan/v104-graph-files-follow.md) |

These no longer hold:

- **431's default, Files, for a branch's review**: since V120 (1303) it opens on To Check when its
  check is done. Pull requests and compared revisions open on Files as before.
- **557–560 and 568, the Review tab** and its three sections, and 842's Files page in one card with
  the review under the files: since V119 the comments stand under their files in the list, and the
  verdict and the merge are in Finish Review, which both pages open.
- **887, the detail panel at 336 px**: since V119 it is an inspector, 376 px at first and as wide as
  the person drags it, up to 60 % of the page.
- **839's and 968's pills in the page's head**: since V119 the change's facts count the findings.
- **841, the proof's order** (findings, uses, signature, members, then the code): since V118 (1252)
  the code comes first, under the head; since V119 the findings are in the head.
- **Packages and dynamic calls on the canvas**: since V118 (1249) only the repository's code is
  drawn. They were 216 of the 1,557 first-view cards on the graph-usability spike's 26 merges.

- **Two progresses**: V90's line counted symbols reviewed on Graph only, and Files counted
  nothing; marks on one page never showed on the other. Since V108 (983–984) one line on both,
  and each kind of mark reads on the other page.

- **431's first file, git's first**: since V102 (973) the page opens on the first file in order
  of risk. On the spike's 30 merges, git's first was never code.
- **839's count of errors and warnings only**: since V100 (968) every severity the list says is
  counted, and only what it says.

- **845's "no syntax colours"**: since V93 (889) our own tokenizer colours TS, JS and HTML.
- **V90's zoom to a picked symbol**: since V93 (886) a pick only brings it into view.
- **886's "no zoom to the symbol" and its 1×**: since V99 (966–967) a pick whose name is under
  11 px comes to the reading zoom (1.17 by default), and the first fit stops there, not at 1×.
- **886's first fit whole, for every change**: since V109 (986) a change with an error or a
  warning opens on that finding, focused. On the spike's 26 merges with code, the whole fit drew
  names under 11 px on 24.
- **966's Focus fitting its neighbourhood whatever the zoom**: since V109 (986) a pick that
  Focus's fit would draw under 11 px comes to the reading zoom, its neighbours around it.
- **80, Approve pushes the reviewed commit**: replaced by 82 a day later. In 4 approvals out of
  4, the agent had already pushed the commit, so the push did nothing.
- **82's "the agent merges the approved commit when asked"**: [the merger](merger.md) merges it
  (142).
- **82's `into`, "the default branch"**: the branch reviewed against (473).

## Traps

- **Vitest hands back old results.** `runTestSpecifications` answers with every file the instance
  ever ran, and an old failure then counts for a later break: all 343 breaks of one large change
  seemed noticed, 219 were. `to-check-vitest.ts` clears the state's files, ids and errors before
  each run (V120).
- **Vitest's `bail: 1` loses the failure of concurrent tests** in versions 4 and 5: the run ends
  without a word of what failed. Files with such tests run to their end (`together` in
  `to-check-unit.ts`).
- **pnpm's packages are hard links into its store.** A test that writes into one would change it in
  every checkout of the machine, so the copy's install copies them.
- **A package's install can delete the machine's browsers.** Playwright's installer removes each
  browser that no project it knows of asks for, and a worktree that is gone asks for none. The
  check's installs run with `PLAYWRIGHT_SKIP_BROWSER_GC=1`. It also waits up to ten minutes to lock
  a folder it cannot write to: scripts in the sandbox have one of their own (V120).
- **What a run starts may outlive it.** A test's server went on writing in the copy after the run
  was "done", while the next one ran. `Box` waits for the sandbox's first process to be gone (V120).
- **An `rm` that has failed goes on deleting.** `fs.rm` rejects at the first folder it cannot read
  while its other calls go on, so a second try met folders that had just gone. `clearFolder` makes
  every folder writable first, then deletes once (fix/hive-review-in-place).
- **Never run git, nor write a file, in To Check's copy from outside its sandbox.** A run had left a
  program in `core.fsmonitor`, and the next checkout started it. `Box` does both from inside (V120).
- **`spawn` finds the program itself by the `PATH` of the environment it is given.** With the copy's
  `node_modules/.bin` first in it, `nice` would have been the change's own, outside the sandbox.
- **A read-only file system does not hide its sockets.** Connecting to one is no write: 17 of 120
  answered in the first sandbox, the desktop's display among them. `confine` covers each one (V120).
- **With their scripts off, package managers still run some.** yarn 4 runs the project's own install
  scripts unless told `--mode=skip-build`, yarn 1 the scripts of a package from a git repository,
  and pnpm whatever `.pnpmfile.cjs` loads. pnpm 8 and 10 write a patch's file wherever the patch
  says.
- **ts-morph's compiler has no library files on disk.** Its `lib.*.d.ts` are read from its own
  memory (`refused.ts`), and the project's `typescript` is never loaded in Symbiote's process: it is
  the change's code as much as the rest.
- **The copy's `tsconfig` files may say `noCheck`**, once Symbiote has built the project with its
  breaks. Whoever asks the compiler after that has to say `noCheck: false` (`refused.ts`), or it
  refuses nothing, and lines that no slip can write are "to check" (V120).
- **Code that TypeScript reads may be no code for Vite.** Its parser takes `(/<!--` for an HTML
  comment, so a parenthesis that `breakFile` put before such a pattern silenced every test of the
  file. It writes `(0, /<!--` there. After a change to what is written into a file, break every line
  of a few repositories and read the result with oxc and esbuild too (V120).
- **Next's edge refuses what only Node has**, at build time by the text of the code, and again as it
  runs. `process.getBuiltinModule` in Symbiote's switch stopped the whole build. The switch reads
  `globalThis.process` under another name, asks inside a `try`, and where it finds neither files nor
  a page it writes what it reached to the console, which the door in the server takes out (V120).
- **A page or a server may stand for several tests**, and would tell of a break to the first only. A
  page tells again after 0.7 s (longer than `networkidle` waits), a program after each request.
- **Playwright's duration of a test leaves out the start of its browser**: on a busy machine it said
  1.2 s where more than 2.7 s had passed. So a test lasts until its worker starts the next (`endsOf`),
  and a page's note carries the time its code ran, not the time it arrived (V120).
- **A development server loads a file with the first request that needs it.** A limit at the top of
  a route's file ran in that test alone, and the next test, which holds it, was not tried (V120).
- **Not all of Vitest's tests run in Node.** Those in a browser, or in Cloudflare's `workerd`, note
  nothing: they are left out and counted (`apart`), or every line would be "no test runs it".
- **With its breaks off, a rewritten project must behave as it did.** Its tests are the proof: break
  every line at once, turn nothing on, and run them. A page that Symbiote did not open sent its
  notes to a server that knows nothing of them, and vite's tests for "no 404" failed (V120).
- **A browser test's failure is often its own.** Of the failures seen under breaks, some came with
  nothing broken too. `heard` in `to-check-browser.ts` asks for a pass without the break and a
  second failure at the same line.
- **Listening for `disconnect` keeps a child alive** while its channel is open:
  `process.channel?.unref()` (`wait-for-exit.ts`).
- **A line's count belongs to the engine.** The page once counted a function that no test runs by
  its first line, and said 6 where the engine said 11 and the truth was 12. Now the places' `lines`
  add up to `lines.check`, and the page only sums them.
- **The first fit lands before the summary's words do.** The brief and `./api/about` arrive
  after the first layout, the summary grows, and the canvas under it shrank with the whole change
  fitted to the old size: the feature's lower frame was cut off. The canvas frames its first view
  again when its size changes before the person moved it or picked another view (`touched`,
  `framedAt` in `Canvas.tsx`, V118).
- **A spec that routes `/api/workspaces` needs the stream answered 404**, not aborted
  (`noStream`): an aborted `/api/events` leaves the page waiting on the stream, and the routed
  list is never read (V118's screenshots).

- **A page's own requests go with it.** A reload or a closed window cancels a save on its way, and
  one waiting for another is never sent: a second draft added while the first was saving was lost
  (fix/flaky-e2e-specs). `ui/saves.ts` sends the newest unanswered value on `pagehide` with
  `keepalive` (60 KB at most, Chromium's limit for all of them), and the server answers a read
  only after the writes that came before it. In e2e a request sent as the page goes has no
  `extraHTTPHeaders`: a spec that reloads right after a save gives the page its key
  (`keepPageKey` in `e2e/page-key.ts`), or `symbiote view` refuses that save.
- **The saved marks arrive after the page is drawn.** `useReview` starts from none and loads the
  saved review; a file viewed or a symbol marked before it arrived was overwritten by it, and the
  person's save, holding only their mark, replaced the saved ones on the server. `withEarlyMarks`
  keeps both and saves them again, as `withEarlyEdits` does for drafts (fix/merge-check-races).
- **`reviewStatus` reads derived marks.** Its `reviewed` set holds `file:<path>` for each file
  viewed, because the Graph page's sidebar gets only `reviewed` and `stale` from `App.tsx`. Given
  the stored marks instead, a file viewed at an old blob would count as viewed: pass it what
  `derivedMarks` gives (V108).
- **A way per line, over every card, is slow.** Routing the picked symbol's lines looked at all
  1,769 nodes some 17 times a line: 775 ms for a pick with 452 lines. `placesOf` sorts the cards
  once for a layout, a line looks only at the stretch it crosses, and the ways found are kept: 79 ms
  the first time, 0.2 ms after it (V119).
- **React Flow forgets the size it measured of a card when the card's object changes.** A pick, a
  mark or a settled change gives it a new one, and React Flow measures the card again, later. When
  two such changes came close together it did not: the pick stood without its lines, and the fit
  button did nothing (seen once in 26 loads). The layout now says each node's size and where its
  lines end (`sized` in `graph/flow.ts`), so nothing waits for a measure (V119).
- **Headless Chromium hides scrollbars.** The list's rows then seem to run into the pane's edge,
  where the page has 10 px for the bar. Screenshots need `ignoreDefaultArgs: ['--hide-scrollbars']`
  (V119).
- **In the glass, `--side-ground` and `--inspector-ground` are layers, not a colour.** A wash before
  one without a comma makes the whole `background` invalid, and nothing says so: a button over the
  end of a line showed the words through it (V119).

- **A new graph reset the Files page's open file to none**, which means the first file. A file
  read while the change was analyzed jumped to the riskiest once the graph reordered the list
  (V102). Since V104 only a graph that replaces another resets it, and App holds the first file
  by path while the change is analyzed.
- **Git pairs lines by text, not by symbol.** A modified symbol's removed lines can sit far from
  its added ones: under 84 added lines, `area`'s old lines were the file's first rows. A
  symbol's row on Files is its first added one, its removed ones only when it has none (V104).
- **A state cleared in an effect can still be read by the next key.** `g` ran before React had
  run the effect that forgot the line clicked when the file changed, and picked a symbol of the
  file left. Check such state where the key reads it, or clear it in the handler (V104's e2e).
- **`?view=files` is an address only where a review has To Check** (V120). Elsewhere Files is the
  default and the address stays without it (`withDiffView`'s `named`).
- **`fileOf` in `graph/flow.ts` is a node's signature line, not its file.** A symbol's file is
  `(node.head ?? node.base).file` (V102).
- **A stylesheet card's symbols are not in the layout's `hidden`**, unlike a group's members:
  `App.tsx` opens whatever holds a pick there, and the first `j` into a stylesheet would have put
  its block back for good. `drawnAs` gives the canvas the card to bring into view (V105).
- **On the map, a file's box and its name are drawn above its cards** (z-index 3, so that a
  click zooms into the file). A card's count shown there was under the name on 26 of 43 at the
  five walked first views, so the box draws the counts (`FileData.counts`, V100). A frame's node
  is drawn above its files' (4), so in a frame its name hid a count; there the frame draws
  them (`ProjectData.counts`, V96).

- **React Flow's first fit lands after a move made in the first frame.** Its `fitView` prop is
  queued until the nodes are measured, and it read the options it was given at mount: a
  `setCenter` to the risk at 1.25 was undone at once, back to 0.838. A `fitView` call replaces the
  queued options, so a pick's first move is a fit of its node, clamped to the reading zoom (V109).
- **A first view set in an effect is laid out twice.** The worker would lay out the whole change,
  and the canvas fit and draw it, before the focused view. `useFirstView` sets the pick and Focus
  while App renders, once per graph (React's "state from the previous render" pattern) (V109).
- **A worker cannot start while the page is busy.** Made with the graph, the layout's worker
  waited for the page's first frame of it: a layout of 7 ms was answered after 24. So `useLayout`
  starts it once the page knows it has a diff, before the graph is there. The shell's own pages
  start none (V119).
- **`measure.mjs` reads a first paint to within a frame and a half.** Playwright's wait asks the
  page at fixed delays: one build read 163, 168 and 185 ms, its first card always there at 150 to
  154. To compare two builds, alternate them, run each twice, and read the page's own clock (V119).
- **Esc then `f` pressed before the whole change is laid out fits nothing.** Focus is off and
  nothing is picked when the layout arrives, so no branch of the canvas's effect fits it. A
  person is slower than the worker; `F` fits whatever the timing (V109, as on `main`).

- **Claude Code loads a folder's `AGENTS.md` by itself**, git-ignored folders included. A
  `symbiote/CLAUDE.md` would load the rules twice ([V17](../journal/v17-approve-means-merge.md)).
- **A tracked file in `symbiote/` that is not Symbiote's sends the reviews to the cache.** That is
  why `merge.md` is one of Symbiote's files ([the merge.md fix](../journal/fix-merge-md-shared.md)).
- **"Since" must leave out the default branch's commits.** Otherwise merging it in, the usual way
  to resolve a conflict, floods the review (V17).
- **A workspace's start commit alone is the wrong base** once the branch has merged its parent:
  the parent's commits count as the workspace's ([V65](../journal/v65-review-against.md)).
- **The server keeps an opened review by branch.** A new pick must drop it, or a reload keeps the
  old base (V65).
- **jsdiff's counts are not git's.** On one README rewrite they differed by 34 lines each way, so
  the Files page draws git's diff ([V60](../journal/v60-files-page.md)).
- **A select is as wide as its longest option.** **Merge into**'s branch list overflowed the
  panel until the select got `min-width: 0` ([V76](../journal/v76-review-tab-layout.md)).
- **`.code`, `.row`, `.ln` and `.mark` are four pages' classes**: the detail panel's, the Files
  page's, Git's diff and its blame. A rule for one page goes under its own class (`.symbol-code`,
  `.file-code`, `.git-diff`, `.git-blame`) ([V103](../journal/v103-panel-code-whole.md)).
- **A signature in the graph is cut**, at 2,000 characters since V103 (300 before). At 300,
  Bitwarden's constructor lost the one parameter its change removed, and two versions of a
  changed type cut to the same text drew as unchanged (V103).
- **A button centres its content.** In a row that wraps, a line number that is a button sat in
  the middle of the row; the panel's is a flex box at the top (V103). The Files page's is not.
- **What Finish Review keeps for itself goes when it closes.** The verdict picked in the Review tab
  was lost on `g`, and **Finish review** on the other page sent a comment. The summary, the verdict
  and the drafts live in `useReview`
  ([the fix](../journal/fix-hive-turn-end-flaky-tests-verdict.md)).
