# V119 — One Mac window in glass, over a background you choose

[Index](../PLAN.md) · [Journal](../journal/v119-mac-glass.md)

**Status:** merged into `main` on 2026-12-23; built (2026-12-23), on branch `milestone/v119-mac-glass` (from `main` at `12595c6f`).
What differs from this plan is in [As built](#as-built-v119).

**Problem** (asked: "I want to change the design of the entire application. It looks now like an AI
slop. I want to look like a native mac application"; then, of the glass drawings: "Let's do directly
the glass version. I really like it as it is. Whould be nice if the background would be easy to
change"). The design is drawn and measured in `spikes/native-mac-design` (branch
`spike/native-mac-design`, commit `ca6e1ccd`): every page, both themes, solid and glass. Counted at
1440 × 900 in dark on the same project, today then drawn:

| Page | Boxes | State pills | Texts cut short |
|---|---|---|---|
| Overview | 8 → 5 | 8 → 0 | 16 → 0 |
| Terminal | 4 → 1 | 5 → 0 | 2 → 0 |
| Plan (Thread) | 8 → 3 | 7 → 0 | 0 → 0 |
| Review, files | 9 → 0 | 1 → 0 | 0 → 0 |
| Git | 10 → 1 | 3 → 0 | 5 → 0 |
| Live | 4 → 10 | 23 → 0 | 10 → 0 |

The terminal's first row starts 159 px down, under a title bar, a page head and a tab strip, and two
bars stand under it: 37 rows at 1440 × 900, 62 at 2560 × 1360. Drawn: 62 px, 46 and 71 rows.

**Goal**: the app looks as the glass drawings do, on every page and state, in both modes, both
themes and in the projects window: one full-height sidebar, one toolbar, panes that meet at a
hairline, an inspector that hides. The background behind the glass is the person's: a set of
pictures, one of their own, or none, changed in Settings in one click and kept on this machine. What
must not change: what each page can do, its addresses, its keys, its names for a screen reader, 15
px text with its three sizes (V87), pages that fill the window (507, 512), 24 px targets (V87), and
that no button answers the agent for the person (828).

## The material

- **Two layers of tokens.** `ui/base.css` keeps today's token names as roles, with the drawn solid
  values: neutral greys, one accent. `ui/glass.css` lays the glass over them under
  `:root[data-glass]`. Solid stands when the background is None, and when the system asks for less
  transparency (`prefers-reduced-transparency`). Every page moves at once, because all of them read
  the tokens.
- **Glass only for what floats**: the sidebar, the toolbar, the inspector, and what opens. Never
  glass on glass. The terminal and the pages keep a nearly solid ground.
- **The blur is made ahead of time.** The picture behind the window is already soft, so the sidebar
  and the inspector cost no blur. Only the toolbar over scrolling content, and what opens, blur
  live. Measured on the drawings in Symbiote's Electron, in software at 2560 × 1360: a terminal that
  prints 30 times a second takes 59 % of a core against 30 % solid, at 60 frames a second; all live
  takes 110 % and drops to 56.
- **A rim that bends** what lies behind a pop-over or a menu: an SVG displacement filter, made once
  a size. Chromium alone draws it; elsewhere it is plain frost.
- **Type**: Inter in place of Geist, the system's own font on a Mac. The stack is chosen by platform
  before the first paint, because a family Linux lacks costs 283–900 ms (V29a).

## The background

- **Where it is set**: Settings › Appearance, first. Tiles of the pictures, each drawn as the window
  would look; one click sets it. A tile for the person's own picture: choose a file, drop one, or
  paste one. None gives the solid look. Under the tiles, the slider from clear to tinted, and the
  accent. ⌘K has "Background" too: the arrows show each, Return keeps it, Esc puts the old one back.
- **The pictures** are Symbiote's own, made by `scripts/viewer/backgrounds.py` (from the spike's
  `wall.py`), each for dark and for light: a soft copy (480 px, about 5 KB) and a small sharp one
  for its tile.
- **One's own picture** is made ready in the page: a canvas draws it at 480 px, blurs it, and keeps
  its light in a band, one copy a theme, so words stay readable over any picture, a white one or a
  black one too. Only those copies and a small sharp one are sent to Symbiote's own server and kept;
  the picture itself never leaves the page.
- **Where it is kept**: Symbiote's settings folder (`appearance.json`, `backgrounds/`), beside the
  skill library's record. Each `symbiote view` has a new port, so what a browser keeps for a page is
  lost with it, and the app's windows and the projects window must agree. The server writes the
  choice into the page before it is sent, as it does for Hive (612), so the first frame has it.
- **Every open window follows**: a page reads the choice again when it gets the focus.

## The window

- **The sidebar** runs the full height: the window's buttons and the project in its 52 px top, the
  pages, the workspaces by whose turn it is, the plan's usage and Settings at its foot. It hides
  whole (`[`); the toolbar then has the button that shows it. No icon rail.
- **`PageHead` becomes the toolbar**, on every page: Back where the page has one, the title and its
  line, what is going on in the middle, views, commands. The title bar and the status bar go.
- **The middle says what waits or what happens**: the terminal bar's words (V89), and Nucleus's
  Confirm on every page (361). A click opens the words in full, the keys that answer, and the way to
  the next that waits. Confirm and Decline stand in it; for the agent's own question there is still
  no button (828).
- **Notices** (the status bar's line) come as a notification at the top right, gone after 6 seconds,
  an error until it is closed.
- **The window's buttons** stand at the left on Linux too, or at the right: a setting.

## The pages

As drawn, with `spikes/native-mac-design`'s "Where each thing goes" as the list to check: panes in
place of cards, a sign and a word in place of a tinted pill, one filled button a view. What the
spike did not draw (Hive's settings and its question, a merge conflict, Nucleus's Activity, Live in
Hive mode, a batch of asks, Git's uncommitted changes, a review's comments) takes the same parts.

## Verification

1. **Tests first**: `tokens.test.ts` gets the new values and its rules (4.5:1 for words, 3:1 for
   signs, in both materials, both themes and all seven accents); unit tests for the own picture's
   band, the appearance record and its route; `look`, `page-frame`, `title-bar`, `targets` and
   `shell` specs say the new frame.
2. **Nothing lost**: every spec that is about what a page does passes, its selectors changed only
   where the element moved. Each control of "Where each thing goes" is found by a test at its new
   place.
3. **Legibility**: the spike's pixel check run on the app itself: each word against the pixels
   behind it, every page, both themes, every background and a white and a black picture of one's
   own.
4. **Looked at**: every page and state at 1×, dark and light, 1440 × 900 and 2560 × 1360, against
   the drawings.
5. **Cost**: a terminal that prints and one that scrolls, in software, against `main`; the first
   paint against today's.

**Risks**

| Risk | Mitigation |
|---|---|
| 21,851 lines of CSS and 31,800 of browser tests: a page half in the old look | The tokens move first, so every page changes colour at once; then page by page, the old rules removed with each |
| Words hard to read over a person's own picture | The band, checked with a white, a black and a loud picture |
| The live blur slows scrolling under WSL | Only the toolbar and what opens blur live; measured again in the app |
| Rows under the toolbar need lines the agent's program does not know | Drawn from the terminal's history, above the rows it was told; left out if it costs |
| A new runtime dependency | `@fontsource-variable/inter` (OFL-1.1) in place of `@fontsource-variable/geist`: the same package family, one Latin file of 48 KB instead of 29 |

**Order**: the material and the background, the window, the terminal view; then the pages in
parallel, each its own branch into this one; then ⌘K, the last polish, the checks and the docs.

## Milestones

| # | Milestone | Output |
|---|---|---|
| V119a | The material and the background | Tokens, type, controls, glass, pictures, Settings › Appearance, the record and its route |
| V119b | The window | Sidebar, toolbar and its middle, notifications, the app's frame; title bar and status bar gone |
| V119c | A workspace | Terminal, thread, brief, merge, New Workspace, the Overview |
| V119d | A review | Files, Graph, Finish Review |
| V119e | The other pages | Git, Live, Issues, History, Skills, Monitor, Settings, Nucleus |
| V119f | Hive and the projects window | Hive's Overview, run, settings and question; the nexus, the app's start page |
| V119g | ⌘K and the finish | Find anything, panels that unfold, rows under the toolbar, legibility and cost, docs, pictures |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1253 | What does the app look like? | **One Mac window in glass, as `spikes/native-mac-design` draws it, in every page, both modes and both themes; solid when there is no background or the system asks for less transparency** (supersedes 812) | The person: "Let's do directly the glass version. I really like it as it is" |
| 1254 | What frames a page? | **A full-height sidebar and one 52 px toolbar, `PageHead`; the title bar and the status bar go** (supersedes 194, 204, 509, 511, 712, 879) | The terminal starts 97 px higher and gains 9 rows |
| 1255 | What holds a page's parts? | **Panes that meet at a hairline, edge to edge; details in an inspector that hides; under 1,280 px it hides until asked for** (supersedes 508) | Boxes: 8 → 5 on the Overview, 10 → 1 in Git |
| 1256 | Which colours? | **Neutral greys and one accent, blue, or purple, pink, red, orange, green, graphite; the person's turn is the accent, work in progress grey** (supersedes 813) | Seven accents, each with white words at 4.5:1 |
| 1257 | How is a state said? | **A sign of its own shape and its word: a dot waits, a wheel works, a check is done, a ring is not yet, a triangle warns, a circle is an error, an octagon stopped** (supersedes 817, 818, 826) | Pills on the Overview: 8 → 0 |
| 1258 | Which fonts? | **The system's on a Mac, Inter elsewhere, Geist Mono for code; the stack chosen by platform before the first paint** (supersedes 180) | Apple licenses its font for its own systems only; a missing family costs 283–900 ms on Linux |
| 1259 | Whose is the background? | **The person's: Symbiote's pictures, one of their own, or none; kept in Symbiote's settings folder for every window and project on this machine, and written into the page before it is sent** | "Would be nice if the background would be easy to change"; a page's own storage goes with its port |
| 1260 | Can any picture stand behind words? | **Yes: its light is kept in a band, one soft copy for dark and one for light, made in the page; only the copies are kept** | Words stay at 4.5:1 or more over white and over black |
| 1261 | How is it changed? | **Settings › Appearance: tiles, one's own by file, drop or paste, a slider clear to tinted; ⌘K's Background shows each as the arrows pass it** | One click, and seen before it is kept |
| 1262 | Where are the window's buttons? | **At the left, Symbiote's own on Linux too; a setting puts them at the right** | The person took it with the glass; the rest of a Windows desktop has them at the right |
| 1263 | Where does what waits stand? | **In the toolbar's middle, on every page: the agent's prompt with the keys that answer, Nucleus's Confirm with its buttons, the next that waits** (supersedes 422; amends 361; replaces V89's bar) | One place on every page; two bars fewer under the terminal |
| 1264 | Where do notices go? | **A notification at the top right: 6 seconds, an error until closed** (replaces 204's line) | The status bar is gone |
| 1265 | How is anything found? | **⌘K (Ctrl+K): workspaces, pages, issues, commands; empty, it lists what waits** | Nothing like it today |
| 1266 | What marks Hive? *(superseded by 1294 of V119)* | **The word Hive by the project, in red; red is its accent, its progress and page icons grey** (supersedes 616, 822) | Red then means Hive or an error |
| 1267 | Do the Overview's five figures stay? | **No: what waits, works and merges is on the page; merged this week and time to merge are in History** | "4 wait for you" stood in five places |
| 1268 | What does an item that waits say on the Overview? | **What it takes to decide it there: the report's or the plan's first words, the question with its answers, the command a permission is for, a change's first errors; its button is still the workspace's own, and Approve Plan is pressed on the workspace's page, which opens** (keeps 834, 854) | "Plan ready, 4m" sends the person to the workspace to learn what the plan is; every one of 231 recorded reports starts with words that say it |
| 1269 | How is New Workspace laid out? | **A form: the brief in a pane, its goal as tall as the window lets it; how it runs beside it, in groups of rows, each choice a pop-up; what happens next in two sentences under Plan first** (supersedes 883; replaces 871's layout) | At 1440×900: boxes 6 → 3, the goal's field 210 → 409 px high; the same choices, one kind of control |

**Decided while building**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1270 | How is ⌘K reached from a terminal, and who tells the person it exists? | **Ctrl+Shift+K in a terminal, where Ctrl+K stays the shell's; a magnifier at the sidebar's top opens it with a click** (refines 1265) | In a shell Ctrl+K cuts to the end of the line; a key alone shows nobody that it is there |
| 1271 | Do rows scroll under the terminal's toolbar? | **No: a terminal stands below its toolbar. A page that scrolls goes under its own** | With rows blurred under it, a terminal that prints took 59 % of a core instead of 30, one that scrolls 71 instead of 36; at the glass as drawn the rows can hardly be told |
| 1272 | Where does what opens come from? | **From the middle of its button; a row's menu, from the pointer** | A share of the panel's width missed the button by up to 168 px |
| 1273 | How does the toolbar give way? | **By its page's own width, in four steps: to 1,010 px the merge button drops its branch; to 860 px what the ⋯ menu has too leaves the bar; to 760 px the middle is its sign alone; to 740 px the toolbar takes two lines** (refines 1254) | A page beside the sidebar is narrower than its window; at 390 px a toolbar ran 581 px past the edge |
| 1274 | What keeps glass cheap where the processor draws it? | **Each pane that scrolls is one layer (`will-change: scroll-position`); a floating window's round corners are cut on the parts that stand in them, never on the whole window** | A page that scrolls: 72 → 56 % of a core. A terminal that scrolls in a floating window: 69 → 26 % |
| 1275 | How are dates written? | **One way in every browser: the day before the month, 24 hours** | Half the pages followed the browser's language, half did not |
| 1276 | How do the app's words read? | **A finding in the page's own sentence ("still used by render"), commas in place of middots, typographic apostrophes, and one name for a thing: the pane at the right is the inspector on every page** | "Still used by 1 symbol: render"; 202 straight apostrophes beside 51 typographic ones; the inspector's button had six names. The graph JSON, `symbiote diff` and posted reviews keep core's words |
| 1277 | Where do the desktop window and the projects window get their look? | **From the viewer: `packages/desktop` depends on `@symbiote/viewer` for its stylesheet, `look.js` and the pictures, as `packages/nexus` does** | The start page would otherwise keep a copy of the tokens, and copies drift |
| 1278 | Does Nucleus still become Alpha Ceph letter by letter? | **No: the name changes at once, and both have one icon** (supersedes 730, 731, 732, 733, 734) | It played in the sidebar, 1.2 s. Hive is turned on in Settings, where the sidebar shows Settings' own list |
| 1279 | Which side of Live is a group on? | **Above the line while its agent works, below it while it waits for the person or was stopped; it crosses in about 0.3 s** (amends 1160, 1241) | Whose turn it is, is what the person looks for first |
| 1280 | What stands beside a hand-off on Live? | **Its words, for a minute, beside the one who spoke; no pill, no icon** (supersedes 1167) | Pills on Live: 23 → 0 |
| 1281 | A report without commits, on Live? | **It waits for the person, as the sidebar and the Overview say** (supersedes 1243) | The three pages said two things |
| 1282 | An agent whose turn has been quiet for 20 minutes? | **At work, if the agent's own list says it is** (amends 1233) | A long test run is work |
| 1283 | What does a step that was left out look like? | **A sign of its own, a ring with a dash in it, and the words "left out"** (refines 1257) | It was a step not yet reached at half its strength: the same sign, at 2.3:1 |
| 1284 | Where is a review's list? | **In the sidebar's place, the same on Files and Graph, a file's findings and comments under it; `[` hides it. What the change is stands in the inspector** (supersedes 842) | The canvas at 1,440 px: 994 px at most before, 1,440 now |
| 1285 | Where does a review end? | **In Finish Review…, a panel from the toolbar on both pages: the summary, the verdict, then the merge** (supersedes 557, 560, 568) | The Review tab stood on one page and hid the list |
| 1286 | How do the picked symbol's lines run? | **Around the cards between, and under every name** (amends 836) | They crossed cards and words. Of 990 lines on Bitwarden's change, 9 find no way around |
| 1287 | What does a reviewed card look like? | **Quiet: the same size, its box's ground, quiet words, a check. Not faded** | Faded words fell under 4.5:1 |
| 1288 | What is 100 % on the graph? | **The zoom at which its code is as large as on Files** (amends 967) | One size for code in one review |
| 1289 | Where are findings and the small map? | **Findings in the head of the symbol's details and under their file in the list; the small map is off until the person asks for it** (amends 968, 974, 1252) | A finding was named in the head and said further down |
| 1290 | A finding's count and its file's name on the map? | **Never one over the other: where the name would run past the card, the count stands just under it** (amends 970) | The count hid the middle of the name whenever a file's first symbol had a finding |
| 1291 | How tall is a line of text? | **Whole pixels: a length, not a factor. `--leading`, 20 px, and what sets its own adds px to its size** (refines 764) | At 1.4 a line was 18.2 or 19.6 px, and two sizes in one row were drawn a pixel apart on 62 of 93 pages and states. In lines of 20 px, 13, 14 and 15 px stand on one line |
| 1292 | Where is the way back, and what does it say (fix/settings-back)? | **It says where it goes, in words, never an arrow alone. Where a page's own list has the sidebar's place (Settings, a review, a comparison) it stands over that list, where the project's name stands on the other pages; on the toolbar while that list is hidden, and on every other page. One part, `BackButton`** (amends 1254) | The person: "i don't like the back of the settings page", then "the back problem is everywhere". A bare ‹ beside "Checks" read as out of Checks, and left Settings |
| 1293 | What lies under a toolbar that a page scrolls under (fix/settings-back)? | **The picture: in glass the page's ground begins under the toolbar** (refines 1253) | Over the page's ground, 90 % solid, the toolbar was 26, 30, 38 whatever the picture; on the other pages it has the picture's colour, 20, 33, 45 over Canyon |
| 1294 | What marks Hive (fix/settings-back)? | **The word Hive by the project, in the person's accent. Hive has no colour of its own: its pages, its question and its arrival take the accent the person picked** (supersedes 1266) | The person: Hive's accent "does not match anymore the rest of the theme". Red was both Hive and an error; on Hive's Overview only what stopped is red now |
| 1338 | What can one send on a pull request of one's own (fix/pull-request-trial)? | **On GitHub, a comment: Approve and Request changes are off, and a line says why. Symbiote asks GitHub whose the token is while it reads the change; where GitHub does not say, all three stay** | GitHub answers 422 to the other two, and the panel showed its JSON. An agent opens its requests with the person's account, so whoever works alone reviews mostly their own |
| 1352 | Which sizes has text (fix/look-pass)? | **One for what is read or pressed, 15 px, and one clear step under it for what stands beside or under it, 13 px; over them a title, 17, the finder's field, 19, and a heading, 22; code 14. Compact 14 and 12, code 13; Large 16 and 14, code 15. Nothing between: 14 px for buttons, menus, tables and lists is gone, and so is 12. The graph keeps its own** (supersedes 760; amends 763's code) | The person: "the font sizes are not right". Six sizes from 12 to 17 px stood a pixel or two apart, up to four in one pane; a Mac has two |
| 1353 | Which weights and digits (fix/look-pass)? | **A heading 600, a name 500, the rest 400. Digits as wide as they are drawn; of one width only in a clock that runs and in figures under each other** | Page headings alone were 700. Inter's digits of one width have a foot under the 1, and stood in sentences beside digits without one, as if from another font |

**Not in V119 (later)**: the desktop showing through on a Mac (`vibrancy` or an add-on for the new
glass); the Mac's own accent; ⌘K over the content of files; Live and the review's graph taking the
whole window, which the spike proposed and did not draw.

## As built (V119)

What differs from the plan above, and why. Where nothing is said, the page is as drawn.

**The material**
- **The blur was not the whole cost.** A glass pane has no solid ground, so Chromium drew it again
  at every scrolled frame: 72 % of a core for a page that scrolls. Each pane that scrolls is a layer
  of its own now (1274), and `page-frame.spec.ts` fails for one that is not.
- **Round corners are cut where they stand.** On Linux a floating window is transparent. Clipping it
  as a whole to round corners made the processor draw everything twice. Whatever stands in a corner
  has the corner instead, and `e2e/corners.ts` reads the pixels of all four on every page.
- **Light glass needed its own values.** A white wash on a nearly white page is no ground, so a pane
  has dark washes there. State colours have values of their own in the panes, and there is a colour
  for words on a picked row (`--text-on`, `--muted-on`, `--error-on`).
- **Scrollbars keep their room.** Playwright hides scrollbars, so no test had seen that nine panes
  moved their content 10 px as they began to scroll. The room is part of a pane's right inset now,
  and the browser tests show scrollbars.
- **Rows under the terminal's toolbar are left out** (1271): the plan said so if they cost, and they
  do. The terminal is as cheap as before because of it.

**The background**
- It is as planned. Your system's setting for less transparency gives the solid look, and Settings
  says why. One's own picture is kept as three small copies of 0.8 to 5 KB.

**The window**
- **The toolbar follows its page's width** (1273), not the window's. A workspace's toolbar has its
  next step alone; what else it can do is in the ⋯ menu and in ⌘K.
- **The title stands still.** A page that still reads the line under its title keeps the line's
  room. On five pages the title had moved up 8.5 px each time they opened.
- **Under 900 px** the sidebar opens over the page. Its list ends at a hairline once it is scrolled.
- **What opens** unfolds from the button pressed (1272), and no tooltip covers an open menu.
- **Notifications** (1264) stand one under the other, below a toolbar of one line or two. "Open from
  Symbiote", for a page without the key, is one of them; it had stood at the bottom right.
- **It remembers what each page shows.** The app kept six choices by name, so every inspector hidden
  came back at the next start. It keeps 19 now: the inspectors, Commit details, and what a review
  and a skill open on. A list's folds and Focus stay a moment's, as V97's decision 941 has it.
- **⌘K** has more than was drawn: a magnifier in the sidebar (1270), Theme and Accent beside
  Background, the sections of Settings, finished workspaces, and a search of the forge's issues.
  "Next Waiting" is left out: the first thing that waits is already what Return opens.

**A workspace and a merge**
- An approved workspace says "not merged yet". It said "ask your agent to merge it" beside its own
  Merge button.
- A merge is three views, **Steps**, **Conflicts** (once it conflicted) and **Log**. The spike drew
  the steps only. Every conflicting file stands in one list, the one to look at first at the top.
- In Hive's Run view an older round is the one step it came to; its heading opens it.

**A review**
- One list stands on both of its pages, and the round ends in **Finish Review…** (1284, 1285).
- The picked symbol's lines go around the cards (1286). The drawing had no change large enough to
  need it.
- "Check first" stays in the band over the graph (1247), where the drawing had none.

**The other pages**
- **Live** was drawn once. Built, it says whose turn it is by where a group stands (1279). It has
  5,800 lines fewer, its tests counted.
- **Git** keeps every command: comparing two commits, going to HEAD and the keys' help are in the ⋯
  menu. Names that do not fit on a commit's row fold into a count. **Review This Commit** stands
  beside a commit's title, as drawn, when the details are under the commits. When they are beside
  the commits it stands under the title, which had 188 px of the pane's 400.
- **Issues**: Start Workspace, new on this page, opens the form with the issue as its brief. It asks
  before it replaces a brief already begun.
- **The Monitor** has no "Changed in 9 commits": its data does not say it.
- **Nucleus and Scribe** say nothing while their terminal takes the next question. What goes on
  stands in the toolbar's middle.
- **Nucleus becoming Alpha Ceph** letter by letter (V86) is gone (1278).
- **What cannot be read** is said one way on every page: what it is, why in the server's words, and
  **Try Again**. Pages had three wordings for it, and Nucleus stayed blank. The Overview said "No
  agent is at work" before it had read one. A thread on screen stays when a later read of it fails.

**Hive** has no ground of its own: red is its accent, and the word Hive stands by the project
(1266).

**Text**
- **A row's words stand on one line** (1291). The drawings had lines of whole pixels. The app
  had a factor, 1.4, and a name and the time beside it stood a pixel apart. A browser test reads the
  texts of every row, on the pages of the frame's test, in Hive's Run view, on a merge and in ⌘K.
- **Markdown has one look.** The Brief kept its own: other lists, other lines, and a chip under each
  name of code. It is set as the thread beside it is now, and so is New Workspace's preview.

**Words**: `findingMessage` turns a finding into the page's sentence, and `apostrophes.test.ts`
reads every string of the viewer (1276). With no workspace open, the sidebar, the Overview and Live
say "No open workspaces": the sidebar's "No workspaces yet" stood there with 233 finished.

**Gone because nothing used it**: 26 icons, the vendors' marks and those of the five kinds of work
among them; the figures and their bars; the tables' and the badges' styles.

### Results

**What a page is made of**, counted by the spike's function on the built app in the solid look, as
the drawings were (1440 × 900, dark, the same project). Today → drawn → built:

| Page | Boxes | State pills | Texts cut short |
|---|---|---|---|
| Overview | 8 → 5 → 4 | 8 → 0 → 0 | 16 → 0 → 0 |
| Terminal | 4 → 1 → 1 | 5 → 0 → 1 | 2 → 0 → 0 |
| Plan (Thread) | 8 → 3 → 3 | 7 → 0 → 1 | 0 → 0 → 0 |
| Review, files | 9 → 0 → 1 | 1 → 0 → 0 | 0 → 0 → 0 |
| Review, graph | 21 → 5 → 11 | 4 → 1 → 1 | 2 → 0 → 1 |
| Git | 10 → 1 → 1 | 3 → 0 → 0 | 5 → 0 → 0 |
| Live | 4 → 10 → 6 | 23 → 0 → 0 | 10 → 0 → 6 |
| New Workspace | 15 → 13 → 14 | 3 → 0 → 0 | 0 → 0 → 0 |
| Settings, Checks | 7 → 4 → 5 | 4 → 0 → 0 | 0 → 0 → 0 |
| Monitor | 30 → 13 → 12 | 3 → 0 → 1 | 0 → 0 → 0 |
| Hive, Overview | 8 → 2 → 3 | 6 → 0 → 0 | 17 → 0 → 0 |
| Hive, a run | 6 → 2 → 2 | 7 → 0 → 1 | 3 → 3 → 3 |

The one pill left on a page is a control: the toolbar's middle, a switch, the zoom's track. Live's
cut texts are real titles longer than their card. The graph's boxes are its cards.

**The terminal**: 46 rows at 1440 × 900 and 71 at 2560 × 1360, from 37 and 62; two fewer with a
second terminal open. 120 columns without the inspector, 80 with it, from 117 and 76.

**Every word can be read.** The spike's pixel check ran on the app itself, 85 pages in both themes.
It read them over 14 looks at 1440 × 900 and 8 at 2560 × 1360, a white and a black picture of one's
own among them. It read 16 pages more in the other six accents. That is about 562,000 words and
icons. The first run found 2,859 under their contrast (4.5:1 for words, 3:1 for icons), the last
none. `legible.spec.ts` keeps 26 of those states, in both themes.

**The cost**, on Symbiote's own Electron window with the processor drawing, as on WSL. Share of one
core, medians of 3 runs, `main` → V119; 60 frames a second in all of them:

| | Maximized, 2560 × 1360 | Floating, 1440 × 900 |
|---|---|---|
| Idle | 7.6 → 5.6 % | 6.8 → 5.6 % |
| A terminal prints 30 lines a second | 32.7 → 30.3 % | 29 → 31.4 % |
| A terminal scrolls | 27.3 → 24.4 % | 24.4 → 25.9 % |
| A page scrolls | 40.3 → 56.5 % | 24.4 → 36 % |

A page that scrolls costs more: its toolbar blurs what passes under it. In the solid look it costs
28 %. The window's first paint: 72 → 80–88 ms.

**A large review** (Bitwarden, 1,288 symbols): select 85 → 85 ms, mark reviewed 34 → 34 ms, pan 62
frames a second in both. First paint 213 → 227 ms; about 8 ms of it is lost before the graph
arrives, and I did not trace why. Opening the pick with the most lines, 452: 796 → 895 ms.

**Live**, main-thread time a second: idle 9.6 → 4.9 ms, in Hive mode 9.3 → 5.3; with a hand-off
every 2 s 37.4 → 37.8, in Hive mode 62.5 → 35.7.

**Size**: stylesheets 23,046 → 16,692 lines, 313 → 232 KB. The page's script 1,427 → 1,431 KB. The
seven pictures are 148 KB in 28 files, and a page loads one of about 5 KB.
`@fontsource-variable/inter` took the place of `@fontsource-variable/geist` (OFL-1.1): 48 KB of
Latin instead of 29.
