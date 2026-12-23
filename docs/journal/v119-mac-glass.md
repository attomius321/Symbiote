# Journal: V119 — One Mac window in glass, over a background you choose

[Index](../JOURNAL.md) · [Plan](../plan/v119-mac-glass.md)

## V119 spike — the design, its cost and its legibility (2026-12-22, branch `spike/native-mac-design`)

Every page drawn as static HTML with the README's `storefront` data, solid and in glass, both
themes, five window sizes; today's pages shot from a real `symbiote view` on `main` (`12595c6f`) and
counted with one function (`spikes/native-mac-design/measure-page.mjs`).

**Learned**:
- **The blur has to be made ahead of time.** In Symbiote's Electron (44.11.5), drawing in software
  at 2560 × 1360, a terminal that prints 30 times a second takes 30 % of a core solid, 59 % in glass
  over a picture that is already soft, 110 % with every surface blurring live (56 frames a second,
  not 60).
- **Glass has no ground to compute a contrast with.** Each word was held against the pixels that
  were behind it: 42,888 words and icons in 272 states, the lowest 4.55:1. One blue for words in all
  seven accents failed; the word's colour has to follow the chosen accent.
- **Today's page says one thing many times**: "4 wait for you" stands in five places on the
  Overview, and 16 of its texts end in "…".

**Verification**: 43 pictures without a page error or a word out of its box; 738 pairs of colours,
the lowest 4.56:1; the command field by keyboard, 28 of 28 checks.

Not verified: a real Mac; the cost in WSLg's own window.

## V119 — one Mac window in glass, on every page (2026-12-23, branch `milestone/v119-mac-glass`)

The spike's glass drawings built in the whole app: every page in both modes and both themes, the
desktop window, the projects window and the app's start page. The background is the person's to
choose, and ⌘K finds anything. Decisions 1253–1291. What was built and its results are in the
[plan](../plan/v119-mac-glass.md#as-built-v119).

**Learned**, about glass:
- **The live blur was the smaller cost.** A page that scrolls took 72 % of a core where it took 40
  before. Half of the difference was not the blur: a pane without a solid ground is not a layer to
  Chromium, so it drew the whole pane at every frame. `will-change: scroll-position` on what scrolls
  brought it to 56 %.
- **Never clip a transparent window as a whole.** `overflow: clip` with round corners on the window
  made a terminal that scrolls cost 69 % of a core instead of 26.
- **An ancestor that fades breaks the glass.** While a parent has an opacity or a transform, the
  backdrop behind its child is empty. What opens animates itself, never its parent.
- **`:is(.a, .b::before)` drops the pseudo-element without a word.** The rule was there, the blur
  was not.
- **A layered ground is not a colour.** In glass `--side-ground` is several layers. A wash before it
  without a comma made the whole `background` invalid, and nothing said so.
- **A token that names another takes its value where it is written.** `--a: var(--b)` on the root
  keeps the root's `--b`, whatever a pane sets later.
- **A colour is only true against its pixels.** The first check of the app found 2,859 of 312,858
  words and icons too faint. The worst were line counts on light glass (2.9:1) and words on a picked
  row.

**Learned**, about measuring:
- **A terminal's cost depends on how full it is.** Two builds compared on different screens of text
  gave the wrong winner. Fill it first, and turn the order of the builds round each time.
- **Playwright hides scrollbars.** Nine panes jumped 10 px as they began to scroll, and every test
  passed.
- **A box read while it unfolds is a scaled box.** Measure what opens after its animation.
- **A headless browser rounds each letter to whole pixels; Symbiote's window does not.** "Started
  it" is 54 px wide in the one and 56.7 in the other. Live sizes the words on its lines from a table
  of letters, so they were whole in every test and read "Starte…" in the app. The table holds the
  wider of the two now. The tests' browser lays letters out as the window does, with
  `--font-render-hinting=slight`.
- **A test can fail at one time of day.** Before 04:00 the Overview's records stand at noon, and the
  page's clock did not: every age read "now". A run just after midnight found it.
- **xterm measures a character once.** Geist Mono's box-drawing file loads only when one is drawn,
  so `─` kept the fallback's width and long lines ended 5 % short, on `main` too. The terminal asks
  for every file of its font before it opens.
- **One name finds more than six.** The inspector's button had six names, so the frame test hid it
  on the pages it knew by name. With one name it hid it everywhere, and found a square corner on Git
  at once.

**Learned**, about pages:
- **A page's first moment hides bugs.** A key pressed before the app knew whether the page was a
  review was lost: nothing of the page is drawn until that is known. A terminal that opened took the
  focus from what the person had just pressed: a press meanwhile is remembered, and the focus stays.
  After an approval the merge's choices arrived late and moved the button under the pointer: what
  follows an approval waits for them. A slow machine finds these; a test alone does not.
- **Rewriting a test shows what was lost.** Bringing the old specs to the new frame found an agent's
  own prompt key missing, and the terminal's least width of 480 px (V34) at 240.
- **`content-visibility: auto` cuts what stands out of a row**, a focus ring or a sign.
- **`repeat(auto-fit, …)` keeps its empty tracks** when a child spans `1 / -1`: a group of settings
  kept half a pane empty.
- **ICU puts a comma after the weekday only when the year is in the date**: "Wednesday 31 December",
  but "Wednesday, 31 December 2025". A test of the one says nothing of the other.
- **A page's own help can be wrong for years.** Files said "click a line, then `g`" for its symbol.
  In a review the click opens a comment's box, which takes the `g`. It says Esc first now, with a
  test.
- **A rule checked at one width holds at one width.** On Git the names on a commit are never cut, so
  in a narrow list they lay over the row's title: by up to 91 px, at 50 of 61 window widths. Those
  that do not fit fold into a count now. Every test was green, and the last look at every page found
  it.
- **A test of a list at rest has to set the scroll itself.** The app brings the picked row into
  view, so the list had already moved.
- **Look at each page with its requests failing, then never answered.** Nobody meets those states
  while building. With every request answered 500, 22 pages gave three wordings, a blank page, and
  "No agent is at work" before one agent was read. With none answered, the title stood at another
  height on five of them, so it had moved at every opening. The notice for a page without the key
  was found by opening the wrong address.
- **Look at each page over a real repository's records.** The demo's titles are short and its tables
  small. A copy of this repository, with 233 finished workspaces, showed at once what every test and
  every picture had passed. A merge's title had seven lines beside its button. In a report's table a
  name was broken in two, with 1,000 px to spare in the column beside it. "No origin" stood three
  times on one page.
- **A line height is a length, or two sizes in a row part by a pixel.** At 1.4 a 14 px text has a
  line of 19.6 px and a 13 px text one of 18.2. Centred in one row they end on other fractions of a
  pixel, and the browser draws each at its own. Of 93 pages and states 62 had such a row, 518 pairs
  of texts in all, and no picture showed it before one was enlarged. The drawings had lines in px,
  the app a factor. With one inherited line of 20 px, Inter at 13, 14 and 15 px stands on
  the same line. Geist Mono stands a pixel higher, so a commit's id has 2 px over it. The last count
  is 0.
- **A removed rule leaves its name behind.** Symbiote's review of this branch named 40 rules as
  removed and still used. All 40 were names alone: most are for tests, and the ones nothing reads
  are gone now. Every other class without a rule was looked up as well, and one was a style lost:
  the inspector no longer set the program a shell runs in the terminal's font.

**Learned**, about the guides:
- **Readers find what a check of facts does not.** Fresh agents read each guide alone and answered
  questions from it. Every sentence was true, and still they could not say how to reach Git, which
  openings of a change take comments, whether an approval merges, or what a failed check asks of
  them.
- **An old page is no source.** The README's list of what goes over the network left out the Issues
  page, Hive's comments and Git's own push. The review guide said to delete `symbiote/.gitignore` to
  share reviews, and Symbiote writes that file again. Both were wrong on `main` too. The file's own
  first line still says to delete it: a fix of its own, not made here.
- **Writing down where a choice is kept finds the ones that are not.** Every run has a port of its
  own, so a page's storage starts empty, and the desktop window put back only the six choices it
  knew by name. Commit details was lost at each start, on `main` too, and so was every inspector
  hidden. A test reads the viewer's source for such names now.

**Verification**: tests first for each part, red for the right reason. The spike's pixel check on
the app itself, 562,000 words and icons, none under its contrast at the end. Every page and state
looked at at 1×, in both themes, at 1440 × 900 and 2560 × 1360, against the drawings. The toolbar in
17 states at 11 widths, 720 to 1,920 px: nothing past the edge, no name cut. 26 kinds of panel on 15
pages: each unfolds within 1 px of its button's middle, "What counts" from its chevron. A floating
window's four corners are round on 99 pages and states at 1,440 px and 83 at 860, the sidebar and
the inspector shown and hidden. The cost on the real window, against `main`'s build, is in the plan.

The tests: `pnpm check`, 338 files and 4,818 tests (317 and 4,500 on `main`); in the browser, 675 of
the viewer (586 on `main`) and 41 of the projects window. Three earlier runs of the unit tests had
one to four heavy tests just over their time limit, 5 s for most. Alone they pass, and `main`'s
build slowed down in the same minutes. Live was also looked at in Symbiote's own window, in both
modes and themes. Twelve fresh agents read the guides and answered 146 questions, each right in its
main part.

**Not verified**: a real Mac; a browser other than Chromium; a picture of one's own chosen in the
desktop window's file dialog; the new pages over a real GitHub or GitLab. Why a large review paints
14 ms later is not traced.

Merged into main (2026-12-23).
