# Journal: Fix — two sizes of text, a workspace's bin, and what else was crooked after V119

[Index](../JOURNAL.md)

## Fix — a pass over the whole app (2026-12-31, branch `fix/look-pass`, from `main`)

The person: "The new UI introduced some visual bugs..one that i see is the delete icon from the
workspace...and the font sizes are not right...please iterate once more over the whole app, and fix
the problems...it is not a pleasure to look at". Decisions 1352 and 1353, in
[V119's plan](../plan/v119-mac-glass.md).

Every page and state of both modes (113 pictures a set), the projects window and the app's start page
were drawn at 1×: as the person has them (dark, Large text, glass, 2,560 px), in light, solid at
1,100 px, and in Compact. Each picture was looked at, Compact's in samples. A script also read each
page, for rows whose words do not stand on one line, sizes outside the scale, lines of one text at
different distances, signs off their line, and names cut beside free room.

**Learned**:
- **Two sizes a pixel apart look like a mistake, not like an order.** V87's scale had 12, 13, 14, 15
  and 17 px: a row's name was 15, the button beside it 14, its count 13, its key 12. At Large 332 of 431
  parts of pages had two sizes of words a pixel apart. What is read or pressed now has one size, and
  what stands beside or under it one clear step less: 15 and 13 px, at Large 16 and 14. Nine parts are
  left, each a symbol's name in the code font beside its path.
- **A bin at the middle of a two-line row stands on both lines' words.** It lay on the end of the
  state ("Landed, in main") and of a long title. It now stands on the title's line, where the time
  was; the title fades out before it. Its can is drawn straight, with two ribs.
- **Inter's digits of one width have a foot under the 1**, its other digits none. 76 rules asked for
  them, so two numbers in one row looked like two fonts. 13 are left: a running clock, and figures
  under each other in a column (`clockClass`, `ui/clock-words.ts`).
- **Code among words needs its own line height.** A `code` as tall as the line stands a pixel past it,
  and moves the next line down. One rule in `ui/base.css`, `line-height: calc(1lh - 2px)` and a pixel
  under its words, replaced 26 of 42 that named the code font.
- **Columns of a fixed width hold only what was in the mocks.** In Hive's table a workspace an hour in
  flight had its time cut, "1:0…", at every width: the pictures had times of minutes. Each column is as
  wide as its words now. Then every clock of the 113 pictures was set to "1:02:33": none is cut.
- **What is centred under something near an edge leaves the page.** At 1,160 px the toolbar's pop-over
  began 42 px under the sidebar. It is anchored to its line and held inside the toolbar's ends.
  Finish Review and Show unfolded from a guess at their button's width, 7.9 to 9.1 px beside it once
  the words had grown.
- **What is read late shows what came before it.** A thread showed its Markdown as written, `**Done**`
  and all, for 31 to 45 ms: marked's chunk was asked for by the first thread, now by the shell as it
  opens. In Hive mode "Nothing yet: start a goal" stood under the outlines before the list was read.
- **What scrolls ends at its scrollbar, and so did the picked row.** In Git its blue stopped 10 px
  before the pane's edge. The ground is now drawn behind the scroller, anchored to the row.
- **A layer over a line hides it.** On the pages that scroll under the toolbar, its hairline lay on the
  bare picture, a dark blue in light, and the light on its edge was under the glass. The layer has both.
- **At 2,560 px Hive's figures stood 1,100 px from their names.** What is in flight and what landed
  stand side by side where the pane has 1,300 px. At 1,100 px New Workspace had three grounds in one
  column, and Skill Library's three buttons ran 6 px past their row.
- **Words**: a merging row's tooltip said "Checking: npm test" twice; times of "0.0 s" (at least 0.1 s
  now) and "0:12 ago" ("Just now"); a brief's list read as one run-on sentence; `/home/<name>/…` in a
  notice (`~/…`); "added in this branch" and "your ChatGPT account" as lines of their own without a
  capital; straight quotes among curly ones.
- **A check reads a page at rest, with each of its requests answered.** Two of this branch's own read
  too early, and failed only beside another session's browsers: Hive's two tables come from two
  requests, and what unfolds springs 0.08 px past its size for 8 frames. With the day's answer 1.5 s
  late the first failed every time; both wait now.
- **An export under `/tmp` cannot run To Check's tests.** Its sandbox lays a folder of its own over
  `/tmp`, so the repository's `node_modules` are not in it: five unit tests and the loop's browser test
  failed there, and pass from a folder elsewhere.

**Verification**:
- Text at Large, 1,440 × 900, `main`'s build and this one: rows drawn a pixel apart 20 → 0, texts with
  uneven lines 2 → 0, uses of a size outside the scale 134 → 0. At 2,560 px in glass and at 1,100 px
  solid: 0, 0 and 0.
- New browser tests, each failing on `main`'s build: the bin (what lies under it differs by 165 in tone,
  12 at most allowed), the ask inside the page at six widths, Hive's tables, Settings' rows, Git's
  picked row to the edge, the toolbars' hairline over two pictures, the narrow New Workspace, the
  Markdown read as the shell opens, Hive's sidebar while it reads. `e2e/rows.ts` holds every page to
  the scale's sizes and to even lines; `test/tokens.test.ts` to three weights and to where digits
  have one width.
- `pnpm check`'s parts on the last state: 5,403 unit tests, format, lint, types. The build passes.
- Both browser suites whole on the last state: the viewer's 726 and the projects window's 41 pass. Two
  runs before it, beside another session's browsers (load 22 to 34), had seven failures each, none in
  both: the two early checks, `/tmp`, the folded question (below), and ten waits that ran out. Those
  ten pass alone, five times each.

**Not done**: the pictures in the README and the guides are of before. In Compact, 12 px words stand a
pixel above 14 px ones in one row (their lines round differently in 18 px), as they did. Playwright's own
Chromium is not installed here: every browser run used the older headless build on this machine (1248).
The folded question's test in `hive-pages.spec.ts` fails now and then under load, on `main`'s build too (2
of 48 runs, 1 of 48 here): four pixels at the corner of the sidebar's search field, by 4 of 255 at most.

Merged into main (2026-12-31).
